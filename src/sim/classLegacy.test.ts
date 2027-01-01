import { describe, expect, it } from 'vitest';
import { ProgressionStore } from '../game/save';
import { attemptForge } from './blacksmith';
import {
  advanceClassLegacy, CLASS_LEGACIES, classLegacyHuntsAtKill, legacyNpcMarker, newLegacyQuiz,
} from './classLegacy';
import { EQUIPMENT_BY_ID } from './equipment';
import { generateFields } from './fields';
import { applyStageToMapConfig } from './fieldStages';
import { generateFrostveil } from './frostveil';
import { FROSTVEIL_STORAGE, FROSTVEIL_TOWN_PLAZA } from './frostveilTown';
import { generateGloamroot } from './gloamroot';
import { getMapConfig } from './maps';
import { generateMirewood } from './mirewood';
import { MONSTERS, type MonsterKind } from './monsters';
import { generateMap, TOWN_CENTER, type WildMapId } from './overworld';
import { findPath } from './pathing';
import { availableEquipCount, createProgression, normalizeProgression, recordWildFieldCombat, type Progression } from './progression';
import { cellKey } from './room';
import { generateSteppe } from './steppe';
import { STEPPE_TOWN_PLAZA } from './steppeTown';
import { TOWN_GATE } from './town';

const [def] = CLASS_LEGACIES;
const { id, recipe } = def;
const targets = Object.fromEntries(def.hunt.map(({ monster, count }) => [monster, count]));
const correct = Object.fromEntries(def.quiz.map((_, i) => [i, 0]));

function saved(result: ReturnType<typeof advanceClassLegacy>): Progression {
  if (!result.ok) throw new Error(result.reason);
  return result.state;
}

const recruit = () => ({
  ...createProgression(), rosterOwnershipV2: true, starterHeroId: 'warden' as const,
  activeParty: ['reaper', 'warden'], hiredTroops: { reaper: 1 },
});

function fieldKills(p: Progression, map: WildMapId, deployed: string[], kills: Partial<Record<MonsterKind, number>>) {
  const total = Object.values(kills).reduce((sum, n) => sum + n, 0);
  return saved(recordWildFieldCombat(p, map, 5, total, kills, Boolean(kills.mycelion || kills['two-headed-serpent'] || kills.skarr || kills.kharok || kills.vaelthorn),
    classLegacyHuntsAtKill(p, map, deployed)));
}

function readyForQuiz(): Progression {
  const p = recruit();
  p.items = { ...def.delivery };
  const hunting = saved(advanceClassLegacy(p, def, 'accept'));
  const hunted = fieldKills(hunting, 'mirewood', ['reaper'], targets);
  const gathering = saved(advanceClassLegacy(hunted, def, 'report'));
  return saved(advanceClassLegacy(gathering, def, 'deliver'));
}

describe('Reaper Class Legacy', () => {
  it('keeps Vareth on a reachable western entrance tile across map seeds', () => {
    for (let seed = 0; seed < 16; seed++) {
      const map = generateMirewood(seed);
      expect(findPath(map.grid, map.entrance, def.npc.at, (c) => map.props.has(cellKey(c)))).not.toBeNull();
      expect(map.props.has(cellKey(def.npc.at))).toBe(false);
      expect(map.spawnCells).not.toContainEqual(def.npc.at);
    }
  });

  it('uses the live hunt roster, obtainable material drops and the existing legendary', () => {
    const mirewood = getMapConfig(def.map);
    for (const { monster, minStage } of def.hunt) {
      const stage = applyStageToMapConfig(mirewood, minStage ?? 1);
      expect([...stage.monsters, ...(stage.bosses ?? [])].some((entry) => entry.kind === monster)).toBe(true);
    }
    expect(MONSTERS['blightcap-brute'].drops).toEqual(expect.arrayContaining([
      expect.objectContaining({ itemId: 'mirewood-bog-stone' }),
      expect.objectContaining({ itemId: 'amber-touched-core' }),
    ]));
    expect(MONSTERS['rimefang-wolf'].drops).toEqual(expect.arrayContaining([
      expect.objectContaining({ itemId: 'frostveil-glacial-stone' }),
    ]));
    expect(EQUIPMENT_BY_ID[recipe.itemId]).toMatchObject({ rarity: 'legendary', allowedTroops: ['reaper'] });
  });

  it('requires acceptance and counts only qualifying kills from the deployed field party', () => {
    const p = recruit();
    const unavailable = { ...p, activeParty: ['warden'] };
    expect(legacyNpcMarker(unavailable, def)).toBe('');
    expect(advanceClassLegacy(unavailable, def, 'accept').ok).toBe(false);
    expect(legacyNpcMarker(p, def)).toBe('!');
    expect(fieldKills(p, 'mirewood', ['reaper'], targets).classLegacies[id]).toBeUndefined();
    const hunting = saved(advanceClassLegacy(p, def, 'accept'));
    expect(advanceClassLegacy(hunting, def, 'report').ok).toBe(false);
    expect(advanceClassLegacy(hunting, def, 'deliver').ok).toBe(false);
    expect(fieldKills(hunting, 'mirewood', ['warden'], targets).classLegacies[id]?.kills).toEqual({});
    expect(fieldKills(hunting, 'fields', ['reaper'], targets).classLegacies[id]?.kills).toEqual({});
    const hunted = fieldKills(hunting, 'mirewood', ['reaper', 'warden'], { ...targets, 'fen-wraith': 200, 'bog-toad': 30 });
    expect(hunted.classLegacies[id]?.kills).toEqual(targets);
    expect(hunted.classLegacies[id]?.stage).toBe('hunting');
    expect(legacyNpcMarker(hunted, def)).toBe('?');
    const reloaded = normalizeProgression(JSON.parse(JSON.stringify(hunted)));
    expect(reloaded.classLegacies).toEqual(hunted.classLegacies);
  });

  it('commits material delivery once, then unlocks only after a perfect quiz', () => {
    const p = { ...recruit(), items: { ...def.delivery, 'mirewood-bog-stone': 3 } };
    const hunting = saved(advanceClassLegacy(p, def, 'accept'));
    const hunted = fieldKills(hunting, 'mirewood', ['reaper'], targets);
    const gathering = saved(advanceClassLegacy(hunted, def, 'report'));
    expect(gathering.items).toEqual(p.items);
    const quiz = saved(advanceClassLegacy(gathering, def, 'deliver'));
    expect(quiz.items).toEqual({ 'mirewood-bog-stone': 1 });
    expect(advanceClassLegacy(quiz, def, 'deliver').ok).toBe(false);
    expect(advanceClassLegacy(quiz, def, 'pass-quiz', { ...correct, 2: 3 })).toEqual({ ok: false, reason: 'quiz-failed' });
    expect(quiz.classLegacies[id]?.stage).toBe('quiz');
    const completed = saved(advanceClassLegacy(quiz, def, 'pass-quiz', correct));
    expect(normalizeProgression(completed).classLegacies[id]?.stage).toBe('completed');
    expect(availableEquipCount(completed, recipe.itemId)).toBe(0);
    expect(legacyNpcMarker(completed, def)).toBe('');
    expect(newLegacyQuiz(def, () => 0)).not.toEqual(newLegacyQuiz(def, () => 0.99));
    expect(newLegacyQuiz(def).every((q) => q.choices.length === 4)).toBe(true);
  });

  it('charges Marks once per offer and generates equipment through the existing forge', async () => {
    const quiz = readyForQuiz();
    expect(attemptForge(quiz, recipe.id, 0, 42, 0)).toEqual({ ok: false, reason: 'recipe-locked' });
    const completed = saved(advanceClassLegacy(quiz, def, 'pass-quiz', correct));
    const stock = Object.fromEntries(Object.entries(recipe.items).map(([key, need]) => [key, need * 2]));
    expect(attemptForge({ ...completed, items: stock }, recipe.id, 0, 42, 0).ok).toBe(false);
    const store = new ProgressionStore();
    await store.commit(() => ({ ok: true, state: { ...completed, marks: recipe.marks * 2, gold: 55, items: stock } }));
    store.failNextWrites = 1;
    await expect(store.commit((p) => attemptForge(p, recipe.id, 0.999, 42, 0))).rejects.toThrow();
    expect(store.state.items).toEqual(stock);
    const craft = (rev: number) => store.commit((p) => attemptForge(p, recipe.id, 0.999, 42, rev));
    const results = await Promise.all([craft(0), craft(0)]);
    expect(results[0]).toMatchObject({ ok: true, succeeded: true, chancePct: 100, instanceId: expect.any(String) });
    expect(results[1]).toEqual({ ok: false, reason: 'stale-forge-offer' });
    expect(store.state.marks).toBe(recipe.marks);
    expect(store.state.gold).toBe(55);
    expect(store.state.items).toMatchObject(recipe.items);
    expect((await craft(1)).ok).toBe(true);
    expect(store.state.marks).toBe(0);
    expect(Object.values(store.state.equipInstances).filter((instance) => instance.itemId === recipe.itemId)).toHaveLength(2);
  });
});

describe('Warden Class Legacy', () => {
  const warden = CLASS_LEGACIES.find((quest) => quest.classId === 'warden')!;

  it('places Garran within walking distance of the gate, outside the avenue and Scout approach', () => {
    const map = generateMap(warden.npc.map, 0);
    const blocked = (cell: typeof TOWN_GATE) => map.props.has(cellKey(cell));
    expect(map.id).toBe('town');
    expect(warden.npc.at.gx).toBeGreaterThan(21);
    expect(warden.npc.at.gy).toBeLessThan(6);
    expect(blocked(warden.npc.at)).toBe(false);
    expect(findPath(map.grid, TOWN_GATE, warden.npc.at, blocked)).not.toBeNull();
    expect(findPath(map.grid, TOWN_GATE, TOWN_CENTER, (cell) =>
      blocked(cell) || cellKey(cell) === cellKey(warden.npc.at))).not.toBeNull();
  });

  it('uses the live Emberstead lineup, material drops, and legendary fire weapon', () => {
    const fields = getMapConfig(warden.map);
    for (const { monster, minStage } of warden.hunt) {
      const stage = applyStageToMapConfig(fields, minStage ?? 1);
      expect([...stage.monsters, ...stage.bosses].map(({ kind }) => kind)).toContain(monster);
    }
    expect(MONSTERS.skeleton.drops.map(({ itemId }) => itemId)).toEqual(expect.arrayContaining(Object.keys(warden.delivery)));
    expect(MONSTERS['two-headed-serpent'].drops.map(({ itemId }) => itemId))
      .toEqual(expect.arrayContaining(['serpent-scale', 'twin-fang']));
    expect(EQUIPMENT_BY_ID[warden.recipe.itemId]).toMatchObject({ rarity: 'legendary', element: 'fire', allowedTroops: ['warden'] });
  });

  it('tracks both legacies separately and preserves independent unlocks and forge offers on reload', () => {
    const both = recruit();
    const onlyReaper = { ...both, activeParty: ['reaper'] };
    const wardenKills = Object.fromEntries(warden.hunt.map(({ monster, count }) => [monster, count]));
    expect(legacyNpcMarker(onlyReaper, warden)).toBe('');
    expect(advanceClassLegacy(onlyReaper, warden, 'accept').ok).toBe(false);
    expect(fieldKills(both, 'fields', both.activeParty, wardenKills).classLegacies[warden.id]).toBeUndefined();

    const reaperHunting = saved(advanceClassLegacy(both, def, 'accept'));
    const bothHunting = saved(advanceClassLegacy(reaperHunting, warden, 'accept'));
    const fen = fieldKills(bothHunting, 'mirewood', both.activeParty, targets);
    expect(fieldKills(fen, 'fields', onlyReaper.activeParty, wardenKills).classLegacies[warden.id]?.kills).toEqual({});
    const frontier = fieldKills(fen, 'fields', both.activeParty, wardenKills);
    expect(frontier.classLegacies[warden.id]?.kills).toEqual(wardenKills);
    expect(frontier.classLegacies[id]?.kills).toEqual(targets);

    const wardenGathering = saved(advanceClassLegacy(frontier, warden, 'report'));
    const wardenQuiz = saved(advanceClassLegacy({ ...wardenGathering, items: { ...warden.delivery } }, warden, 'deliver'));
    expect(wardenQuiz.items).toEqual({});
    expect(advanceClassLegacy(wardenQuiz, warden, 'pass-quiz', { ...correct, 4: 1 })).toMatchObject({ reason: 'quiz-failed' });
    expect(attemptForge(wardenQuiz, warden.recipe.id, 0, 42, 0)).toMatchObject({ reason: 'recipe-locked' });
    const wardenDone = saved(advanceClassLegacy(wardenQuiz, warden, 'pass-quiz', correct));
    expect(availableEquipCount(wardenDone, warden.recipe.itemId)).toBe(0);
    expect(attemptForge(wardenDone, recipe.id, 0, 42, 0)).toMatchObject({ reason: 'recipe-locked' });

    const reaperGathering = saved(advanceClassLegacy(wardenDone, def, 'report'));
    const reaperQuiz = saved(advanceClassLegacy({ ...reaperGathering, items: { ...def.delivery } }, def, 'deliver'));
    const bothDone = normalizeProgression(saved(advanceClassLegacy(reaperQuiz, def, 'pass-quiz', correct)));
    const supplied = { ...bothDone, items: { ...warden.recipe.items, ...recipe.items }, marks: warden.recipe.marks + recipe.marks };
    const wardenCraft = attemptForge(supplied, warden.recipe.id, 0.999, 42, 0);
    expect(wardenCraft).toMatchObject({ ok: true, succeeded: true, itemId: warden.recipe.itemId });
    if (!wardenCraft.ok) throw new Error(wardenCraft.reason);
    expect(wardenCraft.state.marks).toBe(recipe.marks);
    expect(wardenCraft.state.classLegacies[warden.id]?.crafts).toBe(1);
    expect(wardenCraft.state.classLegacies[id]?.crafts).toBe(0);
    expect(attemptForge(wardenCraft.state, recipe.id, 0.999, 42, 0)).toMatchObject({ ok: true, succeeded: true, itemId: recipe.itemId });
  });
});

