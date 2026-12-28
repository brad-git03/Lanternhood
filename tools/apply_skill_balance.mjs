// Skill balance pass for 5-troop parties (Dec 2026). Idempotent: sets values by key, so it can be
// re-run after other tools rewrite the skill configs. Usage: node tools/apply_skill_balance.mjs [projectRoot] [--code]
// Rationale per change: docs/SKILL_BALANCE.md.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const root = args.find((a) => !a.startsWith('--')) ?? process.cwd();
// The CODE patches below date from the Dec 6 pass and predate later encounter.ts edits; they only run
// with --code, and insertions are skipped when their new text is already there.
const withCode = args.includes('--code');
const sim = (f) => join(root, 'src', 'sim', f);

// skills.combat.config.json: path -> value
const COMBAT = {
  // Dragoon: every active was a high-multiplier AoE that also fires on a single target.
  'dragoon-skyward-leap.damage.atkMul': 1.25,
  'dragoon-piercing-skewer.damage.atkMul': 1.0,
  'dragoon-dragonrend-sweep.damage.atkMul': 1.05,
  'dragoon-impale.damage.critDamageBonusPct': 25,
  // Archer: Volley out-damaged every other pack skill; Eagle Eye was effectively always on.
  'archer-volley.damage.atkMul': 0.45,
  'archer-piercing-shot.damage.atkMul': 1.1,
  'archer-eagle-eye.extra.bonusPct': 10,
  'archer-eagle-eye.extra.maxBonusPct': 20,
  // Brawler: Spinning Kick no longer fires as a single-target filler.
  'brawler-spinning-kick.damage.atkMul': 0.85,
  'brawler-spinning-kick.trigger.minTargets': 2,
  'brawler-charging-wave.damage.atkMul': 0.85,
  // Samurai
  'samurai-heartseeker.damage.critDamageBonusPct': 25,
  // Gunner
  'gunner-armor-piercing-round.damage.atkMul': 1.35,
  'gunner-bullet-rain.damage.atkMul': 0.95,
  'gunner-quick-reload.extra.cooldownReductionMs': 1000,
  // Reaper: per-crit refund to every cooldown fed on any crit source (Hymn, Steady Aim, LUK).
  'reaper-grim-momentum.extra.cooldownRefundMs': 700,
  // Wizard: cast time grew with skill level, so upgrades made the Wizard slower.
  'wizard-firebolt.damage.base': 8,
  'wizard-firebolt.damage.matkMul': 1.25,
  'wizard-firebolt.speed.castMsPerLevel': 0,
  'wizard-storm-rain.speed.baseCastMs': 2200,
  'wizard-storm-rain.speed.castMsPerLevel': 0,
  // Alchemist: DPS hybrid that out-healed the Priest and under-damaged everyone.
  'alchemist-flask-toss.damage.matkMul': 0.8,
  'alchemist-miasma-pool.damage.base': 4,
  'alchemist-tonic-toss.damage.matkMul': 0.75,
  'alchemist-tonic-toss.trigger.allyHpBelow': 0.6,
  // Bard: Hymn of Focus values live in statusEffects.ts (its modifiers override JSON extras).
  // Rogue: Lethality trimmed every cooldown on each crit; crit buffs made it a loop.
  'rogue-lethality.extra.cooldownReductionMs': 300,
  // Dec 7 pass: long-run scaling and early outliers (docs/SKILL_BALANCE.md).
  // maxHp weights counted level growth, gear and potions; VIT is the stat the player chooses.
  'dragoon-skyward-leap.scaling': { str: 1.5, vit: 1.5 },
  'dragoon-piercing-skewer.scaling': { str: 1.5, vit: 1.5 },
  'dragoon-dragonrend-sweep.scaling': { str: 1.5, vit: 1.5 },
  'dragoon-tailwind-stride.scaling': { str: 1.5, vit: 1.5 },
  'dragoon-impale.scaling': { str: 1.5, vit: 1.5 },
  'crusader-enrage-call.scaling': { vit: 4 },
  'crusader-judgement-smite.scaling': { vit: 4 },
  'crusader-bastion-of-faith.scaling': { vit: 4 },
  'crusader-shield-slam.scaling': { vit: 4 },
  'crusader-consecrated-ground.scaling': { vit: 4 },
  'crusader-divine-intervention.scaling': { vit: 4 },
  'crusader-retribution.scaling': { vit: 4 },
  // Aegis Sage damage never grew with MATK.
  'aegis-sage-arcane-downpour.scaling': { magicAttack: 2 },
  'aegis-sage-runic-imprisonment.scaling': { magicAttack: 2 },
  'aegis-sage-aegis-ward.scaling': { magicAttack: 2 },
  'alchemist-volatile-flask.damage.matkMul': 0.55,
  'brawler-combo-rhythm.damage.atkMul': 0.25,
  'rogue-venom-coating.damage.atkMul': 0.7,
  'rogue-venom-coating.scaling': { str: 3, agi: 1.5 },
  'rogue-fan-of-knives.damage.atkMul': 0.85,
  'rogue-fan-of-knives.scaling': { str: 3, agi: 1.5 },
  'samurai-triple-slash.damage.atkMul': 0.45,
  'wizard-meteor-storm.damage.matkMul': 0.5,
  // Each Combo Rhythm proc cut every cooldown by 1 s, which kept Flurry of Blows nearly always up.
  'brawler-combo-rhythm.extra.cooldownReductionMs': 400,
  'wizard-storm-rain.damage.matkMul': 0.38,
  'brawler-flurry-of-blows.damage.atkMul': 0.45,
  'samurai-crimson-iaido.damage.atkMul': 1.3,
  // Dec 28 pass: Lanternhood mage MATK scaling and Warden Lv 1 smoothing.
  'cryomancer-frost-lance.scaling': { magicAttack: 1.2 },
  'cryomancer-frozen-ground.scaling': { magicAttack: 1.2 },
  'cryomancer-ice-prison.scaling': { magicAttack: 1.2 },
  'cryomancer-glacial-burst.scaling': { magicAttack: 1.2 },
  'cryomancer-frostbite-chain.scaling': { magicAttack: 1.2 },
  'necromancer-corpse-explosion.scaling': { magicAttack: 2 },
  'necromancer-soul-curse.scaling': { magicAttack: 2 },
  'necromancer-bone-prison.scaling': { magicAttack: 2 },
  'necromancer-grave-eruption.scaling': { magicAttack: 2 },
  'druid-entangling-roots.scaling': { magicAttack: 1.5 },
  'warden-tempered-strike.damage.atkMul': 2.0,
  'warden-sweeping-cut.damage.atkMul': 1.15,
  'warden-moon-slice.damage.atkMul': 1.25,
};

