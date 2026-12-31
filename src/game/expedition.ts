// QA uses the same simulation without awarding progression.
import {
  cryptFloorStatus, cryptKillXpReward, difficultyUnlocked, highestUnlocked, LEVEL_COUNT, levelDef, levelSetup, LOBBY_SETUP,
  nextDifficulty, type Difficulty, type LevelDef,
} from '../sim/dungeon';
import { rollCryptLoot, type DungeonLoot } from '../sim/dungeonRewards';
import { LANTERN_TROOPS } from '../sim/troops';
import { SAGE } from '../sim/aegisSageCombat';
import { livingHeroIds, SETUPS, type EncounterSetup } from '../sim/encounter';
import { homeRecruits } from '../sim/home';
import {
  collectMonsterCards, diffBestiaryProgress, recordMonsterKills,
} from '../sim/monsterAlbum';
import { BOSS_RAID_CARD_DROP_CHANCE, CARD_DROP_CHANCE, getMonsterCard, type MonsterCardId } from '../sim/monsterCards';
import { effectiveDropRate, monsterDropFactorPct } from '../sim/levelDifference';
import type { MonsterKind } from '../sim/monsters';
import { addGold, addPartyCombatXp, claimDungeonClear, cryptKillGoldReward, equippedActiveSkillsMap, getTroopProgress } from '../sim/progression';
import { boostedCombatXp, type ActiveManuals } from '../sim/manuals';
import { nextRandom, seedFromString } from '../sim/rng';
import {
  ARCHER_TROOP, BARD_TROOP, BRAWLER_TROOP, CRUSADER_TROOP, deriveStats, GUNNER_TROOP, MERCHANT_TROOP,
  NINJA_TROOP, PRIEST_TROOP, REAPER_TROOP, DRAGOON_TROOP, SAMURAI_TROOP, ALCHEMIST_TROOP, AEGIS_SAGE_TROOP, FENCER_TROOP, ROGUE_TROOP, WARDEN_TROOP, WIZARD_TROOP,
} from '../sim/troops';
import type { CryptScene } from './CryptScene';
import type { ProgressionStore } from './save';

export type Phase =
  /** The party waits in the empty room while the player chooses a level. */
  | 'idle'
  | 'qa'
  | 'fighting'
  | 'cleared'
  /** Party wipe: offer Retry level or Choose dungeon. */
  | 'defeated';

export type MarksSummary = { state: 'pending' } | { state: 'credited'; marks: number };
export type RunMode = 'manual' | 'replay' | 'next';
export interface ClearSave extends DungeonLoot {
  state: 'saving' | 'saved' | 'already-credited' | 'failed';
  /** Level unlocked by this clear, if any. */
  unlocked: number | null;
  unlockedDifficulty?: Difficulty;
  xpBonusPct?: number;
  /** Living hero IDs snapshotted at clear time so retries award clear XP only to survivors. */
  survivingHeroIds: string[];
}

export class Expedition {
  phase: Phase = 'idle';
  runId = '';
  runCount = 0;
  /** The level being played (or last played). */
  level: number | null = null;
  difficulty: Difficulty = 'Normal';
  runMode: RunMode = 'manual';
  clear: ClearSave | null = null;
  autoSeconds = 0;
  private autoTimer: ReturnType<typeof setInterval> | undefined;
  private resolvedFor: unknown = null;
  getActiveManuals: () => ActiveManuals = () => ({});
  private awardedKillIds = new Set<string>();
  /** Set by the HUD: opens the level selector (for example on first entering the Crypt). */
  onSelectorRequest: (() => void) | null = null;
  /** Optional hook for Bestiary discoveries, milestones, and card drops during Crypt runs. */
  onAlbumEvents: ((evt: {
    newlyDiscovered: MonsterCardId[];
    newlyReachedMilestones: Array<{ monsterId: MonsterCardId; kills: number }>;
    cards: Array<{ id: MonsterCardId; isNew: boolean }>;
  }) => void) | null = null;
  private listeners: (() => void)[] = [];

  constructor(
    private readonly scene: CryptScene,
    private readonly store: ProgressionStore,
    private readonly canAccessCrypt: () => boolean,
  ) {
    scene.onChange(() => this.tick());
  }

  get mode(): 'run' | 'qa' {
    return this.phase === 'qa' ? 'qa' : 'run';
  }

  get levelDef(): LevelDef | undefined {
    return this.level === null ? undefined : levelDef(this.level);
  }

