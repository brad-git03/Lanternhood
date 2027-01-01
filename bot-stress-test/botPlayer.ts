import { evaluateRankTasks } from '../src/sim/adventurerRank';
import { BREW_RECIPES, activatePotion, brewPotionBatch, maxBrewBatch } from '../src/sim/alchemy';
import { FORGE_RECIPES, attemptForge, attemptTemper, canAffordForge, canAffordTemper } from '../src/sim/blacksmith';
import { CHARACTERS, type CharacterId } from '../src/sim/characters';
import { combatPower } from '../src/sim/combatPower';
import { ENCHANT_STONES, canEnchant, resolveWeaponEnchant, rollWeaponEnchant } from '../src/sim/enchanting';
import { EQUIPMENT_BY_ID, canTroopEquip, type EquipSlot } from '../src/sim/equipment';
import { autoEquipBestItems } from '../src/sim/equipUpgrade';
import { isFeatureUnlocked } from '../src/sim/featureGates';
import { FIELD_STAGE_DEFS, applyStageToMapConfig, maxUnlockedFieldStage, type FieldStage } from '../src/sim/fieldStages';
import type { FieldsMap } from '../src/sim/fields';
import { createFieldsEncounter, FIELDS_STEP_MS, stepFieldsEncounter } from '../src/sim/fieldsEncounter';
import { GACHA_BANNERS, summonClasses } from '../src/sim/gacha';
import { getMapConfig } from '../src/sim/maps';
import type { MonsterKind } from '../src/sim/monsters';
import { generateMap, type WildMapId } from '../src/sim/overworld';
import {
  acceptLanternQuest,
  addLootItems,
  addTroopXpMap,
  assignTownFarmer,
  autoEquipActiveSkills,
  claimAllTownGoods,
  claimLanternQuest,
  claimRankTask,
  completeGuestOnboarding,
  continueToChapterTwo,
  createProgression,
  getTroopProgress,
  normalizeProgression,
  recordVisitedLocation,
  recordWildFieldCombat,
  recordWorldOneScoutMeeting,
  skillLevel,
  skillPrereqMet,
  spendAttributes,
  upgradeSkill,
  type Attribute,
  type Progression,
} from '../src/sim/progression';
import { activePartyLimit, buyShopTroop } from '../src/sim/shop';
import { SHOP_CATALOG, buyShopOffer } from '../src/sim/shopCatalog';
import { SKILLS, isInnateSkill } from '../src/sim/skills';
import { getSellableItems, sellToolShopItems } from '../src/sim/toolShop';
import { tickWorkers } from '../src/sim/workers';
import {
  archetypeForBot,
  heroArchetypeRole,
  marksReserveForNextHero,
  pickNextSynergyRecruit,
} from './synergies';
import type { BotRunSummary, BotStageRecord, ScoutProbeRecord } from './types';

export interface BotSessionHooks {
  onCommit?: (prev: Progression, next: Progression, reason: string) => Promise<void> | void;
  onMailCheck?: () => Promise<{ checked: boolean; claimed: number }>;
  onLiveConfigSync?: () => Promise<boolean>;
  pause?: (baseMs: number) => Promise<void>;
}

export interface BotPlayOptions {
  botIndex: number;
  botId: string;
  username: string;
  userId: string | null;
  seed: number;
  targetChapter: 1 | 2 | 3 | 4 | 5;
  maxGrinds: number;
  maxMinutes: number;
  combatMode: 'strict' | 'hybrid';
  hooks?: BotSessionHooks;
}

const MAP_CACHE = new Map<string, FieldsMap>();
const WILD_PROGRESSION_ORDER: readonly WildMapId[] = ['fields', 'forest', 'steppe', 'mirewood', 'frostveil'];

function getWildMap(mapId: WildMapId): FieldsMap {
  let cached = MAP_CACHE.get(mapId);
  if (!cached) {
    cached = generateMap(mapId, 42) as FieldsMap;
    MAP_CACHE.set(mapId, cached);
  }
  return cached;
}

function stageAvgMonsterLevel(mapId: WildMapId, stage: FieldStage): number {
  const base = getMapConfig(mapId);
  const preset = applyStageToMapConfig(base, stage);
  if (stage === 5 && preset.bosses.length > 0) {
    return preset.bosses[0].level;
  }
  if (preset.monsters.length === 0) return 1;
  const sum = preset.monsters.reduce((acc, m) => acc + m.level, 0);
  return sum / preset.monsters.length;
}

function partyAvgLevel(p: Progression): number {
  if (p.activeParty.length === 0) return 1;
  let sum = 0;
  for (const id of p.activeParty) {
    sum += getTroopProgress(p, id).level;
  }
  return sum / p.activeParty.length;
}

