import { DIRECTIONS, type ClipDef, type Direction } from '../clips';

type Rows<T> = Record<Direction, T[]>;
type Export = ClipDef & { frames?: Rows<unknown>; sockets?: Rows<unknown>; grips?: Rows<unknown> };
const exportsByPath = import.meta.glob<Export>(
  '../../../assets/characters/{aegis-sage,crusader,cryomancer,druid,fencer,necromancer,ninja,priest,reaper,wizard}/source/blender/out/*-poses.json',
  { eager: true, import: 'default' },
);
const kits: Record<string, Record<string, Export>> = {};
for (const [path, clip] of Object.entries(exportsByPath)) {
  const [, id, action] = path.match(/characters\/([^/]+)\/source\/blender\/out\/(.+)-poses\.json$/)!;
  (kits[id] ??= {})[action] = clip;
}

// Locomotion follows the authored animation. Combat stays on the simulation's
// existing attack, release, root-motion and cooldown timelines.
export function hasBlenderKit(id: string): boolean {
  return Object.hasOwn(kits, id);
}

export function blenderLoop(id: string, action: 'idle' | 'walk'): ClipDef {
  return kits[id][action];
}

export function blenderCast(id: 'fencer' | 'reaper'): ClipDef {
  return kits[id].cast;
}

/** Fit the rendered windup and follow-through separately to preserve combat cues. */
export function blenderTimedClip(id: string, action: string, timeline: ClipDef): ClipDef {
  const clip = kits[id][action];
  const sum = (times: number[]) => times.reduce((total, ms) => total + ms, 0);
  function fit(times: number[], target: number[]) {
    if (!times.length) return [];
    const scale = sum(target) / sum(times);
    let elapsed = 0;
    return times.map(ms => {
      const start = Math.round(elapsed);
      elapsed += ms * scale;
      return Math.round(elapsed) - start;
    });
  }
  const cue = clip.impactIndex ?? 0;
  const hit = timeline.impactIndex ?? 0;
  const durationMs = [
    ...fit(clip.durationMs.slice(0, cue), timeline.durationMs.slice(0, hit)),
    ...fit(clip.durationMs.slice(cue), timeline.durationMs.slice(hit)),
  ];
  return { ...timeline, framesPerDirection: clip.framesPerDirection, impactIndex: clip.impactIndex, durationMs };
}

export function blenderRows<T>(id: string, action: string): Rows<T> {
  const clip = kits[id][action];
  return (clip.frames ?? clip.grips ?? clip.sockets) as Rows<T>;
}

export function blenderFrames<T>(id: string) {
  return Object.fromEntries(DIRECTIONS.map(dir => [
    dir, Object.fromEntries(Object.keys(kits[id]).map(action => [action, blenderRows<T>(id, action)[dir]])),
  ])) as Record<Direction, Record<string, T[]>>;
}
