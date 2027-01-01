import { describe, expect, it } from 'vitest';
import { createDuelMovementSender } from './duelMovement';

describe('duel movement messages', () => {
  it('coalesces high-frequency joystick events and sends the latest direction or stop', () => {
    const vectors: { x: number; y: number }[] = [];
    const movement = createDuelMovementSender((vector) => { vectors.push(vector); return true; });

    for (let ms = 0; ms < 1000; ms += 2) movement.set({ x: 1, y: ms / 1000 }, ms);
    expect(vectors).toHaveLength(32);
    expect(vectors.at(-1)).toEqual({ x: 1, y: 0.992 });
    movement.set({ x: 0, y: 0 }, 1000);
    movement.flush(1024);
    movement.flush(1200);
    expect(vectors).toHaveLength(33);
    expect(vectors.at(-1)).toEqual({ x: 0, y: 0 });
  });

  it('refreshes held movement and retries a stop when sending becomes available', () => {
    const vectors: { x: number; y: number }[] = [];
    let connected = true;
    const movement = createDuelMovementSender((vector) => {
      if (connected) vectors.push(vector);
      return connected;
    });

    movement.set({ x: 1, y: 0 }, 0);
    movement.flush(120);
    movement.flush(140);
    connected = false;
    movement.set({ x: 0, y: 0 }, 180);
    connected = true;
    movement.flush(200);
    expect(vectors).toEqual([{ x: 1, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 0 }]);
  });
});
