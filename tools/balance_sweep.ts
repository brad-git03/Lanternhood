// Class balance sweep: measures every troop's damage against training dummies through the real
// fixed-step simulation, and checks 2-troop synergy for party-wide buffs and debuffs.
// Run: npx vite-node tools/balance_sweep.ts [--pairs] [--level N] [--seconds S]
import { createDummyArena, createDummyTarget, TRAINING_DUMMY_ANIM } from '../src/sim/dummyTest';
import { createEncounter, createTrainingTarget, stepEncounter, STEP_MS } from '../src/sim/encounter';
import { facingFromGridDelta } from '../src/sim/iso';
import { cellCenter, CRYPT_ROOM } from '../src/sim/room';
import { SKILLS } from '../src/sim/skills';
import { deriveStats, ROSTER } from '../src/sim/troops';

const args = process.argv.slice(2);
const arg = (name: string, def: number) => {
  const i = args.indexOf(name);
  return i >= 0 ? Number(args[i + 1]) : def;
};
const SKILL_LEVEL = arg('--level', 1);
const TROOP_LEVEL = arg('--troop-level', 1);
const SECONDS = arg('--seconds', 60);
const TARGETS = arg('--targets', 1);
const ATTR = arg('--attr', 0);

const CLASSES = ROSTER.map((t) => t.id);
const zeroAttrs = { str: ATTR, agi: ATTR, vit: ATTR, dex: ATTR, int: ATTR, luk: ATTR };
const levels: Record<string, number> = Object.fromEntries(SKILLS.map((s) => [s.id, s.kind === 'basic' ? 1 : SKILL_LEVEL]));
const stats = Object.fromEntries(ROSTER.map((t) => [t.id, deriveStats(t, zeroAttrs, undefined, undefined, undefined, undefined, TROOP_LEVEL)]));

interface Result { total: number; byActor: Record<string, number>; bySkill: Record<string, Record<string, number>> }

function run(party: string[], seed = 7): Result {
  const arena = createDummyArena(seed);
  const enc = createEncounter({
    id: TRAINING_DUMMY_ANIM.id, label: 'Sweep',
    warden: { pos: cellCenter(arena.troopSlots[0].gx, arena.troopSlots[0].gy), facing: 'ne' },
    waves: [],
  }, {
    room: {
      ...CRYPT_ROOM, id: 'dummytest', ...arena.grid,
      projection: { originX: arena.size * 32, originY: 0, halfW: 32, halfH: 16 },
      world: { width: arena.size * 64, height: arena.size * 32 },
    },
    seed, activeParty: party, heroStats: stats.warden, troopStats: stats as never, skillLevels: levels,
  });
  const main = createDummyTarget(arena);
  const dummies = [main];
  const offsets = [[1, 0], [0, 1], [1, 1], [-1, 0], [0, -1]];
  for (let i = 1; i < TARGETS; i++) {
    const [dx, dy] = offsets[i - 1];
    const d = createTrainingTarget(TRAINING_DUMMY_ANIM, cellCenter(arena.bossSpawn.gx + dx, arena.bossSpawn.gy + dy), 'sw');
    d.id = `${TRAINING_DUMMY_ANIM.id}-${i}`;
    dummies.push(d);
  }
  enc.actors.forEach((actor, i) => {
    const slot = arena.troopSlots[i];
    actor.pos = cellCenter(slot.gx, slot.gy);
    actor.facing = facingFromGridDelta(main.pos.gx - actor.pos.gx, main.pos.gy - actor.pos.gy, actor.facing);
  });
  for (const d of dummies) d.stats = { ...d.stats, element: 'neutral' } as typeof d.stats;
  enc.actors.push(...dummies);
  const ids = new Set(dummies.map((d) => d.id));
  const res: Result = { total: 0, byActor: {}, bySkill: {} };
  const steps = Math.round((SECONDS * 1000) / STEP_MS);
  let consumed = 0;
  for (let s = 0; s < steps; s++) {
    stepEncounter(enc, STEP_MS);
    for (; consumed < enc.events.length; consumed++) {
      const e = enc.events[consumed] as { type: string; target?: string; attacker?: string; source?: string; hpLost?: number; damage?: number; skillId?: string };
      if (e.type !== 'hit' && e.type !== 'bleed-tick') continue;
      if (!e.target || !ids.has(e.target)) continue;
      const who = (e.type === 'hit' ? e.attacker : e.source) ?? '?';
      const dmg = (e.type === 'hit' ? e.hpLost : e.damage) ?? 0;
      res.total += dmg;
      res.byActor[who] = (res.byActor[who] ?? 0) + dmg;
      const sk = (res.bySkill[who] ??= {});
      sk[e.skillId ?? 'basic'] = (sk[e.skillId ?? 'basic'] ?? 0) + dmg;
    }
  }
  return res;
}

