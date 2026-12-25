import { defineConfig } from "vite";

export default defineConfig({
  build: {
    // Phaser sendiri sekitar 1,2 MB (sekitar 320 KB setelah gzip), jadi batas default
    // 500 KB selalu memicu peringatan. Dinaikkan supaya peringatan hanya muncul kalau
    // kode kita sendiri yang membengkak.
    chunkSizeWarningLimit: 1500,
  },
  server: {
    port: 5173,
  },
});
