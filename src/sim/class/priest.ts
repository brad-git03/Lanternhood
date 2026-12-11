// Priest kit (48x48, mage): wand caster with a fireball basic attack.
import priestKit from '../../../assets/characters/priest/modular/animation-and-equipment.json';
import type { SpellDef } from '../troops';
import { toCasterKit, type CasterKit, type RawCasterKit } from './caster';

/** Basic fireball: round(baseDamage + MATK × coefficient). Provisional balance values. */
export const PRIEST_FIREBALL: SpellDef = { id: 'priest-fireball', baseDamage: 3, matkCoefficient: 0.5, baseCastMs: 0 };

export const PRIEST_KIT: CasterKit = toCasterKit(priestKit as RawCasterKit, PRIEST_FIREBALL);
