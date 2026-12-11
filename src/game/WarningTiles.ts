import Phaser from 'phaser';
import { project } from '../sim/iso';
import type { Encounter } from '../sim/encounter';

export type WarningTileTone = 'danger' | 'solar' | 'poison' | 'frost' | 'arcane' | 'void' | 'ally';

const TONE_PALETTES: Record<WarningTileTone, { fill: number; border: number }> = {
  danger: { fill: 0xff3b30, border: 0xff6b5e },
  solar:  { fill: 0xff6a1a, border: 0xffb347 },
  poison: { fill: 0x63c728, border: 0xa6f059 },
  frost:  { fill: 0x38b6ff, border: 0x8ce4ff },
  arcane: { fill: 0xff9f2e, border: 0xffe07d },
  void:   { fill: 0x7134ad, border: 0xc483fa },
  ally:   { fill: 0x4da6ff, border: 0x99d1ff },
};

export interface AddWarningTilesOptions {
  key?: string;
  cells: readonly { gx: number; gy: number }[];
  startMs: number;
  durationMs: number;
  tone?: WarningTileTone;
  depth?: number;
  source?: string;
  cancelOnDeath?: boolean;
  /** Optional stormId: if set, cancels if the source stops casting before release. */
  castingStormId?: number;
}

interface WarningTileGroup {
  key?: string;
  graphics: Phaser.GameObjects.Graphics;
  cells: readonly { gx: number; gy: number }[];
  startMs: number;
  durationMs: number;
  palette: { fill: number; border: number };
  source?: string;
  cancelOnDeath?: boolean;
  castingStormId?: number;
  released?: boolean;
}

const TILE_PAD = 0.06;

function tileDiamond(enc: Encounter, gx: number, gy: number, insetScale: number): Phaser.Types.Math.Vector2Like[] {
  const cx = gx + 0.5;
  const cy = gy + 0.5;
  const r = (0.5 - TILE_PAD) * insetScale;
  const proj = enc.room.projection;
  return [
    project(proj, { gx: cx - r, gy: cy - r }),
    project(proj, { gx: cx + r, gy: cy - r }),
    project(proj, { gx: cx + r, gy: cy + r }),
    project(proj, { gx: cx - r, gy: cy + r }),
  ];
}

/**
 * Renders isometric floor warning tiles that progressively fill ("load") from
 * 0% to 100% over a skill's cast/warning window, tied to simulation time.
 */
export class WarningTileOverlay {
  private groups: WarningTileGroup[] = [];

  constructor(private readonly scene: Phaser.Scene) {}

  add(enc: Encounter, opts: AddWarningTilesOptions): void {
    if (opts.cells.length === 0) return;
    if (opts.key && this.groups.some((g) => g.key === opts.key)) return;
    const graphics = this.scene.add.graphics().setDepth(opts.depth ?? -4_000);
    const group: WarningTileGroup = {
      key: opts.key,
      graphics,
      cells: opts.cells,
      startMs: opts.startMs,
      durationMs: Math.max(1, opts.durationMs),
      palette: TONE_PALETTES[opts.tone ?? 'danger'],
      source: opts.source,
      cancelOnDeath: opts.cancelOnDeath,
      castingStormId: opts.castingStormId,
    };
    this.groups.push(group);
    this.drawGroup(enc, group, enc.timeMs);
  }

  markReleased(key: string): void {
    const g = this.groups.find((entry) => entry.key === key);
    if (g) g.released = true;
  }

  update(enc: Encounter): void {
    const now = enc.timeMs;
    this.groups = this.groups.filter((g) => {
      if (now >= g.startMs + g.durationMs) {
        g.graphics.destroy();
        return false;
      }
      if (g.cancelOnDeath && g.source) {
        const alive = enc.actors.some((a) => a.id === g.source && a.state !== 'dead' && a.state !== 'gone');
        if (!alive) {
          g.graphics.destroy();
          return false;
        }
      }
      if (g.castingStormId !== undefined && !g.released) {
        const stillCasting = enc.actors.some(
          (a) => a.id === g.source && a.state === 'attack' && a.attack?.stormTarget?.id === g.castingStormId,
        );
        if (!stillCasting && now > g.startMs) {
          g.graphics.destroy();
          return false;
        }
      }
      this.drawGroup(enc, g, now);
      return true;
    });
  }

  clear(): void {
    for (const g of this.groups) g.graphics.destroy();
    this.groups = [];
  }

  private drawGroup(enc: Encounter, g: WarningTileGroup, now: number): void {
    const p = Math.max(0, Math.min(1, (now - g.startMs) / g.durationMs));
    const gfx = g.graphics;
    gfx.clear();

    const baseFillAlpha = 0.14;
    const borderAlpha = 0.55 + 0.35 * p;
    const loadFillAlpha = 0.24 + 0.36 * p;

    for (const cell of g.cells) {
      const outer = tileDiamond(enc, cell.gx, cell.gy, 1);
      gfx.fillStyle(g.palette.fill, baseFillAlpha);
      gfx.fillPoints(outer, true);
      gfx.lineStyle(1.5, g.palette.border, borderAlpha);
      gfx.strokePoints(outer, true, true);

      if (p > 0.02) {
        const inner = tileDiamond(enc, cell.gx, cell.gy, Math.max(0.08, p));
        gfx.fillStyle(g.palette.fill, loadFillAlpha);
        gfx.fillPoints(inner, true);
        if (p > 0.85) {
          gfx.lineStyle(1, 0xffffff, (p - 0.85) / 0.15 * 0.55);
          gfx.strokePoints(outer, true, true);
        }
      }
    }
  }
}
