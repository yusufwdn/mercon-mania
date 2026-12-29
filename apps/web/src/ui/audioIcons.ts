// Tombol ikon nyala/mati untuk efek suara (speaker) dan musik (not balok). Dipakai dua
// tempat: AudioToggles (pojok kanan bawah) dan RoundButtons (baris tombol layar sentuh).
// Ikon digambar dengan SVG inline, warnanya mengikuti `color` tombol (currentColor), jadi
// tidak butuh file gambar.

/** Saklar yang diwakili tombol. */
export type AudioToggleKind = "effects" | "music";

const SPEAKER = '<path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/>';
const SPEAKER_WAVES =
  '<path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
const SPEAKER_CROSS =
  '<path d="M16 9.5l5 5M21 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
const NOTE =
  '<path d="M9 17V6l10-2v11" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' +
  '<circle cx="6.5" cy="17.5" r="2.5" fill="currentColor"/><circle cx="16.5" cy="15.5" r="2.5" fill="currentColor"/>';
const SLASH = '<path d="M3 3l18 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>';

const NAMES: Readonly<Record<AudioToggleKind, string>> = {
  effects: "Efek suara",
  music: "Musik",
};

const KEYS: Readonly<Record<AudioToggleKind, string>> = {
  effects: "M",
  music: "N",
};

/** Membuat tombol ikon kosong. Ikon dan labelnya diisi setAudioToggleState(). */
export function createAudioToggleButton(kind: AudioToggleKind, onTap: () => void): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "audio-toggle";
  button.dataset.kind = kind;
  button.addEventListener("click", onTap);
  setAudioToggleState(button, kind, true);
  return button;
}

/**
 * Menggambar ulang ikon dan label tombol sesuai keadaan `on`. Dipanggil setiap kali
 * pengaturan suara berubah. Contoh musik mati: ikon not dicoret, label "Musik: mati (N)".
 */
export function setAudioToggleState(button: HTMLButtonElement, kind: AudioToggleKind, on: boolean): void {
  const shapes = kind === "effects" ? SPEAKER + (on ? SPEAKER_WAVES : SPEAKER_CROSS) : NOTE + (on ? "" : SLASH);
  button.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">${shapes}</svg>`;
  const label = `${NAMES[kind]}: ${on ? "nyala" : "mati"}`;
  button.title = `${label} (${KEYS[kind]})`;
  button.setAttribute("aria-label", label);
  button.setAttribute("aria-pressed", String(on));
  button.classList.toggle("off", !on);
}