function equipPowerScore(itemId: string | null | undefined): number {
  if (!itemId) return 0;
  const def = EQUIPMENT_BY_ID[itemId];
  if (!def) return 0;
  const s = def.stats as Record<string, number | undefined>;
  return (s.damage ?? 0) * 3.5
    + (s.magicAttack ?? 0) * 3.5
    + (s.armorFlat ?? 0) * 4
    + (s.maxHp ?? 0) * 0.6
    + (s.maxMp ?? 0) * 0.25
    + (s.critChancePct ?? 0) * 2
    + (s.critDamagePct ?? 0) * 0.8
    + (s.attackSpeedPct ?? 0) * 1.5
    + (s.castSpeedPct ?? 0) * 1.5
    + (s.lifestealPct ?? 0) * 3
    + (s.str ?? 0) * 2
    + (s.int ?? 0) * 2
    + (s.vit ?? 0) * 2.5
    + (s.dex ?? 0) * 1.5
    + (s.agi ?? 0) * 1.5
    + (s.luk ?? 0) * 1;
}

function fallbackMonsterKindFor(mapId: WildMapId, stage: FieldStage): MonsterKind {
  if (mapId === 'fields') return stage >= 3 ? 'skeleton' : 'earthlime';
  if (mapId === 'forest') return stage === 5 ? 'vaelthorn' : stage === 1 ? 'briarstalker' : 'lanternshade';
  if (mapId === 'steppe') return stage === 5 ? 'kharok' : 'dune-stalker';
  if (mapId === 'mirewood') return stage === 5 ? 'mycelion' : 'sporeling-dasher';
  return stage === 5 ? 'skarr' : 'rimefang-wolf';
}

