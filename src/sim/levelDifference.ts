import type { Combatant, Encounter } from './encounter';

/** Minimum effective drop probability (0.001%) for any positive drop chance. */
export const MIN_DROP_CHANCE = 0.00001;

/** Player-facing summary of the Drop Level Factor brackets for tooltips and popovers. */
export const DROP_LEVEL_FACTOR_TOOLTIP = [
  'Drop Level Factor (normal monsters only; bosses & MVPs exempt):',
  '• 10 levels below to 5 levels above: 100%',
  '• 6 to 9 levels above: 90%',
  '• 10 to 14 levels above, or 11 to 14 below: 75%',
  '• 15 to 29 levels above: 60%',
  '• 30+ levels above, or 15+ below: 50%',
  'Uses the hero who dealt the most damage to each monster (0.001% floor).',
].join('\n');

/** Percentages for [troop to monster, monster to troop] at `gap = monsterLevel - troopLevel`. */
export function levelGapDamagePct(gap: number): readonly [number, number] {
  if (gap >= 30) return [40, 300];
  if (gap >= 15) return [60, 200];
  if (gap >= 10) return [75, 125];
  if (gap >= 6) return [90, 110];
  if (gap <= -30) return [100, 40];
  if (gap <= -15) return [100, 60];
  if (gap <= -10) return [100, 75];
  if (gap <= -6) return [100, 90];
  return [100, 100];
}

/**
 * Drop-rate percentage (50..100) for `levelDiff = playerLevel - monsterLevel`.
 * Safe farming range: 10 levels below (-10) to 5 levels above (+5) = 100%.
 */
export function levelGapDropPct(levelDiff: number): number {
  if (levelDiff >= 30) return 50;
  if (levelDiff >= 15) return 60;
  if (levelDiff >= 10) return 75;
  if (levelDiff >= 6) return 90;
  if (levelDiff >= -10) return 100;
  if (levelDiff >= -14) return 75;
  return 50;
}

/**
 * Apply server/stage scaling (capped at 100%), then the drop level factor
 * (floored at 0.001%), then player Drop Manual bonus (capped at 100%).
 */
export function effectiveDropRate(
  baseRate: number,
  serverMult = 1,
  dropFactorPct = 100,
  manualMult = 1,
): number {
  if (baseRate <= 0 || serverMult <= 0 || manualMult <= 0) return 0;
  const serverRate = Math.min(1, baseRate * serverMult);
  const penalized = Math.max(MIN_DROP_CHANCE, serverRate * (dropFactorPct / 100));
  return Math.min(1, penalized * manualMult);
}

/** Refresh the gap's level from saved progression without changing the combat stat snapshot. */
export function syncLevelGapTroopLevels(enc: Encounter, savedLevel: (id: string) => number | undefined): void {
  for (const actor of enc.actors) {
    if (actor.team === 'hero' && !actor.summon) actor.levelGapTroopLevel = savedLevel(actor.id);
  }
}

function troopLevel(enc: Encounter, troop: Combatant): number {
  const ownerId = troop.summon?.owner;
  const owner = ownerId ? enc.actors.find((actor) => actor.id === ownerId) : undefined;
  return owner?.levelGapTroopLevel ?? owner?.stats.troopLevel
    ?? troop.levelGapTroopLevel ?? troop.stats.troopLevel ?? 1;
}

/**
 * Return the level of the hero who receives loot credit for `monster`:
 * the hero who dealt the most HP damage (summons credited to owner; ties broken
 * by higher level), falling back to the highest-level living hero.
 */
export function lootLevelForMonster(enc: Encounter, monster: Combatant): number | undefined {
  const heroes = enc.actors.filter((actor) => actor.team === 'hero' && !actor.summon);
  if (heroes.length === 0) return undefined;

  const dmgMap = monster.damageByHero;
  if (dmgMap) {
    let bestHero: Combatant | undefined;
    let bestDmg = 0;
    let bestLevel = -1;
    for (const hero of heroes) {
      const dmg = dmgMap[hero.id] ?? 0;
      if (dmg <= 0) continue;
      const lvl = troopLevel(enc, hero);
      if (dmg > bestDmg || (dmg === bestDmg && lvl > bestLevel)) {
        bestHero = hero;
        bestDmg = dmg;
        bestLevel = lvl;
      }
    }
    if (bestHero) return bestLevel;
  }

  const livingHeroes = heroes.filter((hero) => hero.hp > 0 && hero.state !== 'dead');
  const pool = livingHeroes.length > 0 ? livingHeroes : heroes;
  let highest = troopLevel(enc, pool[0]);
  for (let i = 1; i < pool.length; i++) {
    const lvl = troopLevel(enc, pool[i]);
    if (lvl > highest) highest = lvl;
  }
  return highest;
}

/** Drop level factor percentage for a defeated monster (all bosses are exempt = 100%). */
export function monsterDropFactorPct(enc: Encounter, monster: Combatant): number {
  if (monster.boss !== null || monster.monsterLevel === undefined) return 100;
  const playerLevel = lootLevelForMonster(enc, monster);
  if (playerLevel === undefined) return 100;
  return levelGapDropPct(playerLevel - monster.monsterLevel);
}

export function combatLevelGapPct(
  enc: Encounter,
  attacker: Combatant | undefined,
  target: Combatant,
  releasedMonsterLevel?: number,
  releasedMonsterBoss?: boolean,
): number {
  if (attacker?.team === 'hero' && target.monsterLevel !== undefined) {
    return levelGapDamagePct(target.monsterLevel - troopLevel(enc, attacker))[0];
  }
  const monsterLevel = attacker?.monsterLevel ?? releasedMonsterLevel;
  if (target.team === 'hero' && monsterLevel !== undefined) {
    const gap = monsterLevel - troopLevel(enc, target);
    const isBoss = attacker ? attacker.boss !== null : Boolean(releasedMonsterBoss);
    if (gap < 0 && isBoss) return 100;
    return levelGapDamagePct(gap)[1];
  }
  return 100;
}

export function monsterCombatName(actor: Pick<Combatant, 'name' | 'monsterLevel'>): string {
  return actor.monsterLevel === undefined ? actor.name : `Lv. ${actor.monsterLevel} ${actor.name}`;
}
