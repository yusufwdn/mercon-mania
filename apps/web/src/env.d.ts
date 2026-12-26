/// <reference types="vite/client" />

/**
 * Variabel lingkungan yang dibaca saat build (file .env atau perintah). Semuanya boleh
 * kosong; pemakainya punya nilai bawaan.
 * - VITE_SERVER_URL: alamat server room, misalnya wss://room.example. Kosong berarti
 *   server di komputer yang sama dengan halaman (net/serverUrl.ts).
 */
interface ImportMetaEnv {
  readonly VITE_SERVER_URL?: string;
}