describe('Wizard Class Legacy', () => {
  const wizard = CLASS_LEGACIES.find((quest) => quest.classId === 'wizard')!;
  const warden = CLASS_LEGACIES.find((quest) => quest.classId === 'warden')!;

  it('places Eldrin in a secluded, reachable alcove beside the Alchemy House in Frostveil Town', () => {
    const map = generateMap(wizard.npc.map, 0);
    const blocked = (cell: typeof FROSTVEIL_TOWN_PLAZA) => map.props.has(cellKey(cell));
    expect(map.id).toBe('frostveiltown');
    expect(blocked(wizard.npc.at)).toBe(false);
    expect(findPath(map.grid, FROSTVEIL_TOWN_PLAZA, wizard.npc.at, blocked)).not.toBeNull();
    expect(findPath(map.grid, FROSTVEIL_TOWN_PLAZA, FROSTVEIL_STORAGE.door, (cell) =>
      blocked(cell) || cellKey(cell) === cellKey(wizard.npc.at))).not.toBeNull();
    const tile = map.tiles.find((t) => t.gx === wizard.npc.at.gx && t.gy === wizard.npc.at.gy);
    expect(tile?.ground).toBe('grass');
  });

  it('uses the live Frostveil lineup, obtainable drops, and existing Cinderheart Rod legendary', () => {
    const frostveil = getMapConfig(wizard.map);
    for (const { monster, minStage } of wizard.hunt) {
      const stage = applyStageToMapConfig(frostveil, minStage ?? 1);
      expect([...stage.monsters, ...(stage.bosses ?? [])].map(({ kind }) => kind)).toContain(monster);
    }
    expect(MONSTERS.cryowisp.drops.map(({ itemId }) => itemId))
      .toEqual(expect.arrayContaining(Object.keys(wizard.delivery)));
    expect(MONSTERS.dustwisp.drops.map(({ itemId }) => itemId))
      .toEqual(expect.arrayContaining(['mirage-shard', 'sunscar-ember-stone']));
    expect(EQUIPMENT_BY_ID[wizard.recipe.itemId]).toMatchObject({
      name: 'Cinderheart Rod',
      rarity: 'legendary',
      allowedTroops: ['wizard'],
      description: 'Volcanic ember rod. Cinderheart Cataclysm: Firebolt triggers a 1.5-tile Fire explosion 400 ms later for 40% of its total base damage.',
    });
  });

  it('progresses alongside Reaper and Warden, validates kills/delivery/quiz, and unlocks Cinderheart Rod forging', () => {
    const trio = {
      ...recruit(),
      activeParty: ['reaper', 'warden', 'wizard'],
      hiredTroops: { reaper: 1, wizard: 1 },
    };
    const withoutWizard = { ...trio, activeParty: ['reaper', 'warden'] };
    const wizardKills = Object.fromEntries(wizard.hunt.map(({ monster, count }) => [monster, count]));
    const wizardCorrect = Object.fromEntries(wizard.quiz.map((_, i) => [i, 0]));

    expect(legacyNpcMarker(withoutWizard, wizard)).toBe('');
    expect(advanceClassLegacy(withoutWizard, wizard, 'accept')).toEqual({ ok: false, reason: 'class-not-deployed' });
    expect(legacyNpcMarker(trio, wizard)).toBe('!');
    expect(fieldKills(trio, 'frostveil', trio.activeParty, wizardKills).classLegacies[wizard.id]).toBeUndefined();

    const reaperHunting = saved(advanceClassLegacy(trio, def, 'accept'));
    const wardenHunting = saved(advanceClassLegacy(reaperHunting, warden, 'accept'));
    const allHunting = saved(advanceClassLegacy(wardenHunting, wizard, 'accept'));

    expect(fieldKills(allHunting, 'frostveil', withoutWizard.activeParty, wizardKills).classLegacies[wizard.id]?.kills).toEqual({});
    expect(fieldKills(allHunting, 'fields', trio.activeParty, wizardKills).classLegacies[wizard.id]?.kills).toEqual({});

    const hunted = fieldKills(allHunting, 'frostveil', trio.activeParty, { ...wizardKills, cryowisp: 300, 'rimefang-wolf': 50 });
    expect(hunted.classLegacies[wizard.id]?.kills).toEqual(wizardKills);
    expect(hunted.classLegacies[def.id]?.stage).toBe('hunting');
    expect(hunted.classLegacies[warden.id]?.stage).toBe('hunting');
    expect(legacyNpcMarker(hunted, wizard)).toBe('?');

    const gathering = saved(advanceClassLegacy(hunted, wizard, 'report'));
    expect(advanceClassLegacy(gathering, wizard, 'deliver').ok).toBe(false);
    const quiz = saved(advanceClassLegacy({ ...gathering, items: { ...wizard.delivery, 'chilled-essence': 25 } }, wizard, 'deliver'));
    expect(quiz.items).toEqual({ 'chilled-essence': 5 });
    expect(advanceClassLegacy(quiz, wizard, 'deliver').ok).toBe(false);

    expect(advanceClassLegacy(quiz, wizard, 'pass-quiz', { ...wizardCorrect, 3: 2 })).toEqual({ ok: false, reason: 'quiz-failed' });
    expect(quiz.classLegacies[wizard.id]?.stage).toBe('quiz');
    expect(newLegacyQuiz(wizard, () => 0)).not.toEqual(newLegacyQuiz(wizard, () => 0.99));
    expect(newLegacyQuiz(wizard)).toHaveLength(5);
    expect(newLegacyQuiz(wizard).every((q) => q.choices.length === 4)).toBe(true);

    expect(attemptForge(quiz, wizard.recipe.id, 0, 42, 0)).toEqual({ ok: false, reason: 'recipe-locked' });
    const completed = normalizeProgression(JSON.parse(JSON.stringify(
      saved(advanceClassLegacy(quiz, wizard, 'pass-quiz', wizardCorrect)),
    )));
    expect(completed.classLegacies[wizard.id]?.stage).toBe('completed');
    expect(availableEquipCount(completed, wizard.recipe.itemId)).toBe(0);
    expect(legacyNpcMarker(completed, wizard)).toBe('');
    expect(attemptForge(completed, def.recipe.id, 0, 42, 0)).toEqual({ ok: false, reason: 'recipe-locked' });
    expect(attemptForge(completed, warden.recipe.id, 0, 42, 0)).toEqual({ ok: false, reason: 'recipe-locked' });

    const supplied = { ...completed, marks: wizard.recipe.marks, items: { ...wizard.recipe.items } };
    expect(attemptForge({ ...supplied, marks: wizard.recipe.marks - 1 }, wizard.recipe.id, 0.999, 42, 0).ok).toBe(false);
    const crafted = attemptForge(supplied, wizard.recipe.id, 0.999, 42, 0);
    expect(crafted).toMatchObject({ ok: true, succeeded: true, chancePct: 100, itemId: 'cinderheart-rod' });
    if (!crafted.ok) throw new Error(crafted.reason);
    expect(crafted.state.marks).toBe(0);
    expect(crafted.state.items).toEqual({});
    expect(crafted.state.classLegacies[wizard.id]?.crafts).toBe(1);
    expect(Object.values(crafted.state.equipInstances).filter((inst) => inst.itemId === 'cinderheart-rod')).toHaveLength(1);
  });
});

describe('Bard Class Legacy', () => {
  const bard = CLASS_LEGACIES.find((quest) => quest.classId === 'bard')!;

  it('places Lyren by a reachable market stall and uses obtainable hunt and material requirements', () => {
    const town = generateMap(bard.npc.map, 0);
    const blocked = (cell: typeof STEPPE_TOWN_PLAZA) => town.props.has(cellKey(cell));
    const { at } = bard.npc;
    expect(town.id).toBe('steppetown');
    expect(blocked(at)).toBe(false);
    expect(town.structures?.some((s) => s.kind === 'stall' &&
      Math.abs(s.at.gx - at.gx) + Math.abs(s.at.gy - at.gy) <= 2)).toBe(true);
    expect(findPath(town.grid, STEPPE_TOWN_PLAZA, at, blocked)).not.toBeNull();
    for (const { monster, minStage } of bard.hunt) {
      const stage = applyStageToMapConfig(getMapConfig(bard.map), minStage ?? 1);
      expect([...stage.monsters, ...stage.bosses].map(({ kind }) => kind)).toContain(monster);
    }
    const drops = [MONSTERS.dustwisp, MONSTERS.skeleton, MONSTERS.treant].flatMap((monster) => monster.drops.map(({ itemId }) => itemId));
    expect(drops).toEqual(expect.arrayContaining([...Object.keys(bard.delivery), ...Object.keys(bard.recipe.items)]));
    expect(EQUIPMENT_BY_ID[bard.recipe.itemId]).toMatchObject({ rarity: 'legendary', allowedTroops: ['bard'] });
  });

  it('gates the hunt, handover and recipe by Bard’s own progress and retains prior legacies', () => {
    const previous = CLASS_LEGACIES.filter((quest) => quest !== bard);
    const existing = normalizeProgression({
      ...recruit(),
      hiredTroops: { reaper: 1, bard: 1 },
      classLegacies: Object.fromEntries(previous.map((quest) => [quest.id, { stage: 'completed', crafts: 2 }])),
    });
    expect(legacyNpcMarker(existing, bard)).toBe('');
    expect(advanceClassLegacy(existing, bard, 'accept').ok).toBe(false);
    const party = [...existing.activeParty, 'bard'];
    const hunting = saved(advanceClassLegacy({ ...existing, activeParty: party }, bard, 'accept'));
    const kills = Object.fromEntries(bard.hunt.map(({ monster, count }) => [monster, count]));
    expect(fieldKills(hunting, 'steppe', existing.activeParty, kills).classLegacies[bard.id]?.kills).toEqual({});
    expect(fieldKills(hunting, 'fields', party, kills).classLegacies[bard.id]?.kills).toEqual({});
    const hunted = fieldKills(hunting, 'steppe', party, kills);
    const gathering = saved(advanceClassLegacy(hunted, bard, 'report'));
    const quiz = saved(advanceClassLegacy({ ...gathering, items: { ...bard.delivery } }, bard, 'deliver'));
    expect(quiz.items).toEqual({});
    expect(advanceClassLegacy(quiz, bard, 'pass-quiz', { ...correct, 3: 1 })).toMatchObject({ reason: 'quiz-failed' });
    expect(attemptForge(quiz, bard.recipe.id, 0, 42, 0)).toMatchObject({ reason: 'recipe-locked' });
    const completed = normalizeProgression(saved(advanceClassLegacy(quiz, bard, 'pass-quiz', correct)));
    for (const quest of previous) expect(completed.classLegacies[quest.id]).toEqual(existing.classLegacies[quest.id]);
    expect(availableEquipCount(completed, bard.recipe.itemId)).toBe(0);
    const supplied = { ...completed, items: { ...bard.recipe.items }, marks: bard.recipe.marks };
    const forged = attemptForge(supplied, bard.recipe.id, 0.999, 42, 0);
    expect(forged).toMatchObject({ ok: true, succeeded: true, chancePct: 100, itemId: bard.recipe.itemId });
    if (!forged.ok) throw new Error(forged.reason);
    expect(forged.state.marks).toBe(0);
    expect(forged.state.items).toEqual({});
    expect(attemptForge(forged.state, bard.recipe.id, 0, 42, 0)).toMatchObject({ reason: 'stale-forge-offer' });
  });
});

describe('Priest Class Legacy', () => {
  const priest = CLASS_LEGACIES.find((quest) => quest.classId === 'priest')!;
  const warden = CLASS_LEGACIES.find((quest) => quest.classId === 'warden')!;

  it('places Seraphine beside the plaza lantern in Lanternhold without blocking paths or Garran', () => {
    const map = generateMap(priest.npc.map, 0);
    const blocked = (cell: typeof TOWN_CENTER) => map.props.has(cellKey(cell));
    expect(map.id).toBe('town');
    expect(blocked(priest.npc.at)).toBe(false);
    expect(cellKey(priest.npc.at)).not.toBe(cellKey(warden.npc.at));
    expect(findPath(map.grid, TOWN_CENTER, priest.npc.at, blocked)).not.toBeNull();
    expect(findPath(map.grid, TOWN_GATE, TOWN_CENTER, (cell) =>
      blocked(cell) || cellKey(cell) === cellKey(priest.npc.at))).not.toBeNull();
  });

  it('uses live Emberstead Fields & Gloamroot Forest rosters, obtainable drops, and existing Sunpetal Scepter', () => {
    for (const { monster, minStage, map: targetMap } of priest.hunt) {
      const cfg = getMapConfig(targetMap ?? priest.map);
      const stage = applyStageToMapConfig(cfg, minStage ?? 1);
      expect([...stage.monsters, ...(stage.bosses ?? [])].map(({ kind }) => kind)).toContain(monster);
    }
    expect(MONSTERS.treant.drops.map(({ itemId }) => itemId))
      .toEqual(expect.arrayContaining(Object.keys(priest.delivery)));
    expect(MONSTERS.lanternshade.drops.map(({ itemId }) => itemId))
      .toContain('gloamroot-dusk-stone');
    expect(EQUIPMENT_BY_ID[priest.recipe.itemId]).toMatchObject({
      name: 'Sunpetal Scepter',
      rarity: 'legendary',
      allowedTroops: ['priest'],
    });
  });

  it('tracks multi-map purification kills with Priest deployed, validates delivery/quiz, and unlocks Sunpetal Scepter', () => {
    const party = {
      ...recruit(),
      activeParty: ['warden', 'priest'],
      hiredTroops: { priest: 1 },
    };
    const withoutPriest = { ...party, activeParty: ['warden'] };
    const priestCorrect = Object.fromEntries(priest.quiz.map((_, i) => [i, 0]));

    expect(legacyNpcMarker(withoutPriest, priest)).toBe('');
    expect(advanceClassLegacy(withoutPriest, priest, 'accept')).toEqual({ ok: false, reason: 'class-not-deployed' });
    expect(legacyNpcMarker(party, priest)).toBe('!');

    const wardenHunting = saved(advanceClassLegacy(party, warden, 'accept'));
    const bothHunting = saved(advanceClassLegacy(wardenHunting, priest, 'accept'));

    // Wrong map or Priest not deployed must not count.
    expect(fieldKills(bothHunting, 'fields', withoutPriest.activeParty, { skeleton: 100 }).classLegacies[priest.id]?.kills).toEqual({});
    expect(fieldKills(bothHunting, 'forest', party.activeParty, { skeleton: 100 }).classLegacies[priest.id]?.kills).toEqual({});
    expect(fieldKills(bothHunting, 'fields', party.activeParty, { lanternshade: 100 }).classLegacies[priest.id]?.kills).toEqual({});

    // Qualifying Emberstead Fields + Gloamroot Forest kills count independently alongside Warden.
    const afterFields = fieldKills(bothHunting, 'fields', party.activeParty, { skeleton: 120 });
    expect(afterFields.classLegacies[priest.id]?.kills).toEqual({ skeleton: 100 });
    expect(afterFields.classLegacies[warden.id]?.kills).toEqual({ skeleton: 100 });
    expect(legacyNpcMarker(afterFields, priest)).toBe('');

    const afterForest = fieldKills(afterFields, 'forest', party.activeParty, {
      lanternshade: 130, 'hollow-hound': 80, vaelthorn: 2,
    });
    expect(afterForest.classLegacies[priest.id]?.kills).toEqual({
      skeleton: 100, lanternshade: 100, 'hollow-hound': 75, vaelthorn: 1,
    });
    expect(legacyNpcMarker(afterForest, priest)).toBe('?');

    const gathering = saved(advanceClassLegacy(afterForest, priest, 'report'));
    expect(advanceClassLegacy(gathering, priest, 'deliver').ok).toBe(false);
    const quiz = saved(advanceClassLegacy({ ...gathering, items: { ...priest.delivery, 'sprout-moss': 25 } }, priest, 'deliver'));
    expect(quiz.items).toEqual({ 'sprout-moss': 5 });

    expect(advanceClassLegacy(quiz, priest, 'pass-quiz', { ...priestCorrect, 2: 1 })).toEqual({ ok: false, reason: 'quiz-failed' });
    expect(quiz.classLegacies[priest.id]?.stage).toBe('quiz');
    expect(newLegacyQuiz(priest, () => 0)).not.toEqual(newLegacyQuiz(priest, () => 0.99));
    expect(newLegacyQuiz(priest)).toHaveLength(5);
    expect(newLegacyQuiz(priest).every((q) => q.choices.length === 4)).toBe(true);

    expect(attemptForge(quiz, priest.recipe.id, 0, 42, 0)).toEqual({ ok: false, reason: 'recipe-locked' });
    const completed = normalizeProgression(JSON.parse(JSON.stringify(
      saved(advanceClassLegacy(quiz, priest, 'pass-quiz', priestCorrect)),
    )));
    expect(completed.classLegacies[priest.id]?.stage).toBe('completed');
    expect(availableEquipCount(completed, priest.recipe.itemId)).toBe(0);
    expect(legacyNpcMarker(completed, priest)).toBe('');
    expect(completed.classLegacies[warden.id]?.stage).toBe('hunting');

    const supplied = { ...completed, marks: priest.recipe.marks, items: { ...priest.recipe.items } };
    expect(attemptForge({ ...supplied, marks: priest.recipe.marks - 1 }, priest.recipe.id, 0.999, 42, 0).ok).toBe(false);
    const forged = attemptForge(supplied, priest.recipe.id, 0.999, 42, 0);
    expect(forged).toMatchObject({ ok: true, succeeded: true, chancePct: 100, itemId: 'sunpetal-scepter' });
    if (!forged.ok) throw new Error(forged.reason);
    expect(forged.state.marks).toBe(0);
    expect(forged.state.items).toEqual({});
    expect(forged.state.classLegacies[priest.id]?.crafts).toBe(1);
    expect(Object.values(forged.state.equipInstances).filter((inst) => inst.itemId === 'sunpetal-scepter')).toHaveLength(1);
  });
});

