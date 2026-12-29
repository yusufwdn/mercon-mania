import { createMatch, GANG_KAMPUNG_CONFIG, TILE_UNITS, type GameEvent, type GameState } from "@mercon-mania/game";
import { describe, expect, it } from "vitest";
import {
  columnToPan,
  eventsToCues,
  HORN_REPEAT_SECONDS,
  motorcadeCrossingSeconds,
  PAN_WIDTH,
} from "./soundCues";

const state = createMatch({ map: GANG_KAMPUNG_CONFIG, playerCount: 2 }, 1);
const width = state.map.width;

describe("columnToPan", () => {
  it("puts the map center in the middle and the edges at PAN_WIDTH", () => {
    expect(columnToPan(width / 2, width)).toBeCloseTo(0);
    expect(columnToPan(0, width)).toBeCloseTo(-PAN_WIDTH);
    expect(columnToPan(width, width)).toBeCloseTo(PAN_WIDTH);
  });
});

describe("eventsToCues", () => {
  it("returns nothing for a frame without events", () => {
    expect(eventsToCues([], state)).toEqual([]);
  });

  it("merges a chain of explosions into one louder cue at their average column", () => {
    const events: GameEvent[] = [2, 3, 4, 5].map((tileX, index) => ({
      type: "bombExploded",
      bombId: index,
      tileX,
      tileY: 1,
    }));

    const cues = eventsToCues(events, state);

    expect(cues).toHaveLength(1);
    expect(cues[0]?.sound).toBe("explosion");
    expect(cues[0]?.intensity).toBe(4);
    // Rata-rata tengah petak 2,5 / 3,5 / 4,5 / 5,5 adalah kolom 4.
    expect(cues[0]?.pan).toBeCloseTo(columnToPan(4, width));
  });

  it("keeps different sounds apart, in order of first appearance, and skips silent events", () => {
    const events: GameEvent[] = [
      { type: "bombExploded", bombId: 0, tileX: 3, tileY: 3 },
      { type: "crateDestroyed", tileX: 4, tileY: 3 },
      { type: "powerUpSpawned", tileX: 4, tileY: 3, kind: "range" },
      { type: "crateDestroyed", tileX: 3, tileY: 4 },
    ];

    const cues = eventsToCues(events, state);

    expect(cues.map((cue) => [cue.sound, cue.intensity])).toEqual([
      ["explosion", 1],
      ["crateBreak", 2],
    ]);
  });

  it("places a burned player by their position, not by a tile in the event", () => {
    const player = state.players[0];
    if (player === undefined) {
      throw new Error("Test match has no player 0");
    }

    const cues = eventsToCues([{ type: "playerBurned", playerId: 0 }], state);

    expect(cues[0]?.sound).toBe("playerBurned");
    expect(cues[0]?.pan).toBeCloseTo(columnToPan(player.x / TILE_UNITS, width));
  });

  it("gives the cabe rawit, pocong, kick, and spectator throw their own sounds", () => {
    const events: GameEvent[] = [
      { type: "bombPlaced", bombId: 1, kind: "mercon", tileX: 2, tileY: 1 },
      { type: "bombPlaced", bombId: 2, kind: "cabeRawit", tileX: 6, tileY: 1 },
      { type: "pocongRose", playerId: 1 },
      { type: "bombKicked", bombId: 1, playerId: 0, direction: "right" },
      { type: "throwIncoming", throwId: 0, tileX: 4, tileY: 3 },
    ];

    const cues = eventsToCues(events, state);

    expect(cues.map((cue) => cue.sound)).toEqual([
      "bombPlaced",
      "cabePlaced",
      "pocongRose",
      "bombKicked",
      "throwIncoming",
    ]);
  });

  it("plays the round end in the middle", () => {
    const cues = eventsToCues(
      [{ type: "roundEnded", result: { reason: "lastStanding", winnerId: 1 } }],
      state,
    );

    expect(cues).toEqual([{ sound: "roundEnded", pan: 0, intensity: 1 }]);
  });

  it("plays the THR sounds, but not a separate one for an envelope leaving a crate", () => {
    const events: GameEvent[] = [
      { type: "envelopeSpawned", tileX: 2, tileY: 1, amount: 1 },
      { type: "envelopeCollected", playerId: 0, tileX: 2, tileY: 1, amount: 1 },
      { type: "envelopesSpilled", playerId: 1, amount: 3, tileX: 5, tileY: 1 },
      { type: "playerRespawned", playerId: 1 },
    ];
    expect(eventsToCues(events, state).map((cue) => cue.sound)).toEqual([
      "envelopeCollected",
      "envelopesSpilled",
      "playerRespawned",
    ]);
  });
});

describe("motorcade sounds", () => {
  /** State dengan rombongan motor yang sedang lewat ke arah `direction`. */
  function withMotorcade(direction: 1 | -1): GameState {
    return {
      ...state,
      hazard: { kind: "motorcade", seed: 1, nextTick: 0, count: 1, current: { startTick: 0, row: 3, direction } },
    };
  }

  it("honks twice during the warning, the second honk one second later", () => {
    const cues = eventsToCues([{ type: "hazardWarning", kind: "motorcade", row: 3 }], withMotorcade(1));

    expect(cues).toEqual([{ sound: "motorHorn", pan: 0, intensity: 1, repeatAfterSeconds: HORN_REPEAT_SECONDS }]);
  });

  it("moves the passing bikes from the side they enter to the other side while they cross", () => {
    const fromLeft = eventsToCues([{ type: "hazardStarted", kind: "motorcade" }], withMotorcade(1));
    const fromRight = eventsToCues([{ type: "hazardStarted", kind: "motorcade" }], withMotorcade(-1));

    expect(fromLeft[0]).toMatchObject({ sound: "motorcadePass", pan: -PAN_WIDTH });
    expect(fromLeft[0]?.sweep).toEqual({ to: PAN_WIDTH, seconds: motorcadeCrossingSeconds(width) });
    expect(fromRight[0]?.pan).toBe(PAN_WIDTH);
    expect(fromRight[0]?.sweep?.to).toBe(-PAN_WIDTH);
  });

  it("takes 1.9 seconds to cross the 21-tile map, matching the bikes on screen", () => {
    expect(width).toBe(21);
    expect(motorcadeCrossingSeconds(width)).toBeCloseTo(1.9);
  });

  it("keeps the other hazards in the middle without moving or repeating", () => {
    const cues = eventsToCues(
      [
        { type: "hazardWarning", kind: "blackout", row: 0 },
        { type: "hazardStarted", kind: "blackout" },
      ],
      state,
    );

    expect(cues).toEqual([
      { sound: "lightsFlicker", pan: 0, intensity: 1 },
      { sound: "powerDown", pan: 0, intensity: 1 },
    ]);
  });
});
