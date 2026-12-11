import { describe, expect, it } from 'vitest';
import { createWalker, generateMap, type OverworldMap } from './overworld';
import { cellKey, cellOf, type Cell } from './room';
import { SKILL_BY_ID } from './skills';
import {
  activeBubbles, CHATTER, createChatter, isChatting, pickShowcaseSkill, resetChatter, scriptConversation, stepChatter,
  type ChatParticipant, type ChatterState,
} from './townChatter';

const STEP = 1000 / 60;

function openCells(map: OverworldMap, near: Cell, count: number): Cell[] {
  const cells = map.tiles
    .filter((t) => (t.ground === 'road' || t.ground === 'plaza') && !map.props.has(cellKey(t)))
    .sort((a, b) => Math.abs(a.gx - near.gx) + Math.abs(a.gy - near.gy) - (Math.abs(b.gx - near.gx) + Math.abs(b.gy - near.gy)));
  const out: Cell[] = [];
  for (const c of cells) {
    if (out.every((o) => Math.abs(o.gx - c.gx) + Math.abs(o.gy - c.gy) >= 3)) out.push({ gx: c.gx, gy: c.gy });
    if (out.length === count) break;
  }
  return out;
}

function setup(mapId: 'town' | 'steppetown' | 'frostveiltown', classes: string[], seed = 7) {
  const map = generateMap(mapId, 1);
  const center = mapId === 'town' ? { gx: 19, gy: 9 } : { gx: 24, gy: 24 };
  const cells = openCells(map, center, classes.length);
  const participants: ChatParticipant[] = classes.map((classId, i) => {
    const home = cells[i];
    return { id: `p${i}`, classId, walker: createWalker(home, 0), home };
  });
  return { map, participants, state: createChatter(seed) };
}

function run(state: ChatterState, ctx: Parameters<typeof stepChatter>[1], ms: number, each?: () => void) {
  for (let t = 0; t < ms; t += STEP) {
    stepChatter(state, ctx, STEP);
    each?.();
  }
}

