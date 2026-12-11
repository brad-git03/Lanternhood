import type { Direction } from './clips';
import { formationPoint, fitFormationPattern, isFormationCell, sameFormationCell, type FormationCell } from './formationPattern';
import type { GridPoint } from './iso';
import type { Progression, Rejection } from './progression';
import { cellOf, type Cell } from './room';
import { activePartyLimit, ownedTroopCounts } from './shop';

type FormationChange = { ok: true; state: Progression } | Rejection;

export function setFormation(
  p: Progression, party: readonly string[], pattern: readonly FormationCell[] = p.formationPattern,
): FormationChange {
  if (!party.length || party.length > activePartyLimit(p)) return { ok: false, reason: 'Invalid party size.' };
  const available = ownedTroopCounts(p);
  for (const id of party) {
    if (!Object.hasOwn(available, id) || available[id] <= 0) {
      return { ok: false, reason: 'This formation includes a troop you do not own.' };
    }
    available[id]--;
  }
  return { ok: true, state: { ...p, activeParty: [...party], formationPattern: fitFormationPattern(pattern, party.length - 1) } };
}

export function placeFormationFollower(p: Progression, rank: number, target: FormationCell): FormationChange {
  if (!Number.isInteger(rank) || rank < 1 || rank >= p.activeParty.length || !isFormationCell(target)) {
    return { ok: false, reason: 'Choose a follower and a box behind the leader.' };
  }
  const pattern = fitFormationPattern(p.formationPattern, p.activeParty.length - 1);
  const other = pattern.findIndex((cell) => sameFormationCell(cell, target));
  if (other !== -1) pattern[other] = pattern[rank - 1];
  pattern[rank - 1] = { ...target };
  return { ok: true, state: { ...p, formationPattern: pattern } };
}

export function editFormationPreset(
  p: Progression, action: 'save' | 'load' | 'update' | 'rename' | 'delete', selected: string, input: string,
): FormationChange {
  const name = input.trim();
  const index = p.formationPresets.findIndex((preset) => preset.name === selected);
  if (action !== 'save' && index < 0) return { ok: false, reason: 'Choose a preset first.' };
  if (action === 'load') return setFormation(p, p.formationPresets[index].party, p.formationPresets[index].pattern);
  if (action === 'save' || action === 'rename') {
    if (!name || name.length > 32) return { ok: false, reason: 'Enter a name of up to 32 characters.' };
    if (p.formationPresets.some((preset) => preset.name === name)) {
      return { ok: false, reason: 'That preset name is already in use.' };
    }
  }
  const presets = [...p.formationPresets];
  if (action === 'save' || action === 'update') {
    const preset = {
      name: action === 'save' ? name : selected,
      party: [...p.activeParty],
      pattern: fitFormationPattern(p.formationPattern, p.activeParty.length - 1),
    };
    if (action === 'save') presets.push(preset);
    else presets[index] = preset;
  }
  if (action === 'rename') presets[index] = { ...presets[index], name };
  if (action === 'delete') presets.splice(index, 1);
  return { ok: true, state: { ...p, formationPresets: presets } };
}

export const FORMATION_SPACING = 0.85;

/** Sample the leader's actual path by distance, so each follower takes the same corners. */
export class FormationTrail {
  private points: { pos: GridPoint; distance: number }[];

  constructor(start: GridPoint) {
    this.points = [{ pos: start, distance: 0 }];
  }

  /** Seed a trailing path behind `start` along `-facing` so followers don't collapse onto the leader. */
  static seeded(
    start: GridPoint,
    facing: Direction,
    followerCount: number,
    walkable: (cell: Cell) => boolean = () => true,
  ): FormationTrail {
    const trail = new FormationTrail(start);
    if (followerCount <= 0) return trail;
    const stepBack = formationPoint({ gx: 0, gy: 0 }, facing, { side: 0, row: 1 });
    const maxDist = followerCount * FORMATION_SPACING;
    const step = 0.25;
    const back: GridPoint[] = [];
    for (let d = step; d <= maxDist + 1e-6; d += step) {
      const clamped = Math.min(d, maxDist);
      const pt = { gx: start.gx + stepBack.gx * clamped, gy: start.gy + stepBack.gy * clamped };
      if (!walkable(cellOf(pt))) break;
      back.push(pt);
    }
    if (!back.length) return trail;
    const ordered = [...back.reverse(), start];
    let distance = 0;
    trail.points = ordered.map((pos, i) => {
      if (i > 0) distance += Math.hypot(pos.gx - ordered[i - 1].gx, pos.gy - ordered[i - 1].gy);
      return { pos, distance };
    });
    return trail;
  }

  record(pos: GridPoint, followerCount: number): void {
    const last = this.points[this.points.length - 1];
    const delta = Math.hypot(pos.gx - last.pos.gx, pos.gy - last.pos.gy);
    if (delta < 1e-8) return;
    const distance = last.distance + delta;
    this.points.push({ pos, distance });
    const cutoff = distance - followerCount * FORMATION_SPACING;
    let first = 0;
    while (first + 1 < this.points.length && this.points[first + 1].distance <= cutoff) first++;
    if (first) this.points.splice(0, first);
  }

  position(rank: number): GridPoint {
    const last = this.points[this.points.length - 1];
    const target = last.distance - rank * FORMATION_SPACING;
    for (let i = this.points.length - 1; i > 0; i--) {
      const before = this.points[i - 1];
      if (target < before.distance) continue;
      const after = this.points[i];
      const t = (target - before.distance) / (after.distance - before.distance);
      return { gx: before.pos.gx + t * (after.pos.gx - before.pos.gx),
        gy: before.pos.gy + t * (after.pos.gy - before.pos.gy) };
    }
    return this.points[0].pos;
  }
}
