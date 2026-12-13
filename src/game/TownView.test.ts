import { readFileSync } from 'node:fs';
import type Phaser from 'phaser';
import { expect, it, vi } from 'vitest';
import storageKit from '../../assets/buildings/storage-house/storage-house-animation.json';
import resourceKit from '../../assets/gathering/resource-animation.json';
import { TownView } from './TownView';

vi.mock('phaser', () => ({ default: {} }));
vi.mock('./audio', () => ({ sound: {} }));

const oakKit = resourceKit['oak-tree'];

it.each([
  ['town-storage', `../../assets/buildings/storage-house/${storageKit.idle.file}`, storageKit.idle.framesPerRow, 1],
  ['town-oak', `../../assets/gathering/${oakKit.idleSheet}`, oakKit.framesPerState, oakKit.rowOrder.length],
] as const)('loads %s as complete animation frames', (key, path, columns, rows) => {
  const spritesheet = vi.fn<(key: string, url: string, config: { frameWidth: number; frameHeight: number }) => void>();
  const loader = { spritesheet, image: vi.fn() };
  TownView.preload(loader as unknown as Phaser.Loader.LoaderPlugin);

  const png = readFileSync(new URL(path, import.meta.url));
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  expect(spritesheet).toHaveBeenCalledWith(key, expect.any(String), {
    frameWidth: width / columns,
    frameHeight: height / rows,
  });
});