describe('Merchant Class Legacy', () => {
  const merchant = CLASS_LEGACIES.find((quest) => quest.classId === 'merchant')!;
  const warden = CLASS_LEGACIES.find((quest) => quest.classId === 'warden')!;
  const priest = CLASS_LEGACIES.find((quest) => quest.classId === 'priest')!;

  it('places Doran by the market stalls in Lanternhold without blocking paths or other town NPCs', () => {
    const map = generateMap(merchant.npc.map, 0);
    const blocked = (cell: typeof TOWN_CENTER) => map.props.has(cellKey(cell));
    expect(map.id).toBe('town');
    expect(blocked(merchant.npc.at)).toBe(false);
    expect(cellKey(merchant.npc.at)).not.toBe(cellKey(warden.npc.at));
    expect(cellKey(merchant.npc.at)).not.toBe(cellKey(priest.npc.at));
    expect(findPath(map.grid, TOWN_CENTER, merchant.npc.at, blocked)).not.toBeNull();
    expect(findPath(map.grid, TOWN_GATE, TOWN_CENTER, (cell) =>
      blocked(cell) || cellKey(cell) === cellKey(merchant.npc.at))).not.toBeNull();
  });

  it('uses live Emberstead Fields & Sunscar Steppe rosters, obtainable drops, and existing Gilded Ledger Cleaver', () => {
    for (const { monster, minStage, map: targetMap } of merchant.hunt) {
      const cfg = getMapConfig(targetMap ?? merchant.map);
      const stage = applyStageToMapConfig(cfg, minStage ?? 1);
      expect([...stage.monsters, ...(stage.bosses ?? [])].map(({ kind }) => kind)).toContain(monster);
    }
    expect(MONSTERS.earthlime.drops.map(({ itemId }) => itemId))
      .toEqual(expect.arrayContaining(['rich-loam', 'clay-core', 'amber-touched-core']));
    expect(MONSTERS.dustwisp.drops.map(({ itemId }) => itemId))
      .toContain('sunscar-ember-stone');
    expect(EQUIPMENT_BY_ID[merchant.recipe.itemId]).toMatchObject({
      name: 'Gilded Ledger Cleaver',
      rarity: 'legendary',
      allowedTroops: ['merchant'],
    });
  });

  it('tracks multi-map trade route kills with Merchant deployed, validates delivery/quiz, and unlocks Gilded Ledger Cleaver', () => {
    const party = {
      ...recruit(),
      activeParty: ['warden', 'merchant'],
      hiredTroops: { merchant: 1 },
    };
    const withoutMerchant = { ...party, activeParty: ['warden'] };
    const merchantCorrect = Object.fromEntries(merchant.quiz.map((_, i) => [i, 0]));

    expect(legacyNpcMarker(withoutMerchant, merchant)).toBe('');
    expect(advanceClassLegacy(withoutMerchant, merchant, 'accept')).toEqual({ ok: false, reason: 'class-not-deployed' });
    expect(legacyNpcMarker(party, merchant)).toBe('!');

    const wardenHunting = saved(advanceClassLegacy(party, warden, 'accept'));
    const bothHunting = saved(advanceClassLegacy(wardenHunting, merchant, 'accept'));

    // Wrong map or Merchant not deployed must not count.
    expect(fieldKills(bothHunting, 'fields', withoutMerchant.activeParty, { 'field-boar': 100 }).classLegacies[merchant.id]?.kills).toEqual({});
    expect(fieldKills(bothHunting, 'steppe', party.activeParty, { 'field-boar': 100 }).classLegacies[merchant.id]?.kills).toEqual({});
    expect(fieldKills(bothHunting, 'fields', party.activeParty, { 'dune-stalker': 100 }).classLegacies[merchant.id]?.kills).toEqual({});

    // Qualifying Emberstead Fields + Sunscar Steppe kills count independently alongside Warden.
    const afterFields = fieldKills(bothHunting, 'fields', party.activeParty, { 'field-boar': 120, 'moss-beetle': 90 });
    expect(afterFields.classLegacies[merchant.id]?.kills).toEqual({ 'field-boar': 100, 'moss-beetle': 75 });
    expect(afterFields.classLegacies[warden.id]?.kills).toEqual({ 'field-boar': 75, 'moss-beetle': 75 });
    expect(legacyNpcMarker(afterFields, merchant)).toBe('');

    const afterSteppe = fieldKills(afterFields, 'steppe', party.activeParty, { 'dune-stalker': 150, kharok: 4 });
    expect(afterSteppe.classLegacies[merchant.id]?.kills).toEqual({
      'field-boar': 100, 'moss-beetle': 75, 'dune-stalker': 100, kharok: 2,
    });
    expect(legacyNpcMarker(afterSteppe, merchant)).toBe('?');

    const gathering = saved(advanceClassLegacy(afterSteppe, merchant, 'report'));
    expect(advanceClassLegacy(gathering, merchant, 'deliver').ok).toBe(false);
    const quiz = saved(advanceClassLegacy({ ...gathering, items: { ...merchant.delivery, 'rich-loam': 30 } }, merchant, 'deliver'));
    expect(quiz.items).toEqual({ 'rich-loam': 5 });

    expect(advanceClassLegacy(quiz, merchant, 'pass-quiz', { ...merchantCorrect, 1: 2 })).toEqual({ ok: false, reason: 'quiz-failed' });
    expect(quiz.classLegacies[merchant.id]?.stage).toBe('quiz');
    expect(newLegacyQuiz(merchant, () => 0)).not.toEqual(newLegacyQuiz(merchant, () => 0.99));
    expect(newLegacyQuiz(merchant)).toHaveLength(5);
    expect(newLegacyQuiz(merchant).every((q) => q.choices.length === 4)).toBe(true);

    expect(attemptForge(quiz, merchant.recipe.id, 0, 42, 0)).toEqual({ ok: false, reason: 'recipe-locked' });
    const completed = normalizeProgression(JSON.parse(JSON.stringify(
      saved(advanceClassLegacy(quiz, merchant, 'pass-quiz', merchantCorrect)),
    )));
    expect(completed.classLegacies[merchant.id]?.stage).toBe('completed');
    expect(availableEquipCount(completed, merchant.recipe.itemId)).toBe(0);
    expect(legacyNpcMarker(completed, merchant)).toBe('');
    expect(completed.classLegacies[warden.id]?.stage).toBe('hunting');

    const supplied = { ...completed, marks: merchant.recipe.marks, items: { ...merchant.recipe.items } };
    expect(attemptForge({ ...supplied, marks: merchant.recipe.marks - 1 }, merchant.recipe.id, 0.999, 42, 0).ok).toBe(false);
    const forged = attemptForge(supplied, merchant.recipe.id, 0.999, 42, 0);
    expect(forged).toMatchObject({ ok: true, succeeded: true, chancePct: 100, itemId: 'gilded-ledger-cleaver' });
    if (!forged.ok) throw new Error(forged.reason);
    expect(forged.state.marks).toBe(0);
    expect(forged.state.items).toEqual({});
    expect(forged.state.classLegacies[merchant.id]?.crafts).toBe(1);
    expect(Object.values(forged.state.equipInstances).filter((inst) => inst.itemId === 'gilded-ledger-cleaver')).toHaveLength(1);
  });
});

describe('Rogue Class Legacy', () => {
  const rogue = CLASS_LEGACIES.find((quest) => quest.classId === 'rogue')!;
  const priest = CLASS_LEGACIES.find((quest) => quest.classId === 'priest')!;

  it('places Nyx behind a reachable entrance pine and uses obtainable hunt and craft requirements', () => {
    const { at } = rogue.npc;
    expect(rogue.npc.map).toBe('forest');
    for (const seed of [0, 1, 42, 209, 413, 0xffffffff]) {
      const map = generateGloamroot(seed);
      const blocked = (cell: typeof at) => map.props.has(cellKey(cell));
      expect(blocked(at)).toBe(false);
      expect(map.spawnCells).not.toContainEqual(at);
      expect(map.structures?.some((s) => s.art === 'gloamroot-forest/dusk-pine' &&
        s.at.gx === at.gx && s.at.gy === at.gy + 1)).toBe(true);
      expect(findPath(map.grid, map.entrance, at, blocked)).not.toBeNull();
    }
    for (const { monster, minStage } of rogue.hunt) {
      const config = applyStageToMapConfig(getMapConfig(rogue.map), minStage ?? 1);
      expect([...config.monsters, ...config.bosses].map(({ kind }) => kind)).toContain(monster);
    }
    const drops = [MONSTERS.briarstalker, MONSTERS['two-headed-serpent']].flatMap((monster) => monster.drops.map(({ itemId }) => itemId));
    expect(drops).toEqual(expect.arrayContaining(Object.keys(rogue.recipe.items)));
    expect(EQUIPMENT_BY_ID[rogue.recipe.itemId]).toMatchObject({ rarity: 'legendary', element: 'poison', allowedTroops: ['rogue'] });
  });

  it('keeps the Rogue and Priest hunts independent and unlocks only the requested forge recipe', () => {
    const prior = normalizeProgression({
      ...recruit(),
      activeParty: ['warden', 'priest'],
      hiredTroops: { rogue: 1, priest: 1 },
      classLegacies: { [id]: { stage: 'completed', crafts: 2 } },
    });
    expect(legacyNpcMarker(prior, rogue)).toBe('');
    const priestHunt = saved(advanceClassLegacy(prior, priest, 'accept'));
    const party = [...prior.activeParty, 'rogue'];
    const hunting = saved(advanceClassLegacy({ ...priestHunt, activeParty: party }, rogue, 'accept'));
    const kills = Object.fromEntries(rogue.hunt.map(({ monster, count }) => [monster, count]));
    expect(fieldKills(hunting, 'forest', prior.activeParty, kills).classLegacies[rogue.id]?.kills).toEqual({});
    const hunted = fieldKills(hunting, 'forest', party, kills);
    expect(hunted.classLegacies[rogue.id]?.kills).toEqual(kills);
    expect(hunted.classLegacies[priest.id]?.kills).toEqual({ 'hollow-hound': 75, vaelthorn: 1 });
    const gathering = saved(advanceClassLegacy(hunted, rogue, 'report'));
    const quiz = saved(advanceClassLegacy({ ...gathering, items: { ...rogue.delivery } }, rogue, 'deliver'));
    expect(quiz.items).toEqual({});
    expect(advanceClassLegacy(quiz, rogue, 'pass-quiz', { ...correct, 4: 1 })).toMatchObject({ reason: 'quiz-failed' });
    expect(attemptForge(quiz, rogue.recipe.id, 0, 42, 0)).toMatchObject({ reason: 'recipe-locked' });
    const completed = normalizeProgression(saved(advanceClassLegacy(quiz, rogue, 'pass-quiz', correct)));
    expect(completed.classLegacies[id]).toEqual(prior.classLegacies[id]);
    expect(completed.classLegacies[priest.id]?.stage).toBe('hunting');
    expect(completed.classLegacies[rogue.id]?.stage).toBe('completed');
    expect(availableEquipCount(completed, rogue.recipe.itemId)).toBe(0);
    const forged = attemptForge({ ...completed, marks: rogue.recipe.marks, items: { ...rogue.recipe.items } }, rogue.recipe.id, 0.999, 42, 0);
    expect(forged).toMatchObject({ ok: true, succeeded: true, chancePct: 100, itemId: rogue.recipe.itemId });
    if (!forged.ok) throw new Error(forged.reason);
    expect(forged.state.marks).toBe(0);
    expect(forged.state.items).toEqual({});
    expect(attemptForge(forged.state, rogue.recipe.id, 0, 42, 0)).toMatchObject({ reason: 'stale-forge-offer' });
  });
});

describe('Brawler Class Legacy', () => {
  const brawler = CLASS_LEGACIES.find((quest) => quest.classId === 'brawler')!;
  const warden = CLASS_LEGACIES.find((quest) => quest.classId === 'warden')!;

  it('places Ragnor in a reachable training clearing and uses existing hunt, loot and equipment IDs', () => {
    const { at } = brawler.npc;
    expect(brawler.npc.map).toBe('fields');
    for (const seed of [0, 42, 209, 0xffffffff]) {
      const map = generateFields(seed);
      expect(map.tiles.find((tile) => cellKey(tile) === cellKey(at))?.ground).toBe('earth');
      expect(map.spawnCells).not.toContainEqual(at);
      expect(findPath(map.grid, map.entrance, at, (cell) => map.props.has(cellKey(cell)))).not.toBeNull();
    }
    const config = getMapConfig(brawler.map);
    for (const { monster, minStage } of brawler.hunt) {
      const stage = applyStageToMapConfig(config, minStage ?? 1);
      expect([...stage.monsters, ...stage.bosses].map(({ kind }) => kind)).toContain(monster);
    }
    const drops = [MONSTERS.treant, MONSTERS.skeleton, MONSTERS.earthliar, MONSTERS['two-headed-serpent']]
      .flatMap((monster) => monster.drops.map(({ itemId }) => itemId));
    expect(drops).toEqual(expect.arrayContaining([...Object.keys(brawler.delivery), ...Object.keys(brawler.recipe.items)]));
    expect(EQUIPMENT_BY_ID[brawler.recipe.itemId]).toMatchObject({ rarity: 'legendary', allowedTroops: ['brawler'] });
  });

  it('tracks Brawler and Warden hunts independently and unlocks the repeatable Blood Bracers recipe', () => {
    const prior = normalizeProgression({
      ...recruit(),
      hiredTroops: { reaper: 1, brawler: 1 },
      classLegacies: { [id]: { stage: 'completed', crafts: 2 } },
    });
    expect(legacyNpcMarker(prior, brawler)).toBe('');
    expect(advanceClassLegacy(prior, brawler, 'accept').ok).toBe(false);
    const wardenHunt = saved(advanceClassLegacy(prior, warden, 'accept'));
    const party = [...prior.activeParty, 'brawler'];
    const hunting = saved(advanceClassLegacy({ ...wardenHunt, activeParty: party }, brawler, 'accept'));
    const kills = Object.fromEntries(brawler.hunt.map(({ monster, count }) => [monster, count]));
    expect(fieldKills(hunting, 'fields', prior.activeParty, kills).classLegacies[brawler.id]?.kills).toEqual({});
    const hunted = fieldKills(hunting, 'fields', party, kills);
    expect(hunted.classLegacies[brawler.id]?.kills).toEqual(kills);
    expect(hunted.classLegacies[warden.id]?.kills).toEqual({ 'field-boar': 75, skeleton: 100, 'two-headed-serpent': 1 });
    const gathering = saved(advanceClassLegacy(hunted, brawler, 'report'));
    expect(advanceClassLegacy(gathering, brawler, 'deliver').ok).toBe(false);
    const quiz = saved(advanceClassLegacy({ ...gathering, items: { ...brawler.delivery } }, brawler, 'deliver'));
    expect(quiz.items).toEqual({});
    expect(advanceClassLegacy(quiz, brawler, 'pass-quiz', { ...correct, 2: 1 })).toMatchObject({ reason: 'quiz-failed' });
    expect(attemptForge(quiz, brawler.recipe.id, 0, 42, 0)).toMatchObject({ reason: 'recipe-locked' });
    const complete = normalizeProgression(saved(advanceClassLegacy(quiz, brawler, 'pass-quiz', correct)));
    expect(complete.classLegacies[id]).toEqual(prior.classLegacies[id]);
    expect(complete.classLegacies[warden.id]?.stage).toBe('hunting');
    expect(availableEquipCount(complete, brawler.recipe.itemId)).toBe(0);
    const items = Object.fromEntries(Object.entries(brawler.recipe.items).map(([key, count]) => [key, 2 * count]));
    const supplied = { ...complete, marks: 2 * brawler.recipe.marks, items };
    const forged = attemptForge(supplied, brawler.recipe.id, 0.999, 42, 0);
    expect(forged).toMatchObject({ ok: true, succeeded: true, chancePct: 100, itemId: brawler.recipe.itemId });
    if (!forged.ok) throw new Error(forged.reason);
    expect(forged.state.marks).toBe(brawler.recipe.marks);
    expect(forged.state.items).toEqual(brawler.recipe.items);
    expect(attemptForge(forged.state, brawler.recipe.id, 0, 42, 0)).toMatchObject({ reason: 'stale-forge-offer' });
    expect(attemptForge(forged.state, brawler.recipe.id, 0, 42, 1)).toMatchObject({ ok: true, succeeded: true });
  });
});

