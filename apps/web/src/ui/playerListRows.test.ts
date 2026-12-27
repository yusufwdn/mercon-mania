import { createMatch, GANG_KAMPUNG_CONFIG, type GameMode, type GameState, type PlayerState } from "@mercon-mania/game";
import { describe, expect, it } from "vitest";
import { buildPlayerListRows, type PlayerListContext } from "./playerListRows";

function stateWith(mode: GameMode, changes: Partial<PlayerState>[]): GameState {
  const state = createMatch(
    {
      map: GANG_KAMPUNG_CONFIG,
      playerCount: changes.length,
      roundSeconds: 180,
      rules: { pocong: true, spectatorThrows: false, arenaHazards: false },
      powerUpDropChance: 0,
      mode,
    },
    7,
  );
  return { ...state, players: state.players.map((player, index) => ({ ...player, ...changes[index] })) };
}

const context: PlayerListContext = {
  nameOf: (id) => `P${id + 1}`,
  localIds: [0],
  wins: [1, 0, 2],
};

describe("buildPlayerListRows", () => {
  it("keeps survival rows in id order with each player's status", () => {
    const state = stateWith("survival", [{}, { status: "burned", riseTicks: 60 }, { status: "pocong" }]);
    const rows = buildPlayerListRows(state, context);
    expect(rows.map((row) => row.name)).toEqual(["P1", "P2", "P3"]);
    expect(rows.map((row) => row.detail)).toEqual(["", "gosong", "pocong"]);
    expect(rows.map((row) => row.envelopes)).toEqual([null, null, null]);
    expect(rows.map((row) => row.wins)).toEqual([1, 0, 2]);
    expect(rows.map((row) => row.isLocal)).toEqual([true, false, false]);
  });

  it("ranks THR rows by envelopes and keeps id order on ties", () => {
    const state = stateWith("thr", [{ envelopes: 3 }, { envelopes: 7 }, { envelopes: 3 }]);
    const rows = buildPlayerListRows(state, context);
    expect(rows.map((row) => row.playerId)).toEqual([1, 0, 2]);
    expect(rows.map((row) => row.envelopes)).toEqual([7, 3, 3]);
  });

  it("adds a note such as a dropped connection next to the status", () => {
    const state = stateWith("survival", [{ status: "burned" }, {}]);
    const rows = buildPlayerListRows(state, { ...context, noteOf: () => "terputus" });
    expect(rows.map((row) => row.detail)).toEqual(["gosong, terputus", "terputus"]);
  });

  it("shows the respawn countdown for a burned THR player", () => {
    const state = stateWith("thr", [{ status: "burned", riseTicks: 100 }, {}]);
    const rows = buildPlayerListRows(state, { ...context, wins: [] });
    expect(rows[0]?.detail).toBe("muncul 2");
    expect(rows[1]?.wins).toBe(0);
  });
});
