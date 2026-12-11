import Phaser from 'phaser';
import { setOverworldMagFilter } from './overworldTextures';

/** One flat piece of ground art, drawn in list order. Coordinates are world pixels. */
export type GroundPiece =
  | { kind: 'frame'; key: string; frame?: string | number; x: number; y: number; width: number; height: number }
  | { kind: 'ellipse'; x: number; y: number; width: number; height: number; color: number; alpha: number };

/** Power of two, so WebGL 1 can mipmap each chunk for zoomed-out sampling. */
const CHUNK = 512;

/**
 * Bake static ground (tiles, ponds, prop shadows) into a grid of render textures. A 64 × 64 map
 * otherwise draws about 5,000 separate game objects every frame; baked, it is a few dozen quads,
 * and chunks outside the camera are culled. Pieces keep their draw order, and a piece that
 * crosses a chunk edge is drawn into each chunk it touches, so the seams are pixel-exact.
 */
export function bakeGround(
  scene: Phaser.Scene, pieces: readonly GroundPiece[], depth: number, magnified: boolean,
): Phaser.GameObjects.RenderTexture[] {
  if (!pieces.length) return [];
  const left = (p: GroundPiece) => (p.kind === 'frame' ? p.x : p.x - p.width / 2);
  const top = (p: GroundPiece) => (p.kind === 'frame' ? p.y : p.y - p.height / 2);
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const p of pieces) {
    minX = Math.min(minX, left(p)); minY = Math.min(minY, top(p));
    maxX = Math.max(maxX, left(p) + p.width); maxY = Math.max(maxY, top(p) + p.height);
  }
  minX = Math.floor(minX); minY = Math.floor(minY);
  const cols = Math.ceil((maxX - minX) / CHUNK);
  const rows = Math.ceil((maxY - minY) / CHUNK);
  const buckets: GroundPiece[][] = Array.from({ length: cols * rows }, () => []);
  for (const p of pieces) {
    const c0 = Math.floor((left(p) - minX) / CHUNK);
    const c1 = Math.min(cols - 1, Math.floor((left(p) + p.width - 1 - minX) / CHUNK));
    const r0 = Math.floor((top(p) - minY) / CHUNK);
    const r1 = Math.min(rows - 1, Math.floor((top(p) + p.height - 1 - minY) / CHUNK));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) buckets[r * cols + c].push(p);
  }

  // Never added to the display list: only drawn into the chunks.
  const ellipse = new Phaser.GameObjects.Ellipse(scene, 0, 0);
  const out: Phaser.GameObjects.RenderTexture[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const list = buckets[r * cols + c];
      if (!list.length) continue;
      const ox = minX + c * CHUNK;
      const oy = minY + r * CHUNK;
      const rt = scene.add.renderTexture(ox, oy, CHUNK, CHUNK).setOrigin(0, 0).setDepth(depth);
      rt.beginDraw();
      for (const p of list) {
        if (p.kind === 'frame') {
          rt.batchDrawFrame(p.key, p.frame, p.x - ox, p.y - oy);
        } else {
          ellipse.setSize(p.width, p.height).setFillStyle(p.color, p.alpha);
          rt.batchDraw(ellipse, p.x - ox, p.y - oy);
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