describe('Ninja Class Legacy', () => {
  const ninja = CLASS_LEGACIES.find((quest) => quest.classId === 'ninja')!;
  const rogue = CLASS_LEGACIES.find((quest) => quest.classId === 'rogue')!;

  it('places Kage in an isolated tree-ringed eastern grove away from Nyx across seeds', () => {
    expect(ninja.npc.map).toBe('forest');
    expect(Math.hypot(ninja.npc.at.gx - rogue.npc.at.gx, ninja.npc.at.gy - rogue.npc.at.gy)).toBeGreaterThanOrEqual(8);
    for (const seed of [0, 7, 42, 209]) {
      const map = generateGloamroot(seed);
      const blocked = (cell: typeof ninja.npc.at) => map.props.has(cellKey(cell));
      expect(blocked(ninja.npc.at)).toBe(false);
      expect(map.spawnCells).not.toContainEqual(ninja.npc.at);
      expect(findPath(map.grid, map.entrance, ninja.npc.at, blocked)).not.toBeNull();
      // Framed by trees on east and south.
      expect(blocked({ gx: ninja.npc.at.gx + 1, gy: ninja.npc.at.gy })).toBe(true);
      expect(blocked({ gx: ninja.npc.at.gx, gy: ninja.npc.at.gy + 1 })).toBe(true);
    }
  });

  it('uses the live Gloamroot Forest roster, obtainable drops, and existing Crimson Crescent Star legendary', () => {
    const forest = getMapConfig(ninja.map);
    for (const { monster, minStage } of ninja.hunt) {
      const stage = applyStageToMapConfig(forest, minStage ?? 1);
      expect([...stage.monsters, ...(stage.bosses ?? [])].map(({ kind }) => kind)).toContain(monster);
    }
    const drops = [MONSTERS.lanternshade, MONSTERS['gnarlroot-sentinel'], MONSTERS['root-creeper']]
      .flatMap((monster) => monster.drops.map(({ itemId }) => itemId));
    expect(drops).toEqual(expect.arrayContaining([...Object.keys(ninja.delivery), ...Object.keys(ninja.recipe.items)]));
    expect(EQUIPMENT_BY_ID[ninja.recipe.itemId]).toMatchObject({
      name: 'Crimson Crescent Star',
      rarity: 'legendary',
      allowedTroops: ['ninja'],
    });
  });

  it('tracks Gloamroot kills with Ninja deployed, validates delivery/quiz, and unlocks Crimson Crescent Star forging', () => {
    const party = {
      ...recruit(),
      activeParty: ['rogue', 'ninja'],
      hiredTroops: { rogue: 1, ninja: 1 },
    };
    const withoutNinja = { ...party, activeParty: ['rogue'] };
    const ninjaKills = Object.fromEntries(ninja.hunt.map(({ monster, count }) => [monster, count]));
    const ninjaCorrect = Object.fromEntries(ninja.quiz.map((_, i) => [i, 0]));

    expect(legacyNpcMarker(withoutNinja, ninja)).toBe('');
    expect(advanceClassLegacy(withoutNinja, ninja, 'accept')).toEqual({ ok: false, reason: 'class-not-deployed' });
    expect(legacyNpcMarker(party, ninja)).toBe('!');

    const rogueHunting = saved(advanceClassLegacy(party, rogue, 'accept'));
    const bothHunting = saved(advanceClassLegacy(rogueHunting, ninja, 'accept'));

    expect(fieldKills(bothHunting, 'forest', withoutNinja.activeParty, ninjaKills).classLegacies[ninja.id]?.kills).toEqual({});
    expect(fieldKills(bothHunting, 'fields', party.activeParty, ninjaKills).classLegacies[ninja.id]?.kills).toEqual({});

    const hunted = fieldKills(bothHunting, 'forest', party.activeParty, { ...ninjaKills, lanternshade: 200, briarstalker: 40 });
    expect(hunted.classLegacies[ninja.id]?.kills).toEqual(ninjaKills);
    expect(hunted.classLegacies[rogue.id]?.kills).toEqual({ briarstalker: 40, vaelthorn: 2 });
    expect(legacyNpcMarker(hunted, ninja)).toBe('?');

    const gathering = saved(advanceClassLegacy(hunted, ninja, 'report'));
    expect(advanceClassLegacy(gathering, ninja, 'deliver').ok).toBe(false);
    const quiz = saved(advanceClassLegacy({ ...gathering, items: { ...ninja.delivery, 'charred-heartwood': 14 } }, ninja, 'deliver'));
    expect(quiz.items).toEqual({ 'charred-heartwood': 4 });

    expect(advanceClassLegacy(quiz, ninja, 'pass-quiz', { ...ninjaCorrect, 0: 2 })).toEqual({ ok: false, reason: 'quiz-failed' });
    expect(quiz.classLegacies[ninja.id]?.stage).toBe('quiz');
    expect(newLegacyQuiz(ninja, () => 0)).not.toEqual(newLegacyQuiz(ninja, () => 0.99));
    expect(newLegacyQuiz(ninja)).toHaveLength(5);
    expect(newLegacyQuiz(ninja).every((q) => q.choices.length === 4)).toBe(true);

    expect(attemptForge(quiz, ninja.recipe.id, 0, 42, 0)).toEqual({ ok: false, reason: 'recipe-locked' });
    const completed = normalizeProgression(JSON.parse(JSON.stringify(
      saved(advanceClassLegacy(quiz, ninja, 'pass-quiz', ninjaCorrect)),
    )));
    expect(completed.classLegacies[ninja.id]?.stage).toBe('completed');
    expect(availableEquipCount(completed, ninja.recipe.itemId)).toBe(0);
    expect(legacyNpcMarker(completed, ninja)).toBe('');
    expect(completed.classLegacies[rogue.id]?.stage).toBe('hunting');

    const supplied = { ...completed, marks: ninja.recipe.marks, items: { ...ninja.recipe.items } };
    expect(attemptForge({ ...supplied, marks: ninja.recipe.marks - 1 }, ninja.recipe.id, 0.999, 42, 0).ok).toBe(false);
    const forged = attemptForge(supplied, ninja.recipe.id, 0.999, 42, 0);
    expect(forged).toMatchObject({ ok: true, succeeded: true, chancePct: 100, itemId: 'crimson-crescent-star' });
    if (!forged.ok) throw new Error(forged.reason);
    expect(forged.state.marks).toBe(0);
    expect(forged.state.items).toEqual({});
    expect(forged.state.classLegacies[ninja.id]?.crafts).toBe(1);
    expect(Object.values(forged.state.equipInstances).filter((inst) => inst.itemId === 'crimson-crescent-star')).toHaveLength(1);
  });
});

describe('Crusader Class Legacy', () => {
  const crusader = CLASS_LEGACIES.find((quest) => quest.classId === 'crusader')!;
  const wizard = CLASS_LEGACIES.find((quest) => quest.classId === 'wizard')!;

  it('places Cedric beside the abandoned frozen ruins in Frostveil Field across seeds', () => {
    expect(crusader.npc.map).toBe('frostveil');
    for (const seed of [0, 7, 42, 209]) {
      const map = generateFrostveil(seed);
      const blocked = (cell: typeof crusader.npc.at) => map.props.has(cellKey(cell));
      expect(blocked(crusader.npc.at)).toBe(false);
      expect(map.spawnCells).not.toContainEqual(crusader.npc.at);
      expect(findPath(map.grid, map.entrance, crusader.npc.at, blocked)).not.toBeNull();
      expect(map.structures?.some((s) => s.art === 'frostveil-tundra/frozen-stone-ruin'
        && Math.hypot(s.at.gx - crusader.npc.at.gx, s.at.gy - crusader.npc.at.gy) <= 3)).toBe(true);
    }
  });

  it('uses the live Frostveil Field roster, obtainable drops, and existing Dawnbreaker Mace & Aegis legendary', () => {
    const frostveil = getMapConfig(crusader.map);
    for (const { monster, minStage } of crusader.hunt) {
      const stage = applyStageToMapConfig(frostveil, minStage ?? 1);
      expect([...stage.monsters, ...(stage.bosses ?? [])].map(({ kind }) => kind)).toContain(monster);
    }
    const drops = [MONSTERS['frostback-brute'], MONSTERS.skarr]
      .flatMap((monster) => monster.drops.map(({ itemId }) => itemId));
    expect(drops).toEqual(expect.arrayContaining([...Object.keys(crusader.delivery), ...Object.keys(crusader.recipe.items)]));
    expect(EQUIPMENT_BY_ID[crusader.recipe.itemId]).toMatchObject({
      name: 'Dawnbreaker Mace & Aegis',
      rarity: 'legendary',
      allowedTroops: ['crusader'],
    });
  });

  it('tracks Frostveil kills with Crusader deployed, validates delivery/quiz, and unlocks Dawnbreaker Mace & Aegis forging', () => {
    const party = {
      ...recruit(),
      activeParty: ['wizard', 'crusader'],
      hiredTroops: { wizard: 1, crusader: 1 },
    };
    const withoutCrusader = { ...party, activeParty: ['wizard'] };
    const crusaderKills = Object.fromEntries(crusader.hunt.map(({ monster, count }) => [monster, count]));
    const crusaderCorrect = Object.fromEntries(crusader.quiz.map((_, i) => [i, 0]));

    expect(legacyNpcMarker(withoutCrusader, crusader)).toBe('');
    expect(advanceClassLegacy(withoutCrusader, crusader, 'accept')).toEqual({ ok: false, reason: 'class-not-deployed' });
    expect(legacyNpcMarker(party, crusader)).toBe('!');

    const wizardHunting = saved(advanceClassLegacy(party, wizard, 'accept'));
    const bothHunting = saved(advanceClassLegacy(wizardHunting, crusader, 'accept'));

    expect(fieldKills(bothHunting, 'frostveil', withoutCrusader.activeParty, crusaderKills).classLegacies[crusader.id]?.kills).toEqual({});
    expect(fieldKills(bothHunting, 'fields', party.activeParty, crusaderKills).classLegacies[crusader.id]?.kills).toEqual({});

    const hunted = fieldKills(bothHunting, 'frostveil', party.activeParty, { ...crusaderKills, 'frostback-brute': 200, 'rimefang-wolf': 40 });
    expect(hunted.classLegacies[crusader.id]?.kills).toEqual(crusaderKills);
    expect(hunted.classLegacies[wizard.id]?.kills).toEqual({ 'frostback-brute': 100, skarr: 3 });
    expect(legacyNpcMarker(hunted, crusader)).toBe('?');

    const gathering = saved(advanceClassLegacy(hunted, crusader, 'report'));
    expect(advanceClassLegacy(gathering, crusader, 'deliver').ok).toBe(false);
    const quiz = saved(advanceClassLegacy({ ...gathering, items: { ...crusader.delivery, 'glacial-ice-shard': 30 } }, crusader, 'deliver'));
    expect(quiz.items).toEqual({ 'glacial-ice-shard': 5 });

    expect(advanceClassLegacy(quiz, crusader, 'pass-quiz', { ...crusaderCorrect, 2: 3 })).toEqual({ ok: false, reason: 'quiz-failed' });
    expect(quiz.classLegacies[crusader.id]?.stage).toBe('quiz');
    expect(newLegacyQuiz(crusader, () => 0)).not.toEqual(newLegacyQuiz(crusader, () => 0.99));
    expect(newLegacyQuiz(crusader)).toHaveLength(5);
    expect(newLegacyQuiz(crusader).every((q) => q.choices.length === 4)).toBe(true);

    expect(attemptForge(quiz, crusader.recipe.id, 0, 42, 0)).toEqual({ ok: false, reason: 'recipe-locked' });
    const completed = normalizeProgression(JSON.parse(JSON.stringify(
      saved(advanceClassLegacy(quiz, crusader, 'pass-quiz', crusaderCorrect)),
    )));
    expect(completed.classLegacies[crusader.id]?.stage).toBe('completed');
    expect(availableEquipCount(completed, crusader.recipe.itemId)).toBe(0);
    expect(legacyNpcMarker(completed, crusader)).toBe('');
    expect(completed.classLegacies[wizard.id]?.stage).toBe('hunting');

    const supplied = { ...completed, marks: crusader.recipe.marks, items: { ...crusader.recipe.items } };
    expect(attemptForge({ ...supplied, marks: crusader.recipe.marks - 1 }, crusader.recipe.id, 0.999, 42, 0).ok).toBe(false);
    const forged = attemptForge(supplied, crusader.recipe.id, 0.999, 42, 0);
    expect(forged).toMatchObject({ ok: true, succeeded: true, chancePct: 100, itemId: 'dawnbreaker-mace-aegis' });
    if (!forged.ok) throw new Error(forged.reason);
    expect(forged.state.marks).toBe(0);
    expect(forged.state.items).toEqual({});
    expect(forged.state.classLegacies[crusader.id]?.crafts).toBe(1);
    expect(Object.values(forged.state.equipInstances).filter((inst) => inst.itemId === 'dawnbreaker-mace-aegis')).toHaveLength(1);
  });
});

