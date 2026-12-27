import { MAX_NAME_LENGTH, MAX_SEAT_TOKEN_LENGTH, normalizeRoomCode } from "@mercon-mania/protocol";

// Data kecil untuk mode online yang disimpan di browser: nama pemain (localStorage,
// supaya tidak perlu mengetik ulang), kode room di URL (?room=KTPB7X, supaya link
// undangan dan refresh langsung membuka room yang sama), dan kursi terakhir
// (sessionStorage, untuk masuk lagi setelah koneksi putus atau F5).

const NAME_KEY = "mercon-mania:name";
const ROOM_PARAM = "room";
const SEAT_KEY = "mercon-mania:seat";

/** Kursi di room: kode room dan token rahasia dari pesan joined. */
export interface SavedSeat {
  code: string;
  token: string;
}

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

/**
 * Kursi terakhir di tab ini, atau null kalau belum ada, rusak, atau sessionStorage
 * diblokir browser.
 *
 * Kenapa sessionStorage (keputusan langkah 4 1A): isinya bertahan saat halaman dimuat
 * ulang, tetapi terpisah per tab. Dua tab di browser yang sama (cara mencoba online
 * dengan dua pemain) masing-masing memegang kursinya sendiri. Kalau tab ditutup, kursinya
 * ikut terlupa, dan membuka link room lagi berarti masuk sebagai pemain baru.
 */
export function loadSeat(): SavedSeat | null {
  try {
    const raw = window.sessionStorage.getItem(SEAT_KEY);
    if (raw === null) {
      return null;
    }
    const data: unknown = JSON.parse(raw);
    if (typeof data !== "object" || data === null) {
      return null;
    }
    const { code, token } = data as Record<string, unknown>;
    const normalized = typeof code === "string" ? normalizeRoomCode(code) : null;
    if (normalized === null || typeof token !== "string" || token === "" || token.length > MAX_SEAT_TOKEN_LENGTH) {
      return null;
    }
    return { code: normalized, token };
  } catch (error: unknown) {
    console.warn("Saved seat could not be read", error);
    return null;
  }
}

/** Menyimpan kursi, atau menghapusnya dengan null (keluar room dengan sengaja). */
export function saveSeat(seat: SavedSeat | null): void {
  try {
    if (seat === null) {
      window.sessionStorage.removeItem(SEAT_KEY);
    } else {
      window.sessionStorage.setItem(SEAT_KEY, JSON.stringify(seat));
    }
  } catch (error: unknown) {
    console.warn("Seat could not be saved", error);
  }
}
