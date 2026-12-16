import type { Combatant, Encounter } from './encounter';
import type { GridPoint } from './iso';
import { skillStatusEffect } from './statusEffects';

export const DIVINE_RETRIBUTION = 'crusader-divine-retribution';
export const DIVINE_WARD_STATUS = skillStatusEffect(DIVINE_RETRIBUTION);

export interface DivineWard {
  startedAt: number;
  endsAt: number;
  reductionPct: number;
}

const halfExtent = 1.5;

export function inDivineWard(center: GridPoint, point: GridPoint): boolean {
  const x = point.gx - center.gx;
  const y = point.gy - center.gy;
  return x >= -halfExtent && x < halfExtent && y >= -halfExtent && y < halfExtent;
}

export function activeDivineWard(enc: Encounter, caster: Combatant): DivineWard | undefined {
  const ward = caster.divineWard;
  if (!enc.winner && caster.hp > 0 && caster.state !== 'dead' && caster.state !== 'gone'
    && caster.state !== 'leaving' && ward && enc.timeMs < ward.endsAt) return ward;
}

export function divineWardProtection(enc: Encounter, ally: Combatant): DivineWard | undefined {
  if (ally.hp <= 0 || ally.state === 'dead' || ally.state === 'gone' || ally.state === 'leaving'
    || ally.summon || ally.sealOwner !== undefined) return;
  let best: DivineWard | undefined;
  for (const caster of enc.actors) {
    if (caster.team !== ally.team || !inDivineWard(caster.pos, ally.pos)) continue;
    const ward = activeDivineWard(enc, caster);
    if (ward && (!best || ward.reductionPct > best.reductionPct)) best = ward;
  }
  return best;
}
