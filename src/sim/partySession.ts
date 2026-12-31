import type { Combatant, Encounter } from './encounter';
import { clearFieldInput, fieldAutomation, type FieldControlPreferences } from './fieldControls';

export interface PartySession {
  encounter: Encounter;
  controlPreferences?: FieldControlPreferences;
  defeated?: boolean;
  // Wild maps additionally maintain a marching formation between fights.
  march?: unknown;
  rejoinRoutes?: { clear(): void };
}

export function fieldParty(fe: PartySession): Combatant[] {
  return fe.encounter.actors.filter((actor) => actor.team === 'hero' && !actor.summon && actor.sealOwner === undefined);
}

export function nextFieldLeader(fe: PartySession): string | undefined {
  const party = fieldParty(fe);
  const index = party.findIndex(actor => actor.id === fe.encounter.fieldControl?.leaderId);
  for (let offset = 1; offset < party.length; offset++) {
    const actor = party[(index + offset) % party.length];
    if (availableLeader(actor)) return actor.id;
  }
}

function availableLeader(actor: Combatant): boolean {
  return actor.hp > 0 && actor.state !== 'dead' && actor.state !== 'gone' && !actor.exitPath;
}

export function selectFieldLeader(fe: PartySession, actorId: string | null): boolean {
  const control = fe.encounter.fieldControl;
  if (!control || !fe.controlPreferences || control.leaderId === actorId
    || (actorId !== null && !fieldParty(fe).some((actor) => actor.id === actorId && availableLeader(actor)))) return false;
  fe.encounter.queuedSkills = fe.encounter.queuedSkills.filter((request) => request.actorId !== control.leaderId);
  clearFieldInput(control);
  control.leaderId = actorId;
  control.targetId = null;
  control.feedback = '';
  control.automation = fieldAutomation(fe.controlPreferences, actorId);
  if ('march' in fe) fe.march = null;
  fe.rejoinRoutes?.clear();
  return true;
}

export function configureFieldControls(fe: PartySession, preferences: FieldControlPreferences): void {
  const control = fe.encounter.fieldControl;
  const modeChanged = fe.controlPreferences?.preset !== preferences.preset
    || fe.controlPreferences?.inputMode !== preferences.inputMode;
  fe.controlPreferences = preferences;
  if (!control) {
    const party = fieldParty(fe);
    const leaderId = (party.find((actor) => actor.id === preferences.leaderId && availableLeader(actor))
      ?? party.find(availableLeader))?.id ?? null;
    fe.encounter.fieldControl = {
      leaderId, automation: fieldAutomation(preferences, leaderId), movement: { x: 0, y: 0 },
      targetId: null, attackUntil: 0, reservedSkill: null, feedback: '',
    };
  } else {
    control.automation = fieldAutomation(preferences, control.leaderId);
    if (modeChanged) {
      clearFieldInput(control);
      fe.encounter.queuedSkills = fe.encounter.queuedSkills.filter((request) => request.actorId !== control.leaderId);
      if ('march' in fe) fe.march = null;
    }
  }
}

export function updateFieldLeader(fe: PartySession, party: readonly Combatant[] = fieldParty(fe)): void {
  const control = fe.encounter.fieldControl;
  if (!control) return;
  const index = party.findIndex((actor) => actor.id === control.leaderId);
  if (index >= 0 && availableLeader(party[index])) return;
  const next = [...party.slice(index + 1), ...party.slice(0, index + 1)].find(availableLeader);
  selectFieldLeader(fe, next?.id ?? null);
}

