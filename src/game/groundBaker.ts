import Phaser from 'phaser';
import { setOverworldMagFilter } from './overworldTextures';

/** One flat piece of ground art, drawn in list order. Coordinates are world pixels. */
export type GroundPiece =
  | { kind: 'frame'; key: string; frame?: string | number; x: number; y: number; width: number; height: number }
  | { kind: 'ellipse'; x: number; y: number; width: number; height: number; color: number; alpha: number }
  | {
      kind: 'silhouette';
      key: string;
      frame?: string | number;
      x: number;
      y: number;
      originX: number;
      originY: number;
      scaleX: number;
      scaleY: number;
      flipX?: boolean;
      color: number;
      alpha: number;
    };

/** Skew matrix projecting upright sprites up-right onto the isometric ground plane (front-left sun). */
const SIL_B = 0.06;
const SIL_C = -0.62;
const SIL_D = 0.34;

export interface SilhouetteRequest {
  key: string;
  frame?: string | number;
  originX: number;
  originY: number;
  flipX?: boolean;
  color: number;
}

export interface SilhouetteMeta {
  texKey: string;
  outW: number;
  outH: number;
  outAnchorX: number;
  outAnchorY: number;
}

const silhouetteMetaCache = new WeakMap<Phaser.Textures.TextureManager, Map<string, SilhouetteMeta | null>>();

export function getSilhouetteMeta(
  scene: Phaser.Scene,
  p: SilhouetteRequest,
): SilhouetteMeta | null {
  let cache = silhouetteMetaCache.get(scene.textures);
  if (!cache) {
    cache = new Map();
    silhouetteMetaCache.set(scene.textures, cache);
  }
  const oxBucket = Math.round(p.originX * 100);
  const oyBucket = Math.round(p.originY * 100);
  const cacheKey = `__sil:${p.key}:${p.frame ?? 0}:${p.color.toString(16)}:${p.flipX ? 1 : 0}:${oxBucket}:${oyBucket}`;
  if (cache.has(cacheKey)) return cache.get(cacheKey)!;

  if (!scene.textures || typeof scene.textures.exists !== 'function' || typeof scene.textures.getFrame !== 'function' || !scene.textures.exists(p.key)) {
    cache.set(cacheKey, null);
    return null;
  }
  const frame = scene.textures.getFrame(p.key, p.frame);
  if (!frame || frame.width <= 0 || frame.height <= 0) {
    cache.set(cacheKey, null);
    return null;
  }
  const srcImg = frame.source.image as CanvasImageSource | undefined;
  if (!srcImg || typeof document === 'undefined') {
    cache.set(cacheKey, null);
    return null;
  }

  const sw = frame.cutWidth || frame.width;
  const sh = frame.cutHeight || frame.height;
  const sx = frame.cutX || 0;
  const sy = frame.cutY || 0;
  const ax = p.originX * sw;
  const ay = p.originY * sh;

  // 1. Solid tinted silhouette of the source frame
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = sw;
  srcCanvas.height = sh;
  const sctx = srcCanvas.getContext('2d');
  if (!sctx) {
    cache.set(cacheKey, null);
    return null;
  }
  sctx.imageSmoothingEnabled = false;
  if (p.flipX) {
    sctx.translate(sw, 0);
    sctx.scale(-1, 1);
  }
  sctx.drawImage(srcImg, sx, sy, sw, sh, 0, 0, sw, sh);
  sctx.setTransform(1, 0, 0, 1, 0, 0);
  sctx.globalCompositeOperation = 'source-in';
  const r = (p.color >> 16) & 0xff;
  const g = (p.color >> 8) & 0xff;
  const b = p.color & 0xff;
  sctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
  sctx.fillRect(0, 0, sw, sh);

  // 2. Compute exact transformed bounds around ground anchor (ax, ay)
  const corners: [number, number][] = [[0, 0], [sw, 0], [0, sh], [sw, sh]];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [cx, cy] of corners) {
    const dx = cx - ax;
    const dy = cy - ay;
    const tx = dx + SIL_C * dy;
    const ty = SIL_B * dx + SIL_D * dy;
    if (tx < minX) minX = tx;
    if (ty < minY) minY = ty;
    if (tx > maxX) maxX = tx;
    if (ty > maxY) maxY = ty;
  }
  minX = Math.floor(minX) - 1;
  minY = Math.floor(minY) - 1;
  maxX = Math.ceil(maxX) + 1;
  maxY = Math.ceil(maxY) + 1;
  const outW = Math.max(1, maxX - minX);
  const outH = Math.max(1, maxY - minY);
  const outAnchorX = -minX;
  const outAnchorY = -minY;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const octx = outCanvas.getContext('2d');
  if (!octx) {
    cache.set(cacheKey, null);
    return null;
  }
  octx.imageSmoothingEnabled = false;
  octx.translate(outAnchorX, outAnchorY);
  octx.transform(1, SIL_B, SIL_C, SIL_D, 0, 0);
  octx.drawImage(srcCanvas, -ax, -ay);

  if (!scene.textures.exists(cacheKey)) {
    scene.textures.addCanvas(cacheKey, outCanvas);
  }
  const meta: SilhouetteMeta = { texKey: cacheKey, outW, outH, outAnchorX, outAnchorY };
  cache.set(cacheKey, meta);
  return meta;
}

