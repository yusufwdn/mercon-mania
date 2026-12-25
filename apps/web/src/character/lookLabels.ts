import type { Accessory, BottomStyle, HairStyle, Headwear, TopStyle } from "./look";

// Nama yang ditampilkan di layar kustomisasi untuk setiap pilihan. Dipisah dari look.ts
// supaya data (yang disimpan dan nanti dikirim ke server) tidak bercampur dengan teks
// tampilan.

export const HAIR_LABELS: Record<HairStyle, string> = {
  cepak: "Cepak",
  pendek: "Pendek",
  keriting: "Keriting",
  "belah-tengah": "Belah tengah",
  "panjang-diikat": "Panjang diikat",
};

export const HEADWEAR_LABELS: Record<Headwear, string> = {
  none: "Tidak ada",
  "peci-hitam": "Peci hitam",
  "peci-putih": "Peci putih",
  kerudung: "Kerudung",
  topi: "Topi caping",
};

export const TOP_LABELS: Record<TopStyle, string> = {
  koko: "Baju koko",
  kaos: "Kaos",
  batik: "Kemeja batik",
};

export const BOTTOM_LABELS: Record<BottomStyle, string> = {
  sarung: "Sarung",
  celana: "Celana panjang",
  rok: "Rok",
};

export const ACCESSORY_LABELS: Record<Accessory, string> = {
  none: "Tidak ada",
  kacamata: "Kacamata",
  "sarung-selempang": "Sarung diselempangkan",
};
