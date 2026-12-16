// Gameplay runs versus QA replays (Dungeon_progression.md, DUNGEON_MINING.md).
// A gameplay run plays one Crypt level: its waves in order with the same party, then the
// mini-boss or MVP. Only the final victory clears the level: the clear, its Grave Marks
// and the run claim save together, and the next level unlocks. The cleared room then
// offers mining or a new level. QA replays use the same simulation but never touch
// progression and never offer mining.
import { clipLengthMs } from '../sim/clips';
import { highestUnlocked, isUnlocked, levelDef, levelSetup, LOBBY_SETUP, type LevelDef } from '../sim/dungeon';
import { LANTERN_TROOPS } from '../sim/troops';
import { SAGE } from '../sim/aegisSageCombat';
import { SETUPS, type EncounterSetup } from '../sim/encounter';
import { homeRecruits } from '../sim/home';
import { createMining, deployMiners, type Crystals } from '../sim/mining';
import {
  collectMonsterCards, diffBestiaryProgress, recordMonsterKills,
} from '../sim/monsterAlbum';
import { BOSS_RAID_CARD_DROP_CHANCE, CARD_DROP_CHANCE, getMonsterCard, type MonsterCardId } from '../sim/monsterCards';
import type { MonsterKind } from '../sim/monsters';
import { addPartyCombatXp, claimLevelClear, claimMiningReward, equippedActiveSkillsMap, getTroopProgress } from '../sim/progression';
import { boostedCombatXp, type ActiveManuals } from '../sim/manuals';
import { nextRandom, seedFromString } from '../sim/rng';
import {
  ARCHER_TROOP, BARD_TROOP, BRAWLER_TROOP, CRUSADER_TROOP, deriveStats, GUNNER_TROOP, MERCHANT_TROOP,
  NINJA_TROOP, PRIEST_TROOP, REAPER_TROOP, DRAGOON_TROOP, SAMURAI_TROOP, ALCHEMIST_TROOP, AEGIS_SAGE_TROOP, FENCER_TROOP, ROGUE_TROOP, WARDEN_TROOP, WIZARD_TROOP,
} from '../sim/troops';
import type { CryptScene } from './CryptScene';
import type { ProgressionStore } from './save';

export const DUNGEON_LABEL = 'The Crypt';

export type Phase =
  /** The party waits in the empty room while the player chooses a level. */
  | 'idle'
  | 'qa'
  | 'fighting'
  /** Final victory: the level is cleared, its reward saves, and mining can be deployed. */
  | 'cleared'
  | 'mining'
  /** Timer expired: "Dungeon completely conquered" stays up until the next expedition. */
  | 'results'
  /** Party wipe: offer Retry level or Choose dungeon. */
  | 'defeated';

export type MarksSummary = { state: 'pending' } | { state: 'credited'; marks: number };
export interface ClearSave {
  state: 'saving' | 'saved' | 'already-credited' | 'failed';
  marks: number;
  /** Level unlocked by this clear, if any. */
  unlocked: number | null;
  xpBonusPct?: number;
}
export interface MiningResult {
  crystals: Crystals;
  marks: number;
  save: 'saving' | 'credited' | 'already-credited' | 'failed';
}

