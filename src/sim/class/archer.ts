import kit from '../../../assets/characters/archer/archer-modular-animation.json';
import effects from '../../../assets/characters/archer/skills/skill-effects.json';
import type { ActorAnimDef, Direction } from '../clips';
import { project, type GridPoint, type IsoProjection } from '../iso';
import { toClip } from './shared';

export const ARCHER_ANIM: ActorAnimDef = {
  id: 'archer',
  frameSize: kit.frameSize,
  groundAnchor: kit.groundAnchor,
  rowOrder: kit.rowOrder as Direction[],
  clips: {
    idle: toClip(kit.clips.idle),
    walk: toClip(kit.clips.walk),
    attack: toClip({ ...kit.clips.attack, releaseIndex: kit.projectile.launchIndex }),
    death: toClip(kit.clips.death),
  },
};
export const ARCHER_PROJECTILE = kit.projectile;
export const ARCHER_FX = effects;

export interface ArcherShotCue {
  position: GridPoint;
  facing: Direction;
}

export function archerShotSockets(cue: ArcherShotCue, projection: IsoProjection, scale: number) {
  const ground = project(projection, cue.position);
  const anchor = kit.groundAnchor;
  const { launch, nock, drawTip } = kit.projectile.sockets[cue.facing];
  return {
    muzzle: {
      x: Math.round(ground.x) + (launch.x - anchor.x) * scale,
      y: Math.round(ground.y) + (launch.y - anchor.y) * scale,
    },
    angle: Math.atan2(drawTip.y - nock.y, drawTip.x - nock.x),
  };
}

const quickstep = ARCHER_FX.quickstep;
const quickstepPoses = quickstep.poses.map((pose, index) => ({
  ...pose,
  action: pose.action as 'idle' | 'walk',
  startMs: quickstep.poses.slice(0, index).reduce((total, p) => total + p.ms, 0),
}));
const movementStart = quickstepPoses[quickstep.moveStartIndex].startMs;
const movementEnd = quickstepPoses[quickstep.moveEndIndex].startMs + quickstepPoses[quickstep.moveEndIndex].ms;
export const ARCHER_QUICKSTEP_MS = quickstepPoses.reduce((total, p) => total + p.ms, 0);

export function archerQuickstepAt(elapsedMs: number) {
  const pose = quickstepPoses.find((p) => elapsedMs < p.startMs + p.ms) ?? quickstepPoses.at(-1)!;
  const progress = Math.max(0, Math.min(1, (elapsedMs - movementStart) / (movementEnd - movementStart)));
  return { action: pose.action, index: pose.index, progress };
}
