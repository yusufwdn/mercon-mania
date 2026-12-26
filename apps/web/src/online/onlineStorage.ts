import { MAX_NAME_LENGTH, normalizeRoomCode } from "@mercon-mania/protocol";

// Data kecil untuk mode online yang disimpan di browser: nama pemain (localStorage,
// supaya tidak perlu mengetik ulang) dan kode room di URL (?room=KTPB, supaya link
// undangan dan refresh langsung membuka room yang sama).

const NAME_KEY = "mercon-mania:name";
const ROOM_PARAM = "room";

/** Nama tersimpan, atau "" kalau belum ada atau localStorage diblokir browser. */
export function loadName(): string {
  try {
    return (window.localStorage.getItem(NAME_KEY) ?? "").slice(0, MAX_NAME_LENGTH);
  } catch (error: unknown) {
    console.warn("Saved name could not be read", error);
    return "";
  }
}

/** Menyimpan nama. Gagal simpan hanya dicatat di console. */
export function saveName(name: string): void {
  try {
    window.localStorage.setItem(NAME_KEY, name);
  } catch (error: unknown) {
    console.warn("Name could not be saved", error);
  }
}

/** Kode room dari URL yang sudah diseragamkan (huruf besar), atau null kalau tidak ada atau tidak valid. */
export function readRoomCodeFromUrl(): string | null {
  const raw = new URLSearchParams(window.location.search).get(ROOM_PARAM);
  return raw === null ? null : normalizeRoomCode(raw);
}

/** Menulis kode room ke URL tanpa memuat ulang halaman. null menghapusnya. */
export function writeRoomCodeToUrl(code: string | null): void {
  const url = new URL(window.location.href);
  if (code === null) {
    url.searchParams.delete(ROOM_PARAM);
  } else {
    url.searchParams.set(ROOM_PARAM, code);
  }
  window.history.replaceState(null, "", url);
}
