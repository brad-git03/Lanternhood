import type { ScreenPoint } from '../sim/iso';

export const DUEL_MOVE_INTERVAL_MS = 32;
const MOVE_KEEPALIVE_MS = 140;
const STOP = { x: 0, y: 0 };

export function createDuelMovementSender(send: (vector: ScreenPoint) => boolean) {
  let desired = STOP;
  let sent = STOP;
  let lastSentAt = -Infinity;

  function flush(now: number) {
    const elapsed = now - lastSentAt;
    const unchanged = desired.x === sent.x && desired.y === sent.y;
    if (elapsed < DUEL_MOVE_INTERVAL_MS
        || (unchanged && ((!desired.x && !desired.y) || elapsed < MOVE_KEEPALIVE_MS))) return;
    if (send(desired)) {
      sent = desired;
      lastSentAt = now;
    }
  }

  return {
    set(vector: ScreenPoint, now: number) {
      desired = vector;
      flush(now);
    },
    flush,
    reset() {
      desired = STOP;
      sent = STOP;
      lastSentAt = -Infinity;
    },
  };
}
