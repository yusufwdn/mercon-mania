import { describe, expect, it } from "vitest";
import { BACKLOG_WINDOW_TICKS, InputQueue, MAX_QUEUED_INPUTS } from "./InputQueue";

describe("InputQueue", () => {
  it("hands out one input per tick in order and reports the last one used", () => {
    const queue = new InputQueue();
    queue.push(1, "right", false);
    queue.push(2, "down", true);
    expect(queue.ack).toBe(0);
    expect(queue.next()).toEqual({ move: "right", placeBomb: false });
    expect(queue.ack).toBe(1);
    expect(queue.next()).toEqual({ move: "down", placeBomb: true });
    expect(queue.ack).toBe(2);
  });

  it("repeats the last direction without a bomb when no input has arrived", () => {
    const queue = new InputQueue();
    queue.push(1, "left", true);
    queue.next();
    expect(queue.next()).toEqual({ move: "left", placeBomb: false });
    expect(queue.ack).toBe(1);
  });

  it("ignores duplicate or older sequence numbers", () => {
    const queue = new InputQueue();
    queue.push(5, "up", false);
    queue.push(5, "down", false);
    queue.push(3, "down", false);
    expect(queue.next()).toEqual({ move: "up", placeBomb: false });
    expect(queue.next()).toEqual({ move: "up", placeBomb: false });
  });

  it("drops the oldest inputs past the limit but keeps their bomb press", () => {
    const queue = new InputQueue();
    queue.push(1, "right", true);
    for (let seq = 2; seq <= MAX_QUEUED_INPUTS + 1; seq++) {
      queue.push(seq, "right", false);
    }
    // #1 dibuang (antrean penuh), tekanannya pindah ke #2.
    expect(queue.ack).toBe(1);
    expect(queue.next()).toEqual({ move: "right", placeBomb: true });
    expect(queue.ack).toBe(2);
  });

  it("trims a backlog that never drains down to one spare input", () => {
    const queue = new InputQueue();
    let seq = 0;
    // Gerombolan awal 4 input, lalu satu input per tick: antrean bertahan di 3 setelah next().
    for (let i = 0; i < 4; i++) {
      queue.push(++seq, "up", false);
    }
    for (let tick = 0; tick < BACKLOG_WINDOW_TICKS; tick++) {
      queue.next();
      queue.push(++seq, "up", false);
    }
    // Di akhir jendela 2 input tertua dibuang, jadi setelah push terakhir tinggal 2.
    expect(seq - queue.ack).toBe(2);
  });

  it("leaves a steady single spare input alone", () => {
    const queue = new InputQueue();
    let seq = 0;
    queue.push(++seq, "up", false);
    queue.push(++seq, "up", false);
    for (let tick = 0; tick < BACKLOG_WINDOW_TICKS * 2; tick++) {
      queue.next();
      queue.push(++seq, "up", false);
    }
    expect(seq - queue.ack).toBe(2);
  });
});