describe('Gunner Class Legacy', () => {
  const gunner = CLASS_LEGACIES.find((quest) => quest.classId === 'gunner')!;
  const bard = CLASS_LEGACIES.find((quest) => quest.classId === 'bard')!;

  it('places Silas by the Steppe Town forge and uses obtainable hunt and crafting requirements', () => {
    const town = generateMap(gunner.npc.map, 0);
    const { at } = gunner.npc;
    const blocked = (cell: typeof at) => town.props.has(cellKey(cell));
    expect(town.id).toBe('steppetown');
    expect(blocked(at)).toBe(false);
    expect(at).not.toEqual(bard.npc.at);
    expect(findPath(town.grid, STEPPE_TOWN_PLAZA, at, blocked)).not.toBeNull();
    expect(town.structures?.some((s) => s.kind === 'stall' &&
      Math.abs(s.at.gx - at.gx) + Math.abs(s.at.gy - at.gy) <= 3)).toBe(true);
    const config = getMapConfig(gunner.map);
    for (const { monster, minStage } of gunner.hunt) {
      const stage = applyStageToMapConfig(config, minStage ?? 1);
      expect([...stage.monsters, ...stage.bosses].map(({ kind }) => kind)).toContain(monster);
    }
    const drops = [MONSTERS['sunscale-scorpion'], MONSTERS.dustwisp, MONSTERS.skeleton]
      .flatMap((monster) => monster.drops.map(({ itemId }) => itemId));
    expect(drops).toEqual(expect.arrayContaining([...Object.keys(gunner.delivery), ...Object.keys(gunner.recipe.items)]));
    expect(EQUIPMENT_BY_ID[gunner.recipe.itemId]).toMatchObject({ rarity: 'legendary', allowedTroops: ['gunner'] });
  });

  it('tracks Bard and Gunner independently and gates the repeatable Brassfire recipe behind the quiz', () => {
    const prior = normalizeProgression({
      ...recruit(),
      activeParty: ['warden', 'bard'],
      hiredTroops: { bard: 1, gunner: 1 },
      classLegacies: { [id]: { stage: 'completed', crafts: 2 } },
    });
    expect(legacyNpcMarker(prior, gunner)).toBe('');
    expect(advanceClassLegacy(prior, gunner, 'accept').ok).toBe(false);
    const bardHunt = saved(advanceClassLegacy(prior, bard, 'accept'));
    const party = [...prior.activeParty, 'gunner'];
    const hunting = saved(advanceClassLegacy({ ...bardHunt, activeParty: party }, gunner, 'accept'));
    const kills = Object.fromEntries(gunner.hunt.map(({ monster, count }) => [monster, count]));
    expect(fieldKills(hunting, 'steppe', prior.activeParty, kills).classLegacies[gunner.id]?.kills).toEqual({});
    const hunted = fieldKills(hunting, 'steppe', party, kills);
    expect(hunted.classLegacies[gunner.id]?.kills).toEqual(kills);
    expect(hunted.classLegacies[bard.id]?.kills).toEqual({ kharok: 2 });
    const gathering = saved(advanceClassLegacy(hunted, gunner, 'report'));
    const quiz = saved(advanceClassLegacy({ ...gathering, items: { ...gunner.delivery } }, gunner, 'deliver'));
    expect(quiz.items).toEqual({});
    expect(advanceClassLegacy(quiz, gunner, 'pass-quiz', { ...correct, 3: 1 })).toMatchObject({ reason: 'quiz-failed' });
    expect(attemptForge(quiz, gunner.recipe.id, 0, 42, 0)).toMatchObject({ reason: 'recipe-locked' });
    const complete = normalizeProgression(saved(advanceClassLegacy(quiz, gunner, 'pass-quiz', correct)));
    expect(complete.classLegacies[id]).toEqual(prior.classLegacies[id]);
    expect(complete.classLegacies[bard.id]?.stage).toBe('hunting');
    expect(availableEquipCount(complete, gunner.recipe.itemId)).toBe(0);
    const items = Object.fromEntries(Object.entries(gunner.recipe.items).map(([key, amount]) => [key, 2 * amount]));
    const forged = attemptForge({ ...complete, marks: 2 * gunner.recipe.marks, items }, gunner.recipe.id, 0.999, 42, 0);
    expect(forged).toMatchObject({ ok: true, succeeded: true, chancePct: 100, itemId: gunner.recipe.itemId });
    if (!forged.ok) throw new Error(forged.reason);
    expect(forged.state.marks).toBe(gunner.recipe.marks);
    expect(forged.state.items).toEqual(gunner.recipe.items);
    expect(attemptForge(forged.state, gunner.recipe.id, 0, 42, 0)).toMatchObject({ reason: 'stale-forge-offer' });
    expect(attemptForge(forged.state, gunner.recipe.id, 0, 42, 1)).toMatchObject({ ok: true, succeeded: true });
  });
});

describe('Archer Class Legacy', () => {
  const archer = CLASS_LEGACIES.find((quest) => quest.classId === 'archer')!;
  const warden = CLASS_LEGACIES.find((quest) => quest.classId === 'warden')!;
  const brawler = CLASS_LEGACIES.find((quest) => quest.classId === 'brawler')!;

  it('places Sylvara on the edge of the entrance clearing and uses obtainable targets and materials', () => {
    const { at } = archer.npc;
    expect(archer.npc.map).toBe('fields');
    expect(at).not.toEqual(brawler.npc.at);
    for (const seed of [0, 42, 209, 0xffffffff]) {
      const map = generateFields(seed);
      expect(map.props.has(cellKey(at))).toBe(false);
      expect(map.spawnCells).not.toContainEqual(at);
      expect(findPath(map.grid, map.entrance, at, (cell) => map.props.has(cellKey(cell)))).not.toBeNull();
    }
    const config = getMapConfig(archer.map);
    for (const { monster, minStage } of archer.hunt) {
      const stage = applyStageToMapConfig(config, minStage ?? 1);
      expect([...stage.monsters, ...stage.bosses].map(({ kind }) => kind)).toContain(monster);
    }
    const drops = [MONSTERS.treant, MONSTERS.earthliar, MONSTERS['frostback-brute']].flatMap((m) => m.drops.map(({ itemId }) => itemId));
    expect(drops).toEqual(expect.arrayContaining([...Object.keys(archer.delivery), ...Object.keys(archer.recipe.items)]));
    expect(EQUIPMENT_BY_ID[archer.recipe.itemId]).toMatchObject({ rarity: 'legendary', allowedTroops: ['archer'] });
  });

  it('keeps Archer progress separate and consumes Oak Log inventory items through the existing forge', () => {
    const prior = normalizeProgression({
      ...recruit(),
      hiredTroops: { reaper: 1, archer: 1 },
      classLegacies: { [brawler.id]: { stage: 'completed', crafts: 2 } },
    });
    expect(legacyNpcMarker(prior, archer)).toBe('');
    expect(advanceClassLegacy(prior, archer, 'accept').ok).toBe(false);
    const wardenHunt = saved(advanceClassLegacy(prior, warden, 'accept'));
    const party = [...prior.activeParty, 'archer'];
    const hunting = saved(advanceClassLegacy({ ...wardenHunt, activeParty: party }, archer, 'accept'));
    const kills = Object.fromEntries(archer.hunt.map(({ monster, count }) => [monster, count]));
    expect(fieldKills(hunting, 'fields', prior.activeParty, kills).classLegacies[archer.id]?.kills).toEqual({});
    const hunted = fieldKills(hunting, 'fields', party, kills);
    expect(hunted.classLegacies[archer.id]?.kills).toEqual(kills);
    expect(hunted.classLegacies[warden.id]?.kills).toEqual({ 'field-boar': 75, 'two-headed-serpent': 1 });
    const gathering = saved(advanceClassLegacy(hunted, archer, 'report'));
    const town = { ...gathering.town, goods: { ...gathering.town.goods, oakLog: 50 } };
    expect(advanceClassLegacy({ ...gathering, town, items: { 'tanned-wing-leather': 20, 'golden-sap': 10 } }, archer, 'deliver').ok).toBe(false);
    const quiz = saved(advanceClassLegacy({ ...gathering, town, items: { ...archer.delivery } }, archer, 'deliver'));
    expect(quiz.items).toEqual({});
    expect(quiz.town.goods.oakLog).toBe(50);
    expect(advanceClassLegacy(quiz, archer, 'pass-quiz', { ...correct, 4: 1 })).toMatchObject({ reason: 'quiz-failed' });
    expect(attemptForge(quiz, archer.recipe.id, 0, 42, 0)).toMatchObject({ reason: 'recipe-locked' });
    const complete = normalizeProgression(saved(advanceClassLegacy(quiz, archer, 'pass-quiz', correct)));
    expect(complete.classLegacies[brawler.id]).toEqual(prior.classLegacies[brawler.id]);
    expect(complete.classLegacies[warden.id]?.stage).toBe('hunting');
    expect(availableEquipCount(complete, archer.recipe.itemId)).toBe(0);
    const items = Object.fromEntries(Object.entries(archer.recipe.items).map(([key, amount]) => [key, 2 * amount]));
    const forged = attemptForge({ ...complete, marks: 2 * archer.recipe.marks, items }, archer.recipe.id, 0.999, 42, 0);
    expect(forged).toMatchObject({ ok: true, succeeded: true, chancePct: 100, itemId: archer.recipe.itemId });
    if (!forged.ok) throw new Error(forged.reason);
    expect(forged.state.marks).toBe(archer.recipe.marks);
    expect(forged.state.items).toEqual(archer.recipe.items);
    expect(forged.state.town.goods.oakLog).toBe(50);
    expect(attemptForge(forged.state, archer.recipe.id, 0, 42, 0)).toMatchObject({ reason: 'stale-forge-offer' });
    expect(attemptForge(forged.state, archer.recipe.id, 0, 42, 1)).toMatchObject({ ok: true, succeeded: true });
  });
});

describe('Dragoon Class Legacy', () => {
  const dragoon = CLASS_LEGACIES.find((quest) => quest.classId === 'dragoon')!;
  const warden = CLASS_LEGACIES.find((quest) => quest.classId === 'warden')!;

  it('places Draven beside the weathered sandstone ruins on Sunscar Steppe across seeds', () => {
    expect(dragoon.npc.map).toBe('steppe');
    for (const seed of [0, 7, 42, 209]) {
      const map = generateSteppe(seed);
      const blocked = (cell: typeof dragoon.npc.at) => map.props.has(cellKey(cell));
      expect(blocked(dragoon.npc.at)).toBe(false);
      expect(map.spawnCells).not.toContainEqual(dragoon.npc.at);
      expect(findPath(map.grid, map.entrance, dragoon.npc.at, blocked)).not.toBeNull();
      expect(map.tiles.some((t) => t.prop === 'weathered-sandstone-ruin'
        && Math.hypot(t.gx - dragoon.npc.at.gx, t.gy - dragoon.npc.at.gy) <= 2)).toBe(true);
    }
  });

  it('uses live Sunscar Steppe & Emberstead Fields rosters, obtainable drops, and existing Glacial Dragon-Lance', () => {
    for (const { monster, minStage, map: targetMap } of dragoon.hunt) {
      const cfg = getMapConfig(targetMap ?? dragoon.map);
      const stage = applyStageToMapConfig(cfg, minStage ?? 1);
      expect([...stage.monsters, ...(stage.bosses ?? [])].map(({ kind }) => kind)).toContain(monster);
    }
    const drops = [
      MONSTERS['sunscale-scorpion'], MONSTERS.dustwisp, MONSTERS['two-headed-serpent'],
      MONSTERS['frostback-brute'], MONSTERS.skarr,
    ].flatMap((monster) => monster.drops.map(({ itemId }) => itemId));
    expect(drops).toEqual(expect.arrayContaining([...Object.keys(dragoon.delivery), ...Object.keys(dragoon.recipe.items)]));
    expect(EQUIPMENT_BY_ID[dragoon.recipe.itemId]).toMatchObject({
      name: 'Glacial Dragon-Lance',
      rarity: 'legendary',
      allowedTroops: ['dragoon'],
    });
  });

  it('tracks multi-map kills with Dragoon deployed, validates delivery/quiz, and unlocks Glacial Dragon-Lance forging', () => {
    const party = {
      ...recruit(),
      activeParty: ['warden', 'dragoon'],
      hiredTroops: { dragoon: 1 },
    };
    const withoutDragoon = { ...party, activeParty: ['warden'] };
    const dragoonCorrect = Object.fromEntries(dragoon.quiz.map((_, i) => [i, 0]));

    expect(legacyNpcMarker(withoutDragoon, dragoon)).toBe('');
    expect(advanceClassLegacy(withoutDragoon, dragoon, 'accept')).toEqual({ ok: false, reason: 'class-not-deployed' });
    expect(legacyNpcMarker(party, dragoon)).toBe('!');

    const wardenHunting = saved(advanceClassLegacy(party, warden, 'accept'));
    const bothHunting = saved(advanceClassLegacy(wardenHunting, dragoon, 'accept'));

    expect(fieldKills(bothHunting, 'steppe', withoutDragoon.activeParty, { 'cactus-golem': 150 }).classLegacies[dragoon.id]?.kills).toEqual({});
    expect(fieldKills(bothHunting, 'fields', party.activeParty, { 'cactus-golem': 150 }).classLegacies[dragoon.id]?.kills).toEqual({});
    expect(fieldKills(bothHunting, 'steppe', party.activeParty, { 'two-headed-serpent': 2 }).classLegacies[dragoon.id]?.kills).toEqual({});

    const afterSteppe = fieldKills(bothHunting, 'steppe', party.activeParty, {
      'cactus-golem': 180, 'sunscale-scorpion': 120, kharok: 5,
    });
    expect(afterSteppe.classLegacies[dragoon.id]?.kills).toEqual({
      'cactus-golem': 150, 'sunscale-scorpion': 100, kharok: 3,
    });
    expect(legacyNpcMarker(afterSteppe, dragoon)).toBe('');

    const afterFields = fieldKills(afterSteppe, 'fields', party.activeParty, { 'two-headed-serpent': 3 });
    expect(afterFields.classLegacies[dragoon.id]?.kills).toEqual({
      'cactus-golem': 150, 'sunscale-scorpion': 100, kharok: 3, 'two-headed-serpent': 2,
    });
    expect(afterFields.classLegacies[warden.id]?.kills).toEqual({ 'two-headed-serpent': 1 });
    expect(legacyNpcMarker(afterFields, dragoon)).toBe('?');

    const gathering = saved(advanceClassLegacy(afterFields, dragoon, 'report'));
    expect(advanceClassLegacy(gathering, dragoon, 'deliver').ok).toBe(false);
    const quiz = saved(advanceClassLegacy({ ...gathering, items: { ...dragoon.delivery, 'serpent-scale': 15 } }, dragoon, 'deliver'));
    expect(quiz.items).toEqual({ 'serpent-scale': 5 });

    expect(advanceClassLegacy(quiz, dragoon, 'pass-quiz', { ...dragoonCorrect, 4: 2 })).toEqual({ ok: false, reason: 'quiz-failed' });
    expect(quiz.classLegacies[dragoon.id]?.stage).toBe('quiz');
    expect(newLegacyQuiz(dragoon, () => 0)).not.toEqual(newLegacyQuiz(dragoon, () => 0.99));
    expect(newLegacyQuiz(dragoon)).toHaveLength(5);
    expect(newLegacyQuiz(dragoon).every((q) => q.choices.length === 4)).toBe(true);

    expect(attemptForge(quiz, dragoon.recipe.id, 0, 42, 0)).toEqual({ ok: false, reason: 'recipe-locked' });
    const completed = normalizeProgression(JSON.parse(JSON.stringify(
      saved(advanceClassLegacy(quiz, dragoon, 'pass-quiz', dragoonCorrect)),
    )));
    expect(completed.classLegacies[dragoon.id]?.stage).toBe('completed');
    expect(availableEquipCount(completed, dragoon.recipe.itemId)).toBe(0);
    expect(legacyNpcMarker(completed, dragoon)).toBe('');
    expect(completed.classLegacies[warden.id]?.stage).toBe('hunting');

    const supplied = { ...completed, marks: dragoon.recipe.marks, items: { ...dragoon.recipe.items } };
    expect(attemptForge({ ...supplied, marks: dragoon.recipe.marks - 1 }, dragoon.recipe.id, 0.999, 42, 0).ok).toBe(false);
    const forged = attemptForge(supplied, dragoon.recipe.id, 0.999, 42, 0);
    expect(forged).toMatchObject({ ok: true, succeeded: true, chancePct: 100, itemId: 'glacial-dragon-lance' });
    if (!forged.ok) throw new Error(forged.reason);
    expect(forged.state.marks).toBe(0);
    expect(forged.state.items).toEqual({});
    expect(forged.state.classLegacies[dragoon.id]?.crafts).toBe(1);
    expect(Object.values(forged.state.equipInstances).filter((inst) => inst.itemId === 'glacial-dragon-lance')).toHaveLength(1);
  });
});

