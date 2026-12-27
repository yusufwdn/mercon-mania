import { winsNeeded } from "@mercon-mania/game";
import type { RoomSettings } from "@mercon-mania/protocol";
import {
  DIFFICULTY_CHOICES,
  DIFFICULTY_LABELS,
  formatDuration,
  HUMAN_COUNT_CHOICES,
  MODE_CHOICES,
  MODE_LABELS,
  PLAYER_COUNT_CHOICES,
  POWER_UP_CHOICES,
  ROUND_SECONDS_CHOICES,
  TOTAL_ROUNDS_CHOICES,
  type RoundSettings,
} from "../settings/roundSettings";
import type { FormCard, FormField, FormOption } from "./SettingsForm";

// Isi form pengaturan (SettingsForm.ts) untuk layar Atur ronde dan lobby online.
// Kartu Arena, Ronde, dan Twist sama untuk keduanya; yang beda hanya kartu Pemain:
//   lokal:  pemain keyboard, jumlah pemain, level bot
//   online: slot kosong (diisi bot atau tidak), level bot

/** Isian yang dimiliki pengaturan lokal maupun pengaturan room. */
type SharedSettings = Pick<
  RoundSettings,
  "map" | "mode" | "botDifficulty" | "roundSeconds" | "totalRounds" | "powerUps" | "pocong" | "spectatorThrows" | "arenaHazards"
>;

/** Kartu untuk layar Atur ronde. */
export function localSettingsCards(s: RoundSettings): FormCard<RoundSettings>[] {
  const players: FormCard<RoundSettings> = {
    title: "Pemain",
    wide: false,
    fields: [
      {
        kind: "choice",
        label: "Pemain keyboard",
        note: s.humanCount === 2 ? "P2 pakai panah + Enter" : "pakai W A S D + Spasi",
        options: HUMAN_COUNT_CHOICES.map((count) =>
          option(String(count), s.humanCount === count, () => ({
            ...s,
            humanCount: count,
            playerCount: Math.max(s.playerCount, count),
          })),
        ),
      },
      {
        kind: "choice",
        label: "Jumlah pemain",
        note: `sisanya bot: ${s.playerCount - s.humanCount}`,
        options: PLAYER_COUNT_CHOICES.map((count) =>
          option(String(count), s.playerCount === count, () => ({ ...s, playerCount: count })),
        ),
      },
      botLevelField(s),
    ],
  };
  return [arenaCard(s), players, roundCard(s), twistCard(s)];
}

/** Kartu untuk panel host di lobby online. */
export function roomSettingsCards(s: RoomSettings): FormCard<RoomSettings>[] {
  const players: FormCard<RoomSettings> = {
    title: "Pemain",
    wide: false,
    fields: [
      {
        kind: "choice",
        label: "Slot kosong",
        note: s.fillWithBots ? "diisi bot sampai 8 pemain" : "hanya pemain di room",
        options: [
          option("Diisi bot", s.fillWithBots, () => ({ ...s, fillWithBots: true })),
          option("Tanpa bot", !s.fillWithBots, () => ({ ...s, fillWithBots: false })),
        ],
      },
      botLevelField(s),
    ],
  };
  return [arenaCard(s), players, roundCard(s), twistCard(s)];
}

/** Peta dan mode. */
function arenaCard<S extends SharedSettings>(s: S): FormCard<S> {
  return {
    title: "Arena",
    wide: true,
    fields: [
      { kind: "maps", selected: s.map, apply: (map) => ({ ...s, map }) },
      {
        kind: "choice",
        label: "Mode",
        note: s.mode === "thr" ? "amplop terbanyak saat waktu habis menang" : "yang terakhir hidup menang",
        options: MODE_CHOICES.map((mode) => option(MODE_LABELS[mode], s.mode === mode, () => ({ ...s, mode }))),
      },
    ],
  };
}

/** Durasi, jumlah ronde, dan frekuensi power-up. */
function roundCard<S extends SharedSettings>(s: S): FormCard<S> {
  return {
    title: "Ronde",
    wide: false,
    fields: [
      {
        kind: "choice",
        label: "Durasi ronde",
        options: ROUND_SECONDS_CHOICES.map((seconds) =>
          option(formatDuration(seconds), s.roundSeconds === seconds, () => ({ ...s, roundSeconds: seconds })),
        ),
      },
      {
        kind: "choice",
        label: "Jumlah ronde",
        note: s.totalRounds === 1 ? "satu ronde langsung juara" : `juara = menang ${winsNeeded(s.totalRounds)} ronde`,
        options: TOTAL_ROUNDS_CHOICES.map((rounds) =>
          option(String(rounds), s.totalRounds === rounds, () => ({ ...s, totalRounds: rounds })),
        ),
      },
      {
        kind: "choice",
        label: "Power-up",
        options: POWER_UP_CHOICES.map((frequency) =>
          option(frequency, s.powerUps === frequency, () => ({ ...s, powerUps: frequency })),
        ),
      },
    ],
  };
}

/** Pocong, lemparan penonton, dan bahaya arena. Pocong terkunci mati di mode THR (keputusan v0.4 6A). */
function twistCard<S extends SharedSettings>(s: S): FormCard<S> {
  const isThr = s.mode === "thr";
  return {
    title: "Twist",
    wide: true,
    fields: [
      {
        kind: "toggles",
        items: [
          {
            label: "Pocong",
            hint: isThr ? "tidak dipakai di THR: yang gosong muncul kembali" : "yang gosong bangkit jadi pocong",
            on: s.pocong,
            locked: isThr,
            apply: (pocong) => ({ ...s, pocong }),
          },
          {
            label: "Lemparan penonton",
            hint: "penonton melempar mercon di menit terakhir",
            on: s.spectatorThrows,
            locked: false,
            apply: (spectatorThrows) => ({ ...s, spectatorThrows }),
          },
          {
            label: "Bahaya arena",
            hint: "motor lewat, mati lampu, atau air pasang, sesuai peta",
            on: s.arenaHazards,
            locked: false,
            apply: (arenaHazards) => ({ ...s, arenaHazards }),
          },
        ],
      },
    ],
  };
}

function botLevelField<S extends SharedSettings>(s: S): FormField<S> {
  return {
    kind: "choice",
    label: "Level bot",
    options: DIFFICULTY_CHOICES.map((level) =>
      option(DIFFICULTY_LABELS[level], s.botDifficulty === level, () => ({ ...s, botDifficulty: level })),
    ),
  };
}

function option<S>(text: string, selected: boolean, apply: () => S): FormOption<S> {
  return { text, selected, apply };
}
