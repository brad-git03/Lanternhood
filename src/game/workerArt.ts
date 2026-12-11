// Worker sprite sheets for UI portraits and idle previews. Each idle sheet has four facings
// (rows SE, SW, NW, NE) of four frames; portraits show the very first frame (SE, frame 0).
import farmerIdle from '../../assets/characters/farmer/farmer-idle-4dir.png';
import fishermanIdle from '../../assets/characters/fisherman/fisherman-idle-4dir.png';
import minerIdle from '../../assets/characters/miner/modular/miner-body-idle-4dir.png';
import type { WorkerKind } from '../sim/workers';

export interface WorkerSheet { url: string; cols: number; rows: number; frameW: number; frameH: number; frameMs: number }

export const WORKER_SHEETS: Record<WorkerKind, WorkerSheet> = {
  farmer: { url: farmerIdle, cols: 4, rows: 4, frameW: 48, frameH: 48, frameMs: 220 },
  fisherman: { url: fishermanIdle, cols: 4, rows: 4, frameW: 80, frameH: 64, frameMs: 220 },
  miner: { url: minerIdle, cols: 4, rows: 4, frameW: 48, frameH: 48, frameMs: 220 },
};

/** A crisp first-frame portrait. `size` is the rendered height in CSS px. */
export function workerPortrait(kind: WorkerKind, size: number, className = ''): string {
  const s = WORKER_SHEETS[kind];
  const scale = size / s.frameH;
  const w = Math.round(s.frameW * scale);
  return `<span class="worker-portrait ${className}" aria-hidden="true" style="width:${w}px;height:${size}px;`
    + `background-image:url('${s.url}');background-size:${s.cols * w}px ${s.rows * size}px;"></span>`;
}

/** Animate the SE idle row of a worker into a canvas at an integer zoom. Returns a stop function. */
export function playWorkerIdle(canvas: HTMLCanvasElement, kind: WorkerKind): () => void {
  const s = WORKER_SHEETS[kind];
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  const img = new Image();
  let raf = 0;
  let stopped = false;
  img.onload = () => {
    if (stopped) return;
    const zoom = Math.max(1, Math.floor(Math.min(canvas.width / s.frameW, canvas.height / s.frameH)));
    const dw = s.frameW * zoom;
    const dh = s.frameH * zoom;
    const dx = Math.round((canvas.width - dw) / 2);
    const dy = Math.round(canvas.height - dh);
    const start = performance.now();
    const tick = (now: number) => {
      if (stopped || !canvas.isConnected) return;
      const frame = Math.floor((now - start) / s.frameMs) % s.cols;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, frame * s.frameW, 0, s.frameW, s.frameH, dx, dy, dw, dh);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  };
  img.src = s.url;
  return () => {
    stopped = true;
    cancelAnimationFrame(raf);
  };
}
