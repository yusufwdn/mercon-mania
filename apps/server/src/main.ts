import { networkInterfaces } from "node:os";
import { performance } from "node:perf_hooks";
import { MAX_CLIENT_MESSAGE_BYTES, type ServerMessage } from "@mercon-mania/protocol";
import { WebSocket, WebSocketServer } from "ws";
import type { ClientConnection } from "./Room";
import { RoomServer } from "./RoomServer";

// Titik masuk server room. Tugasnya hanya menyambungkan library ws ke RoomServer:
// setiap WebSocket dibungkus menjadi ClientConnection, pesan teks diteruskan ke
// RoomServer.handleMessage, dan koneksi tertutup ke handleDisconnect.
//
// Jalankan dengan `pnpm dev:server` dari root repo. Port bawaan 8787, bisa diganti
// lewat variabel lingkungan PORT.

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

const port = readPort(process.env["PORT"]);
const rooms = new RoomServer();
const server = new WebSocketServer({ port, maxPayload: MAX_CLIENT_MESSAGE_BYTES });
/** Koneksi yang sudah menjawab ping terakhir. */
const aliveSockets = new WeakSet<WebSocket>();
let nextClientId = 1;

server.on("connection", (socket) => {
  const client = wrapSocket(socket, nextClientId++);
  aliveSockets.add(socket);
  socket.on("pong", () => aliveSockets.add(socket));
  socket.on("message", (data, isBinary) => {
    if (isBinary) {
      client.send({ type: "error", error: "badMessage" });
      return;
    }
    handleSafely(() => rooms.handleMessage(client, data.toString()));
  });
  socket.on("close", () => handleSafely(() => rooms.handleDisconnect(client)));
  socket.on("error", (error) => console.warn(`Client ${client.id} socket error:`, error.message));
});

server.on("listening", () => {
  console.log(`Mercon Mania room server on port ${port}`);
  for (const address of lanAddresses()) {
    console.log(`  LAN: ws://${address}:${port}`);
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

/** Membungkus WebSocket menjadi ClientConnection. Pesan ke koneksi yang sudah tertutup dibuang. */
function wrapSocket(socket: WebSocket, id: number): ClientConnection {
  return {
    id,
    send(message: ServerMessage): void {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify(message));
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
