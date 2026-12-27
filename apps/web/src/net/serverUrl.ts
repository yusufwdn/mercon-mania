/** Port server room, sama dengan DEFAULT_PORT di apps/server/src/main.ts. */
export const SERVER_PORT = 8787;

/** Bagian alamat halaman yang dibutuhkan serverUrl. Sama bentuknya dengan window.location. */
export interface PageLocation {
  protocol: string;
  /** Nama host tanpa port, misalnya "localhost" atau "::1". */
  hostname: string;
  /** Nama host beserta port kalau ada, misalnya "localhost:8790". */
  host: string;
}

/**
 * Alamat WebSocket server room. Dipanggil OnlineScreen setiap kali membuka koneksi.
 *
 * - Kalau `configured` diisi (VITE_SERVER_URL saat build), alamat itu yang dipakai. Berguna
 *   kalau suatu saat halaman dan server dipisah ke dua hosting.
 * - Kalau `sameOrigin` true (hasil `pnpm build`), halaman dikirim oleh server room itu
 *   sendiri, jadi WebSocket dibuka ke host dan port yang sama dengan halaman. Contoh:
 *   https://mercon-mania.onrender.com -> wss://mercon-mania.onrender.com.
 * - Kalau tidak (`pnpm dev`), halaman datang dari Vite dan server room jalan di komputer
 *   yang sama di port SERVER_PORT. Jadi http://localhost:5173 -> ws://localhost:8787, dan
 *   teman yang membuka http://192.168.1.5:5173 lewat WiFi -> ws://192.168.1.5:8787.
 * - Halaman https memakai wss (browser menolak ws biasa dari halaman https).
 */
export function serverUrl(location: PageLocation, configured: string | undefined, sameOrigin: boolean): string {
  if (configured !== undefined && configured !== "") {
    return configured;
  }
  const scheme = location.protocol === "https:" ? "wss" : "ws";
  if (sameOrigin) {
    return `${scheme}://${location.host}`;
  }
  const host = location.hostname.includes(":") ? `[${location.hostname}]` : location.hostname;
  return `${scheme}://${host}:${SERVER_PORT}`;
}

/**
 * Link undangan room untuk dibagikan, misalnya http://localhost:5173/?room=KTPB7X.
 * Membuka link ini langsung membuka layar Main online dengan kode terisi.
 */
export function inviteLink(location: { origin: string; pathname: string }, code: string): string {
  return `${location.origin}${location.pathname}?room=${code}`;
}
