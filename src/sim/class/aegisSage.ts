import { blenderLoop, blenderRows } from './blender';
import kit from '../../../assets/characters/aegis-sage/modular/animation-and-equipment.json';
import type { ActorAnimDef, Direction } from '../clips';
import { toClip } from './shared';

export const AEGIS_SAGE_CLIPS = {
  idle: blenderLoop('aegis-sage', 'idle'),
  walk: blenderLoop('aegis-sage', 'walk'),
  attack: toClip(kit.clips.attack),
  death: toClip(kit.clips.death),
  'cast-windup': toClip(kit.clips['cast-windup']),
  'cast-hold': toClip(kit.clips['cast-hold']),
  'cast-release': toClip(kit.clips['cast-release']),
};

export type AegisSageAction = keyof typeof AEGIS_SAGE_CLIPS;

export const AEGIS_SAGE_ANIM: ActorAnimDef = {
  id: kit.id,
  frameSize: kit.frameSize,
  groundAnchor: kit.groundAnchor,
  rowOrder: kit.rowOrder as Direction[],
  clips: AEGIS_SAGE_CLIPS,
};

type Point = { x: number; y: number };
type SageSocket = { rightPalm: Point; spellOrigin: Point | null; channelSeal: Point | null };
export const AEGIS_SAGE_SOCKETS = Object.fromEntries(Object.keys(AEGIS_SAGE_CLIPS).map(action =>
  [action, { sockets: blenderRows<SageSocket>('aegis-sage', action) }],
)) as Record<AegisSageAction, { sockets: Record<Direction, SageSocket[]> }>;
