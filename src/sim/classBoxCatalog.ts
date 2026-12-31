import { CHARACTERS, type CharacterId } from './characters';

export const RANDOM_CLASS_BOXES = {
  'random-class-box': 'Random Class Box',
  'random-exclusive-class-box': 'Random Exclusive Class Box',
} as const;

export type RandomClassBoxId = keyof typeof RANDOM_CLASS_BOXES;

export const EXCLUSIVE_CLASS_IDS = [
  'reaper', 'samurai', 'necromancer', 'dragoon', 'gunner', 'fencer',
  'druid', 'cryomancer', 'ninja', 'crusader', 'aegis-sage',
] as const satisfies readonly CharacterId[];

const exclusiveClasses = new Set<string>(EXCLUSIVE_CLASS_IDS);

export function isExclusiveClass(id: string): boolean {
  return exclusiveClasses.has(id);
}

export function isRandomClassBox(id: string): id is RandomClassBoxId {
  return Object.hasOwn(RANDOM_CLASS_BOXES, id);
}

export function classBoxCharacterId(id: string): CharacterId | undefined {
  if (!id.endsWith('-class-box')) return undefined;
  const classId = id.slice(0, -'-class-box'.length);
  return Object.hasOwn(CHARACTERS, classId) ? classId as CharacterId : undefined;
}

export function classBoxItemName(id: string): string | undefined {
  if (isRandomClassBox(id)) return RANDOM_CLASS_BOXES[id];
  const classId = classBoxCharacterId(id);
  return classId ? CHARACTERS[classId].name + ' Class Box' : undefined;
}