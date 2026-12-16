export const NEW_SKILL_IDS = [
  'ninja-ninpou-flame',
  'gunner-gunners-determination',
  'dragoon-dragons-blood',
  'priest-silenctum',
  'aegis-sage-volcano',
  'aegis-sage-deluge',
  'aegis-sage-gale',
  'archer-double-strafing',
  'wizard-jupitel-blast',
  'brawler-grand-slam',
  'alchemist-potion-pitcher',
  'fencer-disarming-thrust',
  'druid-guardian-of-thorns',
  'necromancer-grave-eruption',
  'cryomancer-frostbite-chain',
] as const;
export const NEW_ACTIVE_IDS: ReadonlySet<string> = new Set([...NEW_SKILL_IDS.filter((id) => id !== 'dragoon-dragons-blood'), 'bard-lullaby']);
