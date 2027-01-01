// Auto-discovered weapon overlay spritesheets and weapon effect animations
// from `assets/characters/**/weapons/**/weapon.json`.
import type Phaser from 'phaser';
import { hasBlenderKit } from '../sim/class/blender';

interface RawOverlayEntry {
  file?: string;
  main?: string;
  offhand?: string;
  files?: {
    combined?: string;
    main?: string;
    offhand?: string;
  };
}

interface RawEffectEntry {
  file?: string;
  metadata?: string;
  playback?: 'once' | 'loop';
}

interface RawEffectMeta {
  frameSize?: { width: number; height: number };
  columns?: number;
  playback?: 'once' | 'loop';
  facing?: string;
  rows?: Array<{
    direction?: string | null;
    origin?: { x: number; y: number };
    frames?: Array<{ durationMs?: number }>;
  }>;
}

interface RawWeaponJson {
  id: string;
  name: string;
  class?: string;
  classId?: string;
  weaponTemplate?: { width: number; pivot: { x: number; y: number } };
  frameSize?: { width: number; height: number };
  overlays?: Record<string, string | RawOverlayEntry>;
  effects?: Record<string, RawEffectEntry>;
}

export interface WeaponOverlayDef {
  mainUrl?: string;
  offhandUrl?: string;
}

export interface WeaponEffectDef {
  key: string;
  url: string;
  frameSize: { width: number; height: number };
  frameCount: number;
  frameMs: number;
  durationMs: number[];
  origin: { x: number; y: number };
  playback: 'once' | 'loop';
  facing?: string;
  directional?: { columns: number; rows: { direction: string; origin: { x: number; y: number } }[] };
}

export interface WeaponVisualDef {
  id: string;
  name: string;
  troopId: string;
  bladeLength?: number;
  frameSize: { width: number; height: number };
  overlays: Record<string, WeaponOverlayDef>;
  effects: Record<string, WeaponEffectDef>;
}

const weaponJsonModules = import.meta.glob<RawWeaponJson>(
  '../../assets/characters/**/weapons/**/weapon.json',
  { eager: true, import: 'default' },
);
const weaponPngModules = import.meta.glob<string>(
  '../../assets/characters/**/weapons/**/*.png',
  { eager: true, import: 'default' },
);
const outlinedWeaponPngs = import.meta.glob<string>(
  '../../assets/generated/character-outlines/**/weapons/**/*.png',
  { eager: true, import: 'default' },
);
const weaponMetaModules = import.meta.glob<RawEffectMeta>(
  '../../assets/characters/**/weapons/**/*.json',
  { eager: true, import: 'default' },
);

export const weaponOverlayKey = (weaponId: string, action: string): string =>
  `weapon-ov-${weaponId}-${action}`;
export const weaponOffhandOverlayKey = (weaponId: string, action: string): string =>
  `weapon-ov-off-${weaponId}-${action}`;
export const weaponFxKey = (weaponId: string, effectName: string): string =>
  `weapon-fx-${weaponId}-${effectName}`;

function normalizeWeaponId(rawId: string): string {
  return rawId.replace(/_/g, '-');
}

function normalizeTroopId(rawClass: string | undefined): string {
  if (!rawClass) return '';
  return rawClass === 'lantern-warden' ? 'warden' : rawClass;
}

function resolveOverlayFiles(entry: string | RawOverlayEntry): { main?: string; offhand?: string } {
  if (typeof entry === 'string') return { main: entry };
  const main = entry.files?.combined ?? entry.files?.main ?? entry.main ?? entry.file;
  const offhand = entry.files?.offhand ?? entry.offhand;
  return { main, offhand };
}

function weaponOverlayUrl(path: string): string | undefined {
  const outlinedPath = path.replace('/assets/characters/', '/assets/generated/character-outlines/');
  return outlinedWeaponPngs[outlinedPath] ?? weaponPngModules[path];
}

// The rendered kits use consistent names even where older individual weapons
// used aliases. Keep their manifest for icons and skill effects.
function renderedWeapon(id: string, troop: string, action: string): WeaponOverlayDef {
  const dir = `../../assets/characters/${troop}/source/blender/out/weapons/${id}/`;
  const layer = (name: string) => {
    const url = weaponPngModules[dir + name + '-4dir.png'];
    if (!url) throw new Error('Missing weapon layer: ' + dir + name);
    return url;
  };
  if (troop === 'crusader') return {
    mainUrl: layer('crusader-hand-mace-' + action),
    offhandUrl: layer('crusader-hand-shield-' + action),
  };
  if (troop === 'ninja') return { mainUrl: layer('ninja-hand-shuriken-' + action) };
  const suffix = troop === 'reaper' ? '-main' : troop === 'wizard' || troop === 'priest' ? '-combined' : '';
  return { mainUrl: layer(action + suffix) };
}

function weaponEffectPath(dir: string, file: string): string {
  const parts = dir.split('/');
  for (const part of file.split('/')) {
    if (part === '..') parts.pop();
    else if (part !== '.') parts.push(part);
  }
  return parts.join('/');
}

