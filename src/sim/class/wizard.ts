// Wizard kit (48x48, mage): wand caster with a fireball basic attack.
import wizardKit from '../../../assets/characters/wizard/modular/animation-and-equipment.json';
import type { SpellDef } from '../troops';
import { toCasterKit, type CasterKit } from './caster';

/** Basic fireball: round(baseDamage + MATK × coefficient). Provisional balance values. */
export const WIZARD_FIREBALL: SpellDef = { id: 'wizard-fireball', baseDamage: 3, matkCoefficient: 0.5, baseCastMs: 0 };

export const WIZARD_KIT: CasterKit = toCasterKit(wizardKit, WIZARD_FIREBALL);
