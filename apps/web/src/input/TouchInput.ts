import type { Direction } from "@mercon-mania/game";
import { clampToRadius, joystickDirection } from "./joystick";
import { isTypingInField } from "./typing";

/**
 * Kontrol layar sentuh untuk HP dan tablet: joystick mengambang di separuh kiri layar dan
 * tombol mercon besar di kanan bawah (keputusan v0.6 2A).
 *
 * Dibuat sekali dari main.ts. LocalInput menggabungkannya dengan keyboard untuk pemain 1.
 *
 * Kapan terlihat (keputusan v0.6 3A): kontrol muncul begitu ada sentuhan jari di mana saja,
 * dan hilang lagi kalau keyboard dipakai. Laptop layar sentuh dan tablet ber-keyboard
 * jadi ikut benar, tanpa menebak jenis perangkat dari awal. Selain itu kontrol hanya
 * ada selama ronde (setRoundActive), tidak di menu.
 *
 * Selama ronde, lapisan kontrol selalu terpasang, hanya transparan kalau belum mode sentuh.
 * Alasannya: sentuhan pertama harus langsung menggerakkan joystick. Kalau lapisannya baru
 * dipasang setelah sentuhan pertama terdeteksi, sentuhan itu sudah jatuh ke canvas dan
 * pemain harus menyentuh dua kali. Area joystick dan tombol hanya menanggapi jari, jadi
 * klik mouse di laptop tidak menyalakan joystick yang tidak terlihat.
 *
 * Joystick mengambang: lingkaran muncul tepat di titik jempol menyentuh, dan arah dihitung
 * dari geseran terhadap titik itu (joystick.ts). Jempol tidak perlu mencari posisi tombol.
 * Saat tidak disentuh, lingkaran samar tetap terlihat di posisi bawaannya sebagai petunjuk.
 *
 * Multi-sentuh: setiap jari punya pointerId sendiri. Jari pertama di area kiri memegang
 * joystick sampai diangkat, jadi jari kedua yang menekan tombol mercon tidak mengganggu arah.
 */
export class TouchInput {
  private readonly root: HTMLElement;
  private readonly stickZone: HTMLElement;
  private readonly stickBase: HTMLElement;
  private readonly stickKnob: HTMLElement;
  private readonly bombButton: HTMLElement;

  /** Jari yang sedang memegang joystick, null kalau tidak ada. */
  private stickPointerId: number | null = null;
  /** Titik sentuh awal jari joystick, dalam koordinat layar (piksel CSS). */
  private stickOriginX = 0;
  private stickOriginY = 0;
  private direction: Direction | null = null;
  /** true kalau tombol mercon ditekan dan belum dipakai tick, sama seperti KeyboardInput. */
  private pendingBomb = false;

  private touchMode = false;
  private roundActive = false;

  constructor(parent: HTMLElement, target: Window) {
    this.root = createElement("div", "touch-controls", parent);
    this.root.hidden = true;
    this.stickZone = createElement("div", "touch-stick-zone", this.root);
    this.stickBase = createElement("div", "touch-stick-base", this.stickZone);
    this.stickKnob = createElement("div", "touch-stick-knob", this.stickBase);
    this.bombButton = createElement("div", "touch-bomb", this.root);
    this.bombButton.textContent = "DOR";

    // Capture: dibaca sebelum elemen lain sempat menghentikan event-nya.
    target.addEventListener("pointerdown", (event) => this.handleAnyPointerDown(event), { capture: true });
    target.addEventListener("keydown", (event) => this.handleAnyKeyDown(event), { capture: true });
    // Sama seperti keyboard: saat jendela kehilangan fokus, pointerup bisa tidak pernah datang.
    target.addEventListener("blur", () => this.releaseAll());

    this.stickZone.addEventListener("pointerdown", (event) => this.handleStickDown(event));
    this.stickZone.addEventListener("pointermove", (event) => this.handleStickMove(event));
    this.stickZone.addEventListener("pointerup", (event) => this.handleStickUp(event));
    this.stickZone.addEventListener("pointercancel", (event) => this.handleStickUp(event));
    this.bombButton.addEventListener("pointerdown", (event) => this.handleBombDown(event));
    this.bombButton.addEventListener("pointerup", () => this.bombButton.classList.remove("pressed"));
    this.bombButton.addEventListener("pointercancel", () => this.bombButton.classList.remove("pressed"));
    // Tekan lama di HP membuka menu konteks atau memilih teks; keduanya tidak berguna di sini.
    this.root.addEventListener("contextmenu", (event) => event.preventDefault());
  }

