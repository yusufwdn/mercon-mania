/**
 * True kalau tekanan tombol terjadi saat pemain sedang mengetik di kolom isian (nama,
 * kode room). Dipakai KeyboardInput dan AudioDirector supaya W, A, S, D, Spasi, Enter,
 * dan M tetap bisa diketik, tidak dibaca sebagai gerak, mercon, atau tombol mute.
 */
export function isTypingInField(event: KeyboardEvent): boolean {
  const target = event.target;
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
}
