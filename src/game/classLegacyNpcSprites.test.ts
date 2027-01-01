import { expect, it, vi } from 'vitest';
import { CLASS_LEGACIES } from '../sim/classLegacy';
import { OverworldScene } from './OverworldScene';
import { reaperCuffKey, samuraiBodyKey, setEquippedSkins } from './assets';

vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('./SceneryCutaway', () => ({ SceneryCutaway: class {} }));

it('preloads and draws every Class Legacy NPC in its class art, independent of player skins', () => {
  const sheets = new Map<string, { frameWidth: number; frameHeight: number }>();
  function sprite(_x: number, _y: number, key: string) {
    const body = {
      texture: { key }, frame: { name: 0 }, originX: 0.5, originY: 1, visible: false,
      displayHeight: sheets.get(key)?.frameHeight,
      setOrigin(x: number, y: number) { body.originX = x; body.originY = y; return body; },
      setTexture(next: string, frame: number) {
        expect(sheets.has(next), `Unloaded texture ${next}`).toBe(true);
        body.texture.key = next;
        body.frame.name = frame;
        return body;
      },
    };
    expect(sheets.has(key), `Unloaded texture ${key}`).toBe(true);
    return body;
  }
  const label = { setOrigin: () => label, setDepth: () => label };
  const container = () => ({ add() {}, setPosition() {}, setDepth() {}, bringToTop() {} });
  const scene = Object.assign(Object.create(OverworldScene.prototype) as {
    mapId: string;
    townsfolk: Array<{
      sprite: ReturnType<typeof sprite>;
      gear?: ReturnType<typeof sprite>;
      legacyNpc: { def: (typeof CLASS_LEGACIES)[number] };
    }>;
    preload(): void;
    spawnClassLegacyNpcs(): void;
  }, {
    textures: { getTextureKeys: () => [], exists: (key: string) => sheets.has(key) },
    load: { image() {}, spritesheet: (key: string, _url: string, frame: { frameWidth: number; frameHeight: number }) => sheets.set(key, frame) },
    add: { sprite, container, ellipse: () => ({}), text: () => label },
    projection: { originX: 0, originY: 0, halfW: 32, halfH: 16 },
    legacyNpcMarkers: {},
    time: { now: 150 },
  });

  setEquippedSkins({ reaper: 'lich-reaper', samurai: 'raijin-samurai' });
  try {
    scene.preload();
    expect(reaperCuffKey('idle')).toBe('lich-reaper-cuff-idle');
    expect(samuraiBodyKey('idle')).toBe('raijin-samurai-body-idle');
    const npcs: typeof scene.townsfolk = [];
    for (const map of new Set(CLASS_LEGACIES.map(({ npc }) => npc.map))) {
      scene.mapId = map;
      scene.townsfolk = [];
      scene.spawnClassLegacyNpcs();
      npcs.push(...scene.townsfolk);
    }
    expect(npcs).toHaveLength(CLASS_LEGACIES.length);
    const art = (id: string) => npcs.find(({ legacyNpc }) => legacyNpc.def.npc.id === id)!;
    const expected = {
      draven: 'dragoon-body-idle', takeshi: 'samurai-body-idle',
      mirella: 'alchemist-body-idle', vareth: 'reaper-cuff-idle',
    };
    for (const [id, key] of Object.entries(expected)) expect(art(id).sprite.texture.key).toBe(key);
    expect(art('draven').gear?.texture.key).toBe('dragoon-halberd-idle');
    expect(art('mirella').gear?.texture.key).toBe('alchemist-flask-idle');
    expect(npcs.some(({ sprite }) => sprite.texture.key === 'crimson-knight-idle')).toBe(false);
  } finally {
    setEquippedSkins({});
  }
});