describe('Samurai Class Legacy', () => {
  const samurai = CLASS_LEGACIES.find((quest) => quest.classId === 'samurai')!;
  const dragoon = CLASS_LEGACIES.find((quest) => quest.classId === 'dragoon')!;

  it('places Takeshi beside the southern sandstone rock formation away from Draven across seeds', () => {
    expect(samurai.npc.map).toBe('steppe');
    expect(Math.hypot(samurai.npc.at.gx - dragoon.npc.at.gx, samurai.npc.at.gy - dragoon.npc.at.gy)).toBeGreaterThanOrEqual(6);
    for (const seed of [0, 7, 42, 209]) {
      const map = generateSteppe(seed);
      const blocked = (cell: typeof samurai.npc.at) => map.props.has(cellKey(cell));
      expect(blocked(samurai.npc.at)).toBe(false);
      expect(map.spawnCells).not.toContainEqual(samurai.npc.at);
      expect(findPath(map.grid, map.entrance, samurai.npc.at, blocked)).not.toBeNull();
      expect(map.tiles.some((t) => t.prop === 'sandstone-boulders-b'
        && Math.hypot(t.gx - samurai.npc.at.gx, t.gy - samurai.npc.at.gy) <= 3)).toBe(true);
    }
  });

  it('uses live Sunscar Steppe roster, obtainable drops, and existing Rime-Edged Nodachi legendary', () => {
    const steppe = getMapConfig(samurai.map);
    for (const { monster, minStage } of samurai.hunt) {
      const stage = applyStageToMapConfig(steppe, minStage ?? 1);
      expect([...stage.monsters, ...(stage.bosses ?? [])].map(({ kind }) => kind)).toContain(monster);
    }
    const drops = [
      MONSTERS['dune-stalker'], MONSTERS.kharok, MONSTERS.skeleton,
      MONSTERS['frostback-brute'], MONSTERS.cryowisp,
    ].flatMap((monster) => monster.drops.map(({ itemId }) => itemId));
    expect(drops).toEqual(expect.arrayContaining([...Object.keys(samurai.delivery), ...Object.keys(samurai.recipe.items)]));
    expect(EQUIPMENT_BY_ID[samurai.recipe.itemId]).toMatchObject({
      name: 'Rime-Edged Nodachi',
      rarity: 'legendary',
      element: 'water',
      allowedTroops: ['samurai'],
    });
  });

  it('tracks Steppe kills with Samurai deployed, validates delivery/quiz, and unlocks Rime-Edged Nodachi forging', () => {
    const party = {
      ...recruit(),
      activeParty: ['dragoon', 'samurai'],
      hiredTroops: { dragoon: 1, samurai: 1 },
    };
    const withoutSamurai = { ...party, activeParty: ['dragoon'] };
    const samuraiKills = Object.fromEntries(samurai.hunt.map(({ monster, count }) => [monster, count]));
    const samuraiCorrect = Object.fromEntries(samurai.quiz.map((_, i) => [i, 0]));

    expect(legacyNpcMarker(withoutSamurai, samurai)).toBe('');
    expect(advanceClassLegacy(withoutSamurai, samurai, 'accept')).toEqual({ ok: false, reason: 'class-not-deployed' });
    expect(legacyNpcMarker(party, samurai)).toBe('!');

    const dragoonHunting = saved(advanceClassLegacy(party, dragoon, 'accept'));
    const bothHunting = saved(advanceClassLegacy(dragoonHunting, samurai, 'accept'));

    expect(fieldKills(bothHunting, 'steppe', withoutSamurai.activeParty, samuraiKills).classLegacies[samurai.id]?.kills).toEqual({});
    expect(fieldKills(bothHunting, 'fields', party.activeParty, samuraiKills).classLegacies[samurai.id]?.kills).toEqual({});

    const hunted = fieldKills(bothHunting, 'steppe', party.activeParty, { ...samuraiKills, 'dune-stalker': 150, 'cactus-golem': 20 });
    expect(hunted.classLegacies[samurai.id]?.kills).toEqual(samuraiKills);
    expect(hunted.classLegacies[dragoon.id]?.kills).toEqual({ 'cactus-golem': 20, kharok: 3 });
    expect(legacyNpcMarker(hunted, samurai)).toBe('?');

    const gathering = saved(advanceClassLegacy(hunted, samurai, 'report'));
    expect(advanceClassLegacy(gathering, samurai, 'deliver').ok).toBe(false);
    const quiz = saved(advanceClassLegacy({ ...gathering, items: { ...samurai.delivery, 'jackal-fang': 20 } }, samurai, 'deliver'));
    expect(quiz.items).toEqual({ 'jackal-fang': 5 });

    expect(advanceClassLegacy(quiz, samurai, 'pass-quiz', { ...samuraiCorrect, 3: 1 })).toEqual({ ok: false, reason: 'quiz-failed' });
    expect(quiz.classLegacies[samurai.id]?.stage).toBe('quiz');
    expect(newLegacyQuiz(samurai, () => 0)).not.toEqual(newLegacyQuiz(samurai, () => 0.99));
    expect(newLegacyQuiz(samurai)).toHaveLength(5);
    expect(newLegacyQuiz(samurai).every((q) => q.choices.length === 4)).toBe(true);

    expect(attemptForge(quiz, samurai.recipe.id, 0, 42, 0)).toEqual({ ok: false, reason: 'recipe-locked' });
    const completed = normalizeProgression(JSON.parse(JSON.stringify(
      saved(advanceClassLegacy(quiz, samurai, 'pass-quiz', samuraiCorrect)),
    )));
    expect(completed.classLegacies[samurai.id]?.stage).toBe('completed');
    expect(availableEquipCount(completed, samurai.recipe.itemId)).toBe(0);
    expect(legacyNpcMarker(completed, samurai)).toBe('');
    expect(completed.classLegacies[dragoon.id]?.stage).toBe('hunting');

    const supplied = { ...completed, marks: samurai.recipe.marks, items: { ...samurai.recipe.items } };
    expect(attemptForge({ ...supplied, marks: samurai.recipe.marks - 1 }, samurai.recipe.id, 0.999, 42, 0).ok).toBe(false);
    const forged = attemptForge(supplied, samurai.recipe.id, 0.999, 42, 0);
    expect(forged).toMatchObject({ ok: true, succeeded: true, chancePct: 100, itemId: 'rime-edged-nodachi' });
    if (!forged.ok) throw new Error(forged.reason);
    expect(forged.state.marks).toBe(0);
    expect(forged.state.items).toEqual({});
    expect(forged.state.classLegacies[samurai.id]?.crafts).toBe(1);
    expect(Object.values(forged.state.equipInstances).filter((inst) => inst.itemId === 'rime-edged-nodachi')).toHaveLength(1);
  });
});

describe('Alchemist Class Legacy', () => {
  const alchemist = CLASS_LEGACIES.find((quest) => quest.classId === 'alchemist')!;

  it('places Mirella on a reachable western Mirewood tile separate from Vareth across map seeds', () => {
    expect(alchemist.npc.map).toBe('mirewood');
    expect(alchemist.npc.name).toBe('Mirella, the Mad Chemist');
    expect(Math.hypot(alchemist.npc.at.gx - def.npc.at.gx, alchemist.npc.at.gy - def.npc.at.gy)).toBeGreaterThanOrEqual(4);
    for (let seed = 0; seed < 16; seed++) {
      const map = generateMirewood(seed);
      const blocked = (cell: typeof alchemist.npc.at) => map.props.has(cellKey(cell));
      expect(blocked(alchemist.npc.at)).toBe(false);
      expect(map.spawnCells).not.toContainEqual(alchemist.npc.at);
      expect(findPath(map.grid, map.entrance, alchemist.npc.at, blocked)).not.toBeNull();
    }
  });

  it('uses the live Mirewood roster, obtainable drops, and existing Philosopher’s Crucible legendary', () => {
    const mirewood = getMapConfig(alchemist.map);
    for (const { monster, minStage } of alchemist.hunt) {
      const stage = applyStageToMapConfig(mirewood, minStage ?? 1);
      expect([...stage.monsters, ...(stage.bosses ?? [])].map(({ kind }) => kind)).toContain(monster);
    }
    const drops = [
      MONSTERS['sporeling-dasher'], MONSTERS['gloomspore-puffball'], MONSTERS['bog-toad'], MONSTERS.mycelion,
    ].flatMap((monster) => monster.drops.map(({ itemId }) => itemId));
    expect(drops).toEqual(expect.arrayContaining([...Object.keys(alchemist.delivery), ...Object.keys(alchemist.recipe.items)]));
    expect(EQUIPMENT_BY_ID[alchemist.recipe.itemId]).toMatchObject({
      name: "Philosopher's Crucible",
      rarity: 'legendary',
      allowedTroops: ['alchemist'],
    });
  });

  it('tracks Mirewood kills with Alchemist deployed, validates delivery/quiz, and unlocks Philosopher’s Crucible forging', () => {
    const party = {
      ...recruit(),
      activeParty: ['reaper', 'alchemist'],
      hiredTroops: { reaper: 1, alchemist: 1 },
    };
    const withoutAlchemist = { ...party, activeParty: ['reaper'] };
    const alchemistKills = Object.fromEntries(alchemist.hunt.map(({ monster, count }) => [monster, count]));
    const alchemistCorrect = Object.fromEntries(alchemist.quiz.map((_, i) => [i, 0]));

    expect(legacyNpcMarker(withoutAlchemist, alchemist)).toBe('');
    expect(advanceClassLegacy(withoutAlchemist, alchemist, 'accept')).toEqual({ ok: false, reason: 'class-not-deployed' });
    expect(legacyNpcMarker(party, alchemist)).toBe('!');

    const reaperHunting = saved(advanceClassLegacy(party, def, 'accept'));
    const bothHunting = saved(advanceClassLegacy(reaperHunting, alchemist, 'accept'));

    expect(fieldKills(bothHunting, 'mirewood', withoutAlchemist.activeParty, alchemistKills).classLegacies[alchemist.id]?.kills).toEqual({});
    expect(fieldKills(bothHunting, 'fields', party.activeParty, alchemistKills).classLegacies[alchemist.id]?.kills).toEqual({});

    const hunted = fieldKills(bothHunting, 'mirewood', party.activeParty, { ...alchemistKills, 'sporeling-dasher': 150, 'fen-wraith': 10 });
    expect(hunted.classLegacies[alchemist.id]?.kills).toEqual(alchemistKills);
    expect(hunted.classLegacies[def.id]?.kills).toEqual({ 'fen-wraith': 10, mycelion: 3 });
    expect(legacyNpcMarker(hunted, alchemist)).toBe('?');

    const gathering = saved(advanceClassLegacy(hunted, alchemist, 'report'));
    expect(advanceClassLegacy(gathering, alchemist, 'deliver').ok).toBe(false);
    const quiz = saved(advanceClassLegacy({ ...gathering, items: { ...alchemist.delivery, 'spotted-cap': 30 } }, alchemist, 'deliver'));
    expect(quiz.items).toEqual({ 'spotted-cap': 5 });

    expect(advanceClassLegacy(quiz, alchemist, 'pass-quiz', { ...alchemistCorrect, 2: 1 })).toEqual({ ok: false, reason: 'quiz-failed' });
    expect(quiz.classLegacies[alchemist.id]?.stage).toBe('quiz');
    expect(newLegacyQuiz(alchemist, () => 0)).not.toEqual(newLegacyQuiz(alchemist, () => 0.99));
    expect(newLegacyQuiz(alchemist)).toHaveLength(5);
    expect(newLegacyQuiz(alchemist).every((q) => q.choices.length === 4)).toBe(true);

    expect(attemptForge(quiz, alchemist.recipe.id, 0, 42, 0)).toEqual({ ok: false, reason: 'recipe-locked' });
    const completed = normalizeProgression(JSON.parse(JSON.stringify(
      saved(advanceClassLegacy(quiz, alchemist, 'pass-quiz', alchemistCorrect)),
    )));
    expect(completed.classLegacies[alchemist.id]?.stage).toBe('completed');
    expect(availableEquipCount(completed, alchemist.recipe.itemId)).toBe(0);
    expect(legacyNpcMarker(completed, alchemist)).toBe('');
    expect(completed.classLegacies[def.id]?.stage).toBe('hunting');

    const supplied = { ...completed, marks: alchemist.recipe.marks, items: { ...alchemist.recipe.items } };
    expect(attemptForge({ ...supplied, marks: alchemist.recipe.marks - 1 }, alchemist.recipe.id, 0.999, 42, 0).ok).toBe(false);
    const forged = attemptForge(supplied, alchemist.recipe.id, 0.999, 42, 0);
    expect(forged).toMatchObject({ ok: true, succeeded: true, chancePct: 100, itemId: 'philosophers-crucible' });
    if (!forged.ok) throw new Error(forged.reason);
    expect(forged.state.marks).toBe(0);
    expect(forged.state.items).toEqual({});
    expect(forged.state.classLegacies[alchemist.id]?.crafts).toBe(1);
    expect(Object.values(forged.state.equipInstances).filter((inst) => inst.itemId === 'philosophers-crucible')).toHaveLength(1);
  });
});