const dps = (n: number) => +(n / SECONDS).toFixed(2);
const solo: Record<string, number> = {};
console.log(`# skill Lv${SKILL_LEVEL} troop Lv${TROOP_LEVEL} attrs ${ATTR} targets ${TARGETS} ${SECONDS}s`);
for (const id of CLASSES) {
  const r = run([id]);
  solo[id] = r.total;
  const parts = Object.entries(r.bySkill[id] ?? r.bySkill[Object.keys(r.bySkill)[0]] ?? {})
    .sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k.replace(`${id}-`, '')}:${dps(v)}`).join(' ');
  console.log(`${id.padEnd(10)} dps ${String(dps(r.total)).padStart(6)}  ${parts}`);
}
const vals = Object.values(solo).map(dps);
const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
console.log(`mean ${mean.toFixed(2)}  min ${Math.min(...vals)}  max ${Math.max(...vals)}`);

if (args.includes('--pairs')) {
  const rows: [string, number][] = [];
  for (let i = 0; i < CLASSES.length; i++) {
    for (let j = i + 1; j < CLASSES.length; j++) {
      const a = CLASSES[i], b = CLASSES[j];
      const r = run([a, b]);
      rows.push([`${a}+${b}`, r.total / (solo[a] + solo[b])]);
    }
  }
  rows.sort((x, y) => y[1] - x[1]);
  console.log('top pair synergy (pair dmg / sum of solos):');
  for (const [k, v] of rows.slice(0, 15)) console.log(`  ${k.padEnd(22)} ${v.toFixed(3)}`);
  const bestSagePair = rows.find(([pair]) => pair.split('+').includes('aegis-sage'));
  if (bestSagePair) console.log(`best Aegis Sage pair: ${bestSagePair[0]} ${bestSagePair[1].toFixed(3)}`);
}

// Marginal party DPS each class adds as the 5th troop, averaged over several 4-troop cores.
if (args.includes('--marginal')) {
  const cores = [
    ['warden', 'rogue', 'gunner', 'wizard'],
    ['crusader', 'samurai', 'archer', 'priest'],
    ['brawler', 'dragoon', 'ninja', 'alchemist'],
    ['merchant', 'reaper', 'archer', 'bard'],
  ];
  const coreTotals = cores.map((c) => run(c).total);
  const rows: [string, number, number][] = [];
  for (const id of CLASSES) {
    const gains = cores.flatMap((c, i) => (c.includes(id) ? [] : [run([...c, id]).total - coreTotals[i]]));
    const avg = gains.reduce((a, b) => a + b, 0) / gains.length;
    rows.push([id, dps(avg), dps(solo[id])]);
  }
  rows.sort((a, b) => b[1] - a[1]);
  console.log('marginal 5th-troop dps (vs own solo dps):');
  for (const [id, m, s] of rows) console.log(`  ${id.padEnd(10)} +${String(m).padStart(6)}  solo ${s}  x${(m / s).toFixed(2)}`);
}
