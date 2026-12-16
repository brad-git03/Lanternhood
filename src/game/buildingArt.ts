import type Phaser from 'phaser';

interface BuildingKit {
  /** Source pixels per map pixel; kits without it are drawn 1:1. */
  pixelsPerWorldPixel?: number;
  frameSize: { width: number; height: number };
  groundAnchor: { x: number; y: number };
  idle: { durationMs: number[] };
}

const kinds = ['hall', 'workshop', 'training', 'watchtower', 'cottage', 'cottage-townhouse', 'cottage-thatch', 'guild-hall', 'storage-house', 'tool-shop', 'blacksmith-forgery', 'alchemy-house'] as const;
const manifests = import.meta.glob<BuildingKit>('../../assets/buildings/*/*-animation.json', { eager: true, import: 'default' });
const sheets = import.meta.glob<string>('../../assets/buildings/*/*-idle.png', { eager: true, import: 'default', query: '?url' });
const artByKind = new Map<string, BuildingKit>(kinds.map((kind) => [kind, manifests[`../../assets/buildings/${kind}/${kind}-animation.json`]]));

export function preloadBuildingArt(loader: Phaser.Loader.LoaderPlugin): void {
  for (const [kind, art] of artByKind) {
    loader.spritesheet(`building-${kind}`, sheets[`../../assets/buildings/${kind}/${kind}-idle.png`], {
      frameWidth: art.frameSize.width, frameHeight: art.frameSize.height,
    });
  }
}

export function registerBuildingAnimations(scene: Phaser.Scene): void {
  for (const [kind, art] of artByKind) {
    const key = `building-${kind}`;
    if (scene.anims.exists(key)) continue;
    scene.anims.create({
      key,
      frames: art.idle.durationMs.map((duration, frame) => ({ key, frame, duration })),
      frameRate: 10,
      repeat: -1,
    });
  }
}

export function createBuildingSprite(
  scene: Phaser.Scene, kind: string, x: number, y: number, scale: number, preview: boolean,
): Phaser.GameObjects.Sprite | undefined {
  const art = artByKind.get(kind);
  if (!art) return undefined;
  const key = `building-${kind}`;
  const sprite = scene.add.sprite(x, y, key, 0)
    .setOrigin(art.groundAnchor.x / art.frameSize.width, art.groundAnchor.y / art.frameSize.height)
    .setScale(scale / (art.pixelsPerWorldPixel ?? 1));
  if (!preview) sprite.play(key);
  return sprite;
}