describe('Aegis Sage Class Legacy', () => {
  const aegisSage = CLASS_LEGACIES.find((quest) => quest.classId === 'aegis-sage')!;
  const wizard = CLASS_LEGACIES.find((quest) => quest.classId === 'wizard')!;

  it('places Aetherion at the secluded frozen pond sanctuary in Frostveil Town away from Eldrin', () => {
    const map = generateMap(aegisSage.npc.map, 0);
    const blocked = (cell: typeof FROSTVEIL_TOWN_PLAZA) => map.props.has(cellKey(cell));
    expect(map.id).toBe('frostveiltown');
    expect(aegisSage.npc.name).toBe('Aetherion, the Arcane Keeper');
    expect(Math.hypot(aegisSage.npc.at.gx - wizard.npc.at.gx, aegisSage.npc.at.gy - wizard.npc.at.gy)).toBeGreaterThanOrEqual(20);
    expect(blocked(aegisSage.npc.at)).toBe(false);
    expect(findPath(map.grid, FROSTVEIL_TOWN_PLAZA, aegisSage.npc.at, blocked)).not.toBeNull();
  });

  it('uses the live Frostveil roster, obtainable drops, and existing Sanctum Grimoire legendary', () => {
    const frostveil = getMapConfig(aegisSage.map);
    for (const { monster, minStage } of aegisSage.hunt) {
      const stage = applyStageToMapConfig(frostveil, minStage ?? 1);
      expect([...stage.monsters, ...(stage.bosses ?? [])].map(({ kind }) => kind)).toContain(monster);
    }
    const drops = [
      MONSTERS.cryowisp, MONSTERS['icicle-bat'], MONSTERS['glacier-beetle'], MONSTERS.skarr,
    ].flatMap((monster) => monster.drops.map(({ itemId }) => itemId));
    expect(drops).toEqual(expect.arrayContaining([...Object.keys(aegisSage.delivery), ...Object.keys(aegisSage.recipe.items)]));
    expect(EQUIPMENT_BY_ID[aegisSage.recipe.itemId]).toMatchObject({
      name: 'Sanctum Grimoire',
      rarity: 'legendary',
      allowedTroops: ['aegis-sage'],
    });
  });

  it('tracks Frostveil kills with Aegis Sage deployed, validates delivery/quiz, and unlocks Sanctum Grimoire forging', () => {
    const party = {
      ...recruit(),
      activeParty: ['wizard', 'aegis-sage'],
      hiredTroops: { wizard: 1, 'aegis-sage': 1 },
    };
    const withoutSage = { ...party, activeParty: ['wizard'] };
    const sageKills = Object.fromEntries(aegisSage.hunt.map(({ monster, count }) => [monster, count]));
    const sageCorrect = Object.fromEntries(aegisSage.quiz.map((_, i) => [i, 0]));

    expect(legacyNpcMarker(withoutSage, aegisSage)).toBe('');
    expect(advanceClassLegacy(withoutSage, aegisSage, 'accept')).toEqual({ ok: false, reason: 'class-not-deployed' });
    expect(legacyNpcMarker(party, aegisSage)).toBe('!');

    const wizardHunting = saved(advanceClassLegacy(party, wizard, 'accept'));
    const bothHunting = saved(advanceClassLegacy(wizardHunting, aegisSage, 'accept'));

    expect(fieldKills(bothHunting, 'frostveil', withoutSage.activeParty, sageKills).classLegacies[aegisSage.id]?.kills).toEqual({});
    expect(fieldKills(bothHunting, 'fields', party.activeParty, sageKills).classLegacies[aegisSage.id]?.kills).toEqual({});

    const hunted = fieldKills(bothHunting, 'frostveil', party.activeParty, { ...sageKills, cryowisp: 200, 'frostback-brute': 10 });
    expect(hunted.classLegacies[aegisSage.id]?.kills).toEqual(sageKills);
    expect(hunted.classLegacies[wizard.id]?.kills).toEqual({ cryowisp: 150, 'frostback-brute': 10, 'icicle-bat': 75, skarr: 3 });
    expect(legacyNpcMarker(hunted, aegisSage)).toBe('?');

    const gathering = saved(advanceClassLegacy(hunted, aegisSage, 'report'));
    expect(advanceClassLegacy(gathering, aegisSage, 'deliver').ok).toBe(false);
    const quiz = saved(advanceClassLegacy({ ...gathering, items: { ...aegisSage.delivery, 'chilled-essence': 30 } }, aegisSage, 'deliver'));
    expect(quiz.items).toEqual({ 'chilled-essence': 5 });

    expect(advanceClassLegacy(quiz, aegisSage, 'pass-quiz', { ...sageCorrect, 4: 2 })).toEqual({ ok: false, reason: 'quiz-failed' });
    expect(quiz.classLegacies[aegisSage.id]?.stage).toBe('quiz');
    expect(newLegacyQuiz(aegisSage, () => 0)).not.toEqual(newLegacyQuiz(aegisSage, () => 0.99));
    expect(newLegacyQuiz(aegisSage)).toHaveLength(5);
    expect(newLegacyQuiz(aegisSage).every((q) => q.choices.length === 4)).toBe(true);

    expect(attemptForge(quiz, aegisSage.recipe.id, 0, 42, 0)).toEqual({ ok: false, reason: 'recipe-locked' });
    const completed = normalizeProgression(JSON.parse(JSON.stringify(
      saved(advanceClassLegacy(quiz, aegisSage, 'pass-quiz', sageCorrect)),
    )));
    expect(completed.classLegacies[aegisSage.id]?.stage).toBe('completed');
    expect(availableEquipCount(completed, aegisSage.recipe.itemId)).toBe(0);
    expect(legacyNpcMarker(completed, aegisSage)).toBe('');
    expect(completed.classLegacies[wizard.id]?.stage).toBe('hunting');

    const supplied = { ...completed, marks: aegisSage.recipe.marks, items: { ...aegisSage.recipe.items } };
    expect(attemptForge({ ...supplied, marks: aegisSage.recipe.marks - 1 }, aegisSage.recipe.id, 0.999, 42, 0).ok).toBe(false);
    const forged = attemptForge(supplied, aegisSage.recipe.id, 0.999, 42, 0);
    expect(forged).toMatchObject({ ok: true, succeeded: true, chancePct: 100, itemId: 'sanctum-grimoire' });
    if (!forged.ok) throw new Error(forged.reason);
    expect(forged.state.marks).toBe(0);
    expect(forged.state.items).toEqual({});
    expect(forged.state.classLegacies[aegisSage.id]?.crafts).toBe(1);
    expect(Object.values(forged.state.equipInstances).filter((inst) => inst.itemId === 'sanctum-grimoire')).toHaveLength(1);
  });
});

describe('Fencer Class Legacy', () => {
  const fencer = CLASS_LEGACIES.find((quest) => quest.classId === 'fencer')!;
  const bard = CLASS_LEGACIES.find((quest) => quest.classId === 'bard')!;
  const gunner = CLASS_LEGACIES.find((quest) => quest.classId === 'gunner')!;

  it('places Lucien beside the Steppe Town training yard on a reachable tile away from Lyren and Silas', () => {
    const map = generateMap(fencer.npc.map, 0);
    const blocked = (cell: typeof STEPPE_TOWN_PLAZA) => map.props.has(cellKey(cell));
    expect(map.id).toBe('steppetown');
    expect(fencer.npc.name).toBe('Lucien, the Silver Thorn');
    expect(Math.hypot(fencer.npc.at.gx - bard.npc.at.gx, fencer.npc.at.gy - bard.npc.at.gy)).toBeGreaterThanOrEqual(10);
    expect(Math.hypot(fencer.npc.at.gx - gunner.npc.at.gx, fencer.npc.at.gy - gunner.npc.at.gy)).toBeGreaterThanOrEqual(10);
    expect(blocked(fencer.npc.at)).toBe(false);
    expect(findPath(map.grid, STEPPE_TOWN_PLAZA, fencer.npc.at, blocked)).not.toBeNull();
  });

  it('uses the live Sunscar Steppe roster, obtainable drops, and existing Rimefrost Épée legendary', () => {
    const steppe = getMapConfig(fencer.map);
    for (const { monster, minStage } of fencer.hunt) {
      const stage = applyStageToMapConfig(steppe, minStage ?? 1);
      expect([...stage.monsters, ...(stage.bosses ?? [])].map(({ kind }) => kind)).toContain(monster);
    }
    const drops = [
      MONSTERS['cactus-golem'], MONSTERS['sunscale-scorpion'], MONSTERS['sun-scarab'], MONSTERS.kharok,
      MONSTERS.skeleton, MONSTERS['frostback-brute'], MONSTERS.cryowisp,
    ].flatMap((monster) => monster.drops.map(({ itemId }) => itemId));
    expect(drops).toEqual(expect.arrayContaining([...Object.keys(fencer.delivery), ...Object.keys(fencer.recipe.items)]));
    expect(EQUIPMENT_BY_ID[fencer.recipe.itemId]).toMatchObject({
      name: 'Rimefrost Épée',
      rarity: 'legendary',
      element: 'water',
      allowedTroops: ['fencer'],
    });
  });

  it('tracks Steppe kills with Fencer deployed, validates delivery/quiz, and unlocks Rimefrost Épée forging', () => {
    const party = {
      ...recruit(),
      activeParty: ['gunner', 'fencer'],
      hiredTroops: { gunner: 1, fencer: 1 },
    };
    const withoutFencer = { ...party, activeParty: ['gunner'] };
    const fencerKills = Object.fromEntries(fencer.hunt.map(({ monster, count }) => [monster, count]));
    const fencerCorrect = Object.fromEntries(fencer.quiz.map((_, i) => [i, 0]));

    expect(legacyNpcMarker(withoutFencer, fencer)).toBe('');
    expect(advanceClassLegacy(withoutFencer, fencer, 'accept')).toEqual({ ok: false, reason: 'class-not-deployed' });
    expect(legacyNpcMarker(party, fencer)).toBe('!');

    const gunnerHunting = saved(advanceClassLegacy(party, gunner, 'accept'));
    const bothHunting = saved(advanceClassLegacy(gunnerHunting, fencer, 'accept'));

    expect(fieldKills(bothHunting, 'steppe', withoutFencer.activeParty, fencerKills).classLegacies[fencer.id]?.kills).toEqual({});
    expect(fieldKills(bothHunting, 'fields', party.activeParty, fencerKills).classLegacies[fencer.id]?.kills).toEqual({});

    const hunted = fieldKills(bothHunting, 'steppe', party.activeParty, { ...fencerKills, 'cactus-golem': 200, 'sand-viper': 15 });
    expect(hunted.classLegacies[fencer.id]?.kills).toEqual(fencerKills);
    expect(hunted.classLegacies[gunner.id]?.kills).toEqual({ 'sunscale-scorpion': 125, 'sand-viper': 15, 'cactus-golem': 100, kharok: 2 });
    expect(legacyNpcMarker(hunted, fencer)).toBe('?');

    const gathering = saved(advanceClassLegacy(hunted, fencer, 'report'));
    expect(advanceClassLegacy(gathering, fencer, 'deliver').ok).toBe(false);
    const quiz = saved(advanceClassLegacy({ ...gathering, items: { ...fencer.delivery, 'venomous-stinger': 20 } }, fencer, 'deliver'));
    expect(quiz.items).toEqual({ 'venomous-stinger': 5 });

    expect(advanceClassLegacy(quiz, fencer, 'pass-quiz', { ...fencerCorrect, 1: 2 })).toEqual({ ok: false, reason: 'quiz-failed' });
    expect(quiz.classLegacies[fencer.id]?.stage).toBe('quiz');
    expect(newLegacyQuiz(fencer, () => 0)).not.toEqual(newLegacyQuiz(fencer, () => 0.99));
    expect(newLegacyQuiz(fencer)).toHaveLength(5);
    expect(newLegacyQuiz(fencer).every((q) => q.choices.length === 4)).toBe(true);

    expect(attemptForge(quiz, fencer.recipe.id, 0, 42, 0)).toEqual({ ok: false, reason: 'recipe-locked' });
    const completed = normalizeProgression(JSON.parse(JSON.stringify(
      saved(advanceClassLegacy(quiz, fencer, 'pass-quiz', fencerCorrect)),
    )));
    expect(completed.classLegacies[fencer.id]?.stage).toBe('completed');
    expect(availableEquipCount(completed, fencer.recipe.itemId)).toBe(0);
    expect(legacyNpcMarker(completed, fencer)).toBe('');
    expect(completed.classLegacies[gunner.id]?.stage).toBe('hunting');

    const supplied = { ...completed, marks: fencer.recipe.marks, items: { ...fencer.recipe.items } };
    expect(attemptForge({ ...supplied, marks: fencer.recipe.marks - 1 }, fencer.recipe.id, 0.999, 42, 0).ok).toBe(false);
    const forged = attemptForge(supplied, fencer.recipe.id, 0.999, 42, 0);
    expect(forged).toMatchObject({ ok: true, succeeded: true, chancePct: 100, itemId: 'rimefrost-epee' });
    if (!forged.ok) throw new Error(forged.reason);
    expect(forged.state.marks).toBe(0);
    expect(forged.state.items).toEqual({});
    expect(forged.state.classLegacies[fencer.id]?.crafts).toBe(1);
    expect(Object.values(forged.state.equipInstances).filter((inst) => inst.itemId === 'rimefrost-epee')).toHaveLength(1);
  });
});

describe('Druid Class Legacy', () => {
  const druid = CLASS_LEGACIES.find((quest) => quest.classId === 'druid')!;
  const rogue = CLASS_LEGACIES.find((quest) => quest.classId === 'rogue')!;
  const ninja = CLASS_LEGACIES.find((quest) => quest.classId === 'ninja')!;

  it('places Sylvaris beneath the Giant Ancient Gloamwood Tree away from Nyx and Kage across seeds', () => {
    expect(druid.npc.map).toBe('forest');
    expect(druid.npc.name).toBe('Sylvaris, the Ancient Rootkeeper');
    expect(Math.hypot(druid.npc.at.gx - rogue.npc.at.gx, druid.npc.at.gy - rogue.npc.at.gy)).toBeGreaterThanOrEqual(20);
    expect(Math.hypot(druid.npc.at.gx - ninja.npc.at.gx, druid.npc.at.gy - ninja.npc.at.gy)).toBeGreaterThanOrEqual(20);
    for (let seed = 0; seed < 16; seed++) {
      const map = generateGloamroot(seed);
      const blocked = (cell: typeof druid.npc.at) => map.props.has(cellKey(cell));
      expect(blocked(druid.npc.at)).toBe(false);
      expect(findPath(map.grid, map.entrance, druid.npc.at, blocked)).not.toBeNull();
    }
  });

  it('uses the live Gloamroot roster, obtainable drops, and existing Eldergrove Spire legendary', () => {
    const forest = getMapConfig(druid.map);
    for (const { monster, minStage } of druid.hunt) {
      const stage = applyStageToMapConfig(forest, minStage ?? 1);
      expect([...stage.monsters, ...(stage.bosses ?? [])].map(({ kind }) => kind)).toContain(monster);
    }
    const drops = [
      MONSTERS.treant, MONSTERS['gnarlroot-sentinel'], MONSTERS['root-creeper'], MONSTERS.vaelthorn,
    ].flatMap((monster) => monster.drops.map(({ itemId }) => itemId));
    expect(drops).toEqual(expect.arrayContaining([...Object.keys(druid.delivery), ...Object.keys(druid.recipe.items)]));
    expect(EQUIPMENT_BY_ID[druid.recipe.itemId]).toMatchObject({
      name: 'Heart of Yggdrasil',
      rarity: 'legendary',
      element: 'earth',
      allowedTroops: ['druid'],
    });
  });

  it('tracks Gloamroot kills with Druid deployed, validates delivery/quiz, and unlocks Eldergrove Spire forging', () => {
    const party = {
      ...recruit(),
      activeParty: ['rogue', 'druid'],
      hiredTroops: { rogue: 1, druid: 1 },
    };
    const withoutDruid = { ...party, activeParty: ['rogue'] };
    const druidKills = Object.fromEntries(druid.hunt.map(({ monster, count }) => [monster, count]));
    const druidCorrect = Object.fromEntries(druid.quiz.map((_, i) => [i, 0]));

    expect(legacyNpcMarker(withoutDruid, druid)).toBe('');
    expect(advanceClassLegacy(withoutDruid, druid, 'accept')).toEqual({ ok: false, reason: 'class-not-deployed' });
    expect(legacyNpcMarker(party, druid)).toBe('!');

    const rogueHunting = saved(advanceClassLegacy(party, rogue, 'accept'));
    const bothHunting = saved(advanceClassLegacy(rogueHunting, druid, 'accept'));

    expect(fieldKills(bothHunting, 'forest', withoutDruid.activeParty, druidKills).classLegacies[druid.id]?.kills).toEqual({});
    expect(fieldKills(bothHunting, 'fields', party.activeParty, druidKills).classLegacies[druid.id]?.kills).toEqual({});

    const hunted = fieldKills(bothHunting, 'forest', party.activeParty, { ...druidKills, briarstalker: 150, 'hollow-hound': 20 });
    expect(hunted.classLegacies[druid.id]?.kills).toEqual(druidKills);
    expect(hunted.classLegacies[rogue.id]?.kills).toEqual({ briarstalker: 125, 'hollow-hound': 20, vaelthorn: 2 });
    expect(legacyNpcMarker(hunted, druid)).toBe('?');

    const gathering = saved(advanceClassLegacy(hunted, druid, 'report'));
    expect(advanceClassLegacy(gathering, druid, 'deliver').ok).toBe(false);
    const quiz = saved(advanceClassLegacy({ ...gathering, items: { ...druid.delivery, 'golden-sap': 14 } }, druid, 'deliver'));
    expect(quiz.items).toEqual({ 'golden-sap': 4 });

    expect(advanceClassLegacy(quiz, druid, 'pass-quiz', { ...druidCorrect, 3: 1 })).toEqual({ ok: false, reason: 'quiz-failed' });
    expect(quiz.classLegacies[druid.id]?.stage).toBe('quiz');
    expect(newLegacyQuiz(druid, () => 0)).not.toEqual(newLegacyQuiz(druid, () => 0.99));
    expect(newLegacyQuiz(druid)).toHaveLength(5);
    expect(newLegacyQuiz(druid).every((q) => q.choices.length === 4)).toBe(true);

    expect(attemptForge(quiz, druid.recipe.id, 0, 42, 0)).toEqual({ ok: false, reason: 'recipe-locked' });
    const completed = normalizeProgression(JSON.parse(JSON.stringify(
      saved(advanceClassLegacy(quiz, druid, 'pass-quiz', druidCorrect)),
    )));
    expect(completed.classLegacies[druid.id]?.stage).toBe('completed');
    expect(availableEquipCount(completed, druid.recipe.itemId)).toBe(0);
    expect(legacyNpcMarker(completed, druid)).toBe('');
    expect(completed.classLegacies[rogue.id]?.stage).toBe('hunting');

    const supplied = { ...completed, marks: druid.recipe.marks, items: { ...druid.recipe.items } };
    expect(attemptForge({ ...supplied, marks: druid.recipe.marks - 1 }, druid.recipe.id, 0.999, 42, 0).ok).toBe(false);
    const forged = attemptForge(supplied, druid.recipe.id, 0.999, 42, 0);
    expect(forged).toMatchObject({ ok: true, succeeded: true, chancePct: 100, itemId: 'heart-of-yggdrasil' });
    if (!forged.ok) throw new Error(forged.reason);
    expect(forged.state.marks).toBe(0);
    expect(forged.state.items).toEqual({});
    expect(forged.state.classLegacies[druid.id]?.crafts).toBe(1);
    expect(Object.values(forged.state.equipInstances).filter((inst) => inst.itemId === 'heart-of-yggdrasil')).toHaveLength(1);
  });
});