// char_status.config.json: path -> value
const CHAR = {
  // Alchemist damage is all MATK; as 'ranged' it gained no MATK per level.
  'alchemist.role': 'mage',
  'fencer.base.damage': 5,
  // Fencer basic thrusts out-damaged other melee basics; slow the swing rather than weaken skills.
  'fencer.base.recoveryMs': 850,
  'fencer.base.attackSpeedPct': -42,
  // Rogue and Alchemist led every class at level 1.
  'rogue.base.damage': 6,
  'rogue.base.attackSpeedPct': -38,
  'rogue.base.critChancePct': 10,
  'rogue.base.flee': 12,
  'brawler.base.attackSpeedPct': -38,
  'brawler.base.critChancePct': 6,
  'ninja.base.critChancePct': 10,
  'ninja.base.flee': 12,
  'warden.base.attackSpeedPct': -45,
  'crusader.base.attackSpeedPct': -45,
  'merchant.base.attackSpeedPct': -45,
  'dragoon.base.attackSpeedPct': -45,
  'reaper.base.attackSpeedPct': -45,
  'wizard.base.attackSpeedPct': -50,
  'wizard.base.magicAttack': 9,
  'priest.base.attackSpeedPct': -50,
  'bard.base.attackSpeedPct': -50,
  'alchemist.base.attackSpeedPct': -50,
  'alchemist.base.magicAttack': 6,
  'aegis-sage.base.attackSpeedPct': -50,
  'druid.base.attackSpeedPct': -50,
  'druid.base.magicAttack': 6,
  'druid.base.recoveryMs': 750,
  'necromancer.base.attackSpeedPct': -50,
  'cryomancer.base.attackSpeedPct': -50,
};

// skills.config.json: path -> value
const CATALOG = {
  'dragoon-piercing-skewer.cooldownMs': 7500,
  'archer-volley.cooldownMs': 9000,
  'alchemist-tonic-toss.cooldownMs': 9000,
  // Merchant's mark was up ~60% of the time and amplified the whole party.
  'merchant-appraise-weakness.cooldownMs': 10000,
};