function buildWeaponVisuals(): Record<string, WeaponVisualDef> {
  const result: Record<string, WeaponVisualDef> = {};
  for (const [jsonPath, raw] of Object.entries(weaponJsonModules)) {
    const dir = jsonPath.slice(0, jsonPath.lastIndexOf('/'));
    const id = normalizeWeaponId(raw.id);
    const troopId = normalizeTroopId(raw.class ?? raw.classId);
    const frameSize = raw.frameSize ?? { width: 48, height: 48 };

    const overlays: Record<string, WeaponOverlayDef> = {};
    for (const [action, entry] of Object.entries(raw.overlays ?? {})) {
      if (hasBlenderKit(troopId)) {
        overlays[action] = renderedWeapon(id, troopId, action);
        continue;
      }
      const files = resolveOverlayFiles(entry);
      const mainUrl = files.main ? weaponOverlayUrl(`${dir}/${files.main}`) : undefined;
      const offhandUrl = files.offhand ? weaponOverlayUrl(`${dir}/${files.offhand}`) : undefined;
      if (mainUrl || offhandUrl) {
        overlays[action] = { mainUrl, offhandUrl };
      }
    }

    const effects: Record<string, WeaponEffectDef> = {};
    for (const [effectName, entry] of Object.entries(raw.effects ?? {})) {
      if (!entry.file) continue;
      const url = weaponPngModules[weaponEffectPath(dir, entry.file)];
      if (!url) continue;
      const meta = entry.metadata ? weaponMetaModules[weaponEffectPath(dir, entry.metadata)] : undefined;
      const fxSize = meta?.frameSize ?? { width: 48, height: 48 };
      const row = meta?.rows?.[0];
      const frames = row?.frames ?? [];
      const durationMs = frames.length > 0
        ? frames.map((f) => f.durationMs ?? 60)
        : Array.from({ length: meta?.columns ?? 5 }, () => 60);
      const origin = row?.origin ?? {
        x: Math.round(fxSize.width / 2),
        y: Math.round(fxSize.height / 2),
      };
      effects[effectName] = {
        key: weaponFxKey(id, effectName),
        url,
        frameSize: fxSize,
        frameCount: durationMs.length,
        frameMs: durationMs[0] ?? 60,
        durationMs,
        origin,
        playback: meta?.playback ?? entry.playback ?? 'once',
        facing: meta?.facing,
        directional: meta?.columns && meta.rows?.every((row) => row.direction && row.origin)
          ? { columns: meta.columns, rows: meta.rows.map((row) => ({ direction: row.direction!, origin: row.origin! })) }
          : undefined,
      };
    }

    const bladeLength = raw.weaponTemplate?.pivot && raw.weaponTemplate.width - raw.weaponTemplate.pivot.x - 1;
    result[id] = { id, name: raw.name, troopId, frameSize, overlays, effects, bladeLength };
  }
  return result;
}

export const WEAPON_VISUALS: Readonly<Record<string, WeaponVisualDef>> = buildWeaponVisuals();

export function getWeaponVisual(weaponId: string | null | undefined): WeaponVisualDef | undefined {
  if (!weaponId) return undefined;
  return WEAPON_VISUALS[normalizeWeaponId(weaponId)];
}

/**
 * Resolve the Phaser texture key for a troop's equipped weapon overlay for `action`.
 * Returns `null` if no equipped weapon visual matches this troop and action.
 */
export function resolveWeaponOverlayKey(
  weaponId: string | null | undefined,
  troopId: string,
  action: string,
  offhand = false,
): string | null {
  const visual = getWeaponVisual(weaponId);
  if (!visual || visual.troopId !== troopId) return null;
  let resolvedAction = action;
  if (!visual.overlays[resolvedAction] && resolvedAction === 'attack' && visual.overlays.cast) {
    resolvedAction = 'cast';
  }
  const ov = visual.overlays[resolvedAction];
  if (!ov) return null;
  if (offhand) return ov.offhandUrl ? weaponOffhandOverlayKey(visual.id, resolvedAction) : null;
  return ov.mainUrl ? weaponOverlayKey(visual.id, resolvedAction) : null;
}

export function getWeaponEffect(
  weaponId: string | null | undefined,
  effectName: string,
): WeaponEffectDef | undefined {
  return getWeaponVisual(weaponId)?.effects[effectName];
}

export function preloadWeaponAssets(scene: Phaser.Scene, weaponIds?: readonly string[]): void {
  const ids = weaponIds && new Set(weaponIds.map(normalizeWeaponId));
  for (const visual of Object.values(WEAPON_VISUALS)) {
    if (ids && !ids.has(visual.id)) continue;
    const { width, height } = visual.frameSize;
    for (const [action, ov] of Object.entries(visual.overlays)) {
      if (ov.mainUrl) {
        const key = weaponOverlayKey(visual.id, action);
        if (!scene.textures.exists(key)) {
          scene.load.spritesheet(key, ov.mainUrl, { frameWidth: width, frameHeight: height });
        }
      }
      if (ov.offhandUrl) {
        const key = weaponOffhandOverlayKey(visual.id, action);
        if (!scene.textures.exists(key)) {
          scene.load.spritesheet(key, ov.offhandUrl, { frameWidth: width, frameHeight: height });
        }
      }
    }
    for (const fx of Object.values(visual.effects)) {
      if (!scene.textures.exists(fx.key)) {
        scene.load.spritesheet(fx.key, fx.url, {
          frameWidth: fx.frameSize.width,
          frameHeight: fx.frameSize.height,
        });
      }
    }
  }
}