describe('town chatter', () => {
  it('pairs two characters, walks one over, faces them and shows 2–4 lines', () => {
    const { map, participants, state } = setup('town', ['warden', 'wizard', 'priest']);
    const ctx = { mapId: 'town', map, participants, enabled: true };
    run(state, ctx, CHATTER.firstDelayMs + 50);
    expect(state.conversations).toHaveLength(1);
    const conv = state.conversations[0];
    expect(conv.lines.length).toBeGreaterThanOrEqual(2);
    expect(conv.lines.length).toBeLessThanOrEqual(4);
    let greeted = false;
    run(state, ctx, 9000, () => {
      if (!greeted && conv.phase === 'talk') {
        greeted = true;
        const [a, b] = conv.ids.map((id) => participants.find((p) => p.id === id)!.walker);
        const ca = cellOf(a.pos);
        const cb = cellOf(b.pos);
        expect(Math.abs(ca.gx - cb.gx) + Math.abs(ca.gy - cb.gy)).toBe(1);
        expect(map.props.has(cellKey(ca))).toBe(false);
        expect(activeBubbles(state).some((x) => x.speakerId === conv.ids[0])).toBe(true);
      }
    });
    expect(greeted).toBe(true);
  });

  it('keeps at most two conversations and lets townsfolk walk home afterwards', () => {
    const { map, participants, state } = setup('steppetown', ['warden', 'wizard', 'priest', 'bard', 'rogue', 'ninja', 'gunner', 'archer']);
    const ctx = { mapId: 'steppetown', map, participants, enabled: true };
    let most = 0;
    run(state, ctx, 120_000, () => { most = Math.max(most, state.conversations.length); });
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(CHATTER.maxConversations);
    // Stop starting new conversations and let everyone finish and return.
    state.untilNextMs = Infinity;
    run(state, ctx, 40_000);
    expect(state.conversations).toHaveLength(0);
    for (const p of participants) {
      expect(isChatting(state, p.id)).toBe(false);
      expect(cellOf(p.walker.pos)).toEqual(p.home);
    }
  });

  it('turns roughly a third of conversations into showcases with reactions', () => {
    const seen = new Map<number, boolean>();
    for (let seed = 1; seed <= 12; seed++) {
      const { map, participants, state } = setup('frostveiltown', ['wizard', 'priest', 'warden', 'archer'], seed);
      run(state, { mapId: 'frostveiltown', map, participants, enabled: true }, 240_000, () => {
        for (const c of state.conversations) {
          const key = seed * 10_000 + c.id;
          if (seen.has(key)) continue;
          seen.set(key, !!c.showcase);
          expect(c.lines.length).toBeGreaterThanOrEqual(2);
          expect(c.lines.length).toBeLessThanOrEqual(4);
          if (c.showcase) expect(c.showcase.reactions.length).toBeGreaterThanOrEqual(2);
        }
      });
    }
    const rate = [...seen.values()].filter(Boolean).length / seen.size;
    expect(seen.size).toBeGreaterThan(100);
    expect(rate).toBeGreaterThan(0.25);
    expect(rate).toBeLessThan(0.45);
  });

  it('scripts showcase lines from the performer and reactions from the watcher', () => {
    const state = createChatter(3);
    const script = scriptConversation(state, 'town', ['wizard', 'priest'], { performer: 1, skillId: 'priest-mend' });
    expect(script.lines.at(-1)!.speaker).toBe(1);
    expect(script.showcase!.reactions[0]).toMatchObject({ speaker: 0, kind: 'sparkle' });
  });

  it('runs a showcase phase with an aim away from the watcher', () => {
    const { map, participants, state } = setup('frostveiltown', ['wizard', 'priest']);
    const ctx = { mapId: 'frostveiltown', map, participants, enabled: true };
    let saw = false;
    for (let attempt = 0; attempt < 30 && !saw; attempt++) {
      run(state, ctx, 30_000, () => {
        const c = state.conversations.find((x) => x.phase === 'showcase');
        if (!c || saw) return;
        saw = true;
        const performer = participants.find((p) => p.id === c.ids[c.showcase!.performer])!.walker.pos;
        const watcher = participants.find((p) => p.id === c.ids[1 - c.showcase!.performer])!.walker.pos;
        const toWatcher = { gx: watcher.gx - performer.gx, gy: watcher.gy - performer.gy };
        expect(toWatcher.gx * c.showcase!.aim.gx + toWatcher.gy * c.showcase!.aim.gy).toBeLessThanOrEqual(0);
        expect(SKILL_BY_ID[c.showcase!.skillId].troopId).toBe(participants.find((p) => p.id === c.ids[c.showcase!.performer])!.classId);
      });
    }
    expect(saw).toBe(true);
  });

  it('picks real skills per class, falls back to a basic attack, and skips non-combatants', () => {
    expect(pickShowcaseSkill('merchant', Math.random)).toBeNull();
    expect(pickShowcaseSkill('farmer', Math.random)).toBeNull();
    for (const cls of ['warden', 'wizard', 'priest', 'archer', 'gunner', 'reaper']) {
      const id = pickShowcaseSkill(cls, Math.random)!;
      expect(SKILL_BY_ID[id].troopId).toBe(cls);
    }
    expect(pickShowcaseSkill('archer', () => 0)).not.toBe('archer-quickstep');
  });

  it('ends everything at once when disabled (raid, guild war, leaving town) and on reset', () => {
    const { map, participants, state } = setup('town', ['warden', 'wizard', 'priest', 'bard']);
    const ctx = { mapId: 'town', map, participants, enabled: true };
    run(state, ctx, 4000);
    expect(state.conversations.length).toBeGreaterThan(0);
    stepChatter(state, { ...ctx, enabled: false }, STEP);
    expect(state.conversations).toHaveLength(0);
    expect(activeBubbles(state)).toHaveLength(0);
    run(state, ctx, 4000);
    expect(state.conversations.length).toBeGreaterThan(0);
    stepChatter(state, { ...ctx, mapId: 'fields' }, STEP);
    expect(state.conversations).toHaveLength(0);
    run(state, ctx, 4000);
    resetChatter(state);
    expect(state.conversations).toHaveLength(0);
  });

  it('ends a conversation when a participant leaves the party', () => {
    const { map, participants, state } = setup('town', ['warden', 'wizard']);
    const ctx = { mapId: 'town', map, participants, enabled: true };
    run(state, ctx, 4000);
    expect(state.conversations).toHaveLength(1);
    stepChatter(state, { ...ctx, participants: participants.slice(0, 1) }, STEP);
    expect(state.conversations).toHaveLength(0);
  });

  it('never touches combat or progression state (pure function of walkers)', () => {
    const { map, participants, state } = setup('town', ['warden', 'wizard', 'priest']);
    const before = JSON.stringify(map.tiles);
    run(state, { mapId: 'town', map, participants, enabled: true }, 60_000);
    expect(JSON.stringify(map.tiles)).toBe(before);
  });
});
