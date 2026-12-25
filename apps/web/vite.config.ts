import { defineConfig } from "vite";

export default defineConfig({
  build: {
    // Three.js sendiri sekitar 540 KB (sekitar 135 KB setelah gzip), jadi batas default
    // 500 KB selalu memicu peringatan. Dinaikkan secukupnya supaya peringatan hanya
    // muncul kalau kode kita sendiri yang membengkak.
    chunkSizeWarningLimit: 800,
  },
  server: {
    port: 5173,
  },
});
