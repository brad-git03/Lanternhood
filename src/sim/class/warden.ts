// Lantern Warden kit (48x48, melee): body timing, sword grips, and skill clips.
// The base clip timing is authored here (100 ms frames, impact index 2); the skill
// clips come from skills/skill-animations.json.
import wardenGripsJson from '../../../assets/characters/lantern-warden/modular/weapon-grips.json';
import wardenSkillKit from '../../../assets/characters/lantern-warden/modular/skills/skill-animations.json';
import type { ActorAnimDef, ClipDef, Direction } from '../clips';

const WARDEN_FRAME_MS = 100;
export const WARDEN_ANIM: ActorAnimDef = {
  id: 'lantern-warden',
  frameSize: wardenGripsJson.frameSize,
  groundAnchor: { x: 24, y: 45 },
  rowOrder: wardenGripsJson.rowOrder as Direction[],
  clips: {
    idle: { ...wardenGripsJson.clips.idle, playback: 'loop' },
    walk: { framesPerDirection: 4, durationMs: Array(4).fill(WARDEN_FRAME_MS), playback: 'loop' },
    attack: { framesPerDirection: 5, durationMs: Array(5).fill(WARDEN_FRAME_MS), playback: 'once', impactIndex: 2 },
    death: {
      framesPerDirection: 5,
      durationMs: [WARDEN_FRAME_MS, WARDEN_FRAME_MS, WARDEN_FRAME_MS, WARDEN_FRAME_MS, 0],
      playback: 'hold-last',
    },
  },
};

// ---- Skill clips (their own body sheets and sword grips) ----

export type WardenSkillClip = 'tempered-strike' | 'sweeping-cut' | 'lantern-guard';

interface RawWardenClip { durationMs: number[]; cue: { index: number } }
const rawSkillClips = wardenSkillKit.clips as unknown as Record<WardenSkillClip, RawWardenClip>;

export const WARDEN_SKILL_CLIPS: Record<WardenSkillClip, ClipDef> = Object.fromEntries(
  (Object.keys(rawSkillClips) as WardenSkillClip[]).map((k) => [k, {
    framesPerDirection: rawSkillClips[k].durationMs.length,
    durationMs: rawSkillClips[k].durationMs,
    playback: 'once',
    impactIndex: rawSkillClips[k].cue.index,
  } satisfies ClipDef]),
) as Record<WardenSkillClip, ClipDef>;

export interface WardenSkillGrip {
  sword: { x: number; y: number; angleDegrees: number } | null;
  shield: { x: number; y: number; flipX: boolean; behindBody: boolean } | null;
}
export const WARDEN_SKILL_GRIPS = (wardenSkillKit.clips as unknown as
  Record<WardenSkillClip, { frames: Record<Direction, WardenSkillGrip[]> }>);
export const WARDEN_SKILL_META = {
  effectFrameSize: wardenSkillKit.effectFrameSize,
  effectOffset: wardenSkillKit.effectOffset,
  shield: wardenSkillKit.shield,
};
