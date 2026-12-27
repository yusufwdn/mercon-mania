import { describe, expect, it } from "vitest";
import { MessageDecoder } from "./MessageDecoder";

/**
 * Tiga frame asli dari MessageEncoder di server, berisi pong 1, pong 2, lalu error
 * roomFull. Dibuat dengan menjalankan MessageEncoder dan mencetak setiap byte yang keluar
 * sebagai base64. Setiap frame berakhir dengan penanda flush 00 00 FF FF.
 */
const FRAMES = ["qlYqqSxIVbJSKsjPS1fSUSpOzStxLFGyMqzlAgAAAP//", "qsYhZVTLBQAAAP//", "gkulFhXlFynpQGkrpaL8/Fy30pwcpVouAAAAAP//"];
const LINES = ['{"type":"pong","sentAt":1}', '{"type":"pong","sentAt":2}', '{"type":"error","error":"roomFull"}'];

function bytesOf(base64: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

/** Decoder yang mencatat setiap baris, beserta cara menunggu sampai jumlah baris tertentu. */
function recordingDecoder(): { decoder: MessageDecoder; lines: string[]; errors: unknown[]; waitFor(count: number): Promise<void> } {
  const lines: string[] = [];
  const errors: unknown[] = [];
  const decoder = new MessageDecoder(
    (line) => lines.push(line),
    (error) => errors.push(error),
  );
  async function waitFor(count: number): Promise<void> {
    for (let attempt = 0; attempt < 100 && lines.length < count; attempt += 1) {
      await new Promise((done) => setTimeout(done, 5));
    }
  }
  return { decoder, lines, errors, waitFor };
}

describe("MessageDecoder", () => {
  it("delivers each message as soon as its frame arrives", async () => {
    const { decoder, lines, waitFor } = recordingDecoder();
    for (const [index, frame] of FRAMES.entries()) {
      decoder.push(bytesOf(frame).buffer);
      await waitFor(index + 1);
      expect(lines).toEqual(LINES.slice(0, index + 1));
    }
    decoder.close();
  });

  it("joins a message that is split across two frames", async () => {
    const { decoder, lines, waitFor } = recordingDecoder();
    const whole = bytesOf(FRAMES[0] ?? "");
    decoder.push(whole.slice(0, 7).buffer);
    decoder.push(whole.slice(7).buffer);
    await waitFor(1);
    expect(lines).toEqual([LINES[0]]);
    decoder.close();
  });

  it("finish() waits until every pushed frame is delivered", async () => {
    const { decoder, lines, errors } = recordingDecoder();
    for (const frame of FRAMES) {
      decoder.push(bytesOf(frame).buffer);
    }
    await decoder.finish();
    expect(lines).toEqual(LINES);
    expect(errors).toEqual([]);
  });

  it("reports garbage once and stays quiet after close", async () => {
    const { decoder, errors } = recordingDecoder();
    decoder.push(new Uint8Array([0xff, 0xff, 0xff, 0xff, 0x00]).buffer);
    await new Promise((done) => setTimeout(done, 50));
    expect(errors).toHaveLength(1);
    decoder.push(bytesOf(FRAMES[0] ?? "").buffer);
    decoder.close();
    await new Promise((done) => setTimeout(done, 20));
    expect(errors).toHaveLength(1);
  });
});
