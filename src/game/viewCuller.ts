import Phaser from 'phaser';

type Cullable = Phaser.GameObjects.GameObject & {
  getBounds(): Phaser.Geom.Rectangle;
};

/**
 * Skip static objects outside one camera's view. Uses the object's `cameraFilter` bit, which is
 * separate from `visible`, so game code can still show and hide the same objects freely.
 * Bounds are measured once when an object is added, so only register objects that never move.
 */
export class ViewCuller {
  private items: { obj: Cullable; l: number; t: number; r: number; b: number }[] = [];
  private lastView = '';

  constructor(private readonly camera: Phaser.Cameras.Scene2D.Camera, private readonly margin = 128) {}

  add(obj: Phaser.GameObjects.GameObject): void {
    const c = obj as Cullable;
    if (typeof c.getBounds !== 'function') return;
    const b = c.getBounds();
    this.items.push({ obj: c, l: b.left, t: b.top, r: b.right, b: b.bottom });
    this.lastView = '';
  }

  clear(): void {
    this.items = [];
    this.lastView = '';
  }

  /** Whether a world point, padded by `pad` world pixels, is inside the camera's current view. */
  inView(x: number, y: number, pad: number): boolean {
    const cam = this.camera;
    const hw = cam.width / cam.zoom / 2 + pad;
    const hh = cam.height / cam.zoom / 2 + pad;
    const cx = cam.scrollX + cam.width / 2;
    const cy = cam.scrollY + cam.height / 2;
    return Math.abs(x - cx) <= hw && Math.abs(y - cy) <= hh;
  }

  /** Skip or restore drawing one object for this camera (for things that move). */
  setCulled(obj: Phaser.GameObjects.GameObject, culled: boolean): void {
    const bit = this.camera.id;
    obj.cameraFilter = culled ? obj.cameraFilter | bit : obj.cameraFilter & ~bit;
  }

  /** Call before rendering. Does nothing unless the camera's view has changed. */
  update(): void {
    const cam = this.camera;
    // Same as Camera.worldView, computed here so a zoom or scroll made this frame applies now.
    const w = cam.width / cam.zoom;
    const h = cam.height / cam.zoom;
    const x = cam.scrollX + cam.width / 2 - w / 2;
    const y = cam.scrollY + cam.height / 2 - h / 2;
    const key = `${Math.round(x)},${Math.round(y)},${Math.round(w)},${Math.round(h)},${this.items.length}`;
    if (key === this.lastView) return;
    this.lastView = key;
    const m = this.margin / Math.min(1, cam.zoom);
    const l = x - m; const t = y - m; const r = x + w + m; const b = y + h + m;
    const bit = cam.id;
    for (const it of this.items) {
      const out = it.r < l || it.l > r || it.b < t || it.t > b;
      it.obj.cameraFilter = out ? it.obj.cameraFilter | bit : it.obj.cameraFilter & ~bit;
    }
  }
}
