/**
 * Tulisan besar di tengah atas layar yang muncul sebentar lalu memudar: nama peta dan
 * bahayanya di awal ronde (keputusan v0.4 7A), dan peringatan saat bahaya arena datang.
 *
 * Dibuat sekali dari main.ts. show() memasang teks dan waktu tampil; update() dipanggil
 * setiap frame dan menyembunyikan banner setelah waktunya habis. Pudarnya diatur CSS
 * lewat kelas "fading", jadi tidak ada perhitungan animasi di sini.
 */
export class Banner {
  private readonly root: HTMLElement;
  private readonly title: HTMLElement;
  private readonly subtitle: HTMLElement;
  /** Waktu (ms frame) banner mulai memudar dan waktu banner disembunyikan. */
  private fadeAtMs = 0;
  private hideAtMs = 0;

  constructor(parent: HTMLElement) {
    this.root = document.createElement("div");
    this.root.id = "banner";
    this.root.hidden = true;
    this.title = document.createElement("div");
    this.title.className = "banner-title";
    this.subtitle = document.createElement("div");
    this.subtitle.className = "banner-subtitle";
    this.root.append(this.title, this.subtitle);
    parent.append(this.root);
  }

  /**
   * Menampilkan banner selama `durationMs`, dihitung dari `nowMs` (waktu frame).
   * `tone` "warning" memberi warna merah untuk peringatan bahaya.
   */
  show(title: string, subtitle: string, nowMs: number, durationMs: number, tone: "info" | "warning" = "info"): void {
    this.title.textContent = title;
    this.subtitle.textContent = subtitle;
    this.subtitle.hidden = subtitle === "";
    this.root.classList.toggle("warning", tone === "warning");
    this.root.classList.remove("fading");
    this.root.hidden = false;
    this.fadeAtMs = nowMs + durationMs - FADE_MS;
    this.hideAtMs = nowMs + durationMs;
  }

  /** Memudarkan lalu menyembunyikan banner kalau waktunya sudah habis. */
  update(nowMs: number): void {
    if (this.root.hidden) {
      return;
    }
    if (nowMs >= this.hideAtMs) {
      this.root.hidden = true;
    } else if (nowMs >= this.fadeAtMs) {
      this.root.classList.add("fading");
    }
  }

  /** Menyembunyikan banner segera, misalnya saat kembali ke menu. */
  hide(): void {
    this.root.hidden = true;
  }
}

/** Lama memudar di akhir tampil. Harus sama dengan transisi #banner di index.html. */
const FADE_MS = 400;
