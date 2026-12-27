import { constants, inflateRawSync } from "node:zlib";
import { createMatch, GANG_KAMPUNG_CONFIG } from "@mercon-mania/game";
import { splitWireLines, toSnapshot } from "@mercon-mania/protocol";
import { describe, expect, it } from "vitest";
import { MessageEncoder } from "./MessageEncoder";

/** Encoder beserta semua byte yang sudah dikeluarkannya, dalam urutan keluar. */
function encoderWithOutput(): { encoder: MessageEncoder; output: Buffer[] } {
  const output: Buffer[] = [];
  return { encoder: new MessageEncoder((bytes) => output.push(bytes)), output };
}

/** Menunggu zlib selesai memproses write sebelumnya (kompresinya berjalan di thread lain). */
async function settle(): Promise<void> {
  await new Promise((done) => setTimeout(done, 20));
}

/** Membuka semua byte sejauh ini sebagai satu aliran, seperti decoder di klien. */
function decodeAll(output: Buffer[]): string[] {
  const text = inflateRawSync(Buffer.concat(output), { finishFlush: constants.Z_SYNC_FLUSH }).toString();
  return splitWireLines("", text).lines;
}

describe("MessageEncoder", () => {
  it("makes every message readable right away, without waiting for the next one", async () => {
    const { encoder, output } = encoderWithOutput();
    encoder.write('{"type":"pong","sentAt":1}');
    await settle();
    expect(decodeAll(output)).toEqual(['{"type":"pong","sentAt":1}']);
    encoder.write('{"type":"pong","sentAt":2}');
    await settle();
    expect(decodeAll(output)).toEqual(['{"type":"pong","sentAt":1}', '{"type":"pong","sentAt":2}']);
    encoder.close();
  });

  it("shrinks a repeated snapshot far below its first copy", async () => {
    const state = createMatch(
      { map: GANG_KAMPUNG_CONFIG, playerCount: 8, roundSeconds: 180, rules: { pocong: true, spectatorThrows: true, arenaHazards: true }, powerUpDropChance: 0.3, mode: "survival" },
      7,
    );
    const json = JSON.stringify({ type: "snapshot", snapshot: toSnapshot(state), events: [], ack: 1 });
    const { encoder, output } = encoderWithOutput();
    encoder.write(json);
    await settle();
    const firstBytes = output.reduce((sum, bytes) => sum + bytes.length, 0);
    encoder.write(json.replace('"ack":1', '"ack":2'));
    await settle();
    const secondBytes = output.reduce((sum, bytes) => sum + bytes.length, 0) - firstBytes;
    expect(firstBytes).toBeLessThan(json.length / 2);
    expect(secondBytes).toBeLessThan(100);
    expect(decodeAll(output)).toHaveLength(2);
    encoder.close();
  });

  it("ignores writes after close", async () => {
    const { encoder, output } = encoderWithOutput();
    encoder.close();
    encoder.write('{"type":"pong","sentAt":1}');
    await settle();
    expect(output).toEqual([]);
  });
});
