import { describe, expect, it } from 'vitest';
import { createEncounter, stepEncounter, type Encounter, type EncounterEvent } from './encounter';
const cellCenter = (gx: number, gy: number) => ({ gx: gx + 0.5, gy: gy + 0.5 });
import { createTroopProgress } from './progression';
import { SHADOW_CLONE_TECHNIQUE, THUNDER_SEAL } from './ninjaSkills';

const advance = (e: Encounter, ms: number) => {
  const end = e.timeMs + ms;
  while (e.timeMs < end) stepEncounter(e);
};

function makeNinjaEncounter(enemyCount = 1, activeSkills: string[] = [SHADOW_CLONE_TECHNIQUE, THUNDER_SEAL, 'ninja-shadow-star', 'ninja-ninpou-flame']) {
  const waves = [
    Array.from({ length: enemyCount }, (_, i) => ({
      id: `foe-${i + 1}`,
      kind: 'skeleton' as const,
      pos: cellCenter(2 + (i === 1 ? 1 : 0), -1),
      facing: 'sw' as const,
      stats: { maxHp: 5000, def: 0, flee: 0, moveSpeed: 0, damage: 1, aggroRange: 0, element: 'neutral' as const },
    })),
  ];
  const enc = createEncounter(
    {
      id: 'test-ninja-rework',
      label: 'ninja rework test',
      warden: { pos: cellCenter(-3, 3), facing: 'ne' },
      troops: [{ id: 'ninja', pos: cellCenter(0, -1), facing: 'se' }],
      waves,
    },
    {
      seed: 17,
      skillLevels: Object.fromEntries(activeSkills.map((s) => [s, 1])),
      equippedActiveSkills: { ninja: activeSkills },
    },
  );
  // Remove Warden so only Ninja acts cleanly in the test
  enc.actors = enc.actors.filter((a) => a.id !== 'warden');
  const ninja = enc.actors.find((a) => a.id === 'ninja')!;
  ninja.stats.damage = 200;
  ninja.stats.magicAttack = 100;
  ninja.stats.critChancePct = 0;
  ninja.stats.hit = 999;
  ninja.stats.skillDamagePct = 0;
  ninja.stats.rangedDamagePct = 0;
  ninja.mp = 200;
  ninja.stats.maxMp = 200;
  const enemies = enc.actors.filter((a) => a.team !== ninja.team);
  for (const foe of enemies) {
    foe.stats.element = 'neutral';
    foe.stats.def = 0;
    foe.stats.mdef = 0;
  }
  return { enc, ninja, enemies };
}

describe('Ninja skill rework (Shadow Clone Technique & Ninpou: Thunder Seal)', () => {
  it('auto-migrates legacy Kunai Barrage and Shuriken Sparks saves', () => {
    const prog = createTroopProgress({
      activeSkillSlots: ['ninja-kunai-barrage', 'ninja-shuriken-sparks', null, null],
    });
    expect(prog.activeSkillSlots[0]).toBe(SHADOW_CLONE_TECHNIQUE);
    expect(prog.activeSkillSlots[1]).toBe(THUNDER_SEAL);
  });

  it('summons 2 Shadow Clones that echo attacks for 2x25% ATK Shadow damage (no crit, max 5 replications)', () => {
    const { enc, ninja, enemies } = makeNinjaEncounter(1, [SHADOW_CLONE_TECHNIQUE]);
    advance(enc, 7000);

    expect(enc.events.some((e) => e.type === 'shadow-clone-summon' && e.actor === ninja.id)).toBe(true);
    const echoes = enc.events.filter((e) => e.type === 'shadow-clone-echo' && e.source === ninja.id);
    expect(echoes.length).toBeGreaterThanOrEqual(1);
    expect(echoes.length).toBeLessThanOrEqual(5);

    const cloneHits = enc.events.filter(
      (e): e is Extract<EncounterEvent, { type: 'hit' }> =>
        e.type === 'hit' && e.skillId === SHADOW_CLONE_TECHNIQUE && e.target === enemies[0].id,
    );
    expect(cloneHits.length).toBe(echoes.length * 2);
    expect(cloneHits.every((h) => h.element === 'shadow' && !h.critical && h.hpLost === 50)).toBe(true);
  });

  it('applies Thunder Seal (135% ATK Wind + 20% slow) and triggers Shadow Discharge (+110% ATK Shadow) with Shadow Star', () => {
    const { enc, enemies } = makeNinjaEncounter(1, [THUNDER_SEAL, 'ninja-shadow-star']);
    advance(enc, 4500);

    expect(enc.events.some((e) => e.type === 'thunder-seal-cast' && e.target === enemies[0].id)).toBe(true);
    const discharge = enc.events.find((e) => e.type === 'thunder-seal-reaction' && e.kind === 'shadow-discharge');
    expect(discharge).toBeDefined();
    expect(enemies[0].thunderSeal).toBeNull();
    expect(enemies[0].bleed).not.toBeNull();

    const sealHits = enc.events.filter(
      (e): e is Extract<EncounterEvent, { type: 'hit' }> =>
        e.type === 'hit' && e.skillId === THUNDER_SEAL && e.target === enemies[0].id,
    );
    expect(sealHits.map((h) => ({ el: h.element, hp: h.hpLost, crit: h.critical }))).toEqual([
      { el: 'wind', hp: 135, crit: false },
      { el: 'shadow', hp: 110, crit: false },
    ]);
  });

  it('prioritizes Ninpou Flame on clustered sealed enemies to trigger Overload (+90% ATK Fire 1.5t AoE)', () => {
    const { enc } = makeNinjaEncounter(2, [THUNDER_SEAL, 'ninja-ninpou-flame', 'ninja-shadow-star']);
    advance(enc, 3500);

    // AI prioritizes Thunder Seal -> Ninpou Flame on clustered enemies before Shadow Star
    const casts = enc.events
      .filter((e): e is Extract<EncounterEvent, { type: 'skill-cast' }> => e.type === 'skill-cast' && e.actor === 'ninja')
      .map((e) => e.skillId);
    expect(casts[0]).toBe(THUNDER_SEAL);
    expect(casts[1]).toBe('ninja-ninpou-flame');

    // Verify Overload detonation deals +90% ATK Fire AoE to both clustered enemies (1.25x vs undead skeleton = 225)
    const { enc: enc2, enemies: enemies2 } = makeNinjaEncounter(2, [THUNDER_SEAL, 'ninja-ninpou-flame']);
    advance(enc2, 5000);
    const overload = enc2.events.find((e) => e.type === 'thunder-seal-reaction' && e.kind === 'overload');
    expect(overload).toBeDefined();
    const fireReactionHits = enc2.events.filter(
      (e): e is Extract<EncounterEvent, { type: 'hit' }> =>
        e.type === 'hit' && e.skillId === THUNDER_SEAL && e.element === 'fire' && !e.critical,
    );
    expect(fireReactionHits.map((h) => ({ t: h.target, el: h.element, hp: h.hpLost }))).toEqual([
      { t: enemies2[0].id, el: 'fire', hp: 90 },
      { t: enemies2[1].id, el: 'fire', hp: 90 },
    ]);
  });
});
