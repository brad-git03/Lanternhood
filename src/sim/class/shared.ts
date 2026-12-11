// Helpers shared by the hero class kit loaders in this folder.
import type { ClipDef } from '../clips';

/** Raw clip as written in a kit's animation-and-equipment.json. */
export interface RawKitClip {
  durationMs: number[];
  playback: string;
  framesPerDirection: number;
  impactIndex?: number;
  releaseIndex?: number;
  impactIndices?: number[];
}

/** Normalise a kit clip: the cue becomes `impactIndex` (impact, release, or the first of several impacts). */
export function toClip(raw: RawKitClip): ClipDef {
  return {
    framesPerDirection: raw.framesPerDirection,
    durationMs: raw.durationMs,
    playback: raw.playback as ClipDef['playback'],
    impactIndex: raw.impactIndex ?? raw.releaseIndex ?? raw.impactIndices?.[0],
  };
}
