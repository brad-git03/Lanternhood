export const NORMAL_BODY_RADIUS = 0.25;
export const SUMMON_BODY_RADIUS = 0.175;
export const BOSS_BODY_RADIUS = 0.35;

export interface BodyRadiusActor {
  anim: { footprintTiles?: number };
  summon?: unknown;
  boss?: unknown;
}

export function bodyRadius(actor: BodyRadiusActor): number {
  const fp = actor.anim.footprintTiles;
  if (fp !== undefined && fp > 1) return Math.max(NORMAL_BODY_RADIUS, fp * 0.42);
  if (actor.summon) return SUMMON_BODY_RADIUS;
  if (actor.boss) return BOSS_BODY_RADIUS;
  return NORMAL_BODY_RADIUS;
}
