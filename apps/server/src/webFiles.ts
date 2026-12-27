import { readFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, resolve, sep } from "node:path";
import { gzipSync } from "node:zlib";

// Pengirim file hasil `pnpm build` (apps/web/dist). Dipakai main.ts saat deploy, supaya
// halaman web dan WebSocket datang dari satu server dan satu alamat. Saat dev, halaman
// tetap dikirim Vite di port 5173 dan file ini tidak dipakai.

/** Jenis isi per ekstensi file yang ada di hasil build. Yang tidak dikenal dikirim sebagai biner. */
const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
};
/** Ekstensi yang berupa teks, jadi layak dikompres gzip. Gambar, font, dan suara sudah terkompres. */
const COMPRESSIBLE = new Set([".html", ".js", ".css", ".json", ".svg"]);
/**
 * File di folder assets/ diberi hash isi oleh Vite (index-BtQSHAkU.js), jadi namanya berubah
 * setiap isinya berubah. Browser boleh menyimpannya setahun tanpa bertanya lagi.
 */
const IMMUTABLE_CACHE = "public, max-age=31536000, immutable";
/** File lain (index.html) harus dicek ulang setiap dibuka, supaya deploy baru langsung terpakai. */
const REVALIDATE_CACHE = "no-cache";

/** Isi file yang sudah dibaca dari disk, beserta versi gzip kalau layak dikompres. */
interface WebFile {
  body: Buffer;
  gzipped: Buffer | null;
  contentType: string;
  cacheControl: string;
}

/** Jenis isi untuk sebuah path file, berdasarkan ekstensinya. */
export function contentTypeOf(filePath: string): string {
  return CONTENT_TYPES[extname(filePath).toLowerCase()] ?? "application/octet-stream";
}

/** Aturan cache browser untuk sebuah path URL. Lihat IMMUTABLE_CACHE dan REVALIDATE_CACHE. */
export function cacheControlOf(urlPath: string): string {
  return urlPath.startsWith("/assets/") ? IMMUTABLE_CACHE : REVALIDATE_CACHE;
}

/**
 * Mengubah path URL menjadi path file di dalam `root`, atau null kalau tidak sah.
 *
 * - Query string dibuang: "/?room=KTPB7X" -> index.html.
 * - "/" dan path yang diakhiri "/" mengarah ke index.html di folder itu.
 * - Path yang keluar dari root ("/../package.json", termasuk versi %2e%2e) ditolak. Tanpa
 *   pengecekan ini siapa pun bisa membaca file mana saja di server.
 */
export function resolveWebPath(root: string, url: string): string | null {
  const pathPart = url.split("?")[0] ?? "/";
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathPart);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) {
    return null;
  }
  const withIndex = decoded.endsWith("/") ? `${decoded}index.html` : decoded;
  const rootPath = resolve(root);
  const filePath = resolve(rootPath, `.${withIndex}`);
  return filePath.startsWith(rootPath + sep) ? filePath : null;
}

/**
 * Membuat penangan HTTP untuk file di `root`. Dipanggil sekali dari main.ts.
 *
 * File dibaca dari disk saat pertama diminta lalu disimpan di memori (hasil build tidak
 * berubah selama server jalan, ukurannya di bawah 1 MB). Hanya GET dan HEAD yang dilayani.
 */
export function createWebHandler(root: string): (request: IncomingMessage, response: ServerResponse) => void {
  const cache = new Map<string, WebFile>();

  async function load(filePath: string, urlPath: string): Promise<WebFile | null> {
    const cached = cache.get(filePath);
    if (cached !== undefined) {
      return cached;
    }
    let body: Buffer;
    try {
      body = await readFile(filePath);
    } catch {
      return null;
    }
    const extension = extname(filePath).toLowerCase();
    const file: WebFile = {
      body,
      gzipped: COMPRESSIBLE.has(extension) ? gzipSync(body) : null,
      contentType: contentTypeOf(filePath),
      cacheControl: cacheControlOf(urlPath),
    };
    cache.set(filePath, file);
    return file;
  }

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    if (request.method !== "GET" && request.method !== "HEAD") {
      sendText(response, 405, "Method not allowed");
      return;
    }
    const url = request.url ?? "/";
    const filePath = resolveWebPath(root, url);
    const file = filePath === null ? null : await load(filePath, url.split("?")[0] ?? "/");
    if (file === null) {
      sendText(response, 404, "Not found");
      return;
    }
    const acceptsGzip = /\bgzip\b/.test(request.headers["accept-encoding"] ?? "");
    const useGzip = file.gzipped !== null && acceptsGzip;
    const body = useGzip && file.gzipped !== null ? file.gzipped : file.body;
    response.writeHead(200, {
      "Content-Type": file.contentType,
      "Content-Length": body.length,
      "Cache-Control": file.cacheControl,
      Vary: "Accept-Encoding",
      ...(useGzip ? { "Content-Encoding": "gzip" } : {}),
    });
    response.end(request.method === "HEAD" ? undefined : body);
  }

  return (request, response) => {
    handle(request, response).catch((error: unknown) => {
      console.error("Web file error:", error);
      if (!response.headersSent) {
        sendText(response, 500, "Internal error");
      } else {
        response.destroy();
      }
    });
  };
}

/** Mengirim jawaban teks pendek, untuk error dan /health. */
export function sendText(response: ServerResponse, status: number, text: string): void {
  response.writeHead(status, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
  response.end(text);
}