export async function runBotCampaign(opts: BotPlayOptions): Promise<{
  summary: BotRunSummary;
  finalState: Progression;
}> {
  const startedAtMs = Date.now();
  const deadlineMs = startedAtMs + Math.max(1, opts.maxMinutes) * 60_000;
  const archetype = archetypeForBot(opts.botIndex);
  const starterHero = archetype.starter;

  let rngSeq = opts.seed || 1;
  const nextSeed = () => {
    rngSeq = (rngSeq * 1664525 + 1013904223) >>> 0;
    return rngSeq || 1;
  };

  let state: Progression = createProgression();
  const sideActions = {
    summons: 0,
    equipAutoRuns: 0,
    shopGearBought: 0,
    lootSoldCount: 0,
    forgesSucceeded: 0,
    tempersSucceeded: 0,
    skillUpgrades: 0,
    workerAssignments: 0,
    workerClaims: 0,
    enchantAttempts: 0,
    alchemyBrews: 0,
    mailChecks: 0,
    mailClaims: 0,
    configSyncs: 0,
  };
  const stages: BotStageRecord[] = [];
  const scoutLog: ScoutProbeRecord[] = [];
  const levelingSpotsUsed: Record<string, number> = {};
  let totalKills = 0;
  let totalDefeats = 0;
  let totalGrindCycles = 0;
  let totalScoutProbes = 0;
  let initialSaveBytes = 0;
  let currentTargetStage = 'onboarding';

  // Cached best safe leveling spot; invalidated whenever party power/level changes
  let cachedSafeSpot: { map: WildMapId; stage: FieldStage; powerSig: string } | null = null;

  const powerSignature = (p: Progression) =>
    `${p.activeParty.join(',')}:${p.activeParty.map((id) => getTroopProgress(p, id).level).join(',')}:${Math.floor(combatPower(p) / 25)}`;

  const budgetExhausted = () =>
    totalGrindCycles >= opts.maxGrinds || Date.now() >= deadlineMs;

  const commit = async (next: Progression, reason: string) => {
    const prev = state;
    state = normalizeProgression(next);
    if (opts.hooks?.onCommit) {
      await opts.hooks.onCommit(prev, state, reason);
    }
  };

  const pause = async (baseMs: number) => {
    if (opts.hooks?.pause) {
      await opts.hooks.pause(baseMs);
    }
  };

  const claimAllReadyTasks = async () => {
    let safety = 0;
    while (safety++ < 35) {
      const ready = evaluateRankTasks(state).find((t) => t.canClaim);
      if (!ready) break;
      const res = claimRankTask(state, ready.def.id);
      if (!res.ok) break;
      await commit(res.state, `claim-task:${ready.def.id}`);
    }
  };

  const tryRecruitUpToLimit = async () => {
    while (state.activeParty.length < activePartyLimit(state)) {
      const pick = pickNextSynergyRecruit(state, archetype);
      if (!pick || state.marks < pick.price) break;
      const res = buyShopTroop(state, pick.id);
      if (!res.ok) break;
      await commit(res.state, `recruit:${pick.id}`);
      cachedSafeSpot = null;
      await claimAllReadyTasks();
    }
  };

  /**
   * Full player economy & power-up pass:
   * 1. Allocate stats by archetype role
   * 2. Upgrade & auto-equip skills
   * 3. Auto-equip best looted gear
   * 4. Sell surplus non-equipped loot for gold
   * 5. Buy Shop equipment upgrades (while reserving Marks for next hero)
   * 6. Blacksmith Forge + Temper equipped gear
   * 7. Ch 3+ Enchanting & Alchemy
   */
  const runEconomyAndUpgradePass = async () => {
    let next = state;
    let changed = false;

    // 1. Spend unspent attribute points using archetype role ratios
    for (const heroId of next.activeParty) {
      const prog = getTroopProgress(next, heroId);
      if (prog.unspentPoints > 0) {
        const role = heroArchetypeRole(heroId);
        const ratios = archetype.statSplit[role];
        const entries = Object.entries(ratios) as [Attribute, number][];
        const alloc: Partial<Record<Attribute, number>> = {};
        let remaining = prog.unspentPoints;
        for (let i = 0; i < entries.length; i++) {
          const [attr, ratio] = entries[i];
          const pts = i === entries.length - 1 ? remaining : Math.floor(prog.unspentPoints * ratio);
          if (pts > 0) {
            alloc[attr] = pts;
            remaining -= pts;
          }
        }
        if (Object.keys(alloc).length > 0) {
          const spent = spendAttributes(next, alloc, heroId);
          if (spent.ok) {
            next = spent.state;
            changed = true;
          }
        }
      }
    }

    // 2. Spend skill points & auto-equip active skills
    for (const heroId of next.activeParty) {
      let guard = 0;
      while (guard++ < 15) {
        const prog = getTroopProgress(next, heroId);
        if (prog.unspentSkillPoints <= 0) break;
        // Prioritize healing/guard/active skills first
        const candidate = SKILLS.find(
          (s) =>
            s.enabled &&
            s.troopId === heroId &&
            !isInnateSkill(s) &&
            skillLevel(next, s.id) < s.maxLevel &&
            skillPrereqMet(next, s.id),
        );
        if (!candidate) break;
        const up = upgradeSkill(next, candidate.id);
        if (!up.ok) break;
        next = up.state;
        sideActions.skillUpgrades += 1;
        changed = true;
      }
      const eqSkills = autoEquipActiveSkills(next, heroId);
      if (eqSkills.ok && eqSkills.added > 0) {
        next = eqSkills.state;
        changed = true;
      }
    }

    // 3. Auto-equip best gear from inventory
    for (const heroId of next.activeParty) {
      const eq = autoEquipBestItems(next, heroId);
      if (eq.ok) {
        next = eq.state;
        sideActions.equipAutoRuns += 1;
        changed = true;
      }
    }

    // 4. Sell surplus non-equipped items at Tool Shop to fund blacksmithing
    const sellables = getSellableItems(next);
    if (sellables.length > 0) {
      const selections: Record<string, number> = {};
      let count = 0;
      for (const item of sellables) {
        // Keep materials/herbs/ores for forging & alchemy; sell surplus low-tier equipment
        if (EQUIPMENT_BY_ID[item.itemId] && item.maxQty > 0) {
          selections[item.itemId] = item.maxQty;
          count += item.maxQty;
        }
      }
      if (count > 0) {
        const sold = sellToolShopItems(next, selections);
        if (sold.ok) {
          next = sold.state;
          sideActions.lootSoldCount += sold.totalCount;
          changed = true;
        }
      }
    }

    // 5. Buy affordable Shop upgrades and keep the Marks reserved for recruitment.
    if (isFeatureUnlocked('shop', next)) {
      const reserve = marksReserveForNextHero(next, archetype);
      const equipOffers = SHOP_CATALOG.filter((o) => o.category === 'Equipments');
      for (const heroId of next.activeParty) {
        const heroEq = next.equipped[heroId] ?? {};
        for (const slot of ['weapon', 'armor', 'helm', 'boots', 'accessory1', 'accessory2'] as EquipSlot[]) {
          const curScore = equipPowerScore(heroEq[slot]);
          const expectedKind = slot === 'accessory1' || slot === 'accessory2' ? 'accessory' : slot;
          let bestOffer: (typeof equipOffers)[number] | null = null;
          let bestScore = curScore * 1.1 + 2; // Must be a meaningful upgrade
          for (const offer of equipOffers) {
            const available = offer.currency === 'gold' ? next.gold : next.marks - reserve;
            if (available < offer.price) continue;
            const def = EQUIPMENT_BY_ID[offer.id];
            const charDef = CHARACTERS[heroId as CharacterId];
            if (!def || !charDef || def.kind !== expectedKind || !canTroopEquip(heroId, charDef.role, slot, def)) continue;
            const score = equipPowerScore(offer.id);
            if (score > bestScore) {
              bestScore = score;
              bestOffer = offer;
            }
          }
          if (bestOffer) {
            const bought = buyShopOffer(next, bestOffer.id, 1);
            if (bought.ok) {
              next = bought.state;
              sideActions.shopGearBought += 1;
              changed = true;
              const eq = autoEquipBestItems(next, heroId);
              if (eq.ok) next = eq.state;
            }
          }
        }
      }
    }

    // 6. Blacksmith Forging (try crafting upgrades for active heroes)
    for (const recipe of FORGE_RECIPES) {
      if (!canAffordForge(next, recipe)) continue;
      const def = EQUIPMENT_BY_ID[recipe.resultItemId];
      if (!def) continue;
      const usefulFor = next.activeParty.find((h) => {
        const charDef = CHARACTERS[h as CharacterId];
        if (!charDef) return false;
        const slot = (def.kind === 'accessory' ? 'accessory1' : def.kind) as EquipSlot;
        return canTroopEquip(h, charDef.role, slot, def)
          && equipPowerScore(recipe.resultItemId) > equipPowerScore(next.equipped[h]?.[slot]) + 2;
      });
      if (!usefulFor) continue;
      const forged = attemptForge(next, recipe.id, (nextSeed() % 1000) / 1000, nextSeed());
      if (forged.ok) {
        next = forged.state;
        changed = true;
        if (forged.succeeded) {
          sideActions.forgesSucceeded += 1;
          const eq = autoEquipBestItems(next, usefulFor);
          if (eq.ok) next = eq.state;
        }
      }
    }

    // 7. Blacksmith Tempering on equipped weapons/armor/helms up to +5
    for (const heroId of next.activeParty) {
      const eq = next.equipped[heroId];
      if (!eq) continue;
      for (const slot of ['weapon', 'armor', 'helm', 'boots'] as const) {
        const itemId = eq[slot];
        if (!itemId) continue;
        let guard = 0;
        while (guard++ < 3 && (next.itemTemper?.[itemId] ?? 0) < 5 && canAffordTemper(next, itemId, false)) {
          const tempered = attemptTemper(next, itemId, (nextSeed() % 1000) / 1000, false);
          if (!tempered.ok) break;
          next = tempered.state;
          changed = true;
          if (tempered.succeeded) sideActions.tempersSucceeded += 1;
        }
      }
    }

    // 8. Ch 3+ Enchanting & Alchemy
    if (isFeatureUnlocked('enchanting', next)) {
      const leaderId = next.activeParty[0];
      const weaponId = leaderId ? next.equipped[leaderId]?.weapon : null;
      const stone = ENCHANT_STONES[0];
      if (weaponId && stone && !next.weaponEnchants?.[weaponId]?.[0] && canEnchant(next, weaponId, stone.id, null) === null) {
        const token = `bot-ench-${opts.botIndex}-${Date.now()}`;
        const rolled = rollWeaponEnchant(next, weaponId, stone.id, null, nextSeed(), token);
        if (rolled.ok) {
          const resolved = resolveWeaponEnchant(rolled.state, token, 'equip');
          if (resolved.ok) {
            next = resolved.state;
            sideActions.enchantAttempts += 1;
            changed = true;
          }
        }
      }
    }

    if (isFeatureUnlocked('alchemy', next)) {
      for (const recipe of BREW_RECIPES) {
        if (maxBrewBatch(next, recipe) >= 1) {
          const brewed = brewPotionBatch(next, recipe.id, 1, 'good');
          if (brewed.ok) {
            next = brewed.state;
            sideActions.alchemyBrews += 1;
            changed = true;
            const act = activatePotion(next, brewed.potionId);
            if (act.ok) next = act.state;
          }
          break;
        }
      }
    }

    if (changed) {
      await commit(next, 'economy-upgrade');
    }
  };

  const runSideSystemsCheck = async (phase: 'ch2' | 'ch3' | 'ch4' | 'ch5') => {
    if (opts.hooks?.onLiveConfigSync) {
      const synced = await opts.hooks.onLiveConfigSync();
      if (synced) sideActions.configSyncs += 1;
    }
    if (opts.hooks?.onMailCheck) {
      const mail = await opts.hooks.onMailCheck();
      if (mail.checked) sideActions.mailChecks += 1;
      sideActions.mailClaims += mail.claimed;
    }

    if (phase === 'ch2' || phase === 'ch4') {
      const workerIds = Object.keys(state.town.workers ?? {});
      if (workerIds.length > 0) {
        const assign = assignTownFarmer(state, workerIds[0], 'herb-field', Date.now());
        if (assign.ok) {
          sideActions.workerAssignments += 1;
          await commit(assign.state, 'worker:assign');
        }
        const ticked = tickWorkers(state, Date.now() + 25 * 60_000);
        if (ticked.changed) {
          await commit(ticked.state, 'worker:tick');
          const claimed = claimAllTownGoods(state);
          if (claimed.ok) {
            sideActions.workerClaims += 1;
            await commit(claimed.state, 'worker:claim');
          }
        }
      }
    }

    // Summon only if we have comfortable surplus above next hero reserve
    const banner = GACHA_BANNERS[0];
    const reserve = marksReserveForNextHero(state, archetype);
    if (banner && state.marks >= banner.cost.single + reserve + 120) {
      const pulled = summonClasses(state, banner.id, 1, nextSeed(), true);
      if (pulled.ok) {
        sideActions.summons += 1;
        await commit(pulled.state, 'gacha:summon');
      }
    }
  };

  /**
   * Runs one real headless field deployment, tracking hero deaths, wipes, kills, XP, and drops.
   */
  const runFieldDeployment = async (
    mapId: WildMapId,
    stage: FieldStage,
    optsRun: {
      maxTicks: number;
      kills?: number;
      requireBoss?: boolean;
      specificKind?: { kind: string; count: number };
      recordCombat?: boolean;
    },
  ): Promise<{
    succeeded: boolean;
    partyWiped: boolean;
    heroDeaths: number;
    kills: number;
    xpEarned: number;
    bossDefeated: boolean;
    simTimeMs: number;
  }> => {
    const visit = recordVisitedLocation(state, mapId);
    if (visit.ok) await commit(visit.state, `visit:${mapId}`);

    const map = getWildMap(mapId);
    const enc = createFieldsEncounter(state, map, nextSeed(), nextSeed(), stage);

    const totalExpByTroop: Record<string, number> = {};
    const totalDrops: Record<string, number> = {};
    const totalMonsterKills: Record<string, number> = {};
    let totalPendingKills = 0;
    let totalXpEarned = 0;
    let bossDefeated = false;
    let heroDeaths = 0;

    // Track living status per hero to count individual hero deaths during roaming
    const prevHeroAlive = new Map<string, boolean>();
    for (const a of enc.encounter.actors) {
      if (a.team === 'hero') prevHeroAlive.set(a.id, a.hp > 0);
    }

    const drainTick = () => {
      for (const a of enc.encounter.actors) {
        if (a.team !== 'hero') continue;
        const wasAlive = prevHeroAlive.get(a.id) ?? true;
        const isAlive = a.hp > 0;
        if (wasAlive && !isAlive) heroDeaths += 1;
        prevHeroAlive.set(a.id, isAlive);
      }

      if (enc.pendingKills > 0) {
        totalPendingKills += enc.pendingKills;
        enc.pendingKills = 0;
      }
      for (const [kind, count] of Object.entries(enc.pendingMonsterKills)) {
        if (!count) continue;
        totalMonsterKills[kind] = (totalMonsterKills[kind] ?? 0) + count;
      }
      enc.pendingMonsterKills = {};
      for (const [troopId, xp] of Object.entries(enc.pendingXpByTroop)) {
        if (!xp) continue;
        totalExpByTroop[troopId] = (totalExpByTroop[troopId] ?? 0) + xp;
        totalXpEarned += xp;
      }
      enc.pendingXpByTroop = {};
      enc.pendingXp = 0;
      if (enc.pendingDrops.length > 0) {
        for (const ev of enc.pendingDrops) {
          for (const d of ev.drops) {
            totalDrops[d.itemId] = (totalDrops[d.itemId] ?? 0) + d.qty;
          }
        }
        enc.pendingDrops = [];
      }
      if (enc.pendingBossDefeats.length > 0) {
        bossDefeated = true;
        enc.pendingBossDefeats = [];
      }
    };

    const goalReached = () => {
      if (optsRun.requireBoss && !bossDefeated) return false;
      if (optsRun.kills && totalPendingKills < optsRun.kills) return false;
      if (optsRun.specificKind && (totalMonsterKills[optsRun.specificKind.kind] ?? 0) < optsRun.specificKind.count) return false;
      return Boolean(optsRun.requireBoss || optsRun.kills || optsRun.specificKind);
    };

    let ticks = 0;
    while (ticks < optsRun.maxTicks && !enc.defeated && !goalReached()) {
      stepFieldsEncounter(enc, FIELDS_STEP_MS);
      drainTick();
      ticks++;
      if (ticks % 600 === 0) {
        await new Promise<void>((resolve) => setImmediate(resolve));
      }
    }

    const simTimeMs = ticks * FIELDS_STEP_MS;
    if (optsRun.recordCombat !== false) {
      let next = state;
      let mutated = false;
      if (Object.keys(totalExpByTroop).length > 0) {
        next = addTroopXpMap(next, totalExpByTroop).state;
        mutated = true;
      }
      if (Object.keys(totalDrops).length > 0) {
        const dropRes = addLootItems(next, totalDrops, { rollRandomOptions: true, seed: nextSeed() });
        if (dropRes.ok) {
          next = dropRes.state;
          mutated = true;
        }
      }
      if (totalPendingKills > 0 || bossDefeated) {
        const rec = recordWildFieldCombat(
          next,
          mapId,
          stage,
          Math.max(totalPendingKills, bossDefeated ? 1 : 0),
          totalMonsterKills,
          bossDefeated,
        );
        if (rec.ok) {
          next = rec.state;
          mutated = true;
        }
        totalKills += totalPendingKills;
      }
      if (mutated) {
        await commit(next, `combat:${mapId}-0${stage}`);
      }
    }

    if (enc.defeated) totalDefeats += 1;

    return {
      succeeded: goalReached(),
      partyWiped: enc.defeated,
      heroDeaths,
      kills: totalPendingKills,
      xpEarned: totalXpEarned,
      bossDefeated,
      simTimeMs,
    };
  };

  /**
   * Reviews a field before committing to roam/grind there:
   * - Smart pre-check: skips stages >3 levels above party average
   * - Live 45 s scout probe: requires 0 party wipes, <=1 hero death, and >=2 kills
   */
  const scoutStage = async (mapId: WildMapId, stage: FieldStage): Promise<ScoutProbeRecord> => {
    totalScoutProbes += 1;
    const avgLv = partyAvgLevel(state);
    const cp = combatPower(state);
    const monLv = stageAvgMonsterLevel(mapId, stage);

    if (monLv > avgLv + 3 && !(mapId === 'fields' && stage === 1)) {
      const rec: ScoutProbeRecord = {
        map: mapId,
        stage,
        safe: false,
        reason: `pre-check: monsters Lv ${monLv.toFixed(1)} > party Lv ${avgLv.toFixed(1)} + 3`,
        partyAvgLevel: Math.round(avgLv * 10) / 10,
        partyCp: Math.round(cp),
        kills: 0,
        heroDeaths: 0,
        partyWiped: false,
        xpPerMin: 0,
      };
      if (scoutLog.length < 40) scoutLog.push(rec);
      return rec;
    }

    // 45 simulated seconds = 2,700 ticks (still keeps XP & drops earned during the scout!)
    const res = await runFieldDeployment(mapId, stage, { maxTicks: 2_700 });
    const mins = Math.max(0.1, res.simTimeMs / 60_000);
    const xpPerMin = Math.round(res.xpEarned / mins);
    const safe = !res.partyWiped && res.heroDeaths <= 1 && res.kills >= 2;
    const reason = safe
      ? `approved (${res.kills} kills, ${res.heroDeaths} deaths, ${xpPerMin} XP/m)`
      : res.partyWiped
        ? `party wiped (${res.kills} kills)`
        : res.heroDeaths > 1
          ? `too many hero deaths (${res.heroDeaths})`
          : `too few kills (${res.kills})`;

    const rec: ScoutProbeRecord = {
      map: mapId,
      stage,
      safe,
      reason,
      partyAvgLevel: Math.round(avgLv * 10) / 10,
      partyCp: Math.round(cp),
      kills: res.kills,
      heroDeaths: res.heroDeaths,
      partyWiped: res.partyWiped,
      xpPerMin,
    };
    if (scoutLog.length < 40) scoutLog.push(rec);
    return rec;
  };

  /**
   * Finds the highest unlocked non-boss field stage where the party can safely roam and level.
   */
  const findBestSafeLevelingSpot = async (): Promise<{ map: WildMapId; stage: FieldStage }> => {
    const sig = powerSignature(state);
    if (cachedSafeSpot && cachedSafeSpot.powerSig === sig) {
      return { map: cachedSafeSpot.map, stage: cachedSafeSpot.stage };
    }

    const candidates: Array<{ map: WildMapId; stage: FieldStage; monLv: number }> = [];
    for (const mapId of WILD_PROGRESSION_ORDER) {
      if (!isFeatureUnlocked(mapId, state)) continue;
      const maxStage = Math.min(4, maxUnlockedFieldStage(mapId, state.adventurerRank, state.fieldStagesCleared));
      for (let s = 1; s <= maxStage; s++) {
        candidates.push({ map: mapId, stage: s as FieldStage, monLv: stageAvgMonsterLevel(mapId, s as FieldStage) });
      }
    }

    // Evaluate from highest monster level downward; pick the first spot that passes the safety probe
    candidates.sort((a, b) => b.monLv - a.monLv || b.stage - a.stage);

    for (const cand of candidates) {
      const probe = await scoutStage(cand.map, cand.stage);
      if (probe.safe) {
        cachedSafeSpot = { map: cand.map, stage: cand.stage, powerSig: powerSignature(state) };
        return { map: cand.map, stage: cand.stage };
      }
    }

    // Fallback: Emberstead 01 is always the safest starter leveling spot
    cachedSafeSpot = { map: 'fields', stage: 1, powerSig: powerSignature(state) };
    return { map: 'fields', stage: 1 };
  };

  /**
   * Runs one grind cycle at the best safe leveling spot, then upgrades stats/skills/gear/blacksmith.
   */
  const runOneGrindCycle = async (): Promise<void> => {
    totalGrindCycles += 1;
    const spot = await findBestSafeLevelingSpot();
    const key = `${spot.map}-0${spot.stage}`;
    levelingSpotsUsed[key] = (levelingSpotsUsed[key] ?? 0) + 1;

    // 75 simulated seconds of safe roaming/farming
    const grind = await runFieldDeployment(spot.map, spot.stage, { maxTicks: 4_500 });
    if (grind.partyWiped || grind.heroDeaths > 1) {
      // Spot became unsafe; force re-scout next cycle
      cachedSafeSpot = null;
    }
    await claimAllReadyTasks();
    await tryRecruitUpToLimit();
    await runEconomyAndUpgradePass();
    await pause(120);
  };

  /**
   * Authentically clears a story stage:
   * - Pre-checks readiness (for boss stages, grinds first if >2 levels below boss)
   * - Attempts real combat; on defeat, grinds safe leveling spots, levels up, gears up, and retries
   * - Stops cleanly if grind/time budget is exhausted (strict mode reports exact wall; hybrid advances)
   */
  const clearStageAuthentically = async (mapId: WildMapId, stage: FieldStage) => {
    currentTargetStage = `${mapId}-0${stage}`;
    const def = FIELD_STAGE_DEFS[stage];
    const unlocked = maxUnlockedFieldStage(mapId, state.adventurerRank, state.fieldStagesCleared);
    if (unlocked < stage) {
      throw new Error(`Stage ${currentTargetStage} is locked (max unlocked: ${unlocked}, rank: ${state.adventurerRank})`);
    }

    let attempts = 0;
    let totalStageKills = 0;
    let totalStageSimMs = 0;
    let clearedBoss = false;

    while (true) {
      await tryRecruitUpToLimit();
      await runEconomyAndUpgradePass();

      // Pre-check: if far underleveled for this stage/boss, grind safe spots before walking into a wipe
      const targetLv = stageAvgMonsterLevel(mapId, stage);
      const maxGap = def.clearRequiresBoss ? 2 : 3;
      if (partyAvgLevel(state) + maxGap < targetLv && !(mapId === 'fields' && stage === 1) && !budgetExhausted()) {
        await runOneGrindCycle();
        continue;
      }

      attempts += 1;
      const res = await runFieldDeployment(mapId, stage, {
        maxTicks: def.clearRequiresBoss ? 14_000 : 8_000,
        kills: def.clearRequiresBoss ? undefined : def.clearKillsRequired,
        requireBoss: def.clearRequiresBoss,
      });
      totalStageKills += res.kills;
      totalStageSimMs += res.simTimeMs;
      clearedBoss = clearedBoss || res.bossDefeated;

      await claimAllReadyTasks();
      await tryRecruitUpToLimit();
      await runEconomyAndUpgradePass();

      if ((state.fieldStagesCleared[mapId] ?? 0) >= stage) {
        stages.push({
          map: mapId,
          stage,
          attempts,
          kills: totalStageKills,
          bossDefeated: clearedBoss,
          simTimeMs: totalStageSimMs,
        });
        await pause(200);
        return;
      }

      if (budgetExhausted()) {
        if (opts.combatMode === 'hybrid') {
          const kind = fallbackMonsterKindFor(mapId, stage);
          const neededKills = def.clearRequiresBoss ? 1 : def.clearKillsRequired;
          const rec = recordWildFieldCombat(state, mapId, stage, neededKills, { [kind]: neededKills }, def.clearRequiresBoss);
          if (rec.ok) await commit(rec.state, `combat:budget-wall:${currentTargetStage}`);
          await claimAllReadyTasks();
          await tryRecruitUpToLimit();
          await runEconomyAndUpgradePass();
          stages.push({
            map: mapId,
            stage,
            attempts,
            kills: totalStageKills,
            bossDefeated: clearedBoss || def.clearRequiresBoss,
            simTimeMs: totalStageSimMs,
            hitBalanceWall: true,
          });
          return;
        }
        throw new Error(
          `Budget reached at ${currentTargetStage} (grinds=${totalGrindCycles}/${opts.maxGrinds}, avgLv=${partyAvgLevel(state).toFixed(1)}, CP=${Math.round(combatPower(state))}, party=${state.activeParty.join(',')})`,
        );
      }

      // Grind safe leveling spot before retrying this stage
      await runOneGrindCycle();
    }
  };

  const buildSummary = (ok: boolean, error?: string): BotRunSummary => {
    const finishedAtMs = Date.now();
    const finalPartyLevels: Record<string, number> = {};
    for (const id of state.activeParty) {
      finalPartyLevels[id] = getTroopProgress(state, id).level;
    }
    return {
      botIndex: opts.botIndex,
      botId: opts.botId,
      username: opts.username,
      userId: opts.userId,
      archetype: archetype.id,
      starterHero,
      ok,
      error,
      stoppedAtStage: ok ? undefined : currentTargetStage,
      startedAtMs,
      finishedAtMs,
      durationMs: finishedAtMs - startedAtMs,
      finalChapter: state.journalChapter,
      finalRank: state.adventurerRank,
      finalRankXp: state.adventurerRankXp,
      finalCombatPower: Math.round(combatPower(state)),
      finalParty: [...state.activeParty],
      finalPartyLevels,
      finalMarks: state.marks,
      finalGold: state.gold,
      totalKills,
      totalDefeats,
      totalGrindCycles,
      totalScoutProbes,
      levelingSpotsUsed,
      scoutLog,
      sideActions,
      stages,
      saveSyncsSent: 0,
      saveSyncErrors: 0,
      initialSaveBytes,
      finalSaveBytes: Buffer.byteLength(JSON.stringify(state), 'utf8'),
      integrityVerified: null,
    };
  };

  try {
    // ── Onboarding ──────────────────────────────────────────────────────────
    const ob = completeGuestOnboarding(state, starterHero, opts.username);
    if (!ob.ok) throw new Error(`Onboarding failed: ${ob.reason}`);
    await commit(ob.state, 'onboarding');
    initialSaveBytes = Buffer.byteLength(JSON.stringify(state), 'utf8');
    await pause(150);

    // ── Chapter 1 · The Emberstead Road ────────────────────────────────────
    const visitTown = recordVisitedLocation(state, 'town');
    if (visitTown.ok) await commit(visitTown.state, 'visit:town');
    const scout = recordWorldOneScoutMeeting(state);
    if (scout.ok) await commit(scout.state, 'world1:scout-intro');
    await claimAllReadyTasks();
    await runEconomyAndUpgradePass();

    await clearStageAuthentically('fields', 1);
    await clearStageAuthentically('fields', 2);
    await tryRecruitUpToLimit();
    await claimAllReadyTasks();
    await clearStageAuthentically('fields', 3);
    await clearStageAuthentically('fields', 4);

    // Accept & complete The Scout's Last Patrol (4 skeletons in Emberstead 03–04)
    currentTargetStage = 'quest:chapter-one-last-patrol';
    const accept = acceptLanternQuest(state, 'chapter-one-last-patrol', 'lantern-scout');
    if (accept.ok) await commit(accept.state, 'quest:accept:chapter-one-last-patrol');
    while ((state.lanternQuests['chapter-one-last-patrol']?.kills ?? 0) < 4) {
      if (budgetExhausted()) {
        if (opts.combatMode === 'hybrid') {
          const need = 4 - (state.lanternQuests['chapter-one-last-patrol']?.kills ?? 0);
          const rec = recordWildFieldCombat(state, 'fields', 4, need, { skeleton: need }, false);
          if (rec.ok) await commit(rec.state, 'quest:patrol:budget-wall');
          break;
        }
        throw new Error(`Budget reached during Scout's Last Patrol (kills=${state.lanternQuests['chapter-one-last-patrol']?.kills ?? 0}/4)`);
      }
      const res = await runFieldDeployment('fields', 4, {
        maxTicks: 8_000,
        specificKind: { kind: 'skeleton', count: 4 },
      });
      await runEconomyAndUpgradePass();
      if (!res.succeeded && (state.lanternQuests['chapter-one-last-patrol']?.kills ?? 0) < 4) {
        await runOneGrindCycle();
      }
    }
    const claimPatrol = claimLanternQuest(state, 'chapter-one-last-patrol', 'lantern-scout');
    if (claimPatrol.ok) await commit(claimPatrol.state, 'quest:claim:chapter-one-last-patrol');
    await claimAllReadyTasks();
    await tryRecruitUpToLimit();

    // ── Chapter 2 · Whispers of Gloamroot ──────────────────────────────────
    if (opts.targetChapter >= 2) {
      const ch2 = continueToChapterTwo(state);
      if (!ch2.ok) {
        throw new Error(`Could not continue to Chapter 2: ${ch2.reason} (rank=${state.adventurerRank}, party=${state.activeParty.length})`);
      }
      await commit(ch2.state, 'chapter:2');
      await runSideSystemsCheck('ch2');

      for (const stage of [1, 2, 3, 4, 5] as const) {
        await clearStageAuthentically('forest', stage);
      }
      await claimAllReadyTasks();
      await tryRecruitUpToLimit();
    }

    // ── Chapter 3 · The Fallen Guardian (Sunscar Steppe & Kharok) ──────────
    if (opts.targetChapter >= 3) {
      const visitSteppeTown = recordVisitedLocation(state, 'steppetown');
      if (visitSteppeTown.ok) await commit(visitSteppeTown.state, 'visit:steppetown');
      await claimAllReadyTasks();
      await runSideSystemsCheck('ch3');

      for (const stage of [1, 2, 3, 4, 5] as const) {
        await clearStageAuthentically('steppe', stage);
      }
      await claimAllReadyTasks();
      await tryRecruitUpToLimit();
    }

    // ── Chapter 4 · The Kingdom Beneath the Roots (Mirewood & Mycelion) ────
    if (opts.targetChapter >= 4) {
      await runSideSystemsCheck('ch4');
      for (const stage of [1, 2, 3, 4, 5] as const) {
        await clearStageAuthentically('mirewood', stage);
      }
      await claimAllReadyTasks();
      await tryRecruitUpToLimit();
    }

    // ── Chapter 5 · The Silence of Frostveil (Frostveil & Skarr) ───────────
    if (opts.targetChapter >= 5) {
      const visitFrostveilTown = recordVisitedLocation(state, 'frostveiltown');
      if (visitFrostveilTown.ok) await commit(visitFrostveilTown.state, 'visit:frostveiltown');
      await claimAllReadyTasks();
      await runSideSystemsCheck('ch5');

      for (const stage of [1, 2, 3, 4, 5] as const) {
        await clearStageAuthentically('frostveil', stage);
      }
      await claimAllReadyTasks();
      await tryRecruitUpToLimit();
    }

    return { finalState: state, summary: buildSummary(true) };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { finalState: state, summary: buildSummary(false, msg) };
  }
}