// statusEffects.ts: skill id -> { value?, modifiers? }
const STATUS = {
  'merchant-appraise-weakness': { value: 20, durationMs: 4000 },
  'merchant-heavy-overhead': { value: 12, modifiers: { maxBonusPct: 20 } },
  'samurai-death-mark': { value: 18 },
  'archer-marked-prey': { value: 12 },
  'bard-battle-song': { value: 15, durationMs: 4000, modifiers: { attackSpeedPct: 15, castSpeedPct: 15 } },
  'bard-discord': { value: 12 },
  'bard-lullaby': { value: 15, modifiers: { maxReductionPct: 25 } },
  // Hymn now grants crit chance (it used to overwrite Battle Song with attack speed).
  'bard-hymn-of-focus': { value: 10, modifiers: { critChancePct: 10, maxCritChancePct: 15 } },
  'samurai-blade-rhythm': { value: 15 },
  'alchemist-alchemical-haste': { value: 20 },
  'dragoon-tailwind-stride': { value: 20 },
  'wizard-storm-rain': { value: 20 },
  'crusader-enrage-call': { value: 0.2 },
  'rogue-evasion': { modifiers: { maxReduction: 0.4 } },
  'warden-lantern-guard': { modifiers: { maxReduction: 0.6 } },
  'fencer-duelists-precision': { value: 5 },
};

function setPath(obj, path, value, file) {
  const keys = path.split('.');
  let o = obj;
  for (const k of keys.slice(0, -1)) {
    if (o[k] === undefined) {
      if (o === obj) throw new Error(`${file}: unknown skill ${k}`);
      o[k] = {};
    }
    o = o[k];
  }
  const before = o[keys.at(-1)];
  o[keys.at(-1)] = value;
  return JSON.stringify(before) === JSON.stringify(value) ? 0 : 1;
}

function patchJson(file, changes) {
  const json = JSON.parse(readFileSync(file, 'utf8'));
  let n = 0;
  for (const [path, value] of Object.entries(changes)) n += setPath(json, path, value, file);
  if (n) writeFileSync(file, `${JSON.stringify(json, null, 2)}\n`);
  return n;
}

function patchStatus(file) {
  let src = readFileSync(file, 'utf8');
  let n = 0;
  for (const [id, change] of Object.entries(STATUS)) {
    const re = new RegExp(`^(\\s*'${id}': \\{.*)$`, 'm');
    const m = src.match(re);
    if (!m) throw new Error(`statusEffects.ts: no entry for ${id}`);
    let line = m[1];
    if (change.value !== undefined) line = line.replace(/value: [-\d.]+/, `value: ${change.value}`);
    if (change.durationMs !== undefined) line = line.replace(/durationMs: \d+/, `durationMs: ${change.durationMs}`);
    for (const [k, v] of Object.entries(change.modifiers ?? {})) {
      line = line.replace(new RegExp(`\\b${k}: [-\\d.]+`), `${k}: ${v}`);
    }
    if (line !== m[1]) { src = src.replace(m[1], line); n++; }
  }
  if (n) writeFileSync(file, src);
  return n;
}

// Code patches: [file, before, after]. Skipped when `after` is already present.
const CAPS_BLOCK = `/**
 * Hard ceilings for effects that reach other troops or stack across a party. Skill levels scale
 * magnitudes by +15% per level, so without these a Level 10 support skill would multiply a whole
 * 5-troop party. See docs/SKILL_BALANCE.md.
 */
export const SKILL_CAPS = {
  /** Highest damage-taken mark on one enemy (Appraise, Heavy Overhead, Marked Prey, Death Mark). */
  weaknessPct: 30,
  /** Highest outgoing-damage cut on one enemy (Discord, Resonant Chord, Lullaby, Bribe, Lantern Flare). */
  discordPct: 30,
  /** Battle Song's party attack and cast speed. */
  partyHastePct: 30,
  /** All skill haste on one troop added together (Battle Song, Blade Rhythm, Alchemical Haste, Quickstep). */
  skillHastePct: 50,
  /** Extra crit damage from Impale or Heartseeker. */
  critDamageBonusPct: 50,
  /** Per-roll freeze chance from skills (Storm Rain). */
  freezeChancePct: 40,
  /** Crusader Enrage Call damage reduction. */
  tauntDr: 0.4,
  /** Cooldown refunded by one Grim Momentum crit. */
  grimMomentumMs: 1000,
  /** Cooldown trimmed by one Quick Reload trigger. */
  quickReloadMs: 1500,
} as const;

export const UNDEAD`;