export class Expedition {
  phase: Phase = 'idle';
  runId = '';
  runCount = 0;
  /** The level being played (or last played). */
  level: number | null = null;
  clear: ClearSave | null = null;
  result: MiningResult | null = null;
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
    private readonly canAccessPreview: () => boolean,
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
    return { state: 'credited', marks: this.clear.marks };
  }

  onChange(fn: () => void): void {
    this.listeners.push(fn);
  }

  /** True while a mining run or its results own the room; QA must not replace it. */
  get roomLocked(): boolean {
    return this.phase === 'mining' || this.phase === 'results';
  }

  /**
   * The level selector may open, except during active mining or while a clear or mining
   * reward is still saving (or waiting for a retry).
   */
  get canChooseDungeon(): boolean {
    if (!this.canAccessPreview()) return false;
    if (this.phase === 'mining') return false;
    if (this.phase === 'cleared' && this.clear?.state !== 'saved' && this.clear?.state !== 'already-credited') return false;
    if (this.phase === 'results' && (this.result?.save === 'saving' || this.result?.save === 'failed')) return false;
    return true;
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
  startLevel(level: number): boolean {
    if (!this.canAccessPreview()) return false;
    if (!this.canChooseDungeon && this.phase !== 'defeated') return false;
    if (!isUnlocked(level, this.store.state.cryptHighestCleared)) return false;
    this.phase = 'fighting';
    this.level = level;
    this.runCount++;
    this.runId = `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    this.clear = null;
    this.result = null;
    this.awardedKillIds.clear();
    // Wave seeds derive from the run seed: one PRNG stream carries through every wave.
    this.scene.start(levelSetup(level), {
      recruits: homeRecruits(this.store.state.home),
      recruitBaseStats: this.heroStats(false),
      activeParty: this.store.state.activeParty,
      formationEntry: true,
      formationPattern: this.store.state.formationPattern,
      seed: seedFromString(this.runId), heroStats: this.heroStats(), troopStats: this.troopStats(), troopWeapons: this.troopWeapons(), withdrawOnVictory: true,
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
    return this.startLevel(this.level);
  }

  /** Enter the lobby and ask the HUD to open the level selector. */
  enterLobbyAndChoose(): boolean {
    const ok = this.enterLobby();
    if (ok) this.onSelectorRequest?.();
    return ok;
  }

  /** The party waits in the empty room while the player picks a level. */
  enterLobby(): boolean {
    if (!this.canChooseDungeon) return false;
    this.phase = 'idle';
    this.runId = '';
    this.clear = null;
    this.result = null;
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

  /** Start or restart a QA inspection fight. Refused while mining or its results are open. */
  startQa(setupId: string = this.scene.setupId): boolean {
    if (this.roomLocked || !this.canChooseDungeon) return false;
    const setup: EncounterSetup = SETUPS.find((s) => s.id === setupId) ?? SETUPS[0];
    this.phase = 'qa';
    this.runId = '';
    this.clear = null;
    this.result = null;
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

  /** The surviving troops are still walking out through the entrance. */
  get troopsLeaving(): boolean {
    return this.scene.encounter.actors.some((a) => a.team === 'hero' && a.state !== 'dead' && a.state !== 'gone');
  }

  /**
   * The cleared room is ready once the last enemy has finished dying and the troops have
   * left through the entrance. Then the player can deploy a miner or move on.
   */
  get canDeploy(): boolean {
    if (!this.canAccessPreview()) return false;
    if (this.phase !== 'cleared' || !this.scene.mining || this.scene.mining.deployed) return false;
    if (this.troopsLeaving) return false;
    return this.scene.encounter.actors.every((a) => a.state !== 'dead' || a.stateMs >= clipLengthMs(a.anim.clips.death));
  }

  /** Send the miner in. Repeat calls do nothing. */
  deploy(): boolean {
    const run = this.scene.mining;
    if (!this.canDeploy || !run || !deployMiners(run)) return false;
    this.phase = 'mining';
    this.emit();
    return true;
  }

  /** Skip mining and leave the cleared room. */
  exitDungeon(): boolean {
    if (!this.canDeploy || !this.canChooseDungeon) return false;
    return this.enterLobby();
  }

  /** Leave the mining results once they're saved. The HUD then opens the selector. */
  startNextExpedition(): boolean {
    if (this.phase !== 'results' || !this.canChooseDungeon) return false;
    return this.enterLobby();
  }

  /** Retry whichever reward save failed, with the original run ID. */
  retrySave(): void {
    if (this.clear?.state === 'failed') void this.saveClear();
    if (this.result?.save === 'failed') void this.saveMiningReward();
  }

  private async saveClear(): Promise<void> {
    const clear = this.clear;
    const level = this.level;
    if (!clear || level === null) return;
    const runId = this.runId;
    clear.state = 'saving';
    this.emit();
    try {
      const r = await this.store.commit((p) => {
        const res = claimLevelClear(p, runId, level);
        if (!res.ok) return res;
        const partyIds = p.activeParty.length > 0 ? p.activeParty : ['warden', 'wizard', 'priest'];
        const xpRes = addPartyCombatXp(res.state, partyIds, boostedCombatXp(25 * level, clear.xpBonusPct));
        return { ...res, state: xpRes.state };
      });
      if (this.clear !== clear) return;
      if (r.ok) Object.assign(clear, { state: 'saved', marks: r.marks, unlocked: r.unlocked });
      else Object.assign(clear, { state: 'already-credited', marks: 0, unlocked: null });
    } catch {
      if (this.clear !== clear) return;
      clear.state = 'failed';
    }
    if (this.result) this.result.marks = clear.marks;
    this.emit();
  }

  private async saveMiningReward(): Promise<void> {
    const result = this.result;
    if (!result) return;
    const runId = this.runId;
    result.save = 'saving';
    this.emit();
    try {
      const r = await this.store.commit((p) => claimMiningReward(p, runId, result.crystals));
      if (this.result !== result) return;
      result.save = r.ok ? 'credited' : 'already-credited';
    } catch {
      if (this.result !== result) return;
      result.save = 'failed';
    }
    this.emit();
  }

  private tick(): void {
    if (this.phase === 'qa' || this.phase === 'idle') return;
    const enc = this.scene.encounter;

    if (this.phase === 'fighting') {
      let killXp = 0;
      const monsterKills: Partial<Record<MonsterKind, number>> = {};
      const droppedCards: MonsterCardId[] = [];
      const lvl = this.level ?? 1;
      const manuals = this.getActiveManuals();
      const expTier = manuals.exp?.tier;
      const dropMult = 1 + (manuals.drop?.tier ?? 0) / 100;
      for (const a of enc.actors) {
        if (a.team === 'crypt' && a.state === 'dead' && !this.awardedKillIds.has(a.id)) {
          this.awardedKillIds.add(a.id);
          killXp += boostedCombatXp((a.boss ? 25 : 8) * lvl, expTier);
          if (a.monster) {
            monsterKills[a.monster] = (monsterKills[a.monster] ?? 0) + 1;
            const cardDef = getMonsterCard(a.monster);
            if (cardDef) {
              const rate = a.boss === 'mvp' ? BOSS_RAID_CARD_DROP_CHANCE : CARD_DROP_CHANCE[cardDef.rarity];
              const roll = nextRandom(seedFromString(`${this.runId}:card:${a.id}`)).value;
              if (roll < rate * dropMult) droppedCards.push(cardDef.monsterId);
            }
          }
        }
      }
      if (killXp > 0 || Object.keys(monsterKills).length > 0 || droppedCards.length > 0) {
        const beforeAlbum = this.store.state.monsterAlbum;
        const cardEvents = droppedCards.map((id) => ({ id, isNew: !beforeAlbum.unlocked.includes(id) }));
        void this.store.commit((p) => {
          const partyIds = p.activeParty.length > 0 ? p.activeParty : ['warden', 'wizard', 'priest'];
          let next = killXp > 0 ? addPartyCombatXp(p, partyIds, killXp).state : p;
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
        this.clear = { state: 'saving', marks: 0, unlocked: null, xpBonusPct: this.getActiveManuals().exp?.tier };
        void this.saveClear();
        // Mining unlocks in the cleared room. The troops are leaving, so only corpses keep cells.
        this.scene.setMining(createMining(enc.room, {
          seed: seedFromString(`${this.runId}:mining`),
          occupied: enc.actors.filter((a) => a.state === 'dead').map((a) => a.pos),
        }));
      } else {
        this.phase = 'defeated';
      }
      this.emit();
    }

    if (this.phase === 'mining' && this.scene.mining?.finished && this.scene.mining.reward) {
      this.phase = 'results';
      this.result = {
        crystals: { ...this.scene.mining.reward },
        marks: this.clear?.marks ?? 0,
        save: 'saving',
      };
      void this.saveMiningReward();
      this.emit();
    }
  }

  /** Defeat no longer retries on its own; kept for older HUD callers. */
  retryIn(): number | null {
    return null;
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }
}