/** Power of two, so WebGL 1 can mipmap each chunk for zoomed-out sampling. */
const CHUNK = 512;

interface ResolvedPiece {
  piece: GroundPiece;
  left: number;
  top: number;
  width: number;
  height: number;
  meta?: SilhouetteMeta;
}

/**
 * Bake static ground (tiles, ponds, prop shadows, skewed silhouettes) into a grid of render
 * textures. A 64 × 64 map otherwise draws about 5,000 separate game objects every frame; baked,
 * it is a few dozen quads, and chunks outside the camera are culled. Pieces keep their draw
 * order, and a piece that crosses a chunk edge is drawn into each chunk it touches, so the
 * seams are pixel-exact.
 */
export function bakeGround(
  scene: Phaser.Scene, pieces: readonly GroundPiece[], depth: number, magnified: boolean,
): Phaser.GameObjects.RenderTexture[] {
  if (!pieces.length) return [];
  const resolved: ResolvedPiece[] = [];
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;

  for (const p of pieces) {
    let left: number;
    let top: number;
    let width: number;
    let height: number;
    let meta: SilhouetteMeta | undefined;
    if (p.kind === 'frame') {
      left = p.x; top = p.y; width = p.width; height = p.height;
    } else if (p.kind === 'ellipse') {
      left = p.x - p.width / 2; top = p.y - p.height / 2; width = p.width; height = p.height;
    } else {
      const m = getSilhouetteMeta(scene, p);
      if (!m) continue;
      meta = m;
      const sx = Math.abs(p.scaleX);
      const sy = Math.abs(p.scaleY);
      width = m.outW * sx;
      height = m.outH * sy;
      left = p.x - m.outAnchorX * sx;
      top = p.y - m.outAnchorY * sy;
    }
    resolved.push({ piece: p, left, top, width, height, meta });
    if (left < minX) minX = left;
    if (top < minY) minY = top;
    if (left + width > maxX) maxX = left + width;
    if (top + height > maxY) maxY = top + height;
  }

  if (!resolved.length) return [];
  minX = Math.floor(minX); minY = Math.floor(minY);
  const cols = Math.ceil((maxX - minX) / CHUNK);
  const rows = Math.ceil((maxY - minY) / CHUNK);
  const buckets: ResolvedPiece[][] = Array.from({ length: cols * rows }, () => []);
  for (const r of resolved) {
    const c0 = Math.max(0, Math.floor((r.left - minX) / CHUNK));
    const c1 = Math.min(cols - 1, Math.floor((r.left + r.width - 1 - minX) / CHUNK));
    const r0 = Math.max(0, Math.floor((r.top - minY) / CHUNK));
    const r1 = Math.min(rows - 1, Math.floor((r.top + r.height - 1 - minY) / CHUNK));
    for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) buckets[row * cols + col].push(r);
  }

  // Never added to the display list: only drawn into the chunks.
  const ellipse = new Phaser.GameObjects.Ellipse(scene, 0, 0);
  let stamp: Phaser.GameObjects.Image | undefined;
  const out: Phaser.GameObjects.RenderTexture[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const list = buckets[r * cols + c];
      if (!list.length) continue;
      const ox = minX + c * CHUNK;
      const oy = minY + r * CHUNK;
      const rt = scene.add.renderTexture(ox, oy, CHUNK, CHUNK).setOrigin(0, 0).setDepth(depth);
      rt.beginDraw();
      for (const item of list) {
        const p = item.piece;
        if (p.kind === 'frame') {
          rt.batchDrawFrame(p.key, p.frame, p.x - ox, p.y - oy);
        } else if (p.kind === 'ellipse') {
          ellipse.setSize(p.width, p.height).setFillStyle(p.color, p.alpha);
          rt.batchDraw(ellipse, p.x - ox, p.y - oy);
        } else if (item.meta) {
          stamp ??= new Phaser.GameObjects.Image(scene, 0, 0, item.meta.texKey);
          stamp
            .setTexture(item.meta.texKey)
            .setOrigin(item.meta.outAnchorX / item.meta.outW, item.meta.outAnchorY / item.meta.outH)
            .setScale(Math.abs(p.scaleX), Math.abs(p.scaleY))
            .setAlpha(p.alpha);
          rt.batchDraw(stamp, p.x - ox, p.y - oy);
        }
      }
      rt.endDraw();
      const tex = rt.texture as Phaser.Textures.DynamicTexture;
      mipmap(scene, tex);
      setOverworldMagFilter(scene.textures, tex.key, magnified);
      out.push(rt);
    }
  }
  ellipse.destroy();
  stamp?.destroy();
  return out;
}

/** Build mipmaps once, so zoomed-out chunks blend smoothly like the packed tile textures. */
function mipmap(scene: Phaser.Scene, tex: Phaser.Textures.DynamicTexture): void {
  const renderer = scene.game.renderer;
  if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return;
  const wrapper = tex.getWebGLTexture();
  if (!wrapper?.webGLTexture) return;
  const gl = renderer.gl;
  gl.activeTexture(gl.TEXTURE0);
  const current = gl.getParameter(gl.TEXTURE_BINDING_2D);
  gl.bindTexture(gl.TEXTURE_2D, wrapper.webGLTexture);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  wrapper.minFilter = gl.LINEAR_MIPMAP_LINEAR;
  gl.bindTexture(gl.TEXTURE_2D, current);
}