  /** Arah joystick sekarang, null kalau tidak disentuh atau masih di zona mati. */
  get move(): Direction | null {
    return this.direction;
  }

  /** true selama perangkat dianggap memakai layar sentuh (lihat keterangan kelas). */
  get isTouchMode(): boolean {
    return this.touchMode;
  }

  /**
   * Memakai tekanan tombol mercon yang tertunda. Dipanggil LocalInput tepat sebelum setiap
   * tick, jadi satu tekanan menjadi tepat satu mercon walau frame itu menjalankan beberapa tick.
   */
  takeBomb(): boolean {
    const pressed = this.pendingBomb;
    this.pendingBomb = false;
    return pressed;
  }

  /** Membuang tekanan mercon yang belum terpakai. Dipanggil saat ronde baru dimulai. */
  clearPresses(): void {
    this.pendingBomb = false;
  }

  /**
   * Memberi tahu apakah ronde yang bisa dimainkan sedang tampil. Dipanggil main.ts setiap
   * frame; DOM hanya disentuh kalau nilainya berubah.
   */
  setRoundActive(active: boolean): void {
    if (active === this.roundActive) {
      return;
    }
    this.roundActive = active;
    if (!active) {
      this.releaseAll();
    }
    this.updateVisibility();
  }

  private handleAnyPointerDown(event: PointerEvent): void {
    if (event.pointerType === "touch") {
      this.setTouchMode(true);
    }
  }

  private handleAnyKeyDown(event: KeyboardEvent): void {
    if (!isTypingInField(event)) {
      this.setTouchMode(false);
    }
  }

  private setTouchMode(enabled: boolean): void {
    if (enabled === this.touchMode) {
      return;
    }
    this.touchMode = enabled;
    // Kelas di body dipakai CSS untuk membesarkan tombol menu dan menyembunyikan petunjuk tombol keyboard.
    document.body.classList.toggle("touch-mode", enabled);
    if (!enabled) {
      this.releaseAll();
    }
    this.updateVisibility();
  }

  private updateVisibility(): void {
    this.root.hidden = !this.roundActive;
    this.root.classList.toggle("visible", this.touchMode);
  }

  /** Jari baru di area kiri: lingkaran joystick dipindah ke titik sentuhnya. */
  private handleStickDown(event: PointerEvent): void {
    if (event.pointerType === "mouse") {
      return;
    }
    event.preventDefault();
    if (this.stickPointerId !== null) {
      return;
    }
    this.stickPointerId = event.pointerId;
    // Pointer capture: gerakan tetap sampai ke sini walau jempol keluar dari area kiri.
    this.stickZone.setPointerCapture(event.pointerId);
    const zone = this.stickZone.getBoundingClientRect();
    this.stickOriginX = event.clientX;
    this.stickOriginY = event.clientY;
    this.stickBase.style.left = `${event.clientX - zone.left}px`;
    this.stickBase.style.top = `${event.clientY - zone.top}px`;
    this.stickBase.classList.add("active");
    this.direction = null;
    this.moveKnob(0, 0);
  }

  private handleStickMove(event: PointerEvent): void {
    if (event.pointerId !== this.stickPointerId) {
      return;
    }
    const dx = event.clientX - this.stickOriginX;
    const dy = event.clientY - this.stickOriginY;
    this.direction = joystickDirection(dx, dy, this.direction);
    this.moveKnob(dx, dy);
  }

  private handleStickUp(event: PointerEvent): void {
    if (event.pointerId === this.stickPointerId) {
      this.releaseStick();
    }
  }

  private handleBombDown(event: PointerEvent): void {
    if (event.pointerType === "mouse") {
      return;
    }
    event.preventDefault();
    this.pendingBomb = true;
    this.bombButton.classList.add("pressed");
  }

  private moveKnob(dx: number, dy: number): void {
    const knob = clampToRadius(dx, dy);
    this.stickKnob.style.transform = `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))`;
  }

  /** Joystick kembali ke posisi bawaan: karakter berhenti. */
  private releaseStick(): void {
    this.stickPointerId = null;
    this.direction = null;
    this.stickBase.classList.remove("active");
    this.stickBase.style.left = "";
    this.stickBase.style.top = "";
    this.moveKnob(0, 0);
  }

  private releaseAll(): void {
    this.releaseStick();
    this.clearPresses();
    this.bombButton.classList.remove("pressed");
  }
}

/** Membuat elemen dengan satu kelas CSS dan memasangnya ke `parent`. */
function createElement(tag: string, className: string, parent: HTMLElement): HTMLElement {
  const element = document.createElement(tag);
  element.className = className;
  parent.append(element);
  return element;
}
