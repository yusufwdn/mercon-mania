/** Port server room, sama dengan DEFAULT_PORT di apps/server/src/main.ts. */
export const SERVER_PORT = 8787;

/**
 * Alamat WebSocket server room.
 *
 * - Kalau `configured` diisi (VITE_SERVER_URL saat build, dipakai saat deploy), alamat
 *   itu yang dipakai.
 * - Kalau tidak, server dianggap jalan di komputer yang sama dengan halaman web, di port
 *   SERVER_PORT. Jadi membuka http://localhost:5173 -> ws://localhost:8787, dan teman yang
 *   membuka http://192.168.1.5:5173 lewat WiFi -> ws://192.168.1.5:8787.
 * - Halaman https memakai wss (browser menolak ws biasa dari halaman https).
 */
export function serverUrl(location: { protocol: string; hostname: string }, configured: string | undefined): string {
  if (configured !== undefined && configured !== "") {
    return configured;
  }
  const scheme = location.protocol === "https:" ? "wss" : "ws";
  const host = location.hostname.includes(":") ? `[${location.hostname}]` : location.hostname;
  return `${scheme}://${host}:${SERVER_PORT}`;
}

/**
 * Link undangan room untuk dibagikan, misalnya http://localhost:5173/?room=KTPB.
 * Membuka link ini langsung membuka layar Main online dengan kode terisi.
 */
export function inviteLink(location: { origin: string; pathname: string }, code: string): string {
  return `${location.origin}${location.pathname}?room=${code}`;
}
