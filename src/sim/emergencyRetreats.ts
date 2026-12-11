import profiles from './emergencyRetreats.config.json';
import type { Direction } from './clips';
import type { GridPoint } from './iso';

export type RetreatMode = 'slide' | 'teleport' | 'glide' | 'roll' | 'dash' | 'vault' | 'diagonal';
export interface RetreatProfile {
  id: string;
  name: string;
  mode: RetreatMode;
  theme: string;
  distance: number;
  windup: number;
  travel: number;
  recovery: number;
}
export const RETREAT_BY_CLASS: Readonly<Partial<Record<string, RetreatProfile>>> =
  profiles as Record<string, RetreatProfile>;
export const RETREAT_BY_ID: Readonly<Partial<Record<string, RetreatProfile>>> =
  Object.fromEntries(Object.values(RETREAT_BY_CLASS).map((profile) => [profile!.id, profile]));
export const RETREAT_AUTO_RANGE = 1.6;

export interface EmergencyRetreat {
  profile: RetreatProfile;
  facing: Direction;
  from: GridPoint;
  to: GridPoint;
  elapsed: number;
  trail: number;
  arrived: boolean;
}

export function retreatProgress(retreat: EmergencyRetreat): number {
  const { windup, travel } = retreat.profile;
  return Math.max(0, Math.min(1, (retreat.elapsed - windup) / travel));
}
