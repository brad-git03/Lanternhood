import type { GridPoint, ScreenPoint } from './iso';
import { isEmergencyRetreatSkill, SKILL_BY_ID } from './skills';

export const FIELD_PRESETS = ['manual', 'hybrid', 'idle'] as const;
export type FieldPreset = typeof FIELD_PRESETS[number];

/** Reserved-skill sentinel used when aiming a Desktop basic attack. */
export const FIELD_BASIC_AIM = '__basic__';

export interface FieldAutomation {
  movement: boolean;
  basic: boolean;
  active: boolean;
  ultimate: boolean;
  skills: Record<string, boolean>;
}

export interface FieldControlPreferences {
  inputMode: 'controller' | 'desktop';
  targetSnap: boolean;
  quickCast: boolean;
  continuousAttack: boolean;
  preset: FieldPreset;
  leaderId: string | null;
  overrides: Partial<Record<FieldPreset, Record<string, Partial<FieldAutomation>>>>;
  joystick: { deadZone: number; size: number; opacity: number };
}

export interface FieldControl {
  leaderId: string | null;
  automation: FieldAutomation;
  movement: ScreenPoint;
  moveRoute?: GridPoint[];
  targetId: string | null;
  attackUntil: number;
  attackTargetId?: string;
  duelAttackAim?: GridPoint;
  attackPersist?: boolean;
  attackPursue?: boolean;
  reservedSkill: string | null;
  feedback: string;
}

export interface FieldSkillAim {
  point?: GridPoint;
  allyId?: string;
  enemyId?: string;
}

export function fieldPreferences(preset: FieldPreset): FieldControlPreferences {
  return { inputMode: 'controller', targetSnap: true, quickCast: false, continuousAttack: true, preset, leaderId: null, overrides: {}, joystick: { deadZone: 16, size: 100, opacity: 90 } };
}

export function normalizeFieldPreferences(raw: Partial<FieldControlPreferences> | undefined): FieldControlPreferences {
  const preset = FIELD_PRESETS.find((mode) => mode === raw?.preset) ?? 'idle';
  const overrides: FieldControlPreferences['overrides'] = {};
  for (const mode of FIELD_PRESETS) {
    const entries = raw?.overrides?.[mode];
    if (!entries || typeof entries !== 'object') continue;
    overrides[mode] = Object.fromEntries(Object.entries(entries).flatMap(([id, entry]) => {
      if (!entry || typeof entry !== 'object') return [];
      const clean: Partial<FieldAutomation> = {};
      for (const key of ['movement', 'basic', 'active', 'ultimate'] as const) {
        if (typeof entry[key] === 'boolean') clean[key] = entry[key];
      }
      if (entry.skills && typeof entry.skills === 'object') {
        clean.skills = Object.fromEntries(Object.entries(entry.skills)
          .filter(([skill, value]) => SKILL_BY_ID[skill]?.kind === 'active' && typeof value === 'boolean'));
      }
      return [[id, clean]];
    }));
  }
  const defaults = fieldPreferences(preset);
  const bounded = (value: number | undefined, fallback: number, min: number, max: number) =>
    typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, Math.round(value))) : fallback;
  return {
    inputMode: raw?.inputMode === 'desktop' ? 'desktop' : 'controller',
    targetSnap: typeof raw?.targetSnap === 'boolean' ? raw.targetSnap : true,
    quickCast: raw?.quickCast === true,
    continuousAttack: typeof raw?.continuousAttack === 'boolean' ? raw.continuousAttack : true,
    preset, leaderId: typeof raw?.leaderId === 'string' ? raw.leaderId : null, overrides,
    joystick: {
      deadZone: bounded(raw?.joystick?.deadZone, defaults.joystick.deadZone, 0, 40),
      size: bounded(raw?.joystick?.size, defaults.joystick.size, 80, 125),
      opacity: bounded(raw?.joystick?.opacity, defaults.joystick.opacity, 40, 100),
    },
  };
}

export function fieldAutomation(preferences: FieldControlPreferences, leaderId: string | null): FieldAutomation {
  const preset = preferences.preset;
  return {
    movement: preset === 'idle',
    basic: preset !== 'manual',
    active: preset === 'idle',
    ultimate: preset === 'idle',
    skills: {},
    ...(leaderId ? preferences.overrides[preset]?.[leaderId] : undefined),
  };
}

export function fieldSkillAutomatic(automation: FieldAutomation, id: string): boolean {
  if (isEmergencyRetreatSkill(id)) return automation.movement;
  const skill = SKILL_BY_ID[id];
  if (skill?.ultimate) return automation.ultimate;
  return automation.skills[id] ?? automation.active;
}

export function manualFieldMovement(control: FieldControl): boolean {
  return Boolean(control.moveRoute) || control.movement.x !== 0 || control.movement.y !== 0;
}

export function clearFieldInput(control: FieldControl): void {
  control.moveRoute = undefined;
  control.movement = { x: 0, y: 0 };
  control.attackUntil = 0;
  control.attackTargetId = undefined;
  control.duelAttackAim = undefined;
  control.attackPersist = false;
  control.attackPursue = false;
  control.reservedSkill = null;
}