const CODE = [
  ['combatSkills.ts', 'export const UNDEAD', CAPS_BLOCK],
  ['encounter.ts',
    'skillPower, skillBuildMultiplier, type SkillSpread, UNDEAD,\n} from \'./combatSkills\';',
    'skillPower, skillBuildMultiplier, type SkillSpread, UNDEAD, SKILL_CAPS,\n} from \'./combatSkills\';'],
  ['encounter.ts',
    '  songBuff?: { attackSpeedPct: number; castSpeedPct: number; untilMs: number } | null;\n',
    '  songBuff?: { attackSpeedPct: number; castSpeedPct: number; untilMs: number } | null;\n  /** Hymn of Focus: bonus crit chance. */\n  focusBuff?: { critChancePct: number; untilMs: number } | null;\n'],
  ['encounter.ts',
    '(1 - attacker.discordDebuff.reductionPct / 100)',
    '(1 - Math.min(SKILL_CAPS.discordPct, attacker.discordDebuff.reductionPct) / 100)'],
  ['encounter.ts',
    'const weaknessPct = Math.max(appraisal, preyMark, samuraiMark);',
    'const weaknessPct = Math.min(SKILL_CAPS.weaknessPct, Math.max(appraisal, preyMark, samuraiMark));'],
  ['encounter.ts',
    'rollCritical(enc, { critChancePct: offense.critChancePct + steadyAimBonus })',
    'rollCritical(enc, { critChancePct: offense.critChancePct + steadyAimBonus + focusCritBonus })'],
  ['encounter.ts',
    '  const eligible = (!secondary || secondaryCanCrit)',
    '  const focusCritBonus = attacker?.focusBuff && enc.timeMs <= attacker.focusBuff.untilMs ? attacker.focusBuff.critChancePct : 0;\n  const eligible = (!secondary || secondaryCanCrit)'],
  ['encounter.ts',
    'Math.round(SKILL_TUNING.impale.critBonusPct * attacker!.skillPower[\'dragoon-impale\'])',
    'Math.min(SKILL_CAPS.critDamageBonusPct, Math.round(SKILL_TUNING.impale.critBonusPct * attacker!.skillPower[\'dragoon-impale\']))'],
  ['encounter.ts',
    'Math.round(SKILL_TUNING.heartseeker.critBonusPct * attacker!.skillPower[\'samurai-heartseeker\'])',
    'Math.min(SKILL_CAPS.critDamageBonusPct, Math.round(SKILL_TUNING.heartseeker.critBonusPct * attacker!.skillPower[\'samurai-heartseeker\']))'],
  ['encounter.ts',
    'const red = Math.round(SKILL_TUNING.grimMomentum.cooldownRefundMs * attacker.skillPower[\'reaper-grim-momentum\']);',
    'const red = Math.min(SKILL_CAPS.grimMomentumMs, Math.round(SKILL_TUNING.grimMomentum.cooldownRefundMs * attacker.skillPower[\'reaper-grim-momentum\']));'],
  ['encounter.ts',
    'status.value > 0 ? Math.min(100, status.value * power) : 100',
    'status.value > 0 ? Math.min(SKILL_CAPS.freezeChancePct, status.value * power) : 100'],
  ['encounter.ts',
    '          attackSpeedPct: Math.round(t.attackSpeedPct * p),\n          castSpeedPct: Math.round(t.castSpeedPct * p),',
    '          attackSpeedPct: Math.min(SKILL_CAPS.partyHastePct, Math.round(t.attackSpeedPct * p)),\n          castSpeedPct: Math.min(SKILL_CAPS.partyHastePct, Math.round(t.castSpeedPct * p)),'],
  ['encounter.ts',
    'ally.songBuff = { attackSpeedPct: Math.min(t.maxCritChancePct, Math.round(t.critChancePct * p)), castSpeedPct: 0, untilMs };',
    'ally.focusBuff = { critChancePct: Math.min(t.maxCritChancePct, Math.round(t.critChancePct * p)), untilMs };'],
  ['encounter.ts',
    '          if (e.attack) e.attack = null;',
    '          if (e.attack && e.boss === null) e.attack = null;'],
  ['encounter.ts',
    'actor.crusaderDr = { reduction: Math.min(0.6, t.damageReduction * p), untilMs };',
    'actor.crusaderDr = { reduction: Math.min(SKILL_CAPS.tauntDr, t.damageReduction * p), untilMs };'],
  ['encounter.ts',
    'const red = Math.round(SKILL_TUNING.quickReload.cooldownReductionMs * actor.skillPower[\'gunner-quick-reload\']);',
    'const red = Math.min(SKILL_CAPS.quickReloadMs, Math.round(SKILL_TUNING.quickReload.cooldownReductionMs * actor.skillPower[\'gunner-quick-reload\']));'],
  ['encounter.ts',
    'const bonusSpeed = (song?.attackSpeedPct ?? 0) + (actor.archerPoisePct ?? 0) + (actor.bladeRhythm?.speedPct ?? 0) + (actor.alchemistHaste?.speedPct ?? 0);',
    'const bonusSpeed = Math.min(SKILL_CAPS.skillHastePct, (song?.attackSpeedPct ?? 0) + (actor.archerPoisePct ?? 0) + (actor.bladeRhythm?.speedPct ?? 0) + (actor.alchemistHaste?.speedPct ?? 0));'],
  // Tests that pinned the old numbers.
  ['combatSkills.test.ts',
    `  it('computes Storm Rain (3s + 0.5s/lvl) and Firebolt (2s + 0.3s/lvl) cast times, reduced by Cast Speed', () => {
    expect(skillBaseCastMs('wizard-storm-rain', 1)).toBe(3000);
    expect(skillBaseCastMs('wizard-storm-rain', 3)).toBe(4000);
    expect(skillBaseCastMs('wizard-firebolt', 1)).toBe(2000);
    expect(skillBaseCastMs('wizard-firebolt', 4)).toBe(2900);
    expect(skillCastMs('wizard-storm-rain', 1, 25)).toBe(2400);`,
    `  it('computes Storm Rain (2.2s) and Firebolt (2s) cast times at every level, reduced by Cast Speed', () => {
    expect(skillBaseCastMs('wizard-storm-rain', 1)).toBe(2200);
    expect(skillBaseCastMs('wizard-storm-rain', 3)).toBe(2200);
    expect(skillBaseCastMs('wizard-firebolt', 1)).toBe(2000);
    expect(skillBaseCastMs('wizard-firebolt', 4)).toBe(2000);
    expect(skillCastMs('wizard-storm-rain', 1, 25)).toBe(1760);`],
  ['combatSkills.test.ts',
    `    expect(wiz.attack?.castMs).toBe(2300);`,
    `    expect(wiz.attack?.castMs).toBe(2000);`],
  ['combatSkills.test.ts',
    `    expect(rel.t - start.t).toBeGreaterThanOrEqual(2300 - 1e-6);
    expect(rel.t - start.t).toBeLessThan(2300 + 17);

    // With 25 DEX (+25% cast speed), 2300ms becomes 1840ms.`,
    `    expect(rel.t - start.t).toBeGreaterThanOrEqual(2000 - 1e-6);
    expect(rel.t - start.t).toBeLessThan(2000 + 17);

    // With 25 DEX (+25% cast speed), 2000ms becomes 1600ms.`],
  ['combatSkills.test.ts',
    `    expect(fastRel.t - fastStart.t).toBeGreaterThanOrEqual(1840 - 1e-6);
    expect(fastRel.t - fastStart.t).toBeLessThan(1840 + 17);`,
    `    expect(fastRel.t - fastStart.t).toBeGreaterThanOrEqual(1600 - 1e-6);
    expect(fastRel.t - fastStart.t).toBeLessThan(1600 + 17);`],
  ['combatSkills.test.ts',
    `  it('Storm Rain channels 3s + 0.5s/lvl before placing the storm mark', () => {`,
    `  it('Storm Rain channels 2.2s before placing the storm mark', () => {`],
  ['combatSkills.test.ts',
    `    expect(actor(enc, 'wizard').attack?.castMs).toBe(3500);
    run(enc, (e) => ofType(e, 'storm-mark').length > 0);
    const mark = ofType(enc, 'storm-mark')[0];
    expect(mark.t - start.t).toBeGreaterThanOrEqual(3500 - 1e-6);
    expect(mark.t - start.t).toBeLessThan(3500 + 17);`,
    `    expect(actor(enc, 'wizard').attack?.castMs).toBe(2200);
    run(enc, (e) => ofType(e, 'storm-mark').length > 0);
    const mark = ofType(enc, 'storm-mark')[0];
    expect(mark.t - start.t).toBeGreaterThanOrEqual(2200 - 1e-6);
    expect(mark.t - start.t).toBeLessThan(2200 + 17);`],
  ['combatSkills.test.ts',
    `  it('Battle Song: applies +20 pp Attack Speed and Cast Speed to living party for 5 s', () => {`,
    `  it('Battle Song: applies +15 pp Attack Speed and Cast Speed to living party for 4 s', () => {`],
  ['combatSkills.test.ts',
    `    expect(actor(enc, 'warden').songBuff).toMatchObject({ attackSpeedPct: 20, castSpeedPct: 20 });
    expect(actor(enc, 'bard').songBuff!.untilMs - ev.t).toBe(5000);`,
    `    expect(actor(enc, 'warden').songBuff).toMatchObject({ attackSpeedPct: 15, castSpeedPct: 15 });
    expect(actor(enc, 'bard').songBuff!.untilMs - ev.t).toBeCloseTo(4000, 6);`],
  ['combatSkills.test.ts',
    `  it('Discord: releases a purple pulse that deals MATK-scaled damage and cuts enemy damage by 15%', () => {`,
    `  it('Discord: releases a purple pulse that deals MATK-scaled damage and cuts enemy damage by 12%', () => {`],
  ['combatSkills.test.ts',
    `    expect(debuffed.discordDebuff).toMatchObject({ reductionPct: 15 });

    // Enemy hit while debuffed has outgoing damage reduced by 15% (20 -> 17).`,
    `    expect(debuffed.discordDebuff).toMatchObject({ reductionPct: 12 });

    // Enemy hit while debuffed has outgoing damage reduced by 12% (20 -> 18).`],
  ['combatSkills.test.ts',
    `    expect(enemyHit.damage).toBe(17);`,
    `    expect(enemyHit.damage).toBe(18);`],
  ['combatSkills.test.ts',
    `  it('Appraise Weakness: marks highest-HP enemy for 5 s and boosts incoming hit damage by 25%', () => {`,
    `  it('Appraise Weakness: marks highest-HP enemy for 4 s and boosts incoming hit damage by 20%', () => {`],
  ['combatSkills.test.ts',
    `    expect(mark.untilMs - mark.t).toBe(SKILL_TUNING.appraiseWeakness.durationMs);`,
    `    expect(mark.untilMs - mark.t).toBeCloseTo(SKILL_TUNING.appraiseWeakness.durationMs, 6);`],
  ['skills.test.ts',
    `    expect(skillBaseCastMs('wizard-storm-rain', 2)).toBe(3500);`,
    `    expect(skillBaseCastMs('wizard-storm-rain', 2)).toBe(2200);`],
];