  /** Grave Marks for the current clear, for the HUD. */
  get marks(): MarksSummary | null {
    if (!this.clear) return null;
    if (this.clear.state === 'saving' || this.clear.state === 'failed') return { state: 'pending' };
    return { state: 'credited', marks: this.clear.state === 'saved' ? this.clear.marks : 0 };
  }

  onChange(fn: () => void): void {
    this.listeners.push(fn);
  }

  get rewardPending(): boolean {
    return this.clear?.state === 'saving' || this.clear?.state === 'failed';
  }

  get canChooseDungeon(): boolean {
    return this.canAccessCrypt() && !this.rewardPending;
  }

  stopAuto(): void {
    if (this.runMode === 'manual' && this.autoTimer === undefined) return;
    this.runMode = 'manual';
    this.clearAutoTimer();
    this.emit();
  }

  private clearAutoTimer(): void {
    clearInterval(this.autoTimer);
    this.autoTimer = undefined;
    this.autoSeconds = 0;
  }

  private queueAutoRun(): void {
    const { level, difficulty, runMode } = this;
    if (runMode === 'manual' || level === null) return;
    if (runMode === 'next' && level === LEVEL_COUNT) {
      this.stopAuto();
      return;
    }
    const nextFloor = runMode === 'next' ? level + 1 : level;
    const deadline = Date.now() + 5000;
    this.autoSeconds = 5;
    this.autoTimer = setInterval(() => {
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      if (seconds === this.autoSeconds) return;
      this.autoSeconds = seconds;
      if (seconds === 0) {
        if (!this.startLevel(nextFloor, difficulty, runMode)) this.stopAuto();
      } else {
        this.emit();
      }
    }, 200);
  }

  private heroStats(includeEnchants = true) {
    const s = this.store.state;
    const prog = getTroopProgress(s, 'warden');
    return deriveStats(WARDEN_TROOP, prog.attributes, s.equipped.warden, s.customEquipStats, s.itemTemper,
      includeEnchants ? s : {
        activeElixir: s.activeElixir,
        activeTonic: s.activeTonic,
        monsterAlbum: { ...s.monsterAlbum, sockets: {} },
        monsterCodex: s.monsterCodex,
      },
      prog.level);
  }

  /** Every troop's stats from its individual attributes, level, and equipped gear, snapshotted at expedition start. */
  private troopStats() {
    const s = this.store.state;
    const eq = s.equipped;
    const cs = s.customEquipStats;
    const tp = s.itemTemper;
    const statsFor = (troop: typeof WIZARD_TROOP, id: string) => {
      const prog = getTroopProgress(s, id);
      return deriveStats(troop, prog.attributes, eq[id], cs, tp, s, prog.level);
    };
    return {
      wizard: statsFor(WIZARD_TROOP, 'wizard'),
      priest: statsFor(PRIEST_TROOP, 'priest'),
      bard: statsFor(BARD_TROOP, 'bard'),
      merchant: statsFor(MERCHANT_TROOP, 'merchant'),
      rogue: statsFor(ROGUE_TROOP, 'rogue'),
      ninja: statsFor(NINJA_TROOP, 'ninja'),
      brawler: statsFor(BRAWLER_TROOP, 'brawler'),
      crusader: statsFor(CRUSADER_TROOP, 'crusader'),
      gunner: statsFor(GUNNER_TROOP, 'gunner'),
      reaper: statsFor(REAPER_TROOP, 'reaper'),
      dragoon: statsFor(DRAGOON_TROOP, 'dragoon'),
      samurai: statsFor(SAMURAI_TROOP, 'samurai'),
      alchemist: statsFor(ALCHEMIST_TROOP, 'alchemist'),
      'aegis-sage': statsFor(AEGIS_SAGE_TROOP, 'aegis-sage'),
      archer: statsFor(ARCHER_TROOP, 'archer'),
      fencer: statsFor(FENCER_TROOP, 'fencer'),
      ...Object.fromEntries(LANTERN_TROOPS.map(t => [t.id, statsFor(t, t.id)])),
    };
  }

  private troopWeapons(): Partial<Record<string, string>> {
    const out: Partial<Record<string, string>> = {};
    for (const [id, eq] of Object.entries(this.store.state.equipped)) {
      if (eq.weapon) out[id] = eq.weapon;
    }
    return out;
  }

