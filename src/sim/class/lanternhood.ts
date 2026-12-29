import { blenderLoop, blenderFrames } from './blender';
import druid from '../../../assets/characters/druid/modular/animation-and-equipment.json';
import necromancer from '../../../assets/characters/necromancer/modular/animation-and-equipment.json';
import cryomancer from '../../../assets/characters/cryomancer/modular/animation-and-equipment.json';
import skeleton from '../../../assets/characters/necromancer/summons/skeleton-warrior/animation.json';
import type { ActorAnimDef, ClipDef, Direction } from '../clips';
import { toClip } from './shared';

export const LANTERN_CLASSES = ['druid', 'necromancer', 'cryomancer'] as const;
export type LanternClass = typeof LANTERN_CLASSES[number];
export const isLanternClass = (id: string): id is LanternClass => (LANTERN_CLASSES as readonly string[]).includes(id);

type Socket = { spellOrigin: { x: number; y: number } | null; equipmentTip: { x: number; y: number } };
type Art = { frameSize: ActorAnimDef['frameSize']; groundAnchor: ActorAnimDef['groundAnchor']; rowOrder: string[];
  clips: Record<string, Parameters<typeof toClip>[0]> };

function animation(id: string, art: Art): ActorAnimDef {
  const { idle, walk, attack, death } = art.clips;
  return { id, frameSize: art.frameSize, groundAnchor: art.groundAnchor, rowOrder: art.rowOrder as Direction[],
    clips: { idle: toClip(idle), walk: toClip(walk), attack: toClip(attack), death: toClip(death) } };
}

const sources = { druid, necromancer, cryomancer };
export const LANTERN_KITS = Object.fromEntries(LANTERN_CLASSES.map((id) => {
  const art: Art = sources[id];
  const anim = animation(id, art);
  anim.clips.idle = blenderLoop(id, 'idle');
  anim.clips.walk = blenderLoop(id, 'walk');
  const clips: Record<string, ClipDef> = Object.fromEntries(
    Object.entries(art.clips).map(([action, clip]) => [action, toClip(clip)]),
  );
  Object.assign(clips, anim.clips);
  return [id, {
    anim,
    clips,
    sockets: blenderFrames<Socket>(id),
  }];
})) as Record<LanternClass, { anim: ActorAnimDef; clips: Record<string, ClipDef>;
  sockets: Record<Direction, Record<string, Socket[]>> }>;

export const SKELETON_WARRIOR_ANIM = animation('skeleton-warrior', skeleton);
export const lanternAction = (classId: LanternClass, skillId?: string | null) =>
  skillId === 'cryomancer-frostbite-chain' ? 'frost-lance'
    : skillId === 'druid-guardian-of-thorns' ? 'barkskin'
    : skillId === 'necromancer-grave-eruption' || skillId === 'necromancer-gravebind-field' ? 'bone-prison'
    : skillId === 'necromancer-withering-brand' ? 'soul-curse'
    : skillId === 'necromancer-soulbound-legion' ? 'undead-empowerment'
    : skillId?.startsWith(classId + '-') ? skillId.slice(classId.length + 1) : 'attack';