function patchCode() {
  let n = 0;
  const files = new Map();
  for (const [file, rawBefore, rawAfter] of CODE) {
    const path = sim(file);
    let src = files.get(path) ?? readFileSync(path, 'utf8');
    // Match the file's line endings (several sim files are CRLF).
    const eol = (t) => (src.includes('\r\n') ? t.replace(/\r?\n/g, '\r\n') : t);
    const before = eol(rawBefore);
    const after = eol(rawAfter);
    const added = after.includes(before) ? after.replace(before, '').trim() : '';
    if (src.includes(after) || (added && src.includes(added))) { files.set(path, src); continue; }
    // Code has moved on since some patches were written; report them instead of aborting.
    if (!src.includes(before)) {
      console.warn(`${file}: anchor not found, skipped: ${before.split(/\r?\n/)[0].trim()}`);
      files.set(path, src);
      continue;
    }
    src = src.replace(before, after);
    files.set(path, src);
    n++;
  }
  for (const [path, src] of files) writeFileSync(path, src);
  return n;
}

const counts = {
  combat: patchJson(sim('skills.combat.config.json'), COMBAT),
  catalog: patchJson(sim('skills.config.json'), CATALOG),
  characters: patchJson(sim('char_status.config.json'), CHAR),
  status: patchStatus(sim('statusEffects.ts')),
  code: withCode ? patchCode() : 'skipped (pass --code)',
};
console.log('skill balance applied', counts);