  /** Start one run of a Crypt level with a fresh party and a fresh run ID. */
  startLevel(level: number, difficulty: Difficulty = 'Normal', runMode: RunMode = 'manual'): boolean {
    if (!this.canChooseDungeon || cryptFloorStatus(this.store.state, difficulty, level) === 'locked') return false;
    this.clearAutoTimer();
    this.phase = 'fighting';
    this.level = level;
    this.difficulty = difficulty;
    this.runMode = runMode;
    this.runCount++;
    this.runId = `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    this.clear = null;
    this.awardedKillIds.clear();
    this.scene.paused = false;
    // Wave seeds derive from the run seed: one PRNG stream carries through every wave.
    this.scene.start(levelSetup(level, difficulty), {
      fieldControls: this.store.state.fieldControls,
      recruits: homeRecruits(this.store.state.home),
      recruitBaseStats: this.heroStats(false),
      activeParty: this.store.state.activeParty,
      formationEntry: true,
      formationPattern: this.store.state.formationPattern,
      seed: seedFromString(this.runId), heroStats: this.heroStats(), troopStats: this.troopStats(), troopWeapons: this.troopWeapons(),
      skillLevels: this.store.state.skillLevels,
      requireUnlockedSkills: true,
      equippedActiveSkills: equippedActiveSkillsMap(this.store.state),
    });
    this.emit();
    return true;
  }

  /** Start the highest unlocked level (QA "Back to expedition" and older callers). */
  startRun(): boolean {
    return this.startLevel(highestUnlocked(this.store.state.cryptHighestCleared));
  }

  /** After a defeat: the same level again from Wave 1, with a new run ID. */
  retryLevel(): boolean {
    if (this.phase !== 'defeated' || this.level === null) return false;
    return this.startLevel(this.level, this.difficulty);
  }

  /** The party waits in the empty room while the player picks a level. */
  enterLobby(): boolean {
    if (!this.canChooseDungeon) return false;
    this.stopAuto();
    this.phase = 'idle';
    this.runId = '';
    this.clear = null;
    this.awardedKillIds.clear();
    this.scene.start(LOBBY_SETUP, {
      heroStats: this.heroStats(), troopStats: this.troopStats(), troopWeapons: this.troopWeapons(),
      recruits: homeRecruits(this.store.state.home), recruitBaseStats: this.heroStats(false),
      activeParty: this.store.state.activeParty,
      formationEntry: true,
      formationPattern: this.store.state.formationPattern,
    });
    this.emit();
    return true;
  }

  /** Start or restart a QA inspection fight. */
  startQa(setupId: string = this.scene.setupId): boolean {
    if (!this.canChooseDungeon) return false;
    this.stopAuto();
    const setup: EncounterSetup = SETUPS.find((s) => s.id === setupId) ?? SETUPS[0];
    this.phase = 'qa';
    this.runId = '';
    this.clear = null;
    this.awardedKillIds.clear();
    const defenseQa = setup.id === 'crypt-party-aegis-sage';
    const runesQa = setup.id === 'crypt-party-aegis-sage-runes';
    const troopStats = this.troopStats();
    if (runesQa) troopStats['aegis-sage'] = { ...troopStats['aegis-sage'], magicAttack: 24 };
    this.scene.start(setup, {
      heroStats: this.heroStats(), troopStats, troopWeapons: this.troopWeapons(),
      skillLevels: defenseQa ? { ...this.store.state.skillLevels, [SAGE.barrier]: 1 } : this.store.state.skillLevels,
      ...(defenseQa ? { equippedActiveSkills: { 'aegis-sage': [SAGE.ward, SAGE.barrier] } } : {}),
    });
    this.emit();
    return true;
  }

  /** Keep the original roll and run ID for a retry. */
  retrySave(): void {
    if (this.clear?.state === 'failed') void this.saveClear();
  }

  private async saveClear(): Promise<void> {
    const clear = this.clear;
    const level = this.level;
    if (!clear || level === null) return;
    const runId = this.runId;
    const difficulty = this.difficulty;
    const nextTier = nextDifficulty(difficulty);
    clear.state = 'saving';
    this.emit();
    try {
      const r = await this.store.commit((p) => {
        const res = claimDungeonClear(p, runId, difficulty, level, clear);
        if (!res.ok) return res;
        const xpRes = addPartyCombatXp(res.state, clear.survivingHeroIds, boostedCombatXp(25 * level, clear.xpBonusPct));
        const unlockedDifficulty = nextTier && !difficultyUnlocked(p, nextTier) && difficultyUnlocked(res.state, nextTier)
          ? nextTier : undefined;
        return { ...res, state: xpRes.state, unlockedDifficulty };
      });
      if (this.clear !== clear) return;
      if (r.ok) {
        Object.assign(clear, { state: 'saved', unlocked: r.unlocked, unlockedDifficulty: r.unlockedDifficulty });
        this.queueAutoRun();
      } else if (r.reason === 'already-claimed') {
        clear.state = 'already-credited';
        this.stopAuto();
      } else {
        clear.state = 'failed';
        this.stopAuto();
      }
    } catch {
      if (this.clear !== clear) return;
      clear.state = 'failed';
      this.stopAuto();
    }
    this.emit();
  }

  private tick(): void {
    if (this.phase === 'qa' || this.phase === 'idle') return;
    const enc = this.scene.encounter;

    if (this.phase === 'fighting') {
      let killXp = 0;
      let killGold = 0;
      const killedXpPopups: Array<{ pos: { gx: number; gy: number }; xp: number; isBoss: boolean }> = [];
      const monsterKills: Partial<Record<MonsterKind, number>> = {};
      const droppedCards: MonsterCardId[] = [];
      const lvl = this.level ?? 1;
      const manuals = this.getActiveManuals();
      const expTier = manuals.exp?.tier;
      const dropMult = 1 + (manuals.drop?.tier ?? 0) / 100;
      for (const a of enc.actors) {
        if (a.team === 'crypt' && a.state === 'dead' && !this.awardedKillIds.has(a.id)) {
          this.awardedKillIds.add(a.id);
          const baseKillXp = cryptKillXpReward(a.monster ?? 'skeleton', lvl, a.boss, this.difficulty);
          const monsterXp = boostedCombatXp(baseKillXp, expTier);
          killXp += monsterXp;
          if (monsterXp > 0) {
            killedXpPopups.push({ pos: { ...a.pos }, xp: monsterXp, isBoss: Boolean(a.boss) });
          }
          killGold += cryptKillGoldReward(lvl, Boolean(a.boss));
          if (a.monster) {
            monsterKills[a.monster] = (monsterKills[a.monster] ?? 0) + 1;
            const cardDef = getMonsterCard(a.monster);
            if (cardDef) {
              const baseRate = a.boss === 'mvp' ? BOSS_RAID_CARD_DROP_CHANCE : CARD_DROP_CHANCE[cardDef.rarity];
              const dropFactorPct = monsterDropFactorPct(enc, a);
              const rate = effectiveDropRate(baseRate, 1, dropFactorPct, dropMult);
              const roll = nextRandom(seedFromString(`${this.runId}:card:${a.id}`)).value;
              if (roll < rate) droppedCards.push(cardDef.monsterId);
            }
          }
        }
      }
      if (killXp > 0 || killGold > 0 || Object.keys(monsterKills).length > 0 || droppedCards.length > 0) {
        const aliveHeroIds = livingHeroIds(enc);
        if (aliveHeroIds.length > 0) {
          for (const xpEv of killedXpPopups) {
            this.scene.spawnXpPopup?.(xpEv.pos, xpEv.xp, xpEv.isBoss);
          }
        }
        const beforeAlbum = this.store.state.monsterAlbum;
        const cardEvents = droppedCards.map((id) => ({ id, isNew: !beforeAlbum.unlocked.includes(id) }));
        void this.store.commit((p) => {
          let next = killXp > 0 && aliveHeroIds.length > 0 ? addPartyCombatXp(p, aliveHeroIds, killXp).state : p;
          if (killGold > 0) next = addGold(next, killGold);
          if (Object.keys(monsterKills).length > 0) {
            next = recordMonsterKills(next, monsterKills).state;
          }
          if (droppedCards.length > 0) {
            next = collectMonsterCards(next, droppedCards).state;
          }
          return { ok: true, state: next };
        }).then((res) => {
          if (!res.ok) return;
          const diff = diffBestiaryProgress(beforeAlbum, res.state.monsterAlbum);
          if (diff.newlyDiscovered.length || diff.newlyReachedMilestones.length || cardEvents.length) {
            this.onAlbumEvents?.({ ...diff, cards: cardEvents });
          }
        });
      }
    }

    // Only the final wave sets a winner, so intermediate waves never reach this.
    if (this.phase === 'fighting' && enc.winner && this.resolvedFor !== enc) {
      this.resolvedFor = enc;
      if (enc.winner === 'hero') {
        this.phase = 'cleared';
        const loot = rollCryptLoot(this.difficulty, this.level ?? 1, this.runId);
        this.clear = {
          ...loot,
          state: 'saving',
          unlocked: null,
          xpBonusPct: this.getActiveManuals().exp?.tier,
          survivingHeroIds: livingHeroIds(enc),
        };
        void this.saveClear();
      } else {
        this.phase = 'defeated';
        this.stopAuto();
      }
      this.emit();
    }
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }
}
