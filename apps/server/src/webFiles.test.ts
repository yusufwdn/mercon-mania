import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer, request, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cacheControlOf, contentTypeOf, createWebHandler, resolveWebPath } from "./webFiles";

describe("resolveWebPath", () => {
  const root = join(tmpdir(), "web");

  it("maps the root and folders to index.html and drops the query", () => {
    expect(resolveWebPath(root, "/")).toBe(join(root, "index.html"));
    expect(resolveWebPath(root, "/?room=KTPB")).toBe(join(root, "index.html"));
    expect(resolveWebPath(root, "/assets/index-abc.js")).toBe(join(root, "assets", "index-abc.js"));
  });

  it("rejects paths that leave the root", () => {
    expect(resolveWebPath(root, "/../package.json")).toBeNull();
    expect(resolveWebPath(root, "/%2e%2e/package.json")).toBeNull();
    expect(resolveWebPath(root, "/assets/..%2f..%2fsecret")).toBeNull();
    expect(resolveWebPath(root, "/bad%zz")).toBeNull();
    expect(resolveWebPath(root, "/a%00.html")).toBeNull();
  });
});

describe("content type and caching", () => {
  it("knows the file types of a build", () => {
    expect(contentTypeOf("index.html")).toBe("text/html; charset=utf-8");
    expect(contentTypeOf("a/b.WOFF2")).toBe("font/woff2");
    expect(contentTypeOf("data.bin")).toBe("application/octet-stream");
  });

  it("caches hashed assets for a year and revalidates the page", () => {
    expect(cacheControlOf("/assets/index-abc.js")).toContain("immutable");
    expect(cacheControlOf("/")).toBe("no-cache");
  });
});

describe("createWebHandler", () => {
  let root = "";
  let server: Server;
  let base = "";

  beforeAll(async () => {
    root = mkdtempSync(join(tmpdir(), "mercon-web-"));
    mkdirSync(join(root, "assets"));
    writeFileSync(join(root, "index.html"), "<!doctype html><title>Mercon</title>".repeat(20));
    writeFileSync(join(root, "assets", "font.woff2"), Buffer.from([1, 2, 3]));
    server = createServer(createWebHandler(root));
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const address = server.address();
    if (address === null || typeof address === "string") {
      throw new Error("server has no port");
    }
    base = `http://127.0.0.1:${address.port}`;
  });

  afterAll(() => {
    server.close();
    rmSync(root, { recursive: true, force: true });
  });

  /** GET mentah lewat modul http, supaya isi gzip bisa diperiksa tanpa didekompres otomatis. */
  async function get(path: string, gzip: boolean): Promise<{ status: number; headers: Record<string, string>; body: Buffer }> {
    return new Promise((done, fail) => {
      const req = request(`${base}${path}`, { headers: gzip ? { "Accept-Encoding": "gzip" } : {} }, (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => done({ status: res.statusCode ?? 0, headers: res.headers as Record<string, string>, body: Buffer.concat(chunks) }));
      });
      req.on("error", fail);
      req.end();
    });
  }

  it("sends the page gzipped when the browser accepts it", async () => {
    const response = await get("/?room=KTPB", true);
    expect(response.status).toBe(200);
    expect(response.headers["content-encoding"]).toBe("gzip");
    expect(response.headers["cache-control"]).toBe("no-cache");
    expect(gunzipSync(response.body).toString()).toContain("<title>Mercon</title>");
  });

  it("sends plain files to browsers without gzip and never gzips fonts", async () => {
    const page = await get("/", false);
    expect(page.headers["content-encoding"]).toBeUndefined();
    expect(page.body.toString()).toContain("<title>Mercon</title>");
    const font = await get("/assets/font.woff2", true);
    expect(font.headers["content-encoding"]).toBeUndefined();
    expect(font.headers["cache-control"]).toContain("immutable");
    expect([...font.body]).toEqual([1, 2, 3]);
  });

  it("answers 404 for missing files, folders, and paths outside the root", async () => {
    expect((await get("/missing.js", false)).status).toBe(404);
    expect((await get("/assets", false)).status).toBe(404);
    expect((await get("/%2e%2e/package.json", false)).status).toBe(404);
  });
});