describe('Necromancer Class Legacy', () => {
  const necromancer = CLASS_LEGACIES.find((quest) => quest.classId === 'necromancer')!;
  const alchemist = CLASS_LEGACIES.find((quest) => quest.classId === 'alchemist')!;

  it('places Malachar on a reachable southwest Mirewood tile away from Vareth and Mirella across seeds', () => {
    expect(necromancer.npc.map).toBe('mirewood');
    expect(necromancer.npc.name).toBe('Malachar, the Soul Keeper');
    expect(Math.hypot(necromancer.npc.at.gx - def.npc.at.gx, necromancer.npc.at.gy - def.npc.at.gy)).toBeGreaterThanOrEqual(6);
    expect(Math.hypot(necromancer.npc.at.gx - alchemist.npc.at.gx, necromancer.npc.at.gy - alchemist.npc.at.gy)).toBeGreaterThanOrEqual(4);
    for (let seed = 0; seed < 16; seed++) {
      const map = generateMirewood(seed);
      const blocked = (cell: typeof necromancer.npc.at) => map.props.has(cellKey(cell));
      expect(blocked(necromancer.npc.at)).toBe(false);
      expect(map.spawnCells).not.toContainEqual(necromancer.npc.at);
      expect(findPath(map.grid, map.entrance, necromancer.npc.at, blocked)).not.toBeNull();
    }
  });

  it('uses the live Mirewood roster, obtainable drops, and existing Gravewarden Grimoire legendary', () => {
    const mirewood = getMapConfig(necromancer.map);
    for (const { monster, minStage } of necromancer.hunt) {
      const stage = applyStageToMapConfig(mirewood, minStage ?? 1);
      expect([...stage.monsters, ...(stage.bosses ?? [])].map(({ kind }) => kind)).toContain(monster);
    }
    const drops = [
      MONSTERS['gloomspore-puffball'], MONSTERS.mycelion, MONSTERS.skeleton,
    ].flatMap((monster) => monster.drops.map(({ itemId }) => itemId));
    expect(drops).toEqual(expect.arrayContaining([...Object.keys(necromancer.delivery), ...Object.keys(necromancer.recipe.items)]));
    expect(EQUIPMENT_BY_ID[necromancer.recipe.itemId]).toMatchObject({
      name: 'Codex of the Fallen',
      rarity: 'legendary',
      element: 'shadow',
      allowedTroops: ['necromancer'],
    });
  });

  it('tracks Mirewood kills with Necromancer deployed, validates delivery/quiz, and unlocks Gravewarden Grimoire forging', () => {
    const party = {
      ...recruit(),
      activeParty: ['alchemist', 'necromancer'],
      hiredTroops: { alchemist: 1, necromancer: 1 },
    };
    const withoutNecro = { ...party, activeParty: ['alchemist'] };
    const necroKills = Object.fromEntries(necromancer.hunt.map(({ monster, count }) => [monster, count]));
    const necroCorrect = Object.fromEntries(necromancer.quiz.map((_, i) => [i, 0]));

    expect(legacyNpcMarker(withoutNecro, necromancer)).toBe('');
    expect(advanceClassLegacy(withoutNecro, necromancer, 'accept')).toEqual({ ok: false, reason: 'class-not-deployed' });
    expect(legacyNpcMarker(party, necromancer)).toBe('!');

    const alchemistHunting = saved(advanceClassLegacy(party, alchemist, 'accept'));
    const bothHunting = saved(advanceClassLegacy(alchemistHunting, necromancer, 'accept'));

    expect(fieldKills(bothHunting, 'mirewood', withoutNecro.activeParty, necroKills).classLegacies[necromancer.id]?.kills).toEqual({});
    expect(fieldKills(bothHunting, 'fields', party.activeParty, necroKills).classLegacies[necromancer.id]?.kills).toEqual({});

    const hunted = fieldKills(bothHunting, 'mirewood', party.activeParty, { ...necroKills, 'fen-wraith': 180, 'bog-toad': 25 });
    expect(hunted.classLegacies[necromancer.id]?.kills).toEqual(necroKills);
    expect(hunted.classLegacies[alchemist.id]?.kills).toEqual({ 'gloomspore-puffball': 125, 'bog-toad': 25, mycelion: 3 });
    expect(legacyNpcMarker(hunted, necromancer)).toBe('?');

    const gathering = saved(advanceClassLegacy(hunted, necromancer, 'report'));
    expect(advanceClassLegacy(gathering, necromancer, 'deliver').ok).toBe(false);
    const quiz = saved(advanceClassLegacy({ ...gathering, items: { ...necromancer.delivery, 'chipped-bone': 25 } }, necromancer, 'deliver'));
    expect(quiz.items).toEqual({ 'chipped-bone': 5 });

    expect(advanceClassLegacy(quiz, necromancer, 'pass-quiz', { ...necroCorrect, 4: 1 })).toEqual({ ok: false, reason: 'quiz-failed' });
    expect(quiz.classLegacies[necromancer.id]?.stage).toBe('quiz');
    expect(newLegacyQuiz(necromancer, () => 0)).not.toEqual(newLegacyQuiz(necromancer, () => 0.99));
    expect(newLegacyQuiz(necromancer)).toHaveLength(5);
    expect(newLegacyQuiz(necromancer).every((q) => q.choices.length === 4)).toBe(true);

    expect(attemptForge(quiz, necromancer.recipe.id, 0, 42, 0)).toEqual({ ok: false, reason: 'recipe-locked' });
    const completed = normalizeProgression(JSON.parse(JSON.stringify(
      saved(advanceClassLegacy(quiz, necromancer, 'pass-quiz', necroCorrect)),
    )));
    expect(completed.classLegacies[necromancer.id]?.stage).toBe('completed');
    expect(availableEquipCount(completed, necromancer.recipe.itemId)).toBe(0);
    expect(legacyNpcMarker(completed, necromancer)).toBe('');
    expect(completed.classLegacies[alchemist.id]?.stage).toBe('hunting');

    const supplied = { ...completed, marks: necromancer.recipe.marks, items: { ...necromancer.recipe.items } };
    expect(attemptForge({ ...supplied, marks: necromancer.recipe.marks - 1 }, necromancer.recipe.id, 0.999, 42, 0).ok).toBe(false);
    const forged = attemptForge(supplied, necromancer.recipe.id, 0.999, 42, 0);
    expect(forged).toMatchObject({ ok: true, succeeded: true, chancePct: 100, itemId: 'codex-of-the-fallen' });
    if (!forged.ok) throw new Error(forged.reason);
    expect(forged.state.marks).toBe(0);
    expect(forged.state.items).toEqual({});
    expect(forged.state.classLegacies[necromancer.id]?.crafts).toBe(1);
    expect(Object.values(forged.state.equipInstances).filter((inst) => inst.itemId === 'codex-of-the-fallen')).toHaveLength(1);
  });
});

describe('Cryomancer Class Legacy', () => {
  const cryomancer = CLASS_LEGACIES.find((quest) => quest.classId === 'cryomancer')!;
  const crusader = CLASS_LEGACIES.find((quest) => quest.classId === 'crusader')!;

  it('places Isolde on a reachable southern Frostveil entrance tile away from Cedric across seeds', () => {
    expect(cryomancer.npc.map).toBe('frostveil');
    expect(cryomancer.npc.name).toBe('Isolde, the Eternal Frost');
    expect(Math.hypot(cryomancer.npc.at.gx - crusader.npc.at.gx, cryomancer.npc.at.gy - crusader.npc.at.gy)).toBeGreaterThanOrEqual(6);
    for (let seed = 0; seed < 16; seed++) {
      const map = generateFrostveil(seed);
      const blocked = (cell: typeof cryomancer.npc.at) => map.props.has(cellKey(cell));
      expect(blocked(cryomancer.npc.at)).toBe(false);
      expect(map.spawnCells).not.toContainEqual(cryomancer.npc.at);
      expect(findPath(map.grid, map.entrance, cryomancer.npc.at, blocked)).not.toBeNull();
    }
  });

  it('uses the live Frostveil roster, obtainable drops, and existing Permafrost Scepter legendary', () => {
    const frostveil = getMapConfig(cryomancer.map);
    for (const { monster, minStage } of cryomancer.hunt) {
      const stage = applyStageToMapConfig(frostveil, minStage ?? 1);
      expect([...stage.monsters, ...(stage.bosses ?? [])].map(({ kind }) => kind)).toContain(monster);
    }
    const drops = [
      MONSTERS.cryowisp, MONSTERS['frostback-brute'], MONSTERS.skarr,
    ].flatMap((monster) => monster.drops.map(({ itemId }) => itemId));
    expect(drops).toEqual(expect.arrayContaining([...Object.keys(cryomancer.delivery), ...Object.keys(cryomancer.recipe.items)]));
    expect(EQUIPMENT_BY_ID[cryomancer.recipe.itemId]).toMatchObject({
      name: 'Shard of Permafrost',
      rarity: 'legendary',
      allowedTroops: ['cryomancer'],
    });
  });

  it('tracks Frostveil kills with Cryomancer deployed, validates delivery/quiz, and unlocks Permafrost Scepter forging', () => {
    const party = {
      ...recruit(),
      activeParty: ['crusader', 'cryomancer'],
      hiredTroops: { crusader: 1, cryomancer: 1 },
    };
    const withoutCryo = { ...party, activeParty: ['crusader'] };
    const cryoKills = Object.fromEntries(cryomancer.hunt.map(({ monster, count }) => [monster, count]));
    const cryoCorrect = Object.fromEntries(cryomancer.quiz.map((_, i) => [i, 0]));

    expect(legacyNpcMarker(withoutCryo, cryomancer)).toBe('');
    expect(advanceClassLegacy(withoutCryo, cryomancer, 'accept')).toEqual({ ok: false, reason: 'class-not-deployed' });
    expect(legacyNpcMarker(party, cryomancer)).toBe('!');

    const crusaderHunting = saved(advanceClassLegacy(party, crusader, 'accept'));
    const bothHunting = saved(advanceClassLegacy(crusaderHunting, cryomancer, 'accept'));

    expect(fieldKills(bothHunting, 'frostveil', withoutCryo.activeParty, cryoKills).classLegacies[cryomancer.id]?.kills).toEqual({});
    expect(fieldKills(bothHunting, 'fields', party.activeParty, cryoKills).classLegacies[cryomancer.id]?.kills).toEqual({});

    const hunted = fieldKills(bothHunting, 'frostveil', party.activeParty, { ...cryoKills, cryowisp: 200, 'frostback-brute': 30 });
    expect(hunted.classLegacies[cryomancer.id]?.kills).toEqual(cryoKills);
    expect(hunted.classLegacies[crusader.id]?.kills).toEqual({ 'frostback-brute': 30, 'frost-yeti': 100, skarr: 3 });
    expect(legacyNpcMarker(hunted, cryomancer)).toBe('?');

    const gathering = saved(advanceClassLegacy(hunted, cryomancer, 'report'));
    expect(advanceClassLegacy(gathering, cryomancer, 'deliver').ok).toBe(false);
    const quiz = saved(advanceClassLegacy({ ...gathering, items: { ...cryomancer.delivery, 'permafrost-crystal': 25 } }, cryomancer, 'deliver'));
    expect(quiz.items).toEqual({ 'permafrost-crystal': 5 });

    expect(advanceClassLegacy(quiz, cryomancer, 'pass-quiz', { ...cryoCorrect, 0: 2 })).toEqual({ ok: false, reason: 'quiz-failed' });
    expect(quiz.classLegacies[cryomancer.id]?.stage).toBe('quiz');
    expect(newLegacyQuiz(cryomancer, () => 0)).not.toEqual(newLegacyQuiz(cryomancer, () => 0.99));
    expect(newLegacyQuiz(cryomancer)).toHaveLength(5);
    expect(newLegacyQuiz(cryomancer).every((q) => q.choices.length === 4)).toBe(true);

    expect(attemptForge(quiz, cryomancer.recipe.id, 0, 42, 0)).toEqual({ ok: false, reason: 'recipe-locked' });
    const completed = normalizeProgression(JSON.parse(JSON.stringify(
      saved(advanceClassLegacy(quiz, cryomancer, 'pass-quiz', cryoCorrect)),
    )));
    expect(completed.classLegacies[cryomancer.id]?.stage).toBe('completed');
    expect(availableEquipCount(completed, cryomancer.recipe.itemId)).toBe(0);
    expect(legacyNpcMarker(completed, cryomancer)).toBe('');
    expect(completed.classLegacies[crusader.id]?.stage).toBe('hunting');

    const supplied = { ...completed, marks: cryomancer.recipe.marks, items: { ...cryomancer.recipe.items } };
    expect(attemptForge({ ...supplied, marks: cryomancer.recipe.marks - 1 }, cryomancer.recipe.id, 0.999, 42, 0).ok).toBe(false);
    const forged = attemptForge(supplied, cryomancer.recipe.id, 0.999, 42, 0);
    expect(forged).toMatchObject({ ok: true, succeeded: true, chancePct: 100, itemId: 'shard-of-permafrost' });
    if (!forged.ok) throw new Error(forged.reason);
    expect(forged.state.marks).toBe(0);
    expect(forged.state.items).toEqual({});
    expect(forged.state.classLegacies[cryomancer.id]?.crafts).toBe(1);
    expect(Object.values(forged.state.equipInstances).filter((inst) => inst.itemId === 'shard-of-permafrost')).toHaveLength(1);
  });
});
