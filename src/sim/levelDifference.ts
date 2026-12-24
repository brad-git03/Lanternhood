import type { Combatant, Encounter } from './encounter';

/** Percentages for [troop to monster, monster to troop]. */
export function levelGapDamagePct(gap: number): readonly [number, number] {
  if (gap >= 30) return [40, 300];
  if (gap >= 15) return [60, 200];
  if (gap >= 10) return [75, 125];
  if (gap >= 6) return [90, 110];
  return [100, 100];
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

export function combatLevelGapPct(
  enc: Encounter, attacker: Combatant | undefined, target: Combatant, releasedMonsterLevel?: number,
): number {
  if (attacker?.team === 'hero' && target.monsterLevel !== undefined) {
    return levelGapDamagePct(target.monsterLevel - troopLevel(enc, attacker))[0];
  }
  const monsterLevel = attacker?.monsterLevel ?? releasedMonsterLevel;
  if (target.team === 'hero' && monsterLevel !== undefined) {
    return levelGapDamagePct(monsterLevel - troopLevel(enc, target))[1];
  }
  return 100;
}

export function monsterCombatName(actor: Pick<Combatant, 'name' | 'monsterLevel'>): string {
  return actor.monsterLevel === undefined ? actor.name : `Lv. ${actor.monsterLevel} ${actor.name}`;
}
