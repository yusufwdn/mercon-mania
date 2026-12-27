import { existsSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { networkInterfaces } from "node:os";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { MAX_CLIENT_MESSAGE_BYTES, type ServerMessage } from "@mercon-mania/protocol";
import { WebSocket, WebSocketServer } from "ws";
import { MessageEncoder } from "./MessageEncoder";
import type { ClientConnection } from "./Room";
import { RoomServer } from "./RoomServer";
import { createWebHandler, sendText } from "./webFiles";

// Titik masuk server room. Tugasnya hanya menyambungkan library ws ke RoomServer:
// setiap WebSocket dibungkus menjadi ClientConnection, pesan teks diteruskan ke
// RoomServer.handleMessage, dan koneksi tertutup ke handleDisconnect.
//
// WebSocket menumpang di server HTTP biasa. Server HTTP itu menjawab /health (dipakai
// health check hosting) dan, kalau dijalankan dengan --serve-web, mengirim
// halaman hasil `pnpm build`. Jadi saat deploy cukup satu server dan satu alamat.
//
// - Dev: `pnpm dev:server`, port 8787, halaman tetap dari Vite di port 5173.
// - Produksi: `pnpm start` (build halaman lalu jalankan server dengan --serve-web).
// Port bisa diganti lewat variabel lingkungan PORT.

/** Port bawaan server room. Klien web memakai port yang sama (net/serverUrl.ts). */
const DEFAULT_PORT = 8787;
/**
 * Jeda ping WebSocket. Koneksi yang mati tanpa sempat menutup (laptop tidur, WiFi putus)
 * tidak memicu "close"; ping berkala membuat server menyadarinya dalam paling lama 2 jeda
 * (6 detik), lalu kursinya dipegang bot sampai pemiliknya kembali (keputusan langkah 4 5A).
 */
const HEARTBEAT_MS = 3_000;
/** Jeda jam ronde. Lebih rapat dari 1 tick (16,7 ms) supaya tick berjalan merata. */
const ADVANCE_MS = 4;
/**
 * Kompresi bawaan WebSocket (permessage-deflate) sengaja dimatikan. Pesan server sudah
 * dikompres sendiri oleh MessageEncoder (snapshot 3,5 KB -> sekitar 140 byte), karena
 * kompresi bawaan disepakati di jabat tangan dan dibuang oleh proxy Cloudflare di depan
 * Render. Kalau keduanya menyala (misalnya saat dev tanpa proxy), data yang sudah
 * terkompres dikompres ulang tanpa hasil. Lihat docs/notes/websocket-compression.md.
 */
const BUILT_IN_COMPRESSION = false;
/** Folder hasil `pnpm build` web, relatif terhadap file ini (apps/server/src -> apps/web/dist). */
const WEB_DIST = fileURLToPath(new URL("../../web/dist/", import.meta.url));

const port = readPort(process.env["PORT"]);
const serveWeb = process.argv.includes("--serve-web");
const webHandler = serveWeb ? createWebHandler(WEB_DIST) : null;
if (serveWeb && !existsSync(`${WEB_DIST}index.html`)) {
  console.warn(`--serve-web: ${WEB_DIST}index.html tidak ada. Jalankan pnpm build dulu.`);
}
const rooms = new RoomServer();
const httpServer = createServer(handleHttp);
const server = new WebSocketServer({
  server: httpServer,
  maxPayload: MAX_CLIENT_MESSAGE_BYTES,
  perMessageDeflate: BUILT_IN_COMPRESSION,
});
/** Koneksi yang sudah menjawab ping terakhir. */
const aliveSockets = new WeakSet<WebSocket>();
let nextClientId = 1;

server.on("connection", (socket) => {
  const encoder = new MessageEncoder((bytes) => {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(bytes);
    }
  });
  const client = wrapSocket(socket, encoder, nextClientId++);
  aliveSockets.add(socket);
  socket.on("pong", () => aliveSockets.add(socket));
  socket.on("message", (data, isBinary) => {
    if (isBinary) {
      client.send({ type: "error", error: "badMessage" });
      return;
    }
    handleSafely(() => rooms.handleMessage(client, data.toString()));
  });
  socket.on("close", () => {
    encoder.close();
    handleSafely(() => rooms.handleDisconnect(client));
  });
  socket.on("error", (error) => console.warn(`Client ${client.id} socket error:`, error.message));
});

httpServer.listen(port, () => {
  console.log(`Mercon Mania room server on port ${port}${serveWeb ? `, web from ${WEB_DIST}` : ""}`);
  for (const address of lanAddresses()) {
    console.log(`  LAN: ${serveWeb ? "http" : "ws"}://${address}:${port}`);
  }
});

// Jam ronde: semua room dimajukan setiap ADVANCE_MS. RoomMatch menghitung sendiri berapa
// tick yang harus dijalankan dari waktu yang lewat, jadi timer yang meleset beberapa
// milidetik (timer Windows kasar, sekitar 15 ms) tidak membuat game melambat.
const gameClock = setInterval(() => handleSafely(() => rooms.advance(performance.now())), ADVANCE_MS);

const heartbeat = setInterval(() => {
  for (const socket of server.clients) {
    if (!aliveSockets.has(socket)) {
      socket.terminate();
      continue;
    }
    aliveSockets.delete(socket);
    socket.ping();
  }
}, HEARTBEAT_MS);
server.on("close", () => {
  clearInterval(heartbeat);
  clearInterval(gameClock);
});

/**
 * Menjawab permintaan HTTP biasa (bukan WebSocket). /health selalu dijawab "ok" supaya
 * hosting tahu proses masih hidup. Sisanya file web kalau --serve-web, atau 404.
 */
function handleHttp(request: IncomingMessage, response: ServerResponse): void {
  if (request.url === "/health") {
    sendText(response, 200, "ok");
    return;
  }
  if (webHandler === null) {
    sendText(response, 404, "Mercon Mania room server. Halaman web ada di pnpm dev (port 5173).");
    return;
  }
  webHandler(request, response);
}

/**
 * Membungkus WebSocket menjadi ClientConnection. Pesan diubah ke JSON lalu dimasukkan ke
 * aliran kompresi koneksi itu; encoder yang mengirim byte hasilnya sebagai frame biner.
 * Pesan ke koneksi yang sudah tertutup dibuang.
 */
function wrapSocket(socket: WebSocket, encoder: MessageEncoder, id: number): ClientConnection {
  return {
    id,
    send(message: ServerMessage): void {
      if (socket.readyState === WebSocket.OPEN) {
        encoder.write(JSON.stringify(message));
      }
    },
  };
}

/**
 * Menjalankan penanganan pesan dan mencatat Error tanpa menjatuhkan proses. Error di sini
 * berarti bug di server; lebih baik satu pesan gagal daripada semua room berhenti.
 */
function handleSafely(work: () => void): void {
  try {
    work();
  } catch (error: unknown) {
    console.error("Room server error:", error);
  }
}

/** Port dari variabel lingkungan, atau DEFAULT_PORT kalau kosong atau tidak valid. */
function readPort(raw: string | undefined): number {
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 && value < 65536 ? value : DEFAULT_PORT;
}

/** Alamat IPv4 laptop di jaringan lokal, supaya teman satu WiFi tahu harus membuka apa. */
function lanAddresses(): string[] {
  return Object.values(networkInterfaces())
    .flatMap((entries) => entries ?? [])
    .filter((entry) => entry.family === "IPv4" && !entry.internal)
    .map((entry) => entry.address);
}
