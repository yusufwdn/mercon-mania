/**
 * Menambahkan petunjuk tombol keyboard kecil di dalam tombol layar, misalnya
 * "Selesai  Esc". Petunjuk memakai kelas key-hint, yang disembunyikan CSS selama mode
 * sentuh (body.touch-mode, diatur TouchInput), karena pemain HP tidak punya tombol Esc.
 *
 * Dipanggil dari layar-layar menu saat membuat tombolnya. Output: tombol yang sama.
 */
export function withKeyHint<T extends HTMLElement>(button: T, key: string): T {
  const hint = document.createElement("span");
  hint.className = "key-hint";
  hint.textContent = key;
  button.append(hint);
  return button;
}
