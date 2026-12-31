import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getPortraitStyle, PORTRAIT_CROPS } from './partyCards';

function pngSize(filePath: string): { width: number; height: number } {
  const buf = readFileSync(filePath);
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

function resolveWalkSheet(kit: string): string | undefined {
  const root = process.cwd();
  const candidates = [
    resolve(root, `assets/characters/${kit}/source/blender/out/${kit}-preview-walk-4dir.png`),
    resolve(root, `assets/characters/${kit}/modular/${kit}-body-walk-4dir.png`),
    resolve(root, `assets/characters/${kit}/${kit}-body-walk-4dir.png`),
  ];
  return candidates.find((p) => existsSync(p));
}

describe('Class head portrait crops', () => {
  it('matches each kit walk sheet frameHeight and stays within frame bounds', () => {
    for (const [kit, crop] of Object.entries(PORTRAIT_CROPS)) {
      const sheet = resolveWalkSheet(kit);
      expect(sheet, `Missing walk sheet for ${kit}`).toBeDefined();
      const { width, height } = pngSize(sheet!);
      const expectedFrameHeight = height / 4;
      const configuredFrameHeight = crop.frameHeight ?? 48;
      expect(configuredFrameHeight, `${kit} frameHeight mismatch`).toBe(expectedFrameHeight);
      expect(crop.x, `${kit} crop.x`).toBeGreaterThanOrEqual(0);
      expect(crop.y, `${kit} crop.y`).toBeGreaterThanOrEqual(0);
      expect(crop.x + 24, `${kit} crop.x out of bounds`).toBeLessThanOrEqual(width);
      expect(crop.y + 24, `${kit} crop.y out of bounds`).toBeLessThanOrEqual(expectedFrameHeight);
    }
  });

  it('resolves valid portrait styles for all configured classes and recruits', () => {
    for (const id of ['warden', 'vanguard', 'pyromancer', 'cleric', ...Object.keys(PORTRAIT_CROPS)]) {
      const style = getPortraitStyle(id);
      expect(style, `Missing portrait style for ${id}`).not.toBeNull();
      expect(style!.backgroundImage).toMatch(/^url\(".+"\)$/);
    }
  });
});
