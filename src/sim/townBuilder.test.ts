import { describe, expect, it } from 'vitest';
import { createProgression, normalizeProgression } from './progression';
import { cellKey } from './room';
import { TOWN } from './town';
import { editTown, resolveTownLayout, townCellChecks, townFeatureAt } from './townBuilder';

describe('townBuilder', () => {
  it('places, moves, resizes, and deletes assets in Lanternhold', () => {
    let p = createProgression();
    // Place a 2x2 workshop in an open spot in the plaza (gx: 15, gy: 10)
    const placed = editTown(p, { type: 'place', kind: 'workshop', at: { gx: 15, gy: 10 }, scale: 1.25 });
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;
    p = placed.state;

    let layout = resolveTownLayout(p.town.customLayout);
    const ws = townFeatureAt(layout, { gx: 15, gy: 10 });
    expect(ws).toBeDefined();
    expect(ws?.kind).toBe('workshop');
    expect(ws?.scale).toBe(1.25);
    expect(layout.blocked.has(cellKey({ gx: 16, gy: 11 }))).toBe(true);

    // Resize scale and footprint
    const resized = editTown(p, { type: 'resize', id: ws!.id!, w: 3, h: 2, scale: 1.5 });
    expect(resized.ok).toBe(true);
    if (!resized.ok) return;
    p = resized.state;

    layout = resolveTownLayout(p.town.customLayout);
    const wsResized = townFeatureAt(layout, { gx: 17, gy: 11 });
    expect(wsResized?.w).toBe(3);
    expect(wsResized?.h).toBe(2);
    expect(wsResized?.scale).toBe(1.5);

    // Move to another open spot
    const moved = editTown(p, { type: 'move', id: ws!.id!, at: { gx: 6, gy: 8 } });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    p = moved.state;

    layout = resolveTownLayout(p.town.customLayout);
    expect(townFeatureAt(layout, { gx: 15, gy: 10 })).toBeUndefined();
    expect(townFeatureAt(layout, { gx: 6, gy: 8 })?.id).toBe(ws!.id);

    // Delete it
    const removed = editTown(p, { type: 'remove', id: ws!.id! });
    expect(removed.ok).toBe(true);
    if (!removed.ok) return;
    p = removed.state;
    expect(townFeatureAt(resolveTownLayout(p.town.customLayout), { gx: 6, gy: 8 })).toBeUndefined();

    // Reset restores default layout
    const reset = editTown(p, { type: 'reset' });
    expect(reset.ok).toBe(true);
    if (!reset.ok) return;
    expect(reset.state.town.customLayout).toBeUndefined();
    expect(resolveTownLayout(reset.state.town.customLayout)).toBe(TOWN);
  });

  it('reports per-tile occupied and out-of-bounds checks for move previews', () => {
    const hall = TOWN.features.find((f) => f.kind === 'hall')!;
    // Check placing a 3x2 building overlapping part of the hall at (20, 3)
    const checks = townCellChecks(TOWN, { gx: 20, gy: 3 }, 3, 2, { kind: 'hall' });
    expect(checks).toHaveLength(6);
    expect(checks.find((c) => c.cell.gx === 20 && c.cell.gy === 3)?.ok).toBe(true);
    expect(checks.find((c) => c.cell.gx === 21 && c.cell.gy === 3)?.reason).toBe('occupied');

    // Ignoring its own id allows moving in place
    const selfChecks = townCellChecks(TOWN, hall.at, hall.w, hall.h, { ignoreId: hall.id, kind: 'hall' });
    expect(selfChecks.every((c) => c.ok)).toBe(true);

    // Out-of-bounds check
    const oob = townCellChecks(TOWN, { gx: 43, gy: 43 }, 2, 2, { kind: 'workshop' });
    expect(oob.filter((c) => c.reason === 'out-of-bounds')).toHaveLength(3);
  });

  it('paints ground tiles and persists customLayout through normalizeProgression', () => {
    let p = createProgression();
    const painted = editTown(p, { type: 'paint-ground', ground: 'earth', at: { gx: 19, gy: 9 }, size: 2 });
    expect(painted.ok).toBe(true);
    if (!painted.ok) return;
    p = painted.state;

    const roundTripped = normalizeProgression(JSON.parse(JSON.stringify(p)));
    const layout = resolveTownLayout(roundTripped.town.customLayout);
    expect(layout.ground[9][19]).toBe('earth');
    expect(layout.ground[10][20]).toBe('earth');
  });
});
