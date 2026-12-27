/// <reference types="vite/client" />

/**
 * Variabel lingkungan yang dibaca saat build (file .env atau perintah). Semuanya boleh
 * kosong; pemakainya punya nilai bawaan.
 * - VITE_SERVER_URL: alamat server room, misalnya wss://room.example. Kosong berarti
 *   saat dev server di komputer yang sama port 8787, dan pada hasil build server yang
 *   mengirim halaman itu sendiri (net/serverUrl.ts).
 */
interface ImportMetaEnv {
  readonly VITE_SERVER_URL?: string;
}
