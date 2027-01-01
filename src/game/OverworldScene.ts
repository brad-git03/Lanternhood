import { blenderLoop, hasBlenderKit } from '../sim/class/blender';
import { resolveWeaponOverlayKey } from './weaponAssets';
import { fencerHandGearKey, reaperBodyFrame } from './assets';
import { BOSS_RELIQUARY_ART, lanternKey, preloadLanternClasses } from './assets';
import { isLanternClass, LANTERN_KITS } from '../sim/class/lanternhood';
import dummyIdle from '../../assets/monsters/training-dummy/training-dummy-idle.png';
import { stepArenaBattle, type ArenaBattle } from '../sim/battleArena';
import { BATTLE_ARENA_CENTER } from '../sim/battleArenaMap';
import { generateBossArena, type BossArenaMap, type RaidBiome } from '../sim/bossRaidArena';
import { createDuelRound, DUEL_CLASSES, duelGear, type DuelEntrant, type DuelFrame, type DuelSide } from '../sim/duel';
import {
  createDummyArena, createDummyTarget, createDummyTest, stepDummyTest,
  TRAINING_DUMMY_ANIM, type DummyDuration, type DummyTest,
} from '../sim/dummyTest';
import { archerShotSockets } from '../sim/class/archer';
import type { ActiveManuals } from '../sim/manuals';
import { gunnerShotSockets } from '../sim/class/gunner';
import { attachPiercingTrail, drawPiercingTrail, projectileArcPx, projectilePath, sageShotOrigin, type BarrelLead } from './projectilePath';
import Phaser from 'phaser';
import townTiles from '../../assets/maps/lanternhold/tileset-detail.png';
import forestTiles from '../../assets/maps/gloamroot-forest/gloamroot-tileset.png';
import fieldsTiles from '../../assets/generated/fields/tileset.png';
import fieldsPond from '../../assets/maps/water-features/woodland-pond.png';
import steppeTiles from '../../assets/maps/sunscar-steppe/tileset.png';
import steppeTownTiles from '../../assets/generated/steppe-town/tileset.png';
import mirewoodTiles from '../../assets/maps/mirewood-fen/tileset.png';
import mirewoodFlora from '../../assets/maps/mirewood-fen/flora/flora.json';
import mirewoodLandmarks from '../../assets/maps/mirewood-fen/landmarks/landmarks.json';
import frostveilTiles from '../../assets/maps/frostveil-tundra/tileset.png';
import frostveilTownTiles from '../../assets/generated/frostveil-town/tileset.png';
import miningSiteTiles from '../../assets/maps/mining-site/tileset.png';
import { MINING_SITE_CART, MINING_SITE_ENTRANCE, type MiningSiteMap } from '../sim/miningSite';
import frostveilLake from '../../assets/maps/frostveil-tundra/water/frozen-ice-lake.png';
import frostveilBuildings from '../../assets/maps/frostveil-town/buildings/buildings.json';
import { FROSTVEIL_TOWN_PLAZA } from '../sim/frostveilTown';
import herbCropKit from '../../assets/gathering/resource-animation.json';
import { STEPPE_TOWN_PLAZA } from '../sim/steppeTown';
import steppeOasis from '../../assets/maps/sunscar-steppe/water/desert-oasis-pond.png';
import gloamPool from '../../assets/maps/gloamroot-forest/water/shadow-mirror-pool.png';
import steppeFlora from '../../assets/maps/sunscar-steppe/flora/flora.json';
import steppeLandmarks from '../../assets/maps/sunscar-steppe/landmarks/landmarks.json';
import oakFull from '../../assets/gathering/oak-tree/full.png';
import { FIELDS_ENTRANCE, type FieldsMap } from '../sim/fields';
import {
  FIELDS_STEP_MS, createFieldsEncounter, stepFieldsEncounter, type FieldDropEvent, type FieldsEncounter,
} from '../sim/fieldsEncounter';
import type { FieldStage } from '../sim/fieldStages';
import type { LanternQuestNpc } from '../sim/lanternQuests';
import { CLASS_LEGACIES, legacyNpcMarker, type ClassLegacyDefinition } from '../sim/classLegacy';
import { fieldParty } from '../sim/partySession';
import { LANTERN_NPC_ART, preloadLanternNpcArt, type LanternNpcArt } from './lanternNpcArt';
import {
  buildBossSpoilsReveal,
  createBossRaid,
  openBossReliquary,
  RELIQUARY_CRACK_MS,
  RELIQUARY_DROP_MS,
  RELIQUARY_OPEN_MS,
  startBossRaidFight,
  stepBossRaid,
  swapRaidPartySlots,
  toggleRaidPartyMember,
  type BossRaidState,
  type RaidBossId,
} from '../sim/bossRaid';
import {
  createGuildWar,
  startGuildWarFight,
  stepGuildWar,
  type GuildWarState,
} from '../sim/guildWar';
import { CRYSTAL_META, CRYSTAL_SHEETS, crystalSheetKey } from './assets';
import {
  COMBO_FADE_MS,
  COMBO_HOLD_MS,
  formatComboPopup,
  formatDamagePopup,
  MultiHitComboTracker,
  sampleComboPopupFrame,
  type DamagePopupSpec,
} from './damagePopup';
import { createXpPopupContainer, formatXpPopup, sampleXpPopupFrame, xpPopupTotalMs } from './xpPopup';
import type { Element } from '../sim/elements';
import { STEP_MS, type Encounter, type Team } from '../sim/encounter';
import wizardWalk from '../../assets/characters/wizard/source/blender/out/wizard-body-walk-4dir.png';
import priestWalk from '../../assets/characters/priest/source/blender/out/priest-body-walk-4dir.png';
import bardWalk from '../../assets/generated/character-outlines/bard/modular/bard-body-walk-4dir.png';
import rogueWalk from '../../assets/characters/rogue/modular/rogue-body-walk-4dir.png';
import merchantWalk from '../../assets/generated/character-outlines/merchant/modular/merchant-body-walk-4dir.png';
import archerWalk from '../../assets/characters/archer/archer-walk-4dir.png';
import { CASTER_KITS, PROJECTILE, type BardSkillClip, type CasterId } from '../sim/class';
import type { GripTable } from '../sim/animation';
import { clipLengthMs, DIRECTIONS, frameAt, type Action } from '../sim/clips';
import { queueManualSkill, restoreActorsOnLevelUp, setSkillMode, syncSkillLoadout } from '../sim/encounter';
import type { FieldControlPreferences } from '../sim/fieldControls';
import { PartyInput } from './PartyInput';
import type { RogueSkillClip } from '../sim/class';
import { ALCHEMIST_ANIM, FENCER_ANIM, SAMURAI_ANIM, SAMURAI_CLIP_META } from '../sim/class';
import { ROGUE_ANIM } from '../sim/class/rogue';
import type { BrawlerSkillClip, CrusaderSkillClip, DragoonSkillClip, GunnerSkillClip, NinjaSkillClip, ReaperSkillClip } from '../sim/class';
import { createHome, HOME_RALLY, type Home } from '../sim/home';
import { FormationTrail } from '../sim/formation';
import { FormationFollower, marchGoals } from '../sim/formationMarch';
import { fitFormationPattern, type FormationCell } from '../sim/formationPattern';
import {
  RAID_STEP_MS, stepHomeRaid, type HomeRaidEncounter,
} from '../sim/homeRaidEncounter';
import { equippedActiveSkillsMap, type Progression } from '../sim/progression';
import {
  facingFromGridDelta, placeAmongRanked, project, screenDeltaToGrid, sortIsoDepths, type DepthEntry, type IsoBox, type IsoProjection,
} from '../sim/iso';
import {
  advanceWalker, createWalker, FOREST_ENTRANCE,
  generateMap, isWildMap, roamTown, routeWalkerManual, TOWN_CENTER, type MapId, type MapTile, type OverworldMap,
  type Walker,
} from '../sim/overworld';
import { cellCenter, cellKey, cellOf, type Cell } from '../sim/room';
import { lotAt, TOWN_GATE, townWalkerGround, type WorkLot } from '../sim/town';
import { GUILD_WAR_ZONES } from '../sim/guildWarMap';
import { consumeBattleEvents, createBattleStatsForEncounter, type GuildWarBattleStats } from '../sim/guildWarStats';
import { createTownWork, stepTownWork, syncTownRoster, type GoodsId, type TownWork, type WorkerBonus, type WorkerRest } from '../sim/townWork';
import { TownView } from './TownView';
import { SceneryCutaway } from './SceneryCutaway';
import { SiteWorkView } from './SiteWorkView';
import { MiningSiteView } from './MiningSiteView';
import { TownChatterView, type ChatSpeaker } from './TownChatterView';
import { createChatter, isChatMap, isChatting, resetChatter, stepChatter, type ChatParticipant } from '../sim/townChatter';
import { herbPlots, type HerbStage } from '../sim/siteWork';
import type { MiningSiteState, RentedWorker, WorkMaterial } from '../sim/workers';
import { createBuildingSprite, preloadBuildingArt, registerBuildingAnimations } from './buildingArt';
import { ACTOR_SCALE, ActorView, SKILL_ICON_POPUP_OFFSET } from './ActorView';
import { LevelUpEffect, preloadLevelUpFx } from './levelUpFx';
import {
  ATTACK_ICONS, BARD_HAND_GEAR_SHEETS, BARD_SKILL_CUFF_SHEETS, bardHandGearKey, bardSkillCuffKey,
  BURST_URL, casterSheetId, COPPER_SWORD, CRIMSON_SWORD, CRIMSON_SWORD_URL, FIREBALL_URLS, fireballKey,
  GRAVE_MARK_URL, HERO_SKINS, ITEM_ICON_URLS, TROOP_IDLE_SPRITES, overworldWalkerSheetId, MERCHANT_APPRAISAL_TAG_KEY, MERCHANT_APPRAISAL_TAG_URL, MERCHANT_AXE_GOLD_GLOW_KEY,
  MERCHANT_AXE_GOLD_GLOW_URL, MERCHANT_CUFF_SHEETS, MERCHANT_HAND_GEAR_SHEETS, merchantCuffKey,
  merchantHandGearKey, MVP_URL, ROGUE_HAND_GEAR_SHEETS, ROGUE_SKILL_CUFF_SHEETS, rogueHandGearKey,
  rogueSkillCuffKey, preloadActorSheets, preloadLootBeacons, LOOT_BEACONS, lootBeaconKey, beaconRarityForDrop, sheetKey, SKILL_ICONS, skillIconKey, SWORD_URL, WAND_URLS, WANDS,
  NINJA_CUFF_SHEETS, NINJA_HAND_GEAR_SHEETS, ninjaCuffKey, ninjaHandGearKey,
  BRAWLER_BODY_SHEETS, BRAWLER_BRACER_SHEETS, brawlerBodyKey, brawlerBracerKey,
  CRUSADER_BODY_SHEETS, CRUSADER_MACE_SHEETS, CRUSADER_SHIELD_SHEETS, crusaderBodyKey, crusaderMaceKey, crusaderShieldKey,
  GUNNER_BODY_SHEETS, GUNNER_CARBINE_SHEETS, gunnerBodyKey, gunnerCarbineKey,
  REAPER_CUFF_SHEETS, REAPER_SCYTHE_SHEETS, reaperCuffKey, reaperCuffBaseKey, reaperScytheKey, preloadClassSkins,
  DRAGOON_BODY_SHEETS, DRAGOON_HALBERD_SHEETS, dragoonBodyKey, dragoonHalberdKey,
  preloadSamurai, preloadAlchemist, preloadAegisSage, preloadFencer, fencerBodyKey, aegisSageBodyKey, aegisSageGrimoireKey, alchemistBodyKey, alchemistFlaskKey, samuraiBodyKey, samuraiBodyBaseKey, samuraiMainKatanaKey, samuraiOffKatanaKey,
} from './assets';
import { HOME_PROJECTION, HomeView, homeWalkMap } from './HomeView';
import { CombatSfx } from './combatSfx';
import { sound } from './audio';
import { filterOverworldTexture, setOverworldMagFilter } from './overworldTextures';
import { bakeGround, type GroundPiece } from './groundBaker';
import { ActorCastShadow, type ActorShadowStyle } from './castSilhouette';
import { getBiomeAtmosphere } from './dayNight';
import { MapAtmosphereView } from './mapAtmosphere';
import { clampHomeCenter, clampOverworldCenter, OverworldScenery } from './overworldScenery';
import { setCanvasCursor, type GameCursorState } from './cursor';
import { ViewCuller } from './viewCuller';
import {
  preloadSkillFx, resolveSkillProjectile, SkillFxView,
} from './SkillFxView';
import { skillFxScale } from './skillFxScales';

const propUrls = import.meta.glob<string>('../../assets/maps/*/props-detail/*.png', { eager: true, import: 'default', query: '?url' });
const steppePropUrls = import.meta.glob<string>('../../assets/maps/sunscar-steppe/{flora,landmarks}/*.png', { eager: true, import: 'default', query: '?url' });
/** Sunscar Steppe props are placed by their manifest ground anchor (origin as a fraction of the frame). */
const steppePropOrigins: Record<string, { x: number; y: number; shadow: number }> = Object.fromEntries(
  Object.entries({ ...steppeFlora, ...steppeLandmarks }).map(([id, d]) => [id, {
    x: d.groundAnchor.x / d.frameSize.width,
    y: d.groundAnchor.y / d.frameSize.height,
    // Shadow width scales with the art; grass tufts cast none.
    shadow: id === 'tall-savanna-grass' ? 0 : Math.min(42, Math.round(d.frameSize.width * 0.6)),
  }]),
);
const mirewoodPropUrls = import.meta.glob<string>('../../assets/maps/mirewood-fen/{flora,landmarks}/*.png', { eager: true, import: 'default', query: '?url' });
/** Mirewood Fen scenery: origin at the manifest ground anchor, which is the footprint centre. */
const sceneryOrigins: Record<string, { x: number; y: number }> = Object.fromEntries(
  Object.entries({ ...mirewoodFlora, ...mirewoodLandmarks }).map(([id, d]) => [id, {
    x: d.groundAnchor.x / d.frameSize.width, y: d.groundAnchor.y / d.frameSize.height,
  }]),
);
/**
 * Namespaced scenery (`<map folder>/<prop>`, e.g. `frostveil-tundra/stone-cairn`): several maps
 * reuse prop names, so these load as `scenery-<folder>/<prop>`. Frostveil Town's buildings load
 * their 5-frame idle strips and loop them; everything is anchored at its manifest ground anchor.
 */
const sceneryManifests = import.meta.glob<Record<string, { frameSize: { width: number; height: number }; groundAnchor: { x: number; y: number } }>>(
  '../../assets/maps/{frostveil-tundra,frostveil-town,mining-site,gloamroot-forest}/{flora,landmarks,props,buildings}/*.json', { eager: true, import: 'default' },
);
const sceneryImages = import.meta.glob<string>('../../assets/maps/{frostveil-tundra,frostveil-town,mining-site,gloamroot-forest}/{flora,landmarks,props}/*.png', { eager: true, import: 'default', query: '?url' });
const sceneryIdleStrips = import.meta.glob<string>('../../assets/maps/frostveil-town/buildings/*-idle.png', { eager: true, import: 'default', query: '?url' });
const folderOf = (path: string) => path.split('/').slice(-3, -2)[0];
for (const [path, manifest] of Object.entries(sceneryManifests)) {
  for (const [id, d] of Object.entries(manifest)) {
    sceneryOrigins[`${folderOf(path)}/${id}`] = { x: d.groundAnchor.x / d.frameSize.width, y: d.groundAnchor.y / d.frameSize.height };
  }
}
const sceneryKey = (art: string) => (art.includes('/') ? `scenery-${art}` : `map-prop-${art}`);
const terrainRows: Record<string, Partial<Record<MapTile['ground'], number>>> = {
  home: { grass: 0, road: 1, plaza: 1, moss: 2, earth: 3 },
  town: { road: 0, grass: 1, earth: 2, moss: 1, plaza: 3, meadow: 4 },
  forest: { road: 1, grass: 0, earth: 1, moss: 2 },
  // Tutorial Field & Emberstead Fields: meadow grass, trail earth, forest floor (assets/generated/fields).
  tutorial: { road: 1, grass: 0, earth: 1, moss: 2 },
  fields: { road: 1, grass: 0, earth: 1, moss: 2 },
  // Sunscar Steppe: golden savanna, sandy trail, cracked red earth (assets/maps/sunscar-steppe).
  steppe: { road: 1, grass: 0, earth: 1, moss: 2 },
  // Steppe Town: steppe rows plus sandstone paving (assets/generated/steppe-town).
  steppetown: { road: 3, grass: 0, earth: 1, moss: 2 },
  // Mirewood Fen: damp moss (grass), muddy peat trail (earth), shallow bog (moss).
  mirewood: { road: 1, grass: 0, earth: 1, moss: 2 },
  // Frostveil Field: deep snowfield (grass), packed frost trail (earth), permafrost (moss).
  frostveil: { road: 1, grass: 0, earth: 1, moss: 2 },
  // Frostveil Town: the tundra rows plus frost-dusted cobble (road) and flagstone (plaza).
  frostveiltown: { grass: 0, earth: 1, moss: 2, road: 3, plaza: 4 },
  // Standalone Raid Mining Site: slate cavern stone (grass), worn miner path (earth), crystal bedrock (moss).
  miningsite: { grass: 0, earth: 1, moss: 2, road: 1 },
};
const mapBackground = { town: '#080a0e', forest: '#0d1718', tutorial: '#0c1410', fields: '#0c1410', steppe: '#17110a', steppetown: '#17110a', mirewood: '#08100d', frostveil: '#0c1218', frostveiltown: '#0c1218', miningsite: '#070a10' };
const panKeys: Record<string, readonly [number, number]> = {
  ArrowLeft: [-70, 0], ArrowRight: [70, 0], ArrowUp: [0, -70], ArrowDown: [0, 70],
};
/** Edge-of-screen pan zone (px) and scroll speed (screen px/s) on Desktop wild maps. */
const WILD_EDGE_PAN_MARGIN = 30;
const WILD_EDGE_PAN_SPEED = 680;
export const MIN_OVERWORLD_ZOOM = 1;
export const HOME_DEFAULT_ZOOM = 1.5;
const MAX_ZOOM = 3;
const ZOOM_STEPS = [MIN_OVERWORLD_ZOOM, 1.25, 1.5, 2, 2.5, 3] as const;

import { AEGIS_SAGE_ANIM } from '../sim/class/aegisSage';

const QUEST_NPC_PLACEMENT = {
  'lantern-scout': { at: { gx: 18, gy: 3 }, approach: { gx: 19, gy: 3 }, sheet: 'archer', label: 'Gate Scout' },
  'lanternhold-apothecary': { at: { gx: 16, gy: 28 }, approach: { gx: 16, gy: 29 }, label: 'Apothecary' },
  'lanternhold-lantern-keeper': { at: { gx: 18, gy: 25 }, approach: { gx: 19, gy: 25 }, label: 'Bridge Lantern Keeper' },
  'lanternhold-blacksmith': { at: { gx: 32, gy: 16 }, approach: { gx: 32, gy: 17 }, label: 'Blacksmith' },
} as const;

type TownAction = 'tool-shop' | 'blacksmith-forgery' | 'alchemy-house' | LanternQuestNpc;
type FieldKillBatch = {
  mapId: import('../sim/overworld').WildMapId;
  stage: FieldStage | null;
  kills: number;
  monsterKills: Partial<Record<import('../sim/monsters').MonsterKind, number>>;
  bossDefeated: boolean;
  deployed: string[];
};

interface WalkerView {
  useClassAppearance?: boolean;
  gear?: Phaser.GameObjects.Sprite;
  shield?: Phaser.GameObjects.Sprite;
  troopId?: string;
  walker: Walker;
  view: Phaser.GameObjects.Container;
  sprite: Phaser.GameObjects.Sprite;
  sheet: string;
  idleOffsetMs?: number;
  katanas?: { main: Phaser.GameObjects.Sprite; off: Phaser.GameObjects.Sprite };
  /** Off-duty townsfolk: the spot they return to after chatting. */
  home?: Cell;
  levelUp?: LevelUpEffect;
  questNpc?: { id: LanternQuestNpc; label: Phaser.GameObjects.Text };
  legacyNpc?: { def: ClassLegacyDefinition; label: Phaser.GameObjects.Text };
  npcArt?: LanternNpcArt;
  castShadow?: ActorCastShadow;
}

export class OverworldScene extends Phaser.Scene {
  mapId: MapId | 'home' = 'home';
  private seed = 0;
  private owned: readonly string[] = [];
  private map!: OverworldMap;
  private homeMapRevision = 0;
  private townMapRevision = 0;
  private projection!: IsoProjection;
  private landscape: Phaser.GameObjects.GameObject[] = [];
  /** Herb plot sprites on Steppe Town and Frostveil Town, by cell, with the stage each shows. */
  private herbSprites = new Map<string, { sprite: Phaser.GameObjects.Sprite; stage: HerbStage | null; phase: number }>();
  /** Flat ground drawn into the baked chunks by drawLandscape. */
  private ground: GroundPiece[] = [];
  /** Skewed sprite-silhouette cast shadows baked into their own chunks so night can fade them. */
  private castShadows: GroundPiece[] = [];
  private castShadowChunks: Phaser.GameObjects.RenderTexture[] = [];
  private activeShadowStyle: ActorShadowStyle = { color: 0x0b121c, alpha: 0.31 };
  private atmosphere!: MapAtmosphereView;
  private culler!: ViewCuller;
  private cutaway!: SceneryCutaway;
  private rankedScenery: DepthEntry['obj'][] = [];
  private scenery!: OverworldScenery;
  private crispZoom = false;
  /** Static town/home depth order, reused until the static layout changes. */
  private staticDepth?: { sig: string; ranks: number[] };
  private people: WalkerView[] = [];
  private townsfolk: WalkerView[] = [];
  /** Ambient conversations among followers and townsfolk (visual only). */
  private chatter = createChatter((Math.random() * 2 ** 32) >>> 0);
  private chatterView!: TownChatterView;
  private marchTrail?: FormationTrail;
  private marchFollowers: FormationFollower[] = [];
  private formationPattern: FormationCell[] = [];
  private goal?: Phaser.GameObjects.Ellipse;
  private drag?: { id: number; x: number; y: number; moved: boolean; middle?: boolean };
  private mouseClient: { x: number; y: number } | null = null;
  private touchPointers = new Map<number, { x: number; y: number }>();
  private pinch?: { startDist: number; startZoom: number; lastMidX: number; lastMidY: number };
  private initialized = false;
  private overview = false;
  private userZoom = 1;
  private sharedTextureKeys?: Set<string>;
  private renderScaleListener?: (scale: number) => void;
  private notifiedRenderScale = 1;
  private magnifiedFilters = false;
  private zoomListener?: (zoom: number, overview: boolean) => void;
  private followIdx: number | null = null;
  private followListener?: (index: number | null) => void;
  private home: Home = createHome();
  private homeView!: HomeView;
  private raid?: HomeRaidEncounter;
  private raidViews = new Map<string, ActorView>();
  private popupBounceSeq = 0;
  private comboTracker = new MultiHitComboTracker();
  private comboPopups = new Map<number, {
    container: Phaser.GameObjects.Container;
    totalObj: Phaser.GameObjects.Text;
    hitsObj: Phaser.GameObjects.Text;
    tween?: Phaser.Tweens.Tween;
  }>();
  private raidSkillFx: SkillFxView | null = null;
  private raidFireballs = new Map<number, {
    sprite: Phaser.GameObjects.Sprite;
    from: { x: number; y: number };
    frameMs: number;
    frameCount: number;
    barrel?: BarrelLead;
  }>();
  private raidConsumedEvents = 0;
  /** Fight sounds for home raids, heard only while Home is on screen. */
  private readonly raidSfx = new CombatSfx(() => this.mapId === 'home' && !this.sys.isSleeping());
  private raidAccumulator = 0;
  private raidOutcomeFired = false;
  private raidTickListener?: (enc: HomeRaidEncounter) => void;
  private raidOutcomeListener?: (enc: HomeRaidEncounter) => void;
  // ---- Lanternhold: authored layout and working farmers ----
  private townView!: TownView;
  /** Rented workers drawn at Steppe Town and Frostveil Town sites (time-based gathering). */
  private siteWorkView!: SiteWorkView;
  private miningSiteView!: MiningSiteView;
  private siteWorkers: RentedWorker[] = [];
  private miningSiteState: MiningSiteState | null = null;
  private miningSitePending: Record<string, Partial<Record<WorkMaterial, number>>> = {};
  private townWork: TownWork = createTownWork();
  private townAssignments: Record<string, string | null> = {};
  private townAccumulator = 0;
  private townGoodsSeen = 0;
  private townWorkReady = false;
  private townRests: Record<string, WorkerRest> = {};
  private townBonuses: Record<string, WorkerBonus> = {};
  private townGoodsSaving = false;
  private townSaveRetryAt = 0;
  private townGoodsListener?: (
    workerItems: Record<string, Partial<Record<GoodsId, number>>>,
    rests: Record<string, WorkerRest>,
  ) => Promise<void>;
  private townWorkListener?: () => void;
  private lotListener?: (lot: WorkLot | undefined) => void;
  private toolShopListener?: () => void;
  private blacksmithListener?: (forge?: boolean) => void;
  private alchemyListener?: () => void;
  private pendingBuildingAction: { cell: Cell; kind: TownAction } | null = null;
  private questNpcListener?: (npc: LanternQuestNpc) => void;
  private questNpcMarkers: Partial<Record<LanternQuestNpc, string>> = {};
  private legacyNpcListener?: (def: ClassLegacyDefinition) => void;
  private legacyNpcMarkers: Record<string, string> = {};
  private interactiveStructures: { kind: 'tool-shop' | 'blacksmith-forgery' | 'alchemy-house'; at: Cell; w: number; h: number; sprite: Phaser.GameObjects.Sprite }[] = [];
  private selectedLot?: WorkLot;
  // ---- Active party & Emberstead Fields deployment ----
  private activeParty: string[] = ['warden', 'wizard', 'priest'];
  private fieldsEnc?: FieldsEncounter;
  readonly partyInput = new PartyInput(this,
    (id, x, y) => {
      if (this.guildWar && id === 'crystal-seal') return this.guildWarCrystalSprite?.getBounds().contains(x, y);
      const views = this.guildWar ? this.guildWarViews : this.bossRaid || this.dummyTest ? this.arenaViews : this.fieldsViews;
      return views.get(id)?.containsWorldPoint(x, y);
    },
    () => this.syncFieldControlCamera());
  private fieldCameraLeader: string | null = null;
  getActiveManuals: () => ActiveManuals = () => ({});
  /** Fires when a player hero lands a real gameplay hit with elemental multiplier > 100%. */
  onElementalAdvantageHit?: () => void;
  private fieldsViews = new Map<string, ActorView>();
  private fieldsSkillFx: SkillFxView | null = null;
  private fieldsFireballs = new Map<number, {
    sprite: Phaser.GameObjects.Sprite;
    from: { x: number; y: number };
    frameMs: number;
    frameCount: number;
    barrel?: BarrelLead;
  }>();
  private fieldsConsumedEvents = 0;
  /** Fight sounds for the wild maps, heard only while that map is on screen. */
  private readonly fieldsSfx = new CombatSfx(() => !!this.fieldsEnc && this.mapId === this.fieldsEnc.mapId && !this.sys.isSleeping());
  private fieldsAccumulator = 0;
  private fieldsLootDrops: Array<{
    icon: Phaser.GameObjects.Image | null;
    beacon: Phaser.GameObjects.Sprite | null;
    t0: number;
    from: { x: number; y: number };
    targetId?: string;
  }> = [];
  private partyTickListener?: () => void;
  private fieldsDropListeners: Array<(drops: FieldDropEvent[]) => void> = [];
  private fieldsXpListeners: Array<(xpByTroop: Record<string, number>) => void> = [];
  private fieldsKillListeners: Array<(info: FieldKillBatch) => void> = [];

  private dummyArena?: ReturnType<typeof createDummyArena>;
  private dummyTargetView?: ActorView;
  private dummyTest?: DummyTest;
  private dummyAccumulator = 0;
  private dummyTickListener?: (test: DummyTest | undefined) => void;
  private battleArena?: ArenaBattle;
  private duelArena?: {
    map: BossArenaMap;
    mapSeed: number;
    round: number;
    side: DuelSide;
    encounter: Encounter;
    fighters: ReturnType<typeof createDuelRound>['fighters'];
    result: DuelFrame['result'];
  };

  private get arenaView() { return this.duelArena ?? this.battleArena; }
  private battleArenaAccumulator = 0;
  private battleArenaSpeed = 1;
  private battleArenaPaused = false;
  private battleArenaTick?: (battle: ArenaBattle) => void;
  private bossRaid?: BossRaidState;
  private bossRaidAccumulator = 0;
  private arenaConsumedEvents = 0;
  private arenaViews = new Map<string, ActorView>();
  private arenaFireballs = new Map<number, {
    sprite: Phaser.GameObjects.Sprite; from: { x: number; y: number }; frameMs: number; frameCount: number;
    barrel?: BarrelLead;
  }>();
  private arenaSkillFx: SkillFxView | null = null;
  private bossRaidAoeGfx?: Phaser.GameObjects.Graphics;
  private bossReliquary?: {
    sprite: Phaser.GameObjects.Sprite;
    fxGfx: Phaser.GameObjects.Graphics;
    lastPhase: string;
    slamSfxPlayed: boolean;
    burstSfxPlayed: boolean;
    particles: Array<{
      x: number; y: number; vx: number; vy: number;
      life: number; maxLife: number; size: number; color: number;
    }>;
  };
  private bossRaidRewardFired = false;
  private readonly arenaSfx = new CombatSfx(() => !!(this.bossRaid || this.dummyTest || this.arenaView) && !this.sys.isSleeping());
  private bossRaidTickListener?: (raid: BossRaidState | undefined) => void;
  private bossRaidRewardListener?: (raid: BossRaidState) => void;

  private guildWar?: GuildWarState;
  private guildWarAccumulator = 0;
  private guildWarConsumedEvents = 0;
  private guildWarStats?: GuildWarBattleStats;
  private guildWarViews = new Map<string, ActorView>();
  private guildWarFireballs = new Map<number, {
    sprite: Phaser.GameObjects.Sprite; from: { x: number; y: number }; frameMs: number; frameCount: number;
    barrel?: BarrelLead;
  }>();
  private guildWarSkillFx: SkillFxView | null = null;
  private guildWarCrystalSprite?: Phaser.GameObjects.Sprite;
  private guildWarCrystalAura?: Phaser.GameObjects.Ellipse;
  private guildWarOutcomeFired = false;
  private readonly guildWarSfx = new CombatSfx(() => !!this.guildWar && !this.sys.isSleeping());
  private guildWarTickListener?: (war: GuildWarState | undefined) => void;
  private guildWarEndListener?: (war: GuildWarState) => void;

  onFieldsDrops(fn: (drops: FieldDropEvent[]) => void): void {
    this.fieldsDropListeners.push(fn);
  }

  onFieldsXp(fn: (xpByTroop: Record<string, number>) => void): void {
    this.fieldsXpListeners.push(fn);
  }

  onFieldsKills(fn: (info: FieldKillBatch) => void): void {
    this.fieldsKillListeners.push(fn);
  }

  constructor(private readonly duelLoader?: { ready: () => void; progress: (value: number) => void }) {
    super('overworld');
  }

  preload(): void {
    this.sharedTextureKeys ??= new Set(this.textures.getTextureKeys());
    if (!this.duelLoader) {
      HomeView.preload(this.load);
      TownView.preload(this.load);
      preloadLanternNpcArt(this.load);
      SiteWorkView.preload(this);
      MiningSiteView.preload(this);
      preloadBuildingArt(this.load);
    }
    preloadLevelUpFx(this);
    if (this.duelLoader) this.load.on(Phaser.Loader.Events.PROGRESS, this.duelLoader.progress);
    this.load.spritesheet('town-tiles', townTiles, { frameWidth: 64, frameHeight: 32 });
    this.load.spritesheet('forest-tiles', forestTiles, { frameWidth: 64, frameHeight: 32 });
    this.load.spritesheet(sheetKey(TRAINING_DUMMY_ANIM.id, 'idle'), dummyIdle, {
      frameWidth: TRAINING_DUMMY_ANIM.frameSize.width, frameHeight: TRAINING_DUMMY_ANIM.frameSize.height,
    });
    this.load.spritesheet('tutorial-tiles', fieldsTiles, { frameWidth: 64, frameHeight: 32 });
    this.load.spritesheet('fields-tiles', fieldsTiles, { frameWidth: 64, frameHeight: 32 });
    this.load.image('fields-pond', fieldsPond);
    this.load.spritesheet('steppe-tiles', steppeTiles, { frameWidth: 64, frameHeight: 32 });
    this.load.image('steppe-oasis', steppeOasis);
    this.load.image('gloam-pool', gloamPool);
    this.load.spritesheet('steppetown-tiles', steppeTownTiles, { frameWidth: 64, frameHeight: 32 });
    this.load.spritesheet('mirewood-tiles', mirewoodTiles, { frameWidth: 64, frameHeight: 32 });
    this.load.spritesheet('frostveil-tiles', frostveilTiles, { frameWidth: 64, frameHeight: 32 });
    this.load.spritesheet('frostveiltown-tiles', frostveilTownTiles, { frameWidth: 64, frameHeight: 32 });
    this.load.spritesheet('miningsite-tiles', miningSiteTiles, { frameWidth: 64, frameHeight: 32 });
    this.load.image('frostveil-ice-lake', frostveilLake);
    for (const [path, url] of Object.entries(sceneryImages)) {
      this.load.image(sceneryKey(`${folderOf(path)}/${path.split('/').pop()!.replace('.png', '')}`), url);
    }
    for (const [id, d] of Object.entries(frostveilBuildings)) {
      const url = sceneryIdleStrips[`../../assets/maps/frostveil-town/buildings/${d.idle.file}`];
      if (url) this.load.spritesheet(sceneryKey(`frostveil-town/${id}`), url, { frameWidth: d.frameSize.width, frameHeight: d.frameSize.height });
    }
    for (const [path, url] of Object.entries(mirewoodPropUrls)) {
      this.load.image(`map-prop-${path.split('/').pop()!.replace('.png', '')}`, url);
    }
    for (const [path, url] of Object.entries(steppePropUrls)) {
      this.load.image(`map-prop-${path.split('/').pop()!.replace('.png', '')}`, url);
    }
    this.load.image('map-prop-oak', oakFull);
    for (const [path, url] of Object.entries(propUrls)) {
      const key = path.split('/').pop()!.replace('.png', '');
      this.load.image(`map-prop-${key}`, url);
    }
    for (const [id, walk] of Object.entries({ wizard: wizardWalk, priest: priestWalk, bard: bardWalk, rogue: rogueWalk, merchant: merchantWalk, archer: archerWalk })) {
      const size = id === 'rogue' ? 96 : id === 'merchant' ? 64 : 48;
      const frame = { frameWidth: size, frameHeight: size };
      this.load.spritesheet(sheetKey(id, 'idle'), TROOP_IDLE_SPRITES[id].url, frame);
      this.load.spritesheet(sheetKey(id, 'walk'), walk, frame);
    }
    if (!this.textures.exists('crit-burst')) this.load.image('crit-burst', BURST_URL);
    if (!this.textures.exists('mvp-burst')) this.load.image('mvp-burst', MVP_URL);
    if (!this.duelLoader) for (const [id, url] of Object.entries(ITEM_ICON_URLS)) {
      const k = `item-${id}`;
      if (!this.textures.exists(k)) this.load.image(k, url);
    }
    if (!this.textures.exists('item-grave-mark')) this.load.image('item-grave-mark', GRAVE_MARK_URL);
    if (!this.textures.exists(COPPER_SWORD.textureKey)) this.load.image(COPPER_SWORD.textureKey, SWORD_URL);
    if (!this.textures.exists(CRIMSON_SWORD.textureKey)) this.load.image(CRIMSON_SWORD.textureKey, CRIMSON_SWORD_URL);
    preloadSkillFx(this, undefined, Boolean(this.duelLoader));
    preloadSamurai(this);
    preloadAlchemist(this);
    preloadFencer(this);
    preloadLanternClasses(this);
    preloadAegisSage(this);
    if (!this.duelLoader) preloadLootBeacons(this);
    for (const icon of Object.values(ATTACK_ICONS)) {
      if (icon && !this.textures.exists(icon.key)) this.load.image(icon.key, icon.url);
    }
    for (const [id, url] of Object.entries(SKILL_ICONS)) {
      const k = skillIconKey(id);
      if (!this.textures.exists(k)) this.load.image(k, url);
    }
    for (const id of Object.keys(CASTER_KITS) as CasterId[]) {
      if (!this.textures.exists(WANDS[id].textureKey)) this.load.image(WANDS[id].textureKey, WAND_URLS[id]);
      const p = CASTER_KITS[id].projectile;
      const fk = fireballKey(id);
      if (!this.textures.exists(fk)) this.load.spritesheet(fk, FIREBALL_URLS[id], { frameWidth: p.frameWidth, frameHeight: p.frameHeight });
    }
    const duelWeapons = this.duelLoader && DUEL_CLASSES.flatMap(({ id }) => duelGear(id, 'weapon').map((item) => item.id));
    preloadActorSheets(this, undefined, duelWeapons);
    for (const [clip, url] of Object.entries(BARD_SKILL_CUFF_SHEETS) as [BardSkillClip, string][]) {
      const k = bardSkillCuffKey(clip);
      if (!this.textures.exists(k)) this.load.spritesheet(k, url, { frameWidth: 48, frameHeight: 48 });
    }
    for (const [action, url] of Object.entries(BARD_HAND_GEAR_SHEETS) as [Action | BardSkillClip, string][]) {
      const k = bardHandGearKey(action);
      if (!this.textures.exists(k)) this.load.spritesheet(k, url, { frameWidth: 48, frameHeight: 48 });
    }
    for (const [action, url] of Object.entries(MERCHANT_CUFF_SHEETS) as [Action | 'appraise-weakness', string][]) {
      const k = merchantCuffKey(action);
      if (!this.textures.exists(k)) this.load.spritesheet(k, url, { frameWidth: 64, frameHeight: 64 });
    }
    for (const [action, url] of Object.entries(MERCHANT_HAND_GEAR_SHEETS) as [Action | 'appraise-weakness', string][]) {
      const k = merchantHandGearKey(action);
      if (!this.textures.exists(k)) this.load.spritesheet(k, url, { frameWidth: 64, frameHeight: 64 });
    }
    if (!this.textures.exists(MERCHANT_APPRAISAL_TAG_KEY)) this.load.spritesheet(MERCHANT_APPRAISAL_TAG_KEY, MERCHANT_APPRAISAL_TAG_URL, { frameWidth: 64, frameHeight: 64 });
    if (!this.textures.exists(MERCHANT_AXE_GOLD_GLOW_KEY)) this.load.spritesheet(MERCHANT_AXE_GOLD_GLOW_KEY, MERCHANT_AXE_GOLD_GLOW_URL, { frameWidth: 64, frameHeight: 64 });
    for (const [clip, url] of Object.entries(ROGUE_SKILL_CUFF_SHEETS) as [RogueSkillClip, string][]) {
      const k = rogueSkillCuffKey(clip);
      if (!this.textures.exists(k)) this.load.spritesheet(k, url, { frameWidth: 96, frameHeight: 96 });
    }
    for (const [action, url] of Object.entries(ROGUE_HAND_GEAR_SHEETS) as [Action | RogueSkillClip, string][]) {
      const k = rogueHandGearKey(action);
      if (!this.textures.exists(k)) this.load.spritesheet(k, url, { frameWidth: 96, frameHeight: 96 });
    }
    for (const [action, url] of Object.entries(NINJA_CUFF_SHEETS) as [Action | NinjaSkillClip, string][]) {
      const k = ninjaCuffKey(action);
      if (!this.textures.exists(k)) this.load.spritesheet(k, url, { frameWidth: 48, frameHeight: 48 });
    }
    for (const [action, url] of Object.entries(NINJA_HAND_GEAR_SHEETS) as [Action | NinjaSkillClip, string][]) {
      const k = ninjaHandGearKey(action);
      if (!this.textures.exists(k)) this.load.spritesheet(k, url, { frameWidth: 48, frameHeight: 48 });
    }
    for (const [action, url] of Object.entries(BRAWLER_BODY_SHEETS) as [Action | BrawlerSkillClip, string][]) {
      const k = brawlerBodyKey(action);
      if (!this.textures.exists(k)) this.load.spritesheet(k, url, { frameWidth: 48, frameHeight: 48 });
    }
    for (const [action, url] of Object.entries(BRAWLER_BRACER_SHEETS) as [Action | BrawlerSkillClip, string][]) {
      const k = brawlerBracerKey(action);
      if (!this.textures.exists(k)) this.load.spritesheet(k, url, { frameWidth: 48, frameHeight: 48 });
    }
    for (const [action, url] of Object.entries(CRUSADER_BODY_SHEETS) as [Action | CrusaderSkillClip, string][]) {
      const k = crusaderBodyKey(action);
      if (!this.textures.exists(k)) this.load.spritesheet(k, url, { frameWidth: 64, frameHeight: 56 });
    }
    for (const [action, url] of Object.entries(CRUSADER_MACE_SHEETS) as [Action | CrusaderSkillClip, string][]) {
      const k = crusaderMaceKey(action);
      if (!this.textures.exists(k)) this.load.spritesheet(k, url, { frameWidth: 64, frameHeight: 56 });
    }
    for (const [action, url] of Object.entries(CRUSADER_SHIELD_SHEETS) as [Action | CrusaderSkillClip, string][]) {
      const k = crusaderShieldKey(action);
      if (!this.textures.exists(k)) this.load.spritesheet(k, url, { frameWidth: 64, frameHeight: 56 });
    }
    for (const [action, url] of Object.entries(GUNNER_BODY_SHEETS) as [Action | GunnerSkillClip, string][]) {
      const k = gunnerBodyKey(action);
      if (!this.textures.exists(k)) this.load.spritesheet(k, url, { frameWidth: 64, frameHeight: 56 });
    }
    for (const [action, url] of Object.entries(GUNNER_CARBINE_SHEETS) as [Action | GunnerSkillClip, string][]) {
      const k = gunnerCarbineKey(action);
      if (!this.textures.exists(k)) this.load.spritesheet(k, url, { frameWidth: 64, frameHeight: 56 });
    }
    for (const [action, url] of Object.entries(REAPER_CUFF_SHEETS) as [Action | ReaperSkillClip | 'cast', string][]) {
      const k = reaperCuffBaseKey(action);
      if (!this.textures.exists(k)) this.load.spritesheet(k, url, { frameWidth: 88, frameHeight: 88 });
    }
    preloadClassSkins(this, 'reaper', 88, 88);
    for (const [action, url] of Object.entries(REAPER_SCYTHE_SHEETS) as [Action | ReaperSkillClip | 'cast', string][]) {
      const k = reaperScytheKey(action);
      if (!this.textures.exists(k)) this.load.spritesheet(k, url, { frameWidth: 88, frameHeight: 88 });
    }
    for (const [action, url] of Object.entries(DRAGOON_BODY_SHEETS) as [Action | DragoonSkillClip, string][]) {
      const k = dragoonBodyKey(action);
      if (!this.textures.exists(k)) this.load.spritesheet(k, url, { frameWidth: 112, frameHeight: 96 });
    }
    for (const [action, url] of Object.entries(DRAGOON_HALBERD_SHEETS) as [Action | DragoonSkillClip, string][]) {
      const k = dragoonHalberdKey(action);
      if (!this.textures.exists(k)) this.load.spritesheet(k, url, { frameWidth: 112, frameHeight: 96 });
    }
    for (const c of ['cyan', 'purple'] as const) {
      const k = crystalSheetKey(c);
      if (!this.textures.exists(k)) this.load.spritesheet(k, CRYSTAL_SHEETS[c], { frameWidth: 48, frameHeight: 48 });
    }
  }

  create(): void {
    for (const key of this.textures.getTextureKeys()) {
      if (!this.sharedTextureKeys?.has(key)) filterOverworldTexture(this.textures, key);
    }
    const onWindowPointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') this.mouseClient = { x: event.clientX, y: event.clientY };
    };
    const clearMouseClient = () => { this.mouseClient = null; };
    const onWindowKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'F1' || !this.initialized || this.sys.isSleeping()) return;
      if (document.querySelector('dialog[open]')) return;
      event.preventDefault();
      this.recenterOnLeader();
    };
    const onCanvasMiddleDown = (event: MouseEvent) => {
      if (event.button === 1) event.preventDefault();
    };
    const onCanvasAuxClick = (event: MouseEvent) => {
      if (event.button === 1) event.preventDefault();
    };
    this.game.canvas.addEventListener('mousedown', onCanvasMiddleDown);
    this.game.canvas.addEventListener('auxclick', onCanvasAuxClick);
    window.addEventListener('pointermove', onWindowPointerMove);
    document.addEventListener('mouseleave', clearMouseClient);
    window.addEventListener('blur', clearMouseClient);
    window.addEventListener('keydown', onWindowKeyDown, true);
    this.events.on(Phaser.Scenes.Events.WAKE, this.applyCameraZoom, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.canvas.removeEventListener('mousedown', onCanvasMiddleDown);
      this.game.canvas.removeEventListener('auxclick', onCanvasAuxClick);
      window.removeEventListener('pointermove', onWindowPointerMove);
      document.removeEventListener('mouseleave', clearMouseClient);
      window.removeEventListener('blur', clearMouseClient);
      window.removeEventListener('keydown', onWindowKeyDown, true);
      this.events.off(Phaser.Scenes.Events.WAKE, this.applyCameraZoom, this);
      this.events.off(Phaser.Scenes.Events.PRE_RENDER, this.prepareScenery, this);
      this.cutaway.destroy();
      this.scenery.clear();
      this.atmosphere?.destroy();
      for (const c of this.comboPopups.values()) {
        c.tween?.stop();
        c.container.destroy();
      }
      this.comboPopups.clear();
      this.comboTracker.clear();
    });
    if (!this.duelLoader) registerBuildingAnimations(this);
    this.homeView = new HomeView(this);
    this.townView = new TownView(this);
    this.siteWorkView = new SiteWorkView(this);
    this.miningSiteView = new MiningSiteView(this);
    this.chatterView = new TownChatterView(this);
    this.atmosphere = new MapAtmosphereView(this);
    this.initialized = true;
    this.cameras.main.setRoundPixels(true);
    this.culler = new ViewCuller(this.cameras.main);
    this.cutaway = new SceneryCutaway(this, this.cameras.main);
    this.scenery = new OverworldScenery(this, this.cameras.main);
    this.events.on(Phaser.Scenes.Events.PRE_RENDER, this.prepareScenery, this);
    // Enable a second touch pointer so two-finger pinch-to-zoom works on mobile
    // (including forced portrait-landscape mode via main.ts transformPointer).
    if (this.input.manager.pointers.length < 3) {
      this.input.addPointer(1);
    }

    const toStage = (p: Phaser.Input.Pointer) => {
      const rs = Math.max(1, this.renderScale);
      return { x: p.x / rs, y: p.y / rs };
    };
    const pinchMetrics = () => {
      if (this.touchPointers.size < 2) return undefined;
      const [a, b] = [...this.touchPointers.values()];
      return {
        dist: Math.hypot(b.x - a.x, b.y - a.y),
        midX: (a.x + b.x) / 2,
        midY: (a.y + b.y) / 2,
      };
    };

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.wasTouch) {
        this.touchPointers.set(p.id, toStage(p));
        if (this.touchPointers.size >= 2) {
          this.drag = undefined;
          const m = pinchMetrics();
          if (m && m.dist > 4) {
            this.pinch = { startDist: m.dist, startZoom: this.zoom, lastMidX: m.midX, lastMidY: m.midY };
          }
          setCanvasCursor(this.game.canvas, 'default');
          return;
        }
      }
      const middle = !p.wasTouch && p.middleButtonDown();
      if (!p.primaryDown && !middle && !p.wasTouch) return;
      this.drag = { id: p.id, x: p.x, y: p.y, moved: false, middle };
      setCanvasCursor(this.game.canvas, middle ? 'pan' : 'pressed');
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (p.wasTouch && this.touchPointers.has(p.id)) {
        this.touchPointers.set(p.id, toStage(p));
        if (this.pinch && this.touchPointers.size >= 2) {
          if (!this.initialized) return;
          const m = pinchMetrics();
          if (!m || m.dist <= 4) return;
          const panStageDx = m.midX - this.pinch.lastMidX;
          const panStageDy = m.midY - this.pinch.lastMidY;
          this.pinch.lastMidX = m.midX;
          this.pinch.lastMidY = m.midY;
          const targetZoom = this.pinch.startZoom * (m.dist / this.pinch.startDist);
          if (this.followIdx !== null) {
            this.setZoom(targetZoom);
          } else {
            const rs = Math.max(1, this.renderScale);
            this.setZoom(targetZoom, m.midX * rs, m.midY * rs);
            const nextRs = Math.max(1, this.renderScale);
            this.pan(-panStageDx * nextRs, -panStageDy * nextRs);
          }
          return;
        }
      }
      if (this.pinch) return;
      if (this.drag?.id === p.id && (p.isDown || (this.drag.middle && p.middleButtonDown()))) {
        if (!this.drag.middle && !p.wasTouch && this.isDesktopWildMode()) return;
        const dx = p.x - this.drag.x;
        const dy = p.y - this.drag.y;
        if (!this.drag.moved && !this.drag.middle && Math.hypot(dx, dy) < 6) return;
        this.drag = { id: p.id, x: p.x, y: p.y, moved: true, middle: this.drag.middle };
        setCanvasCursor(this.game.canvas, 'pan');
        if (this.followIdx !== null) this.setFollowTarget(null);
        this.pan(-dx, -dy);
        return;
      }
      if (!p.isDown) {
        setCanvasCursor(this.game.canvas, this.resolveCursorAt(p.x, p.y));
      }
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (p.wasTouch) {
        this.touchPointers.delete(p.id);
        if (this.pinch && this.touchPointers.size < 2) {
          this.pinch = undefined;
          this.drag = undefined;
          setCanvasCursor(this.game.canvas, 'default');
          return;
        }
      }
      if (this.drag?.id === p.id && !this.drag.moved && !this.drag.middle) this.pick(p.x, p.y);
      this.drag = undefined;
      setCanvasCursor(this.game.canvas, this.resolveCursorAt(p.x, p.y));
    });
    this.input.on('pointerupoutside', (p: Phaser.Input.Pointer) => {
      if (p?.wasTouch) this.touchPointers.delete(p.id);
      if (this.touchPointers.size < 2) this.pinch = undefined;
      this.drag = undefined;
      setCanvasCursor(this.game.canvas, 'default');
    });
    this.input.on('gameout', () => {
      setCanvasCursor(this.game.canvas, 'default');
    });
    this.input.on('wheel', (p: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number) => {
      if (!this.initialized || dy === 0) return;
      if (this.followIdx !== null) this.zoomBy(dy < 0 ? 1 : -1);
      else this.zoomBy(dy < 0 ? 1 : -1, p.x, p.y);
    });
    this.events.on(Phaser.Scenes.Events.SLEEP, () => {
      this.partyInput.clearFieldControls();
      this.touchPointers.clear();
      this.pinch = undefined;
      this.drag = undefined;
      this.mouseClient = null;
      setCanvasCursor(this.game.canvas, 'default');
    });
    if (this.duelLoader) this.duelLoader.ready();
    else this.buildMap();
  }

  /** Farmer assignments from the save. Applied live to the working farmers. */
  setTownAssignments(
    assignments: Record<string, string | null>,
    rests: Record<string, WorkerRest>,
    bonuses: Record<string, WorkerBonus> = {},
  ): void {
    this.townAssignments = { ...assignments };
    this.townRests = rests;
    this.townBonuses = { ...bonuses };
    syncTownRoster(this.townWork, assignments, rests);
  }

  /** Every rented worker from the save; those on Steppe Town / Frostveil Town sites are drawn working there. */
  setSiteWorkers(workers: readonly RentedWorker[]): void {
    this.siteWorkers = [...workers];
  }

  /** Sync active Raid Mining Site state and staged crystals for live Storage Cart & crystal rendering. */
  setMiningSiteData(
    site: MiningSiteState | null | undefined,
    pendingGoods: Record<string, Partial<Record<WorkMaterial, number>>>,
  ): void {
    this.miningSiteState = site ?? null;
    this.miningSitePending = pendingGoods;
  }

  /** Callback invoked when the player clicks the central Storage Cart in the Mining Site. */
  setMiningSiteCartClickHandler(cb: (() => void) | null): void {
    this.miningSiteView?.setCartClickHandler(cb);
  }

  /** Harvested goods, reported once each per worker as they bring them in. */
  onTownGoods(
    fn: (
      workerItems: Record<string, Partial<Record<GoodsId, number>>>,
      rests: Record<string, WorkerRest>,
    ) => Promise<void>,
  ): void {
    this.townGoodsListener = fn;
  }

  onTownWork(fn: () => void): void {
    this.townWorkListener = fn;
  }

  onLotSelected(fn: (lot: WorkLot | undefined) => void): void {
    this.lotListener = fn;
  }

  onToolShop(fn: () => void): void {
    this.toolShopListener = fn;
  }

  onBlacksmith(fn: (forge?: boolean) => void): void {
    this.blacksmithListener = fn;
  }

  openTownBlacksmith(forge?: boolean): void {
    this.blacksmithListener?.(forge);
  }

  onAlchemy(fn: () => void): void {
    this.alchemyListener = fn;
  }

  onLanternQuestNpc(fn: (npc: LanternQuestNpc) => void): void {
    this.questNpcListener = fn;
  }

  onClassLegacyNpc(fn: (def: ClassLegacyDefinition) => void): void {
    this.legacyNpcListener = fn;
  }

  refreshClassLegacyMarkers(p: Progression): void {
    this.legacyNpcMarkers = Object.fromEntries(CLASS_LEGACIES.map((def) => [def.id, legacyNpcMarker(p, def)]));
    for (const { legacyNpc } of this.townsfolk) {
      if (legacyNpc) legacyNpc.label.setText(this.classLegacyNpcLabel(legacyNpc.def));
    }
  }

  findClassLegacyNpc(def: ClassLegacyDefinition): void {
    if (!this.townsfolk.some(({ legacyNpc }) => legacyNpc?.def === def)) return;
    const at = def.npc.at;
    const pos = cellCenter(at.gx, at.gy);
    const p = project(this.projection, this.mapId === 'town' ? townWalkerGround(pos) : pos);
    this.setFollowTarget(null);
    this.centerCamera(p.x, p.y - 32);
  }

  setLanternQuestMarkers(markers: Partial<Record<LanternQuestNpc, string>>): void {
    this.questNpcMarkers = markers;
    for (const { questNpc } of this.townsfolk) {
      if (questNpc) questNpc.label.setText(this.questNpcLabel(questNpc.id));
    }
  }

  visitLanternQuestNpc(id: LanternQuestNpc): void {
    const leader = this.people[0];
    if (!this.initialized || this.mapId !== 'town' || this.sys.isSleeping() || !leader) return;
    const { at, approach } = QUEST_NPC_PLACEMENT[id];
    const p = project(this.projection, townWalkerGround(cellCenter(at.gx, at.gy)));
    this.setFollowTarget(null);
    this.centerCamera(p.x, p.y);
    const here = cellOf(leader.walker.pos);
    if (here.gx === approach.gx && here.gy === approach.gy) {
      leader.walker.route = [];
      this.pendingBuildingAction = null;
      this.triggerBuildingListener(id);
    } else if (routeWalkerManual(leader.walker, this.map, approach, true)) {
      this.pendingBuildingAction = { cell: approach, kind: id };
      this.goal?.setVisible(false);
    }
  }

  selectLot(lot: WorkLot | undefined): void {
    this.selectedLot = lot;
    if (this.initialized && this.mapId === 'town') this.townView.highlightLot(lot, this.projection);
  }

  focusWorkLot(lot: WorkLot): void {
    this.selectLot(lot);
    if (!this.initialized || this.mapId !== 'town') return;
    this.setFollowTarget(null);
    const point = project(this.projection, { gx: (lot.min.gx + lot.max.gx + 1) / 2, gy: (lot.min.gy + lot.max.gy + 1) / 2 });
    this.centerCamera(point.x, point.y);
  }

  get workState(): TownWork {
    return this.townWork;
  }



  setMap(id: MapId | 'home', seed: number, owned: readonly string[]): void {
    const wasBattleArena = !!this.arenaView;
    this.clearBattleArena();
    const wasDummyArena = !!this.dummyArena;
    if (wasDummyArena) this.clearDummyArena();
    const wasBossRaid = !!this.bossRaid;
    if (wasBossRaid) this.clearBossRaid();
    const wasGuildWar = !!this.guildWar;
    if (wasGuildWar) this.clearGuildWar();
    const enteringHome = id === 'home' && (this.mapId !== 'home' || !this.initialized);
    const rebuild = wasBattleArena || wasDummyArena || wasBossRaid || wasGuildWar || this.mapId !== id || this.seed !== seed;
    const reveal = owned.length !== this.owned.length || owned.some((d) => !this.owned.includes(d));
    this.mapId = id;
    this.seed = seed;
    this.owned = owned;
    if (enteringHome) {
      this.overview = false;
      this.userZoom = HOME_DEFAULT_ZOOM;
    }
    if (!this.initialized) return;
    if (rebuild) this.buildMap();
    else if (reveal && id === 'town') this.drawLandscape();
    if (enteringHome) {
      this.applyCameraZoom();
      this.zoomListener?.(this.zoom, this.overview);
    }
  }

  setHome(home: Home): void {
    this.home = home;
  }

  focusHomeCell(cell: Cell): void {
    if (!this.initialized || this.mapId !== 'home') return;
    const { x, y } = project(this.projection, cellCenter(cell.gx, cell.gy));
    const camera = this.cameras.main;
    const cx = camera.scrollX + camera.width / 2;
    const cy = camera.scrollY + camera.height / 2;
    if (Math.abs(x - cx) * camera.zoom > camera.width / 2 - 48 ||
        Math.abs(y - cy) * camera.zoom > camera.height / 2 - 48) this.centerCamera(x, y);
  }



  setActiveParty(party: readonly string[], pattern?: readonly FormationCell[]): void {
    const next = party.length > 0 ? [...party] : ['warden'];
    const changed = next.length !== this.activeParty.length || next.some((id, i) => id !== this.activeParty[i]);
    this.activeParty = next;
    this.formationPattern = fitFormationPattern(pattern, next.length - 1);
    if (!changed || !this.initialized || this.dummyArena || this.arenaView) return;
    if (!isWildMap(this.mapId)) {
      const start = this.mapId === 'home' ? HOME_RALLY : this.partyStart();
      this.spawnOverworldParty(start, this.people[0]?.walker, this.marchTrail);
      this.sortSceneDepths();
    }
  }

  get activeFields(): FieldsEncounter | undefined {
    return this.fieldsEnc;
  }

  /** Apply saved skill levels and Active Skill Hotkeys to the live wilds party and a running dummy test. */
  syncSkillLoadout(p: Progression): void {
    const hotkeys = equippedActiveSkillsMap(p);
    if (this.fieldsEnc) syncSkillLoadout(this.fieldsEnc.encounter, p.skillLevels, hotkeys);
    if (this.dummyTest?.running) syncSkillLoadout(this.dummyTest.encounter, p.skillLevels, hotkeys);
  }

  /** Update equipped weapon visuals on any active overworld/raid hero actors. */
  private walkerEquipment: Progression['equipped'] = {};

  setWalkerEquipment(equipped: Progression['equipped']): void {
    this.walkerEquipment = equipped;
  }

  syncEquippedWeapons(p: Progression): void {
    const resolved: Progression['equipped'] = {};
    for (const [tid, slots] of Object.entries(p.equipped)) {
      if (!slots) continue;
      const next: Partial<Record<import('../sim/equipment').EquipSlot, string>> = {};
      for (const [slot, ref] of Object.entries(slots)) {
        if (!ref) continue;
        next[slot as import('../sim/equipment').EquipSlot] = p.equipInstances?.[ref]?.itemId ?? ref;
      }
      resolved[tid] = next;
    }
    this.setWalkerEquipment(resolved);
    for (const enc of [this.fieldsEnc?.encounter, this.raid?.encounter]) {
      if (!enc) continue;
      for (const actor of enc.actors) {
        if (actor.team !== 'hero') continue;
        const baseId = actor.id.replace(/-\d+$/, '');
        const ref = p.equipped[actor.id]?.weapon ?? p.equipped[baseId]?.weapon ?? null;
        actor.equippedWeaponId = ref ? (p.equipInstances?.[ref]?.itemId ?? ref) : null;
      }
    }
    this.syncFieldsViews();
    this.syncRaidViews();
  }

  onDummyTestTick(fn: (test: DummyTest | undefined) => void): void {
    this.dummyTickListener = fn;
  }

  enterDummyArena(seed: number): void {
    this.clearBattleArena();
    this.clearDummyArena();
    this.clearBossRaid();
    this.clearGuildWar();
    this.clearFieldsParty();
    this.dummyArena = createDummyArena(seed);
    this.mapId = this.dummyArena.biome;
    this.setFollowTarget(null);
    this.buildMap();
    this.prepareDummyTest();
  }

  prepareDummyTest(): void {
    if (!this.dummyArena) return;
    if (this.dummyTest?.running) this.endArenaControls();
    this.clearArenaCombatViews();
    this.dummyTargetView?.destroy();
    this.dummyTest = undefined;
    this.dummyAccumulator = 0;
    const target = createDummyTarget(this.dummyArena);
    this.dummyTargetView = new ActorView(this, target, null, null, target.anim.id, 1, false);
    this.dummyTargetView.setShadowStyle(this.activeShadowStyle.color, this.activeShadowStyle.alpha);
    this.dummyTargetView.sync(target, this.projection, false, 0, false);
    this.dummyTargetView.container.setDepth(project(this.projection, target.pos).y + 1);
    this.dummyTickListener?.(undefined);
  }

  startDummyTest(p: Progression, lineup: readonly string[], durationMs: DummyDuration): boolean {
    if (!this.dummyArena || this.dummyTest?.running) return false;
    const test = createDummyTest(p, this.dummyArena, lineup, durationMs);
    if (!test) return false;
    this.clearArenaCombatViews();
    this.dummyTargetView?.destroy();
    this.dummyTargetView = undefined;
    this.dummyTest = test;
    this.partyInput.bind(test, p.fieldControls);
    this.syncFieldControlCamera();
    this.dummyAccumulator = 0;
    this.syncArenaViews();
    this.setupArenaSkillFx();
    this.dummyTickListener?.(test);
    return true;
  }

  stopDummyTest(): void {
    if (!this.dummyTest?.running) return;
    this.dummyTest.running = false;
    this.endArenaControls();
    this.dummyTickListener?.(this.dummyTest);
  }

  private endArenaControls(): void {
    this.partyInput.unbind();
    this.fieldCameraLeader = null;
    this.setFollowTarget(null);
    this.partyTickListener?.();
  }

  private clearDummyArena(): void {
    if (!this.dummyArena) return;
    if (this.dummyTest?.running) this.endArenaControls();
    this.clearArenaCombatViews();
    this.dummyTargetView?.destroy();
    this.dummyTargetView = undefined;
    this.dummyArena = undefined;
    this.dummyTest = undefined;
    this.dummyAccumulator = 0;
    this.dummyTickListener?.(undefined);
  }

  enterBattleArena(battle: ArenaBattle, paused = false): void {
    const sameMap = this.battleArena?.mapSeed === battle.mapSeed;
    this.clearBattleArena();
    this.clearDummyArena();
    this.clearBossRaid();
    this.clearGuildWar();
    this.clearFieldsParty();
    this.stopChatter();
    this.battleArena = battle;
    this.mapId = battle.map.id;
    this.setFollowTarget(null);
    this.battleArenaPaused = paused;
    this.battleArenaAccumulator = 0;
    if (!sameMap) this.buildMap();
    this.setupArenaSkillFx();
    this.syncArenaViews();
    this.battleArenaTick?.(battle);
  }

  enterDuelArena(theme: RaidBiome, seed: number, entrants: [DuelEntrant, DuelEntrant], side: DuelSide): void {
    this.clearBattleArena();
    this.clearDummyArena();
    this.clearBossRaid();
    this.clearGuildWar();
    this.clearFieldsParty();
    this.stopChatter();
    const map = generateBossArena(theme, seed);
    const { encounter, fighters } = createDuelRound(map, seed, entrants);
    this.duelArena = { encounter, fighters, map, mapSeed: seed, round: 0, side, result: null };
    this.mapId = theme;
    this.overview = false;
    this.userZoom = 1;
    this.setFollowTarget(null);
    this.buildMap();
    this.setupArenaSkillFx();
    this.syncArenaViews();
  }

  syncDuelArena(frame: DuelFrame): void {
    const arena = this.duelArena;
    if (!arena) return;
    if (arena.round !== frame.round) {
      arena.round = frame.round;
      this.clearArenaCombatViews();
      this.setupArenaSkillFx();
    }
    const { encounter, fighters } = arena;
    encounter.timeMs = frame.timeMs;
    encounter.projectiles = frame.projectiles;
    encounter.actors = frame.actors.flatMap((state) => {
      const fighter = fighters.find(({ actor }) => actor.id === state.id);
      const anim = fighter?.actor.anim ?? state.anim;
      if (!anim) return [];
      const actor = { ...state, anim };
      if (fighter) fighter.actor = actor;
      return [actor];
    });
    encounter.events = frame.events;
    arena.result = frame.result;
    this.arenaConsumedEvents = 0;
    this.arenaSfx.reset();
    this.drainArenaEvents();
    this.syncArenaViews();
    const focus = project(this.projection, fighters[arena.side].actor.pos);
    this.centerCamera(focus.x, focus.y - 16);
  }

  duelFps(): number | null {
    const fps = this.game.loop.actualFps;
    return Number.isFinite(fps) && fps > 0 ? Math.round(fps) : null;
  }

  duelPoint(clientX: number, clientY: number) {
    const rect = this.game.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const point = this.cameras.main.getWorldPoint(
      (clientX - rect.left) * this.scale.width / rect.width,
      (clientY - rect.top) * this.scale.height / rect.height,
    );
    return screenDeltaToGrid(this.projection, point.x - this.projection.originX, point.y - this.projection.originY);
  }

  duelAimOffset(dx: number, dy: number) {
    const arena = this.duelArena;
    if (!arena) return;
    const player = arena.fighters[arena.side].actor.pos;
    const offset = screenDeltaToGrid(this.projection, dx * 2.5, dy * 2.5);
    return { gx: player.gx + offset.gx, gy: player.gy + offset.gy };
  }

  private clearBattleArena(): void {
    if (!this.arenaView) return;
    this.clearArenaCombatViews();
    this.duelArena = undefined;
    this.battleArena = undefined;
    this.battleArenaAccumulator = 0;
  }

  onBattleArenaTick(listener: (battle: ArenaBattle) => void): void {
    this.battleArenaTick = listener;
  }

  getBattleArenaMapSeed(): number | undefined {
    return this.battleArena?.mapSeed;
  }

  setBattleArenaPaused(paused: boolean): void {
    this.battleArenaPaused = paused;
  }

  setBattleArenaSpeed(speed: number): void {
    this.battleArenaSpeed = speed;
  }

  stepBattleArena(): void {
    if (!this.battleArena || this.battleArena.result) return;
    this.battleArenaPaused = true;
    stepArenaBattle(this.battleArena);
    this.syncBattleArena();
  }

  private syncBattleArena(): void {
    const battle = this.battleArena;
    if (!battle) return;
    this.drainArenaEvents();
    this.syncArenaViews();
    if (battle.result) {
      for (const { sprite } of this.arenaFireballs.values()) sprite.destroy();
      this.arenaFireballs.clear();
    }
    this.battleArenaTick?.(battle);
  }

  private setupArenaSkillFx(): void {
    this.arenaSkillFx = new SkillFxView(
      this,
      (id) => this.arenaViews.get(id)?.spellOrigin ?? null,
      (x, y, text, color) => this.spawnFloatingText(x, y, text, color),
      0.5,
      { stormCircleDepth: -89, wizardImpactScale: 1 },
    );
  }

  onBossRaidTick(fn: (raid: BossRaidState | undefined) => void): void {
    this.bossRaidTickListener = fn;
  }

  onBossRaidReward(fn: (raid: BossRaidState) => void): void {
    this.bossRaidRewardListener = fn;
  }

  getBossRaid(): BossRaidState | undefined {
    return this.bossRaid;
  }

  enterBossRaid(bossId: RaidBossId, p: Progression, opts?: { seed?: number; runId?: string; storyFinale?: boolean }): BossRaidState {
    this.clearBattleArena();
    this.clearDummyArena();
    this.clearBossRaid();
    this.clearFieldsParty();
    this.stopChatter();
    const raid = createBossRaid(bossId, p, opts);
    this.bossRaid = raid;
    this.mapId = raid.arena.biome;
    this.bossRaidAccumulator = 0;
    this.arenaConsumedEvents = 0;
    this.bossRaidRewardFired = false;
    this.arenaSfx.reset();
    if (this.initialized) {
      this.buildMap();
      this.setupArenaSkillFx();
      this.syncArenaViews();
    }
    this.bossRaidTickListener?.(this.bossRaid);
    return raid;
  }

  beginBossRaidFight(preferences: FieldControlPreferences): boolean {
    if (!this.bossRaid) return false;
    const ok = startBossRaidFight(this.bossRaid);
    if (ok) {
      this.partyInput.bind(this.bossRaid, preferences);
      this.syncFieldControlCamera();
      this.bossRaidTickListener?.(this.bossRaid);
    }
    return ok;
  }

  swapBossRaidSlots(indexA: number, indexB: number): boolean {
    if (!this.bossRaid) return false;
    const ok = swapRaidPartySlots(this.bossRaid, indexA, indexB);
    if (ok) {
      for (const v of this.arenaViews.values()) v.destroy();
      this.arenaViews.clear();
      this.syncArenaViews();
      this.bossRaidTickListener?.(this.bossRaid);
    }
    return ok;
  }

  toggleBossRaidTroop(troopId: string): boolean {
    if (!this.bossRaid) return false;
    const ok = toggleRaidPartyMember(this.bossRaid, troopId);
    if (ok) {
      for (const v of this.arenaViews.values()) v.destroy();
      this.arenaViews.clear();
      this.syncArenaViews();
      this.bossRaidTickListener?.(this.bossRaid);
    }
    return ok;
  }

  private clearArenaCombatViews(): void {
    for (const v of this.arenaViews.values()) v.destroy();
    this.arenaViews.clear();
    for (const f of this.arenaFireballs.values()) f.sprite.destroy();
    this.arenaFireballs.clear();
    this.arenaSkillFx?.destroy();
    this.arenaSkillFx = null;
    this.arenaConsumedEvents = 0;
    this.arenaSfx.reset();
  }

  clearBossRaid(): void {
    if (this.bossRaid) {
      this.partyInput.unbind();
      this.fieldCameraLeader = null;
      this.clearArenaCombatViews();
    }
    if (this.bossReliquary) {
      this.bossReliquary.sprite.destroy();
      this.bossReliquary.fxGfx.destroy();
      this.bossReliquary = undefined;
    }
    this.bossRaidAoeGfx?.destroy();
    this.bossRaidAoeGfx = undefined;
    this.bossRaid = undefined;
    this.bossRaidAccumulator = 0;
    this.bossRaidRewardFired = false;
    this.bossRaidTickListener?.(undefined);
  }

  onGuildWarTick(fn: (war: GuildWarState | undefined) => void): void {
    this.guildWarTickListener = fn;
  }

  onGuildWarEnd(fn: (war: GuildWarState) => void): void {
    this.guildWarEndListener = fn;
  }

  getGuildWar(): GuildWarState | undefined {
    return this.guildWar;
  }

  /** Per-troop damage and K/D/A for the current war; reset by each `enterGuildWar`. */
  getGuildWarStats(): GuildWarBattleStats | undefined {
    return this.guildWarStats;
  }

  enterGuildWar(tier: number, p: Progression, opts?: { seed?: number; warId?: string }): GuildWarState {
    this.clearBattleArena();
    this.clearDummyArena();
    this.clearGuildWar();
    this.clearBossRaid();
    this.clearFieldsParty();
    this.stopChatter();
    const war = createGuildWar(tier, p, opts);
    this.guildWar = war;
    this.guildWarStats = createBattleStatsForEncounter(war.encounter);
    this.mapId = 'fields';
    this.guildWarAccumulator = 0;
    this.guildWarConsumedEvents = 0;
    this.guildWarOutcomeFired = false;
    this.guildWarSfx.reset();
    if (this.initialized) {
      this.buildMap();
      this.guildWarSkillFx = new SkillFxView(
        this,
        (id) => this.guildWarViews.get(id)?.spellOrigin ?? null,
        (x, y, text, color) => this.spawnFloatingText(x, y, text, color),
        0.5,
        { stormCircleDepth: -89, wizardImpactScale: 1 },
      );
      this.syncGuildWarViews();
      this.updateGuildWarCrystal();
    }
    this.guildWarTickListener?.(this.guildWar);
    return war;
  }

  beginGuildWarFight(): boolean {
    if (!this.guildWar) return false;
    const ok = startGuildWarFight(this.guildWar);
    if (ok) {
      this.partyInput.bind(this.guildWar, this.guildWar.progressionSnapshot.fieldControls);
      this.syncFieldControlCamera();
      this.guildWarTickListener?.(this.guildWar);
    }
    return ok;
  }

  clearGuildWar(): void {
    if (this.guildWar && this.partyInput.session === this.guildWar) this.endArenaControls();
    for (const v of this.guildWarViews.values()) v.destroy();
    this.guildWarViews.clear();
    for (const f of this.guildWarFireballs.values()) f.sprite.destroy();
    this.guildWarFireballs.clear();
    this.guildWarSkillFx?.destroy();
    this.guildWarSkillFx = null;
    this.guildWarCrystalSprite?.destroy();
    this.guildWarCrystalSprite = undefined;
    this.guildWarCrystalAura?.destroy();
    this.guildWarCrystalAura = undefined;
    this.guildWar = undefined;
    this.guildWarStats = undefined;
    this.guildWarAccumulator = 0;
    this.guildWarConsumedEvents = 0;
    this.guildWarOutcomeFired = false;
    this.guildWarSfx.reset();
    this.guildWarTickListener?.(undefined);
  }

  onPartyTick(fn: () => void): void {
    this.partyTickListener = fn;
  }

  deployFieldsParty(p: Progression, stage: FieldStage | null = 1): void {
    if (!isWildMap(this.mapId)) return;
    this.clearFieldsParty();
    const enc = createFieldsEncounter(p, this.map as FieldsMap, this.seed || 1,
      crypto.getRandomValues(new Uint32Array(1))[0], stage);
    this.partyInput.bind(enc, p.fieldControls);
    this.fieldsEnc = enc;
    this.fieldsAccumulator = 0;
    this.fieldsConsumedEvents = 0;
    this.fieldsSfx.reset();
    this.fieldsSkillFx = new SkillFxView(
      this,
      (id) => this.fieldsViews.get(id)?.spellOrigin ?? null,
      (x, y, text, color) => this.spawnFloatingText(x, y, text, color),
      0.5,
      { stormCircleDepth: -89, wizardImpactScale: 1 },
    );
    this.syncFieldsViews();
    this.syncFieldControlCamera();
    this.partyTickListener?.();
  }

  clearFieldsParty(): void {
    if (this.fieldsEnc) this.partyInput.unbind();
    this.fieldCameraLeader = null;
    for (const v of this.fieldsViews.values()) v.destroy();
    this.fieldsViews.clear();
    for (const f of this.fieldsFireballs.values()) f.sprite.destroy();
    this.fieldsFireballs.clear();
    for (const d of this.fieldsLootDrops) {
      d.beacon?.destroy();
      d.icon?.destroy();
    }
    this.fieldsLootDrops = [];
    this.fieldsSkillFx?.destroy();
    this.fieldsSkillFx = null;
    this.fieldsEnc = undefined;
    this.fieldsAccumulator = 0;
    this.fieldsConsumedEvents = 0;
    this.fieldsSfx.reset();
    this.partyTickListener?.();
  }

  setFieldsSkillMode(mode: 'auto' | 'manual'): void {
    if (!this.fieldsEnc) return;
    setSkillMode(this.fieldsEnc.encounter, mode);
    this.partyTickListener?.();
  }

  queueFieldsSkill(actorId: string, skillId: string): boolean {
    if (!this.fieldsEnc) return false;
    const ok = queueManualSkill(this.fieldsEnc.encounter, actorId, skillId);
    if (ok) this.partyTickListener?.();
    return ok;
  }

  private syncFieldControlCamera(): void {
    const enc = this.partyInput.session?.encounter;
    if (!enc?.fieldControl || enc.fieldControl.leaderId === this.fieldCameraLeader) return;
    this.fieldCameraLeader = enc.fieldControl.leaderId;
    this.partyInput.aimFieldSkill(null);
    const index = enc.actors.filter((actor) => actor.team === 'hero' && !actor.summon && actor.sealOwner === undefined && actor.state !== 'gone')
      .findIndex((actor) => actor.id === this.fieldCameraLeader);
    this.setFollowTarget(index >= 0 ? index : null, false);
  }

  get minCameraZoom(): number {
    return this.mapId === 'home' ? HOME_DEFAULT_ZOOM : MIN_OVERWORLD_ZOOM;
  }

  get zoom(): number {
    return this.overview ? this.minCameraZoom : Math.max(this.userZoom, this.minCameraZoom);
  }

  onZoomChange(fn: (zoom: number, overview: boolean) => void): void {
    this.zoomListener = fn;
  }

  setZoom(zoom: number, anchorX?: number, anchorY?: number): void {
    const next = Phaser.Math.Clamp(Math.round(zoom * 100) / 100, this.minCameraZoom, MAX_ZOOM);
    this.overview = false;
    if (this.initialized) {
      const camera = this.cameras.main;
      camera.preRender();
      const before = anchorX !== undefined && anchorY !== undefined ? camera.getWorldPoint(anchorX, anchorY) : null;
      const oldScale = this.renderScale;
      this.userZoom = next;
      this.applyCameraZoom();
      if (before && anchorX !== undefined && anchorY !== undefined) {
        // The anchor is in canvas pixels, and the canvas resolution may have just changed.
        const s = this.renderScale / oldScale;
        camera.preRender(); // getWorldPoint reads the matrix, which otherwise updates at the next render.
        const after = camera.getWorldPoint(anchorX * s, anchorY * s);
        this.clampScroll(camera.scrollX + (before.x - after.x), camera.scrollY + (before.y - after.y));
      }
    } else {
      this.userZoom = next;
    }
    this.zoomListener?.(this.zoom, this.overview);
  }

  zoomBy(direction: 1 | -1, anchorX?: number, anchorY?: number): void {
    const current = this.zoom;
    const min = this.minCameraZoom;
    const next = direction > 0
      ? ZOOM_STEPS.find((s) => s > current + 0.01) ?? MAX_ZOOM
      : [...ZOOM_STEPS].reverse().find((s) => s < current - 0.01 && s >= min - 0.001) ?? min;
    if (next !== current) this.setZoom(next, anchorX, anchorY);
  }

  resetZoom(): void {
    this.setZoom(this.mapId === 'home' ? HOME_DEFAULT_ZOOM : 1);
  }

  get followIndex(): number | null {
    return this.followIdx;
  }

  getMinimapState() {
    if (!this.initialized || !this.map || this.sys.isSleeping()) return;
    const { map, bossRaid, guildWar } = this;
    const enc = this.arenaView?.encounter ?? this.dummyTest?.encounter ?? bossRaid?.encounter ?? guildWar?.encounter ??
      (this.mapId === 'home' ? this.raid?.encounter : undefined) ?? this.fieldsEnc?.encounter;
    const actors = enc?.actors.filter((actor) => actor.hp > 0 && actor.state !== 'gone' && actor.id !== 'crystal-seal');
    const leader = enc ? actors?.find((actor) => actor.team === 'hero')?.pos : this.people[0]?.walker.pos;
    const entrance = (this.duelArena ? { gx: 15, gy: 15 } : this.battleArena ? BATTLE_ARENA_CENTER : undefined) ?? this.dummyArena?.troopSlots[0] ?? bossRaid?.arena.troopSlots[0] ?? (guildWar ? GUILD_WAR_ZONES.playerSpawns[0] :
      this.mapId === 'home' ? HOME_RALLY : this.mapId === 'town' ? TOWN_GATE : this.mapId === 'forest' ? FOREST_ENTRANCE :
        (map as FieldsMap).entrance ?? this.partyStart());
    const camera = this.cameras.main;
    const cx = camera.scrollX + camera.width / 2;
    const cy = camera.scrollY + camera.height / 2;
    const dx = camera.width / (2 * camera.zoom);
    const dy = camera.height / (2 * camera.zoom);
    const toGrid = (x: number, y: number) =>
      screenDeltaToGrid(this.projection, x - this.projection.originX, y - this.projection.originY);
    const followed = this.getFollowWorldPos();
    const key = this.duelArena ? `duel:${this.duelArena.mapSeed}` : this.battleArena ? `battlearena:${this.battleArena.mapSeed}` : this.dummyArena ? 'dummytest' : bossRaid ? `bossraid:${map.id}:${bossRaid.encounter.seed}` :
      guildWar ? `guildwar:${guildWar.tier}:${guildWar.encounter.seed}` :
        `${map.id}:${this.seed}:${map.id === 'home' ? this.homeMapRevision : map.id === 'town' ? this.townMapRevision : 0}`;
    return {
      key, map, entrance, leader, actors,
      home: map.id === 'home' ? this.home : undefined,
      guildWar: !!guildWar,
      crystal: guildWar?.crystal,
      cameraCenter: toGrid(cx, cy),
      followed: followed ? toGrid(followed.x, followed.y) : undefined,
      cameraCorners: [
        toGrid(cx - dx, cy - dy), toGrid(cx + dx, cy - dy),
        toGrid(cx + dx, cy + dy), toGrid(cx - dx, cy + dy),
      ],
    };
  }

  panFromMinimap(cell: Cell): void {
    if (!this.initialized || this.sys.isSleeping()) return;
    if (this.followIdx !== null) this.setFollowTarget(null);
    const point = project(this.projection, cellCenter(cell.gx, cell.gy));
    this.centerCamera(point.x, point.y);
  }

  onFollowChange(fn: (index: number | null) => void): void {
    this.followListener = fn;
  }

  setFollowTarget(index: number | null, snap = true): void {
    this.followIdx = index;
    if (index !== null) {
      this.overview = false;
      if (this.initialized) {
        this.applyCameraZoom();
        const pos = this.getFollowWorldPos();
        if (pos && snap) this.centerCamera(pos.x, pos.y - 24);
      }
      this.zoomListener?.(this.zoom, this.overview);
    }
    this.followListener?.(this.followIdx);
  }

  private getFollowWorldPos(): { x: number; y: number } | null {
    if (this.followIdx === null) return null;
    if (this.raid) {
      const heroes = this.raid.encounter.actors.filter((a) => !a.summon && a.team === 'hero' && a.state !== 'gone');
      const actor = heroes[this.followIdx];
      return actor ? project(this.projection, actor.pos) : null;
    }
    const arenaEncounter = this.dummyTest?.encounter ?? this.bossRaid?.encounter;
    if (arenaEncounter) {
      const heroes = arenaEncounter.actors.filter((a) => !a.summon && a.team === 'hero' && a.state !== 'gone');
      const actor = heroes[this.followIdx];
      return actor ? project(this.projection, actor.pos) : null;
    }
    if (this.guildWar) {
      const heroes = this.guildWar.encounter.actors.filter((a) => !a.summon && a.team === 'hero' && a.id !== 'crystal-seal' && a.state !== 'gone');
      const actor = heroes[this.followIdx];
      return actor ? project(this.projection, actor.pos) : null;
    }
    if (isWildMap(this.mapId) && this.fieldsEnc) {
      const actor = this.getFollowedFieldsHero(this.followIdx);
      return actor ? project(this.projection, actor.pos) : null;
    }
    const person = this.people[this.followIdx];
    if (!person) return null;
    const pos = this.mapId === 'town' ? townWalkerGround(person.walker.pos) : person.walker.pos;
    return project(this.projection, pos);
  }

  private isDesktopWildMode(): boolean {
    return isWildMap(this.mapId) && this.partyInput.session?.controlPreferences?.inputMode === 'desktop';
  }

  recenterOnLeader(): void {
    if (!this.initialized) return;
    const enc = this.partyInput.session?.encounter;
    const leaderId = enc?.fieldControl?.leaderId;
    if (enc && leaderId) {
      const index = enc.actors
        .filter((actor) => actor.team === 'hero' && !actor.summon && actor.sealOwner === undefined && actor.state !== 'gone')
        .findIndex((actor) => actor.id === leaderId);
      if (index >= 0) {
        this.setFollowTarget(index, true);
        return;
      }
    }
    if (this.people.length > 0) {
      this.setFollowTarget(0, true);
      return;
    }
    this.recenter();
  }

  private stepEdgePan(dt: number): void {
    if (!this.isDesktopWildMode() || this.overview || !this.initialized || !this.mouseClient) return;
    if (document.querySelector('dialog[open]')) return;
    const canvas = this.game?.canvas;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const { x, y } = this.mouseClient;
    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return;
    const margin = WILD_EDGE_PAN_MARGIN;
    let ex = 0;
    let ey = 0;
    if (x - rect.left < margin) ex = -(0.5 + 0.5 * (1 - (x - rect.left) / margin));
    else if (rect.right - x < margin) ex = 0.5 + 0.5 * (1 - (rect.right - x) / margin);
    if (y - rect.top < margin) ey = -(0.5 + 0.5 * (1 - (y - rect.top) / margin));
    else if (rect.bottom - y < margin) ey = 0.5 + 0.5 * (1 - (rect.bottom - y) / margin);
    if (ex === 0 && ey === 0) return;
    const len = Math.hypot(ex, ey);
    if (len > 1) { ex /= len; ey /= len; }
    if (this.followIdx !== null) this.setFollowTarget(null);
    const step = WILD_EDGE_PAN_SPEED * (dt / 1000) * this.renderScale;
    this.pan(ex * step, ey * step);
  }

  private stepFollowCamera(dt: number): void {
    if (this.followIdx === null || this.overview || !this.initialized) return;
    const target = this.getFollowWorldPos();
    if (!target) return;
    const camera = this.cameras.main;
    const tx = target.x - camera.width / 2;
    const ty = target.y - 24 - camera.height / 2;
    const t = 1 - Math.exp(-12 * dt / 1000);
    this.clampScroll(
      Phaser.Math.Linear(camera.scrollX, tx, t),
      Phaser.Math.Linear(camera.scrollY, ty, t),
    );
  }

  setOverview(overview: boolean): void {
    this.overview = this.mapId === 'home' ? false : overview;
    if (this.overview && this.followIdx !== null) {
      this.followIdx = null;
      this.followListener?.(null);
    }
    this.recenter();
    this.zoomListener?.(this.zoom, this.overview);
  }

  recenter(): void {
    if (!this.initialized) return;
    this.applyCameraZoom();
    if (!this.overview && this.followIdx !== null) {
      const target = this.getFollowWorldPos();
      if (target) {
        this.centerCamera(target.x, target.y - 24);
        this.zoomListener?.(this.zoom, this.overview);
        return;
      }
    }
    const forestLair = this.mapId === 'forest' && this.fieldsEnc?.storyLair && this.fieldsEnc.storyField;
    const c = this.overview ? { gx: this.map.size / 2, gy: this.map.size / 2 } :
      this.duelArena ? this.duelArena.fighters[this.duelArena.side].actor.pos :
      this.battleArena ? BATTLE_ARENA_CENTER :
      this.guildWar ? this.guildWar.crystal.pos :
      this.dummyArena ? cellCenter(this.dummyArena.bossSpawn.gx, this.dummyArena.bossSpawn.gy) :
      this.bossRaid ? cellCenter(14, 15) :
      this.mapId === 'town' ? cellCenter(TOWN_CENTER.gx, TOWN_CENTER.gy) :
      this.mapId === 'steppetown' ? cellCenter(STEPPE_TOWN_PLAZA.gx, STEPPE_TOWN_PLAZA.gy) :
      this.mapId === 'frostveiltown' ? cellCenter(FROSTVEIL_TOWN_PLAZA.gx, FROSTVEIL_TOWN_PLAZA.gy) :
      this.mapId === 'miningsite' ? MINING_SITE_CART.center :
        this.mapId === 'home' ? cellCenter(HOME_RALLY.gx, HOME_RALLY.gy) :
          forestLair ? cellCenter(forestLair.lairTrailhead.gx, forestLair.lairTrailhead.gy) :
          this.people[0]?.walker.pos ?? cellCenter((this.map as FieldsMap).entrance?.gx ?? FIELDS_ENTRANCE.gx, (this.map as FieldsMap).entrance?.gy ?? FIELDS_ENTRANCE.gy);
    const { x, y } = project(this.projection, c);
    const atForestGate = !this.overview && this.mapId === 'forest' && cellOf(c).gy === FOREST_ENTRANCE.gy;
    const offsetY = this.overview ? -48 : atForestGate ? 60 : this.mapId === 'home' ? -50 : -28;
    this.centerCamera(x - (atForestGate ? 85 : 0), y + offsetY);
    this.zoomListener?.(this.zoom, this.overview);
  }

  resize(width: number, height: number): void {
    if (!this.initialized || !this.map) return;
    const camera = this.cameras.main;
    const x = camera.scrollX + camera.width / 2;
    const y = camera.scrollY + camera.height / 2;
    camera.setSize(width, height);
    this.applyCameraZoom();
    if (this.overview) this.recenter();
    else this.centerCamera(x, y);
  }

  handleKey(e: KeyboardEvent): void {
    if (!this.initialized) return;
    if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      this.zoomBy(1);
      return;
    }
    if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      this.zoomBy(-1);
      return;
    }
    if (e.key === '0') {
      e.preventDefault();
      this.resetZoom();
      return;
    }
    if (e.code === 'F1') {
      e.preventDefault();
      this.recenterOnLeader();
      return;
    }
    if (e.key === 'c' || e.key === 'C') {
      e.preventDefault();
      this.recenter();
      return;
    }
    const dir = panKeys[e.key];
    if (!dir) return;
    e.preventDefault();
    if (this.followIdx !== null) this.setFollowTarget(null);
    this.pan(dir[0] * this.renderScale, dir[1] * this.renderScale);
  }

  onRaidTick(fn: (enc: HomeRaidEncounter) => void): void {
    this.raidTickListener = fn;
  }

  onRaidOutcome(fn: (enc: HomeRaidEncounter) => void): void {
    this.raidOutcomeListener = fn;
  }

  get activeRaid(): HomeRaidEncounter | undefined {
    return this.raid;
  }

  startHomeRaid(enc: HomeRaidEncounter): void {
    this.clearHomeRaid();
    this.raid = enc;
    this.raidAccumulator = 0;
    this.raidOutcomeFired = false;
    this.raidConsumedEvents = 0;
    this.raidSfx.reset();
    this.raidSkillFx = new SkillFxView(
      this,
      (id) => this.raidViews.get(id)?.spellOrigin ?? null,
      (x, y, text, color) => this.spawnFloatingText(x, y, text, color),
      0.5,
      { stormCircleDepth: -89, wizardImpactScale: 1 },
    );
    for (const person of this.people) {
      person.view.setVisible(false);
      person.castShadow?.setVisible(false);
    }
    this.syncRaidViews();
  }

  clearHomeRaid(): void {
    for (const rv of this.raidViews.values()) rv.destroy();
    this.raidViews.clear();
    for (const f of this.raidFireballs.values()) f.sprite.destroy();
    this.raidFireballs.clear();
    this.raidSkillFx?.destroy();
    this.raidSkillFx = null;
    this.raid = undefined;
    this.raidAccumulator = 0;
    this.raidConsumedEvents = 0;
    this.raidSfx.reset();
    this.raidOutcomeFired = false;
    for (const person of this.people) {
      person.view.setVisible(true);
      person.castShadow?.setVisible(true);
    }
  }

  stepRaidOnce(): void {
    if (!this.raid) return;
    stepHomeRaid(this.raid, RAID_STEP_MS);
    this.drainRaidEvents();
    this.syncRaidViews();
    this.raidTickListener?.(this.raid);
    if (this.raid.outcome && !this.raidOutcomeFired) {
      this.raidOutcomeFired = true;
      this.raidOutcomeListener?.(this.raid);
    }
  }

  /** Restore full HP/SP and trigger the level-up FX on any matching hero in the active overworld view. */
  playLevelUp(troopIds: readonly string[]): void {
    const ids = new Set(troopIds);
    if (ids.size === 0) return;
    if (this.fieldsEnc && restoreActorsOnLevelUp(this.fieldsEnc.encounter, troopIds).length > 0) {
      this.syncFieldsViews();
      this.partyTickListener?.();
    }
    if (this.raid && restoreActorsOnLevelUp(this.raid.encounter, troopIds).length > 0) {
      this.syncRaidViews();
      this.raidTickListener?.(this.raid);
    }
    if (this.bossRaid && restoreActorsOnLevelUp(this.bossRaid.encounter, troopIds).length > 0) {
      this.syncArenaViews();
      this.bossRaidTickListener?.(this.bossRaid);
    }
    if (this.guildWar && restoreActorsOnLevelUp(this.guildWar.encounter, troopIds).length > 0) {
      this.syncGuildWarViews();
      this.guildWarTickListener?.(this.guildWar);
    }
    const maps = [this.fieldsViews, this.raidViews, this.arenaViews, this.guildWarViews];
    for (const views of maps) {
      for (const id of ids) {
        const view = views.get(id);
        if (view?.container.visible) view.playLevelUp();
      }
    }
    for (const person of [...this.people, ...this.townsfolk]) {
      if (!person.view.visible) continue;
      if (!ids.has(this.chatClass(person.sheet))) continue;
      person.levelUp ??= new LevelUpEffect();
      person.levelUp.trigger(this, person.view, person.sprite, null, 0.5);
    }
  }

  private stepLevelUpFx(dt: number): void {
    for (const view of this.fieldsViews.values()) view.stepLevelUp(dt);
    for (const view of this.raidViews.values()) view.stepLevelUp(dt);
    for (const view of this.arenaViews.values()) view.stepLevelUp(dt);
    for (const view of this.guildWarViews.values()) view.stepLevelUp(dt);
    for (const person of this.people) person.levelUp?.step(dt);
    for (const person of this.townsfolk) person.levelUp?.step(dt);
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta, 70);
    this.stepLevelUpFx(dt);
    if (this.duelLoader || this.duelArena) return;
    if (this.battleArena) {
      if (!this.battleArenaPaused && !this.battleArena.result) {
        this.battleArenaAccumulator += dt * this.battleArenaSpeed;
        let stepped = false;
        while (this.battleArenaAccumulator >= STEP_MS && !this.battleArena.result) {
          this.battleArenaAccumulator -= STEP_MS;
          stepArenaBattle(this.battleArena);
          stepped = true;
        }
        if (stepped) this.syncBattleArena();
      }
      return;
    }
    if (this.dummyArena) {
      const test = this.dummyTest;
      if (test?.running) {
        this.dummyAccumulator += dt;
        while (this.dummyAccumulator >= STEP_MS && test.running) {
          this.dummyAccumulator -= STEP_MS;
          stepDummyTest(test);
          if (test.running) this.partyInput.afterStep();
          else this.endArenaControls();
        }
        this.arenaSfx.reset();
        this.arenaConsumedEvents = 0;
        this.drainArenaEvents();
        this.syncArenaViews();
        this.syncFieldControlCamera();
        this.partyInput.draw();
        this.partyTickListener?.();
        // The damage totals and view have both consumed this frame's events.
        test.encounter.events.length = 0;
        test.consumedEvents = 0;
        this.dummyTickListener?.(test);
      }
      this.stepFollowCamera(dt);
      return;
    }
    if (this.raid) {
      this.raidAccumulator += dt;
      while (this.raidAccumulator >= RAID_STEP_MS && !this.raid.outcome) {
        this.raidAccumulator -= RAID_STEP_MS;
        stepHomeRaid(this.raid, RAID_STEP_MS);
      }
      this.drainRaidEvents();
      this.syncRaidViews();
      this.raidTickListener?.(this.raid);
      if (this.raid.outcome && !this.raidOutcomeFired) {
        this.raidOutcomeFired = true;
        this.raidOutcomeListener?.(this.raid);
      }
      this.stepFollowCamera(dt);
      return;
    }
    if (this.bossRaid) {
      const manuals = this.getActiveManuals();
      this.bossRaidAccumulator += dt;
      while (this.bossRaidAccumulator >= STEP_MS) {
        this.bossRaidAccumulator -= STEP_MS;
        stepBossRaid(this.bossRaid, STEP_MS, manuals.drop?.tier);
        if (this.bossRaid.phase === 'fighting') this.partyInput.afterStep();
        else if (this.partyInput.session) this.partyInput.unbind();
      }
      this.drainArenaEvents();
      this.syncArenaViews();
      this.drawBossRaidAoes();
      this.syncFieldControlCamera();
      this.partyInput.draw();
      this.partyTickListener?.();
      this.syncBossRaidDrops(dt);
      if ((this.bossRaid.phase === 'shower' || this.bossRaid.phase === 'victory') && !this.bossRaidRewardFired) {
        this.bossRaidRewardFired = true;
        this.bossRaidRewardListener?.(this.bossRaid);
      }
      this.bossRaidTickListener?.(this.bossRaid);
      this.stepFollowCamera(dt);
      return;
    }
    if (this.guildWar) {
      this.guildWarAccumulator += dt;
      while (this.guildWarAccumulator >= STEP_MS) {
        this.guildWarAccumulator -= STEP_MS;
        stepGuildWar(this.guildWar, STEP_MS);
        if (this.guildWar.phase === 'fighting') this.partyInput.afterStep();
        else if (this.partyInput.session) this.endArenaControls();
      }
      this.syncFieldControlCamera();
      this.partyInput.draw();
      this.partyTickListener?.();
      this.drainGuildWarEvents();
      this.syncGuildWarViews();
      this.updateGuildWarCrystal();
      if ((this.guildWar.phase === 'victory' || this.guildWar.phase === 'defeat') && !this.guildWarOutcomeFired) {
        this.guildWarOutcomeFired = true;
        this.guildWarEndListener?.(this.guildWar);
      }
      this.guildWarTickListener?.(this.guildWar);
      this.stepFollowCamera(dt);
      return;
    }
    if (isWildMap(this.mapId) && this.fieldsEnc) {
      const manuals = this.getActiveManuals();
      this.fieldsAccumulator += dt;
      while (this.fieldsAccumulator >= FIELDS_STEP_MS) {
        this.fieldsAccumulator -= FIELDS_STEP_MS;
        stepFieldsEncounter(this.fieldsEnc, FIELDS_STEP_MS, manuals);
      }
      this.drainFieldsEvents();
      this.syncFieldsViews();
      for (const person of this.townsfolk) this.drawPerson(person);
      this.syncFieldControlCamera();
      this.partyInput.draw();
      this.partyTickListener?.();
      this.stepEdgePan(dt);
      this.stepFollowCamera(dt);
      this.stepAtmosphere(dt);
      return;
    }
    if (this.mapId === 'town' && this.map.town) {
      // Farmers work on a fixed 60 Hz clock.
      this.townAccumulator += dt;
      while (this.townAccumulator >= 1000 / 60) {
        this.townAccumulator -= 1000 / 60;
        stepTownWork(this.townWork, 1000 / 60, this.map.town, Date.now(), this.townBonuses);
      }
      this.townView.sync(this.townWork, this.map.town, this.projection);
      this.reportTownGoods();
      this.townWorkListener?.();
    }
    if (this.mapId === 'steppetown' || this.mapId === 'frostveiltown') {
      const now = Date.now();
      this.siteWorkView.sync(this.map, this.projection, this.siteWorkers, now);
      this.syncHerbPlots(now);
    }
    if (this.mapId === 'miningsite') {
      this.miningSiteView.sync(
        this.map as MiningSiteMap,
        this.projection,
        this.miningSiteState,
        this.siteWorkers,
        this.miningSitePending,
        Date.now(),
      );
    }
    const inTown = this.mapId === 'town' || this.mapId === 'steppetown' || this.mapId === 'frostveiltown' || this.mapId === 'miningsite' || this.mapId === 'home';
    const leader = this.people[0]?.walker;
    const trail = this.marchTrail;
    if (leader && trail) advanceWalker(leader, dt, (pos) => trail.record(pos, this.people.length - 1));
    const blocked = (cell: Cell) => this.map.props.has(cellKey(cell));
    const goals = !inTown && leader && trail
      ? marchGoals(trail, leader.pos, leader.facing, this.formationPattern, this.map.grid, blocked, leader.route[0])
      : [];
    const chatting = isChatMap(this.mapId) ? this.chatParticipants() : undefined;
    if (chatting) {
      stepChatter(this.chatter, {
        mapId: this.mapId, map: this.map, participants: chatting.participants,
        obstacles: leader ? [leader.pos, ...(leader.route.length ? [leader.route[leader.route.length - 1]] : [])] : [],
        enabled: !this.bossRaid && !this.guildWar,
      }, dt);
    }
    for (const [i, person] of this.people.entries()) {
      if (i > 0) {
        if (inTown) {
          if (!chatting || !isChatting(this.chatter, `party-${i}`)) roamTown(person.walker, this.map, [], Math.random, dt);
        } else if (goals[i - 1] && leader) {
          const walker = person.walker;
          const pos = this.marchFollowers[i - 1].step(walker.pos, goals[i - 1], leader.pace * 1.3 * dt / 1000, this.map.grid, blocked);
          const dx = pos.gx - walker.pos.gx;
          const dy = pos.gy - walker.pos.gy;
          const moving = Math.hypot(dx, dy) > 1e-8;
          walker.facing = facingFromGridDelta(dx, dy, walker.facing);
          walker.pos = pos;
          walker.walkMs = moving ? walker.walkMs + dt : 0;
        }
      }
      this.drawPerson(person);
    }
    for (const person of this.townsfolk) this.drawPerson(person);
    this.sortSceneDepths();
    if (chatting) {
      this.chatterView.sync(this.chatter, this.chatSpeakers(chatting.views), this.map, this.projection, dt, !this.sys.isSleeping());
    }
    if (this.people[0] && !this.people[0].walker.route.length) {
      this.goal?.setVisible(false);
      if (this.pendingBuildingAction) {
        const at = cellOf(this.people[0].walker.pos);
        const pending = this.pendingBuildingAction;
        this.pendingBuildingAction = null;
        if (at.gx === pending.cell.gx && at.gy === pending.cell.gy) {
          this.people[0].walker.facing = 'nw';
          this.drawPerson(this.people[0]);
          this.triggerBuildingListener(pending.kind);
        }
      }
    }
    this.stepFollowCamera(dt);
    this.stepAtmosphere(dt);
  }

  private stepAtmosphere(dt: number): void {
    if (!this.atmosphere) return;
    let leaderPos: { x: number; y: number } | null = null;
    if (this.fieldsEnc) {
      const alive = this.fieldsEnc.encounter.actors.find((a) => a.team === 'hero' && a.state !== 'dead');
      if (alive) leaderPos = project(this.projection, alive.pos);
    } else if (this.people[0]?.walker) {
      leaderPos = project(this.projection, this.people[0].walker.pos);
    }
    const nowMs = Date.now();
    const light = this.atmosphere.update(dt, nowMs, leaderPos, this.castShadowChunks);
    const bio = getBiomeAtmosphere(this.mapId);
    this.applyActorShadowStyle(bio.shadowColor, bio.castAlpha * light.castShadowFade);
    if (this.mapId === 'town') {
      this.townView.setDayNight(light.nightIntensity, light.castShadowFade);
    } else if (this.mapId === 'home') {
      this.homeView.setDayNight(light.nightIntensity, light.castShadowFade, nowMs);
    }
  }

  private applyActorShadowStyle(color: number, alpha: number): void {
    if (this.activeShadowStyle.color === color && Math.abs(this.activeShadowStyle.alpha - alpha) <= 0.002) return;
    this.activeShadowStyle = { color, alpha };
    for (const person of this.people) person.castShadow?.setStyle(color, alpha);
    for (const person of this.townsfolk) person.castShadow?.setStyle(color, alpha);
    for (const view of this.fieldsViews.values()) view.setShadowStyle(color, alpha);
    for (const view of this.raidViews.values()) view.setShadowStyle(color, alpha);
    for (const view of this.arenaViews.values()) view.setShadowStyle(color, alpha);
    for (const view of this.guildWarViews.values()) view.setShadowStyle(color, alpha);
    this.dummyTargetView?.setShadowStyle(color, alpha);
  }

  /**
   * Canvas pixels per screen pixel. Above 1×, the camera renders at the next whole-number zoom
   * with NEAREST sampling and main.ts shows the larger canvas shrunk to the stage with smooth
   * scaling. Every art pixel stays the same size, so 1.25×, 1.5× and 2.5× look as crisp as 2×
   * and 3×, with only a soft edge between pixels instead of blur or uneven pixel widths.
   */
  get renderScale(): number {
    const zoom = this.zoom;
    return this.crispZoom && zoom > 1 ? Math.ceil(zoom - 1e-6) / zoom : 1;
  }

  /** Settings: sharp pixels at in-between zooms (larger canvas) or direct rendering (faster). */
  setCrispZoom(crisp: boolean): void {
    if (crisp === this.crispZoom) return;
    this.crispZoom = crisp;
    if (this.initialized && !this.sys.isSleeping()) this.applyCameraZoom();
  }

  onRenderScaleChange(fn: (scale: number) => void): void {
    this.renderScaleListener = fn;
  }

  private applyCameraZoom(): void {
    const zoom = this.zoom;
    const scale = this.renderScale;
    if (scale !== this.notifiedRenderScale) {
      this.notifiedRenderScale = scale;
      // Resizes the canvas and camera, which calls back here with the scale already settled.
      this.renderScaleListener?.(scale);
    }
    const camera = this.cameras.main;
    camera.setZoom(zoom * scale);
    this.clampScroll(camera.scrollX, camera.scrollY);
    const magnified = zoom > 1;
    if (magnified !== this.magnifiedFilters && !this.sys.isSleeping()) {
      for (const key of this.textures.getTextureKeys()) {
        if (!this.sharedTextureKeys?.has(key)) setOverworldMagFilter(this.textures, key, magnified);
      }
      this.magnifiedFilters = magnified;
    }
  }

  private clampScroll(scrollX: number, scrollY: number): void {
    const camera = this.cameras.main;
    const cx = scrollX + camera.width / 2;
    const cy = scrollY + camera.height / 2;
    const center = this.mapId === 'home'
      ? clampHomeCenter(this.projection, this.map.size, cx, cy, camera.width / (2 * camera.zoom), camera.height / (2 * camera.zoom))
      : clampOverworldCenter(this.projection, this.map.size, cx, cy);
    camera.setScroll(
      center.x - camera.width / 2,
      center.y - camera.height / 2,
    );
    this.scenery.update(this.projection);
  }

  private centerCamera(x: number, y: number): void {
    const camera = this.cameras.main;
    this.clampScroll(x - camera.width / 2, y - camera.height / 2);
  }

  private pan(dx: number, dy: number): void {
    const camera = this.cameras.main;
    this.clampScroll(camera.scrollX + dx / camera.zoom, camera.scrollY + dy / camera.zoom);
  }

  private resolveCursorAt(x: number, y: number): GameCursorState {
    if (this.drag?.moved) return 'pan';
    if (this.drag) return 'pressed';
    if (!this.initialized) return 'default';

    const p = this.cameras.main.getWorldPoint(x, y);
    if (this.pickLanternQuestNpc(p.x, p.y) || this.pickClassLegacyNpc(p.x, p.y)) return 'hover';
    const enemySets: Array<[readonly { id: string; team: string; hp: number }[], Map<string, ActorView>]> = [];
    if (this.fieldsEnc) enemySets.push([this.fieldsEnc.encounter.actors, this.fieldsViews]);
    if (this.raid) enemySets.push([this.raid.encounter.actors, this.raidViews]);
    if (this.bossRaid) enemySets.push([this.bossRaid.encounter.actors, this.arenaViews]);
    if (this.dummyTest?.running) enemySets.push([this.dummyTest.encounter.actors, this.arenaViews]);
    if (this.guildWar && this.guildWar.crystal.owner !== 'player' && this.guildWarCrystalSprite?.getBounds().contains(p.x, p.y)) return 'attack';
    if (this.guildWar) enemySets.push([this.guildWar.encounter.actors, this.guildWarViews]);
    for (const [actors, views] of enemySets) {
      for (const actor of actors) {
        if (actor.team === 'crypt' && actor.hp > 0 && views.get(actor.id)?.containsWorldPoint(p.x, p.y)) {
          return 'attack';
        }
      }
    }

    if (this.bossRaid?.phase === 'shower' && this.bossReliquary?.sprite.getBounds().contains(p.x, p.y)) {
      return 'hover';
    }

    const c = cellOf(screenDeltaToGrid(this.projection, p.x - this.projection.originX, p.y - this.projection.originY));
    if (this.mapId === 'town') {
      const fid = this.townView.pickFeature(p.x, p.y);
      const feat = (fid !== undefined ? this.map.town?.features.find((f) => f.id === fid) : undefined)
        ?? this.map.town?.features.find((f) => c.gx >= f.at.gx && c.gx < f.at.gx + f.w && c.gy >= f.at.gy && c.gy < f.at.gy + f.h);
      if (feat?.kind === 'tool-shop' || feat?.kind === 'blacksmith-forgery' || feat?.kind === 'alchemy-house') {
        return 'hover';
      }
      if (lotAt(c)) return 'hover';
    } else if ((this.mapId === 'steppetown' || (this.mapId === 'home' && !this.raid)) && this.interactiveStructures.length > 0) {
      const hit = this.interactiveStructures.some((s) =>
        s.sprite.getBounds().contains(p.x, p.y)
        || (c.gx >= s.at.gx && c.gx < s.at.gx + s.w && c.gy >= s.at.gy && c.gy < s.at.gy + s.h));
      if (hit) return 'hover';
    }

    return 'default';
  }

  private pick(x: number, y: number): void {
    if (this.arenaView) return;
    const p = this.cameras.main.getWorldPoint(x, y);
    const rawGrid = screenDeltaToGrid(this.projection, p.x - this.projection.originX, p.y - this.projection.originY);
    const c = cellOf(rawGrid);
    if (this.mapId === 'home' && this.raid) return;
    const legacyNpc = this.pickClassLegacyNpc(p.x, p.y);
    if (legacyNpc) {
      this.legacyNpcListener?.(legacyNpc);
      return;
    }
    if (this.partyInput.session) {
      this.partyInput.pick(p);
      return;
    }
    if (this.guildWar || this.dummyArena) return;
    if (this.mapId === 'town') {
      const npc = this.pickLanternQuestNpc(p.x, p.y);
      if (npc) {
        this.visitLanternQuestNpc(npc);
        return;
      }
      const fid = this.townView.pickFeature(p.x, p.y);
      const feat = (fid !== undefined ? this.map.town?.features.find((f) => f.id === fid) : undefined)
        ?? this.map.town?.features.find((f) => c.gx >= f.at.gx && c.gx < f.at.gx + f.w && c.gy >= f.at.gy && c.gy < f.at.gy + f.h);
      if ((feat?.kind === 'tool-shop' || feat?.kind === 'blacksmith-forgery' || feat?.kind === 'alchemy-house') && this.people[0]) {
        this.approachBuilding(feat.kind, feat.at, feat.w, feat.h, true);
        return;
      }
      this.pendingBuildingAction = null;
      if (lotAt(c)) {
        // Tap a work lot to manage its farmers.
        this.lotListener?.(lotAt(c));
      } else if (this.people[0] && routeWalkerManual(this.people[0].walker, this.map, rawGrid)) {
        const pt = project(this.projection, townWalkerGround(rawGrid));
        this.goal ??= this.add.ellipse(0, 0, 19, 9, 0xffd78f, 0.2).setStrokeStyle(1, 0xffd78f).setDepth(-72);
        this.goal.setPosition(pt.x, pt.y).setVisible(true);
      }
    } else if ((this.mapId === 'steppetown' || this.mapId === 'home') && this.interactiveStructures.length > 0 && this.people[0]) {
      const hit = this.interactiveStructures.find((s) =>
        s.sprite.getBounds().contains(p.x, p.y)
        || (c.gx >= s.at.gx && c.gx < s.at.gx + s.w && c.gy >= s.at.gy && c.gy < s.at.gy + s.h));
      if (hit) {
        this.approachBuilding(hit.kind, hit.at, hit.w, hit.h, false);
        return;
      }
      this.pendingBuildingAction = null;
      if (routeWalkerManual(this.people[0].walker, this.map, rawGrid)) {
        const pt = project(this.projection, rawGrid);
        this.goal ??= this.add.ellipse(0, 0, 19, 9, 0xffd78f, 0.2).setStrokeStyle(1, 0xffd78f).setDepth(-72);
        this.goal.setPosition(pt.x, pt.y).setVisible(true);
      }
    } else if (this.people[0] && routeWalkerManual(this.people[0].walker, this.map, rawGrid)) {
      this.pendingBuildingAction = null;
      const pt = project(this.projection, rawGrid);
      this.goal ??= this.add.ellipse(0, 0, 19, 9, 0xffd78f, 0.2).setStrokeStyle(1, 0xffd78f).setDepth(-72);
      this.goal.setPosition(pt.x, pt.y).setVisible(true);
    }
  }

  private triggerBuildingListener(kind: TownAction): void {
    if (kind === 'tool-shop') this.toolShopListener?.();
    else if (kind === 'blacksmith-forgery') this.openTownBlacksmith();
    else if (kind === 'alchemy-house') this.alchemyListener?.();
    else this.questNpcListener?.(kind);
  }

  private approachBuilding(
    kind: 'tool-shop' | 'blacksmith-forgery' | 'alchemy-house',
    at: Cell, w: number, h: number, useTownGround: boolean,
  ): void {
    const person = this.people[0];
    if (!person) return;
    const candidates: Cell[] = [
      { gx: at.gx + w, gy: at.gy + 2 },
      { gx: at.gx + w, gy: at.gy + 1 },
      { gx: at.gx + w, gy: at.gy + 3 },
      { gx: at.gx + w, gy: at.gy },
      { gx: at.gx + 2, gy: at.gy + h },
      { gx: at.gx + 1, gy: at.gy + h },
      { gx: at.gx + 3, gy: at.gy + h },
      { gx: at.gx, gy: at.gy + h },
    ];
    const leader = person.walker;
    const here = cellOf(leader.pos);
    const already = candidates.find((t) => t.gx === here.gx && t.gy === here.gy);
    if (already) {
      this.pendingBuildingAction = null;
      leader.route = [];
      leader.facing = 'nw';
      this.drawPerson(person);
      this.triggerBuildingListener(kind);
      return;
    }
    for (const target of candidates) {
      if (routeWalkerManual(leader, this.map, target, true)) {
        this.pendingBuildingAction = { cell: target, kind };
        const ground = cellCenter(target.gx, target.gy);
        const pt = project(this.projection, useTownGround ? townWalkerGround(ground) : ground);
        this.goal ??= this.add.ellipse(0, 0, 19, 9, 0xffd78f, 0.2).setStrokeStyle(1, 0xffd78f).setDepth(-72);
        this.goal.setPosition(pt.x, pt.y).setVisible(true);
        return;
      }
    }
  }

  private sheetForTroopId(id: string): string {
    return overworldWalkerSheetId(id) ?? 'crimson-knight';
  }

  /** Where the party appears on maps they walk around (not the wilds). */
  private partyStart(): Cell {
    return this.mapId === 'town' ? TOWN_CENTER : this.mapId === 'steppetown' ? STEPPE_TOWN_PLAZA
      : this.mapId === 'frostveiltown' ? FROSTVEIL_TOWN_PLAZA
      : this.mapId === 'miningsite' ? MINING_SITE_ENTRANCE : FOREST_ENTRANCE;
  }

  private spawnOverworldParty(start: Cell, leader = createWalker(start, 3), trail = new FormationTrail(leader.pos)): void {
    for (const person of this.people) {
      person.castShadow?.destroy();
      person.levelUp?.destroy();
      person.view.destroy();
    }
    this.people = [];
    this.clearTownsfolk();
    this.marchTrail = trail;
    this.marchFollowers = this.activeParty.slice(1).map(() => new FormationFollower());
    const inTown = this.mapId === 'town' || this.mapId === 'steppetown' || this.mapId === 'frostveiltown' || this.mapId === 'miningsite' || this.mapId === 'home';
    for (let i = 0; i < this.activeParty.length; i++) {
      const sheet = this.sheetForTroopId(this.activeParty[i]);
      const walker = i === 0
        ? leader
        : { ...leader, pos: trail.position(i), pace: inTown ? 1.8 : leader.pace, route: [], walkMs: 0, restMs: Math.random() * 1200 };
      const person = this.makePerson(sheet, walker, i === 0, this.activeParty[i]);
      const visible = !this.raid || this.mapId !== 'home';
      person.view.setVisible(visible);
      person.castShadow?.setVisible(visible);
      this.people.push(person);
    }
    this.spawnTownsfolk(start);
  }

  private clearTownsfolk(): void {
    this.stopChatter();
    for (const person of this.townsfolk) {
      person.castShadow?.destroy();
      person.levelUp?.destroy();
      person.questNpc?.label.destroy();
      person.legacyNpc?.label.destroy();
      person.view.destroy();
    }
    this.townsfolk = [];
  }

  /** End all town chatter, bubbles and showcases (map change, raid, guild war, party change). */
  private stopChatter(): void {
    resetChatter(this.chatter);
    this.chatterView?.clear();
  }

  private chatClass(sheet: string): string {
    return sheet === 'lantern-warden' || sheet === 'crimson-knight' ? 'warden' : sheet;
  }

  /** Followers (not the player-controlled leader) and off-duty townsfolk, by chatter id. */
  private chatParticipants(): { participants: ChatParticipant[]; views: Map<string, WalkerView> } {
    const participants: ChatParticipant[] = [];
    const views = new Map<string, WalkerView>();
    this.people.slice(1).forEach((person, i) => {
      const id = `party-${i + 1}`;
      participants.push({ id, classId: this.chatClass(person.sheet), walker: person.walker });
      views.set(id, person);
    });
    this.townsfolk.forEach((person, i) => {
      if (person.questNpc || person.legacyNpc) return;
      const id = `folk-${i}`;
      participants.push({ id, classId: this.chatClass(person.sheet), walker: person.walker, home: person.home });
      views.set(id, person);
    });
    return { participants, views };
  }

  private chatSpeakers(views: Map<string, WalkerView>): Map<string, ChatSpeaker> {
    const out = new Map<string, ChatSpeaker>();
    for (const [id, person] of views) {
      const { view, sprite } = person;
      out.set(id, {
        x: view.x, y: view.y, headY: view.y - sprite.displayHeight * sprite.originY + 16,
        weaponId: this.walkerEquipment[person.troopId ?? person.sheet]?.weapon ?? this.walkerEquipment[person.sheet]?.weapon,
        pos: person.walker.pos, view, classId: this.chatClass(person.sheet), crimson: person.sheet === 'crimson-knight',
      });
    }
    return out;
  }

  /** Place off-duty characters around town plazas/streets so every character's idle animation plays in town. */
  private spawnTownsfolk(center: Cell): void {
    this.clearTownsfolk();
    if (this.bossRaid || this.guildWar) return;
    if (this.mapId !== 'town' && this.mapId !== 'steppetown' && this.mapId !== 'frostveiltown') return;

    if (this.mapId === 'town') this.spawnLanternQuestNpcs();
    this.spawnClassLegacyNpcs();

    const activeSheets = new Set(this.activeParty.map((id) => this.sheetForTroopId(id)));
    const benchSheets = Object.keys(TROOP_IDLE_SPRITES)
      .map((id) => this.sheetForTroopId(id))
      .filter((sheet) => !activeSheets.has(sheet));
    if (benchSheets.length === 0) return;

    const candidates = this.map.tiles
      .filter((t) => (t.ground === 'road' || t.ground === 'plaza') && !this.map.props.has(cellKey(t)))
      .filter((t) => this.mapId !== 'town' || !Object.values(QUEST_NPC_PLACEMENT).some(({ at, approach }) =>
        cellKey(t) === cellKey(at) || cellKey(t) === cellKey(approach)))
      .filter((t) => !this.townsfolk.some(({ legacyNpc }) => legacyNpc && cellKey(t) === cellKey(legacyNpc.def.npc.at)))
      .map((t) => ({ cell: t, dist: Math.abs(t.gx - center.gx) + Math.abs(t.gy - center.gy) }))
      .filter((x) => x.dist >= 2 && x.dist <= 12)
      .sort((a, b) => a.dist - b.dist || a.cell.gy - b.cell.gy || a.cell.gx - b.cell.gx);

    const chosen: Cell[] = [];
    for (const { cell } of candidates) {
      if (chosen.length >= benchSheets.length) break;
      if (chosen.every((c) => Math.abs(c.gx - cell.gx) + Math.abs(c.gy - cell.gy) >= 2)) {
        chosen.push(cell);
      }
    }
    if (chosen.length < benchSheets.length) {
      for (const { cell } of candidates) {
        if (chosen.length >= benchSheets.length) break;
        if (!chosen.some((c) => c.gx === cell.gx && c.gy === cell.gy)) chosen.push(cell);
      }
    }

    for (let i = 0; i < Math.min(benchSheets.length, chosen.length); i++) {
      const walker = createWalker(chosen[i], 0);
      walker.facing = i % 2 === 0 ? 'se' : 'sw';
      const person = this.makePerson(benchSheets[i], walker, false);
      person.idleOffsetMs = i * 173;
      person.home = { ...chosen[i] };
      this.drawPerson(person);
      this.townsfolk.push(person);
    }
  }

  private questNpcLabel(id: LanternQuestNpc): string {
    const marker = this.questNpcMarkers[id];
    return marker ? `${marker}  ${QUEST_NPC_PLACEMENT[id].label}` : QUEST_NPC_PLACEMENT[id].label;
  }

  private spawnLanternQuestNpcs(): void {
    for (const id of Object.keys(QUEST_NPC_PLACEMENT) as LanternQuestNpc[]) {
      const { at } = QUEST_NPC_PLACEMENT[id];
      const walker = createWalker(at, 0);
      const person = id === 'lantern-scout' ? this.makePerson(QUEST_NPC_PLACEMENT[id].sheet, walker, false)
        : this.makeAuthoredTownNpc(LANTERN_NPC_ART[id], walker);
      const label = this.makeQuestNpcLabel(person, 37, this.questNpcLabel(id));
      person.questNpc = { id, label };
      this.townsfolk.push(person);
    }
  }

  private makeQuestNpcLabel(person: WalkerView, height: number, text: string): Phaser.GameObjects.Text {
    return this.add.text(person.view.x, person.view.y - height, text, {
      fontFamily: 'system-ui, sans-serif', fontSize: '10px', fontStyle: 'bold', color: '#ffe0a1',
      backgroundColor: '#17151d', padding: { x: 4, y: 2 },
    }).setOrigin(0.5, 1).setDepth(10_000);
  }

  private classLegacyNpcLabel(def: ClassLegacyDefinition): string {
    const marker = this.legacyNpcMarkers[def.id];
    return marker ? `${marker}  ${def.npc.name}` : def.npc.name;
  }

  private spawnClassLegacyNpcs(): void {
    for (const def of CLASS_LEGACIES) {
      if (def.npc.map !== this.mapId) continue;
      const sheet = overworldWalkerSheetId(def.classId);
      if (!sheet) {
        console.error(`Missing overworld sprite for ${def.npc.name} (${def.classId})`);
        continue;
      }
      const walker = createWalker(def.npc.at, 0);
      const person = this.makePerson(sheet, walker, false, def.npc.id, true);
      const label = this.makeQuestNpcLabel(person, person.sprite.displayHeight * person.sprite.originY, this.classLegacyNpcLabel(def));
      person.legacyNpc = { def, label };
      this.townsfolk.push(person);
    }
  }

  private pickClassLegacyNpc(x: number, y: number): ClassLegacyDefinition | undefined {
    return this.townsfolk.find(({ legacyNpc, sprite }) => legacyNpc
      && (legacyNpc.label.getBounds().contains(x, y) || sprite.getBounds().contains(x, y)))?.legacyNpc?.def;
  }

  private makeAuthoredTownNpc(art: LanternNpcArt, walker: Walker): WalkerView {
    const { frameSize, groundAnchor } = art;
    const shadow = this.add.ellipse(0, -1, 17, 7, 0x090912, 0.4);
    const sprite = this.add.sprite(0, 0, art.id, 0)
      .setOrigin(groundAnchor.x / frameSize.width, groundAnchor.y / frameSize.height);
    const view = this.add.container(0, 0, [shadow, sprite]);
    const person = { walker, view, sprite, sheet: art.id, npcArt: art };
    this.drawPerson(person);
    return person;
  }

  private pickLanternQuestNpc(x: number, y: number): LanternQuestNpc | undefined {
    if (this.mapId !== 'town') return undefined;
    return this.townsfolk.find(({ questNpc, sprite }) => questNpc
      && (questNpc.label.getBounds().contains(x, y) || sprite.getBounds().contains(x, y)))?.questNpc?.id;
  }

  private buildMap(): void {
    this.rankedScenery = [];
    this.pendingBuildingAction = null;
    const bio = getBiomeAtmosphere(this.mapId);
    this.activeShadowStyle = { color: bio.shadowColor, alpha: bio.castAlpha };
    // A deployment belongs to one wild map; leaving it withdraws the party.
    if (this.fieldsEnc && this.fieldsEnc.mapId !== this.mapId) {
      this.clearFieldsParty();
    }
    this.stopChatter();
    if (this.mapId === 'home') {
      this.atmosphere?.setMap('home');
      this.townView.clear();
      this.siteWorkView.clear();
      this.miningSiteView.clear();
      this.projection = HOME_PROJECTION;
      this.cameras.main.setBackgroundColor('#0c1410').setSize(this.scale.width, this.scale.height);
      this.drawHome();
      this.drawScenery();
      this.recenter();
      return;
    }
    this.homeView.clear();
    this.townView.clear();
    this.siteWorkView.clear();
    this.miningSiteView.clear();
    this.map = this.arenaView?.map ?? this.dummyArena ?? (this.guildWar
      ? this.guildWar.map
      : this.bossRaid
        ? this.bossRaid.arena
        : generateMap(this.mapId, this.seed));
    this.projection = { originX: this.map.size * 32, originY: 0, halfW: 32, halfH: 16 };
    this.cameras.main.setBackgroundColor(mapBackground[this.mapId]);
    this.cameras.main.setSize(this.scale.width, this.scale.height);
    const isArenaMode = !!(this.dummyArena || this.bossRaid || this.guildWar || this.arenaView);
    this.atmosphere?.setMap(isArenaMode ? 'arena' : this.mapId);
    this.drawScenery();
    this.drawLandscape();
    if (this.dummyArena || this.bossRaid || this.guildWar || this.arenaView) {
      for (const person of this.people) person.view.destroy();
      this.people = [];
      this.clearTownsfolk();
      this.goal?.destroy();
      this.goal = undefined;
      this.recenter();
      this.sortSceneDepths();
      return;
    }
    if (this.map.town) {
      this.townView.draw(this.map.town, this.projection);
      for (const o of this.townView.staticObjects) this.culler.add(o);
      this.townView.highlightLot(this.selectedLot, this.projection);
      if (!this.townWorkReady) {
        const nowMs = Date.now();
        this.townWork = createTownWork(this.townAssignments, this.map.town, {
          rests: this.townRests, nowMs, seed: (this.seed ^ nowMs) >>> 0, roster: Object.keys(this.townAssignments),
        });
        this.townWorkReady = true;
      }
      this.townView.skipWorkEvents(this.townWork.events.length);
      this.townAccumulator = 0;
    }
    for (const person of this.people) person.view.destroy();
    this.people = [];
    this.clearTownsfolk();
    this.goal?.destroy();
    this.goal = this.add.ellipse(0, 0, 19, 9, 0xffd78f, 0.2).setStrokeStyle(1, 0xffd78f).setDepth(-72).setVisible(false);
    if (!isWildMap(this.mapId)) {
      this.spawnOverworldParty(this.partyStart());
    } else {
      this.spawnClassLegacyNpcs();
    }
    this.recenter();
    this.sortSceneDepths();
  }

  private drawHome(): void {
    for (const obj of this.landscape) obj.destroy();
    this.landscape = [];
    this.map = homeWalkMap();
    this.homeView.draw(this.magnifiedFilters);
    this.interactiveStructures = [...this.homeView.getInteractiveStructures()];
    this.goal ??= this.add.ellipse(0, 0, 19, 9, 0xffd78f, 0.2).setStrokeStyle(1, 0xffd78f).setDepth(-72).setVisible(false);
    this.goal.setVisible(false);
    this.spawnOverworldParty(HOME_RALLY);
    this.sortSceneDepths();
  }

  private drawScenery(): void {
    this.scenery.setMap(this.map, this.seed, terrainRows[this.mapId] ?? {}, (id) => ({
      key: sceneryKey(id), origin: sceneryOrigins[id] ?? steppePropOrigins[id],
    }));
  }

  private syncRaidViews(): void {
    if (!this.raid) return;
    const onHome = this.mapId === 'home';
    const enc = this.raid.encounter;
    const wardenSkin = HERO_SKINS[0];
    const guardSkin = HERO_SKINS[1];

    const liveRaidIds = new Set(enc.actors.map((a) => a.id));
    for (const [id, view] of this.raidViews) {
      if (!liveRaidIds.has(id)) {
        view.destroy();
        this.raidViews.delete(id);
      }
    }
    for (const actor of enc.actors) {
      let view = this.raidViews.get(actor.id);
      if (!view) {
        const raidScale = 1;
        view = actor.id === 'warden'
          ? new ActorView(this, actor, wardenSkin.grips as GripTable, wardenSkin.weapon, wardenSkin.sheetId, raidScale)
          : actor.bard
            ? new ActorView(this, actor, null, null, 'bard-cuff', raidScale)
            : actor.merchant
              ? new ActorView(this, actor, null, null, 'merchant-cuff', raidScale)
              : actor.rogue
                ? new ActorView(this, actor, null, null, 'rogue-cuff', raidScale)
                : (actor.ninja || actor.brawler || actor.crusader || actor.gunner || actor.reaper || actor.dragoon || actor.fencer || actor.samurai || actor.alchemist || actor.anim.id === 'aegis-sage' || isLanternClass(actor.anim.id) || actor.summon || actor.archer)
                  ? new ActorView(this, actor, null, null, actor.anim.id, raidScale)
                  : actor.caster
                    ? new ActorView(this, actor, CASTER_KITS[actor.caster].grips as GripTable, WANDS[actor.caster], casterSheetId(actor.caster), raidScale)
                    : !actor.monster
                      ? new ActorView(this, actor, guardSkin.grips as GripTable, guardSkin.weapon, guardSkin.sheetId, raidScale)
                      : new ActorView(this, actor, null, null, actor.anim.id, raidScale);
        view.setShadowStyle(this.activeShadowStyle.color, this.activeShadowStyle.alpha);
        this.raidViews.set(actor.id, view);
      }
      view.container.setVisible(onHome && actor.state !== 'gone');
      if (onHome) {
        view.sync(actor, this.projection, false, enc.timeMs, !this.raid.outcome);
      } else {
        view.setShadowVisible(false);
      }
    }
    if (onHome) {
      this.updateRaidFireballs();
      this.raidSkillFx?.sync(enc);
      this.sortSceneDepths();
    }
  }

  private updateRaidFireballs(): void {
    if (!this.raid) return;
    const enc = this.raid.encounter;
    for (const p of enc.projectiles) {
      const f = this.raidFireballs.get(p.id);
      const target = enc.actors.find((a) => a.id === p.target);
      const endpoint = p.pierce?.end ?? target?.pos;
      if (!f || !endpoint) continue;
      const remaining = Math.max(0, Math.hypot(endpoint.gx - p.pos.gx, endpoint.gy - p.pos.gy) - (p.pierce ? 0 : PROJECTILE.hitRadius));
      const k = p.travelled + remaining > 0 ? p.travelled / (p.travelled + remaining) : 1;
      const tg = project(this.projection, endpoint);
      const to = { x: tg.x, y: tg.y - 20 };
      const { x, y, angle } = projectilePath(f.from, to, k, f.barrel, projectileArcPx(p.visual, this.projection.halfW));
      if (p.pierce) drawPiercingTrail(f.sprite, f.from, to, k, f.barrel);
      f.sprite.setPosition(Math.round(x), Math.round(y))
        .setRotation(angle)
        .setFrame(Math.floor(enc.timeMs / f.frameMs) % f.frameCount);
    }
  }

  private drainRaidEvents(): void {
    if (!this.raid) return;
    const enc = this.raid.encounter;
    const onHome = this.mapId === 'home';
    this.raidSfx.sync(enc);

    for (; this.raidConsumedEvents < enc.events.length; this.raidConsumedEvents++) {
      const ev = enc.events[this.raidConsumedEvents];
      if (ev.type === 'cast-release' && onHome) {
        const p = enc.projectiles.find((x) => x.id === ev.projectileId);
        if (!p) continue;
        const shot = ev.archerShot ? archerShotSockets(ev.archerShot, this.projection, 1)
          : ev.gunnerShot && gunnerShotSockets(ev.gunnerShot, this.projection, 1);
        const from = shot?.muzzle ?? sageShotOrigin(ev.sageShot, this.projection, 1) ?? this.raidViews.get(ev.caster)?.spellOrigin
          ?? project(this.projection, enc.actors.find((a) => a.id === ev.caster)!.pos);
        const barrel = shot && (ev.archerShot || ev.gunnerShot?.facing === 'nw' || ev.gunnerShot?.facing === 'ne')
          ? { angle: shot.angle, length: 10 } : undefined;
        const skillProj = resolveSkillProjectile(p.visual, p.weaponId, this.textures);
        const casterKind = p.kind === 'wizard' || p.kind === 'priest' ? p.kind : 'wizard';
        const baseProj = CASTER_KITS[casterKind].projectile;
        const fx = skillProj ? {
          key: skillProj.fx.key,
          w: skillProj.fx.frameSize.width,
          h: skillProj.fx.frameSize.height,
          frameCount: skillProj.fx.frameCount,
          frameMs: skillProj.fx.frameMs,
          origin: skillProj.fx.origin,
        } : {
          key: fireballKey(casterKind),
          w: baseProj.frameWidth,
          h: baseProj.frameHeight,
          frameCount: baseProj.frameCount,
          frameMs: baseProj.frameMs,
          origin: baseProj.origin,
        };
        // Skill projectile scales are authored for the 2x crypt; overworld actors draw at 1x.
        const scale = (skillProj ? skillProj.scale / ACTOR_SCALE : 1) * skillFxScale(ev.skillId ?? p.skillId);
        const sprite = this.add.sprite(Math.round(from.x), Math.round(from.y), fx.key, 0)
          .setOrigin(fx.origin.x / fx.w, fx.origin.y / fx.h)
          .setScale(scale).setDepth(5000);
        if (p.pierce) attachPiercingTrail(sprite);
        this.raidFireballs.set(p.id, { sprite, from: { ...from }, frameMs: fx.frameMs, frameCount: fx.frameCount, barrel });
      } else if (ev.type === 'projectile-expire') {
        this.raidFireballs.get(ev.projectileId)?.sprite.destroy();
        this.raidFireballs.delete(ev.projectileId);
      } else if (ev.type === 'hit') {
        if (ev.projectileId !== undefined && !enc.projectiles.some((p) => p.id === ev.projectileId && p.pierce)) {
          this.raidFireballs.get(ev.projectileId)?.sprite.destroy();
          this.raidFireballs.delete(ev.projectileId);
        }
        if (!onHome || (ev.hpLost === 0 && ev.blocked)) continue;
        const target = enc.actors.find((a) => a.id === ev.target);
        if (target) {
          if (target.team !== 'hero' && (ev.elementPct ?? 100) > 100) this.onElementalAdvantageHit?.();
          this.triggerHitReactionFor(this.raidViews, enc, ev);
          const p = project(this.projection, target.pos);
          const iconOffset = target.team === 'hero' && ATTACK_ICONS[target.id] ? SKILL_ICON_POPUP_OFFSET * 0.5 : 0;
          const y = p.y - 28 - iconOffset;
          this.spawnHitPopup(p.x, y, ev, target.team);
        }
      }
    }

    if (this.raid.hallEvents.length > 0) {
      const hallEvents = this.raid.hallEvents.splice(0, this.raid.hallEvents.length);
      if (onHome) {
        for (const ev of hallEvents) {
          if (ev.type === 'hall-hit') {
            sound.play('raid_hall-hit');
            const p = project(this.projection, this.raid.townHall.pos);
            this.spawnFloatingText(p.x, p.y - 56, `${ev.hpLost}`, '#ff6b6b');
          } else if (ev.type === 'hall-regen') {
            sound.play('raid_hall-regen');
            const p = project(this.projection, this.raid.townHall.pos);
            this.spawnFloatingText(p.x, p.y - 62, 'Town Hall Restored!', '#7ce39c');
          }
        }
      }
    }
  }

  private syncFieldsViews(): void {
    if (!this.fieldsEnc) return;
    const onFields = this.mapId === this.fieldsEnc.mapId;
    const enc = this.fieldsEnc.encounter;
    const wardenSkin = HERO_SKINS[0];
    const guardSkin = HERO_SKINS[1];

    while (this.fieldsEnc.removedActorIds.length > 0) {
      const id = this.fieldsEnc.removedActorIds.pop()!;
      this.fieldsViews.get(id)?.destroy();
      this.fieldsViews.delete(id);
    }

    for (const actor of enc.actors) {
      let view = this.fieldsViews.get(actor.id);
      if (!view) {
        const fieldScale = 1;
        view = actor.id === 'warden'
          ? new ActorView(this, actor, wardenSkin.grips as GripTable, wardenSkin.weapon, wardenSkin.sheetId, fieldScale)
          : actor.bard
            ? new ActorView(this, actor, null, null, 'bard-cuff', fieldScale)
            : actor.merchant
              ? new ActorView(this, actor, null, null, 'merchant-cuff', fieldScale)
              : actor.rogue
                ? new ActorView(this, actor, null, null, 'rogue-cuff', fieldScale)
                : (actor.ninja || actor.brawler || actor.crusader || actor.gunner || actor.reaper || actor.dragoon || actor.fencer || actor.samurai || actor.alchemist || actor.anim.id === 'aegis-sage' || isLanternClass(actor.anim.id) || actor.summon || actor.archer)
                  ? new ActorView(this, actor, null, null, actor.anim.id, fieldScale)
                  : actor.caster
                  ? new ActorView(this, actor, CASTER_KITS[actor.caster].grips as GripTable, WANDS[actor.caster], casterSheetId(actor.caster), fieldScale)
                  : actor.team === 'hero'
                    ? new ActorView(this, actor, guardSkin.grips as GripTable, guardSkin.weapon, guardSkin.sheetId, fieldScale)
                    : new ActorView(this, actor, null, null, actor.anim.id, fieldScale);
        view.setShadowStyle(this.activeShadowStyle.color, this.activeShadowStyle.alpha);
        this.fieldsViews.set(actor.id, view);
      }
      view.container.setVisible(onFields && actor.state !== 'gone');
      if (onFields) {
        const g = project(this.projection, actor.pos);
        // Large maps hold ~100 monsters; skip drawing the ones off screen (bosses reach ~150 px).
        const culled = !this.culler.inView(g.x, g.y, 200);
        view.setShadowCulled(culled);
        view.sync(actor, this.projection, false, enc.timeMs, true);
        setDepthIfChanged(view.container, actor.state === 'dead' ? g.y - 3 : g.y + 1);
        this.culler.setCulled(view.container, culled);
      } else {
        view.setShadowVisible(false);
      }
    }
    if (onFields) {
      this.updateFieldsFireballs();
      this.updateFieldsLootDrops();
      this.fieldsSkillFx?.sync(enc);
    }
  }

  private updateFieldsFireballs(): void {
    if (!this.fieldsEnc) return;
    const enc = this.fieldsEnc.encounter;
    for (const p of enc.projectiles) {
      const f = this.fieldsFireballs.get(p.id);
      const target = enc.actors.find((a) => a.id === p.target);
      const endpoint = p.pierce?.end ?? p.groundAim ?? target?.pos;
      if (!f || !endpoint) continue;
      const remaining = Math.max(0, Math.hypot(endpoint.gx - p.pos.gx, endpoint.gy - p.pos.gy) - (p.pierce ? 0 : PROJECTILE.hitRadius));
      const k = p.travelled + remaining > 0 ? p.travelled / (p.travelled + remaining) : 1;
      const tg = project(this.projection, endpoint);
      const to = { x: tg.x, y: tg.y - (p.groundAim ? 0 : 20) };
      const { x, y, angle } = projectilePath(f.from, to, k, f.barrel, projectileArcPx(p.visual, this.projection.halfW));
      if (p.pierce) drawPiercingTrail(f.sprite, f.from, to, k, f.barrel);
      f.sprite.setPosition(Math.round(x), Math.round(y))
        .setRotation(angle)
        .setFrame(Math.floor(enc.timeMs / f.frameMs) % f.frameCount);
    }
  }

  private drainFieldsEvents(): void {
    if (!this.fieldsEnc) return;
    const enc = this.fieldsEnc.encounter;
    const onFields = this.mapId === this.fieldsEnc.mapId;
    this.fieldsSfx.sync(enc);

    for (; this.fieldsConsumedEvents < enc.events.length; this.fieldsConsumedEvents++) {
      const ev = enc.events[this.fieldsConsumedEvents];
      if (ev.type === 'cast-release' && onFields) {
        const p = enc.projectiles.find((x) => x.id === ev.projectileId);
        if (!p) continue;
        const shot = ev.archerShot ? archerShotSockets(ev.archerShot, this.projection, 1)
          : ev.gunnerShot && gunnerShotSockets(ev.gunnerShot, this.projection, 1);
        const from = shot?.muzzle ?? sageShotOrigin(ev.sageShot, this.projection, 1) ?? this.fieldsViews.get(ev.caster)?.spellOrigin
          ?? project(this.projection, enc.actors.find((a) => a.id === ev.caster)!.pos);
        const barrel = shot && (ev.archerShot || ev.gunnerShot?.facing === 'nw' || ev.gunnerShot?.facing === 'ne')
          ? { angle: shot.angle, length: 10 } : undefined;
        const skillProj = resolveSkillProjectile(p.visual, p.weaponId, this.textures);
        const casterKind = p.kind === 'wizard' || p.kind === 'priest' ? p.kind : 'wizard';
        const baseProj = CASTER_KITS[casterKind].projectile;
        const fx = skillProj ? {
          key: skillProj.fx.key,
          w: skillProj.fx.frameSize.width,
          h: skillProj.fx.frameSize.height,
          frameCount: skillProj.fx.frameCount,
          frameMs: skillProj.fx.frameMs,
          origin: skillProj.fx.origin,
        } : {
          key: fireballKey(casterKind),
          w: baseProj.frameWidth,
          h: baseProj.frameHeight,
          frameCount: baseProj.frameCount,
          frameMs: baseProj.frameMs,
          origin: baseProj.origin,
        };
        // Skill projectile scales are authored for the 2x crypt; overworld actors draw at 1x.
        const scale = (skillProj ? skillProj.scale / ACTOR_SCALE : 1) * skillFxScale(ev.skillId ?? p.skillId);
        const sprite = this.add.sprite(Math.round(from.x), Math.round(from.y), fx.key, 0)
          .setOrigin(fx.origin.x / fx.w, fx.origin.y / fx.h)
          .setScale(scale).setDepth(5000);
        if (p.pierce) attachPiercingTrail(sprite);
        this.fieldsFireballs.set(p.id, { sprite, from: { ...from }, frameMs: fx.frameMs, frameCount: fx.frameCount, barrel });
      } else if (ev.type === 'projectile-expire') {
        this.fieldsFireballs.get(ev.projectileId)?.sprite.destroy();
        this.fieldsFireballs.delete(ev.projectileId);
      } else if (ev.type === 'hit') {
        if (ev.projectileId !== undefined && !enc.projectiles.some((p) => p.id === ev.projectileId && p.pierce)) {
          this.fieldsFireballs.get(ev.projectileId)?.sprite.destroy();
          this.fieldsFireballs.delete(ev.projectileId);
        }
        if (!onFields || (ev.hpLost === 0 && ev.blocked)) continue;
        const target = enc.actors.find((a) => a.id === ev.target);
        if (target) {
          if (target.team !== 'hero' && (ev.elementPct ?? 100) > 100) this.onElementalAdvantageHit?.();
          this.triggerHitReactionFor(this.fieldsViews, enc, ev);
          const p = project(this.projection, target.pos);
          const iconOffset = target.team === 'hero' && ATTACK_ICONS[target.id] ? SKILL_ICON_POPUP_OFFSET * 0.5 : 0;
          const y = p.y - 28 - iconOffset;
          this.spawnHitPopup(p.x, y, ev, target.team);
        }
      }
    }

    if (this.fieldsEnc.pendingDrops.length > 0) {
      const dropped = this.fieldsEnc.pendingDrops.splice(0, this.fieldsEnc.pendingDrops.length);
      for (const fn of this.fieldsDropListeners) fn(dropped);
      if (onFields) {
        for (const d of dropped) this.spawnLootPopups(d);
      }
    }

    const xpTroopIds = Object.keys(this.fieldsEnc.pendingXpByTroop);
    if (xpTroopIds.length > 0 || this.fieldsEnc.pendingXp > 0) {
      const xpByTroop = this.fieldsEnc.pendingXpByTroop;
      this.fieldsEnc.pendingXp = 0;
      this.fieldsEnc.pendingXpByTroop = {};
      if (xpTroopIds.length > 0) {
        for (const fn of this.fieldsXpListeners) fn(xpByTroop);
      }
    }

    if (this.fieldsEnc.pendingXpPopups.length > 0) {
      const xpPopups = this.fieldsEnc.pendingXpPopups.splice(0, this.fieldsEnc.pendingXpPopups.length);
      if (onFields) {
        for (const xpEv of xpPopups) this.spawnXpPopup(xpEv.pos, xpEv.xp, xpEv.isBoss);
      }
    }

    const hadBossDefeat = this.fieldsEnc.pendingBossDefeats.length > 0;
    if (this.fieldsEnc.pendingKills > 0 || hadBossDefeat) {
      const kills = this.fieldsEnc.pendingKills;
      const monsterKills = this.fieldsEnc.pendingMonsterKills;
      this.fieldsEnc.pendingKills = 0;
      this.fieldsEnc.pendingMonsterKills = {};
      for (const fn of this.fieldsKillListeners) {
        fn({
          mapId: this.fieldsEnc.mapId,
          stage: this.fieldsEnc.stage,
          kills,
          monsterKills,
          bossDefeated: hadBossDefeat,
          deployed: fieldParty(this.fieldsEnc).map((actor) => actor.id),
        });
      }
    }

    if (hadBossDefeat) {
      this.fieldsEnc.pendingBossDefeats.splice(0, this.fieldsEnc.pendingBossDefeats.length);
      if (onFields) {
        for (const a of enc.actors) {
          if (a.team === 'hero' && a.hp > 0 && a.state !== 'dead') {
            const p = project(this.projection, a.pos);
            this.spawnMvpPopup(p.x, p.y - 46);
          }
        }
      }
    }
  }

  private spawnXpPopup(pos: { gx: number; gy: number }, amount: number, isBoss: boolean): void {
    if (amount <= 0) return;
    const p = project(this.projection, pos);
    const x = Math.round(p.x);
    const y = Math.round(p.y - 34);
    const spec = formatXpPopup(amount, isBoss, 11);
    const box = createXpPopupContainer(this, x, y, spec, 5050);
    const duration = xpPopupTotalMs(spec);
    this.tweens.addCounter({
      from: 0,
      to: duration,
      duration,
      onUpdate: (tw) => {
        if (!box.scene) return;
        const frame = sampleXpPopupFrame(tw.getValue() ?? 0, spec);
        box.setVisible(frame.visible)
          .setPosition(x, Math.round(y + frame.offsetY))
          .setScale(frame.scale)
          .setAlpha(frame.alpha);
      },
      onComplete: () => box.destroy(),
    });
  }

  private spawnMvpPopup(x: number, y: number): void {
    if (!this.textures.exists('mvp-burst')) return;
    const w = 44;
    const h = Math.round(w * (66 / 87));
    const img = this.add.image(Math.round(x), Math.round(y), 'mvp-burst')
      .setDisplaySize(w, h)
      .setOrigin(0.5, 1)
      .setDepth(5100)
      .setScale(0.6);
    this.tweens.add({
      targets: img,
      scaleX: w / 87,
      scaleY: h / 66,
      duration: 180,
      ease: 'Back.easeOut',
    });
    this.tweens.add({
      targets: img,
      y: Math.round(y) - 24,
      alpha: 0,
      delay: 350,
      duration: 1200,
      ease: 'Cubic.easeOut',
      onComplete: () => img.destroy(),
    });
  }

  private triggerHitReactionFor(
    views: Map<string, ActorView>,
    enc: { actors: readonly { id: string; pos: { gx: number; gy: number } }[] },
    ev: { t: number; target: string; attacker?: string; hpLost: number; critical?: boolean },
  ): void {
    if (ev.hpLost <= 0) return;
    const view = views.get(ev.target);
    const target = enc.actors.find((a) => a.id === ev.target);
    if (!view || !target) return;
    const tg = project(this.projection, target.pos);
    const attacker = ev.attacker ? enc.actors.find((a) => a.id === ev.attacker) : undefined;
    const ag = attacker ? project(this.projection, attacker.pos) : null;
    view.triggerHitReaction(ev.t, ag ? tg.x - ag.x : 0, ag ? tg.y - ag.y : 0, Boolean(ev.critical));
  }

  private animateBouncyPopup(
    obj: Phaser.GameObjects.Text | Phaser.GameObjects.Container,
    x0: number,
    y0: number,
    critical: boolean,
    baseAlpha = 1,
  ): void {
    const seq = this.popupBounceSeq++;
    const dir = seq % 2 === 0 ? 1 : -1;
    const spread = 18 + ((seq * 11) % 14);
    const vx = dir * (critical ? spread * 1.15 : spread);
    const vy = critical ? -105 : -82;
    const gravity = 240;
    const punch = critical ? 1.4 : 1.22;
    const duration = critical ? 900 : 850;
    const holdMs = 200;
    const fadeMs = duration - holdMs;
    this.tweens.addCounter({
      from: 0,
      to: duration,
      duration,
      onUpdate: (tw) => {
        if (!obj.scene) return;
        const ageMs = tw.getValue() ?? 0;
        const sec = ageMs / 1000;
        const bx = x0 + vx * sec;
        const by = y0 + vy * sec + 0.5 * gravity * sec * sec;
        const popT = Math.min(1, ageMs / 140);
        const scale = popT < 0.45
          ? 0.78 + (punch - 0.78) * (popT / 0.45)
          : punch - (punch - 1) * ((popT - 0.45) / 0.55);
        const fade = Math.max(0, ageMs - holdMs) / fadeMs;
        obj.setPosition(Math.round(bx), Math.round(by)).setScale(scale).setAlpha(baseAlpha * Math.max(0, 1 - fade));
      },
      onComplete: () => obj.destroy(),
    });
  }

  private spawnHitPopup(
    x: number,
    y: number,
    ev: {
      t?: number;
      attacker?: string;
      target?: string;
      skillId?: string;
      hpLost: number;
      critical?: boolean;
      element?: Element;
      elementPct?: number;
    },
    targetTeam: Team,
  ): void {
    const spec = formatDamagePopup({
      hpLost: ev.hpLost,
      targetTeam,
      critical: ev.critical,
      element: ev.element,
      elementPct: ev.elementPct,
      baseFontSize: ev.critical ? 16 : 14,
    });
    const comboStep = ev.t !== undefined && ev.attacker && ev.target
      ? this.comboTracker.record({
          t: ev.t,
          attacker: ev.attacker,
          target: ev.target,
          targetTeam,
          skillId: ev.skillId,
          hpLost: ev.hpLost,
          critical: ev.critical,
          elementPct: ev.elementPct,
        })
      : { displayAtMs: 0, delayMs: 0 };

    const show = () => {
      if (!this.scene?.isActive()) return;
      if (spec.kind === 'immune') {
        this.spawnFloatingText(x, y, spec.text, spec.color);
      } else if (spec.kind === 'crit') {
        this.spawnCritPopup(x, y, spec);
      } else {
        this.spawnDamagePopup(x, y, spec);
      }
      if (comboStep.combo) {
        this.updateOverworldComboPopup(
          comboStep.combo.comboId,
          x,
          y - 24,
          comboStep.combo.totalDamage,
          comboStep.combo.hitCount,
          comboStep.combo.anyCrit,
        );
      }
    };

    if (comboStep.delayMs > 0) {
      this.time.delayedCall(comboStep.delayMs, show);
    } else {
      show();
    }
  }

  private updateOverworldComboPopup(
    comboId: number,
    x: number,
    y: number,
    totalDamage: number,
    hitCount: number,
    anyCrit: boolean,
  ): void {
    const spec = formatComboPopup(totalDamage, hitCount, anyCrit, 14);
    const rx = Math.round(x);
    const ry = Math.round(y);
    let entry = this.comboPopups.get(comboId);
    if (!entry) {
      const style = (size: number, color: string): Phaser.Types.GameObjects.Text.TextStyle => ({
        fontFamily: 'Georgia, serif',
        fontSize: `${size}px`,
        fontStyle: 'bold',
        color,
        stroke: '#090b12',
        strokeThickness: size >= 16 ? 4 : 3,
      });
      const totalObj = this.add.text(0, 0, spec.totalText, style(spec.totalFontSize, spec.totalColor))
        .setOrigin(0.5, 1);
      const hitsObj = this.add.text(0, -spec.totalFontSize - 2, spec.hitsText, style(spec.labelFontSize, spec.labelColor))
        .setOrigin(0.5, 1);
      const container = this.add.container(rx, ry, [totalObj, hitsObj]).setDepth(5002);
      entry = { container, totalObj, hitsObj };
      this.comboPopups.set(comboId, entry);
    } else {
      entry.totalObj.setText(spec.totalText).setColor(spec.totalColor);
      entry.hitsObj.setText(spec.hitsText);
      entry.tween?.stop();
    }

    const duration = COMBO_HOLD_MS + COMBO_FADE_MS;
    const targetEntry = entry;
    targetEntry.tween = this.tweens.addCounter({
      from: 0,
      to: duration,
      duration,
      onUpdate: (tw) => {
        if (!targetEntry.container.scene) return;
        const frame = sampleComboPopupFrame(tw.getValue() ?? 0);
        targetEntry.container
          .setPosition(rx, Math.round(ry + frame.offsetY))
          .setScale(frame.scale)
          .setAlpha(frame.alpha);
      },
      onComplete: () => {
        if (this.comboPopups.get(comboId) === targetEntry) {
          this.comboPopups.delete(comboId);
        }
        targetEntry.container.destroy();
      },
    });
  }

  private spawnDamagePopup(x: number, y: number, spec: DamagePopupSpec): void {
    const label = this.add.text(Math.round(x), Math.round(y), spec.text, {
      fontFamily: 'Georgia, serif',
      fontSize: `${spec.fontSize}px`,
      fontStyle: 'bold',
      color: spec.color,
      stroke: '#090b12',
      strokeThickness: 3,
    }).setOrigin(0.5).setDepth(5000).setAlpha(spec.alpha);
    this.animateBouncyPopup(label, Math.round(x), Math.round(y), false, spec.alpha);
  }

  private spawnCritPopup(x: number, y: number, spec: DamagePopupSpec): void {
    const style = (size: number, color: string): Phaser.Types.GameObjects.Text.TextStyle => ({
      fontFamily: 'Georgia, serif',
      fontSize: `${size}px`,
      fontStyle: 'bold',
      color,
      stroke: '#090b12',
      strokeThickness: 3,
    });
    const num = this.add.text(0, 0, spec.text, style(spec.fontSize, spec.color)).setOrigin(0.5, 0.5);
    const crit = this.add.text(0, 0, 'CRIT', style(9, '#fff4dc')).setOrigin(0.5, 1);
    const groupW = Math.max(num.width, crit.width);
    const burstW = Math.max(40, Math.ceil((groupW + 10) / 0.6));
    const burstH = Math.round(burstW * (60 / 70));
    const cy = -Math.round(burstH / 2);
    const burst = this.add.image(0, cy, 'crit-burst').setDisplaySize(burstW, burstH).setOrigin(0.5, 0.5);
    num.setPosition(0, cy + 4);
    crit.setPosition(0, Math.round(cy + 4 - num.height / 2 + 4));
    const box = this.add.container(Math.round(x), Math.round(y), [burst, num, crit]).setDepth(5000).setAlpha(spec.alpha);
    this.animateBouncyPopup(box, Math.round(x), Math.round(y), true, spec.alpha);
  }

  private spawnLootPopups(ev: FieldDropEvent): void {
    const enc = this.fieldsEnc?.encounter;
    if (!enc) return;
    const p = project(this.projection, ev.pos);
    const spread = 18;
    ev.drops.forEach((drop, idx) => {
      const offsetX = ev.drops.length > 1 ? (idx - (ev.drops.length - 1) / 2) * spread : 0;
      const offsetY = ev.drops.length > 1 && idx % 2 === 1 ? 4 : 0;
      const gx = p.x + offsetX;
      const gy = p.y + offsetY;
      const itemY = gy + (LOOT_BEACONS.itemAnchor.y - LOOT_BEACONS.groundAnchor.y);
      const bKey = lootBeaconKey(beaconRarityForDrop(drop.rarity));
      const beacon = this.textures.exists(bKey)
        ? this.add.sprite(Math.round(gx), Math.round(gy), bKey, 0)
          .setOrigin(
            LOOT_BEACONS.groundAnchor.x / LOOT_BEACONS.frameWidth,
            LOOT_BEACONS.groundAnchor.y / LOOT_BEACONS.frameHeight,
          )
          .setDepth(4998)
        : null;
      const texKey = `item-${drop.itemId}`;
      const icon = this.textures.exists(texKey)
        ? this.add.image(Math.round(gx), Math.round(itemY), texKey)
          .setDisplaySize(16, 16)
          .setOrigin(0.5, 0.5)
          .setDepth(4999)
        : null;
      this.fieldsLootDrops.push({ icon, beacon, t0: enc.timeMs, from: { x: gx, y: itemY } });
    });
  }

  private updateFieldsLootDrops(): void {
    const enc = this.fieldsEnc?.encounter;
    if (!enc || this.fieldsLootDrops.length === 0) return;
    const FLOOR_WAIT_MS = 1500;
    const COLLECT_FLIGHT_MS = 400;
    const now = enc.timeMs;
    this.fieldsLootDrops = this.fieldsLootDrops.filter((d) => {
      const age = now - d.t0;
      if (age < FLOOR_WAIT_MS) {
        if (d.beacon) {
          d.beacon.setFrame(Math.floor(age / LOOT_BEACONS.frameMs) % LOOT_BEACONS.frameCount);
        }
        return true;
      }
      if (d.beacon) {
        d.beacon.destroy();
        d.beacon = null;
      }
      if (!d.icon) return false;
      const k = Math.min(1, (age - FLOOR_WAIT_MS) / COLLECT_FLIGHT_MS);
      if (k >= 1) {
        d.icon.destroy();
        return false;
      }
      let target = d.targetId ? enc.actors.find((a) => a.id === d.targetId) : undefined;
      if (!target) {
        let bestDist = Infinity;
        for (const a of enc.actors) {
          if (a.team !== 'hero' || a.hp <= 0 || a.state === 'dead') continue;
          const ap = project(this.projection, a.pos);
          const dist = Math.hypot(ap.x - d.from.x, ap.y - d.from.y);
          if (dist < bestDist) { bestDist = dist; target = a; }
        }
        target ??= enc.actors.find((a) => a.team === 'hero');
        d.targetId = target?.id;
      }
      const tp = target ? project(this.projection, target.pos) : d.from;
      const toY = tp.y - 20;
      const x = d.from.x + (tp.x - d.from.x) * k;
      const y = d.from.y + (toY - d.from.y) * k - Math.sin(Math.PI * k) * 24;
      const size = Math.round(16 * (1 - 0.35 * k));
      d.icon.setPosition(Math.round(x), Math.round(y)).setDisplaySize(size, size);
      return true;
    });
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string): void {
    const label = this.add.text(Math.round(x), Math.round(y), text, {
      fontFamily: 'Georgia, serif',
      fontSize: '14px',
      fontStyle: 'bold',
      color,
      stroke: '#090b12',
      strokeThickness: 3,
    }).setOrigin(0.5).setDepth(5000);
    this.tweens.add({
      targets: label,
      y: y - 22,
      alpha: 0,
      duration: 850,
      ease: 'Cubic.easeOut',
      onComplete: () => label.destroy(),
    });
  }

  private overworldSpriteKey(sheet: string, action: 'idle' | 'walk', useClassAppearance = false): string {
    if (sheet === 'archer') return sheetKey('archer-cuff', action);
    if (sheet === 'ninja') return ninjaCuffKey(action);
    if (sheet === 'brawler') return brawlerBodyKey(action);
    if (sheet === 'crusader') return crusaderBodyKey(action);
    if (sheet === 'gunner') return gunnerBodyKey(action);
    if (sheet === 'reaper') return useClassAppearance ? reaperCuffBaseKey(action) : reaperCuffKey(action);
    if (sheet === 'dragoon') return dragoonBodyKey(action);
    if (sheet === 'samurai') return useClassAppearance ? samuraiBodyBaseKey(action) : samuraiBodyKey(action);
    if (sheet === 'aegis-sage') return aegisSageBodyKey(action);
    if (sheet === 'alchemist') return alchemistBodyKey(action);
    if (sheet === 'fencer') return fencerBodyKey(action);
    if (isLanternClass(sheet)) return lanternKey(sheet, 'body', action);
    return sheetKey(sheet, action);
  }

  private walkerGearKey(sheet: string, action: 'idle' | 'walk'): string {
    if (isLanternClass(sheet)) return lanternKey(sheet, 'equipment', action);
    if (sheet === 'dragoon') return dragoonHalberdKey(action);
    if (sheet === 'alchemist') return alchemistFlaskKey(action);
    if (sheet === 'aegis-sage') return aegisSageGrimoireKey(action);
    if (sheet === 'crusader') return crusaderMaceKey(action);
    if (sheet === 'reaper') return reaperScytheKey(action);
    if (sheet === 'ninja') return ninjaHandGearKey(action);
    if (sheet === 'fencer') return fencerHandGearKey(action);
    return sheetKey(sheet + '-wand', action);
  }

  private makePerson(sheet: string, walker: Walker, player: boolean, troopId = sheet, useClassAppearance = false): WalkerView {
    const shadow = this.add.ellipse(0, -1, 17, 7, 0x090912, 0.24);
    if (player) shadow.setStrokeStyle(1, 0xe4ba71, 0.9);
    const key = this.overworldSpriteKey(sheet, 'idle', useClassAppearance);
    const originY = sheet === 'merchant' ? 54 / 64 : (sheet === 'crusader' || sheet === 'gunner') ? 49 / 56 : sheet === 'reaper' ? 66 / 88 : sheet === 'dragoon' ? 72 / 96 : sheet === 'samurai' ? SAMURAI_ANIM.groundAnchor.y / SAMURAI_ANIM.frameSize.height
      : sheet === 'rogue' ? ROGUE_ANIM.groundAnchor.y / ROGUE_ANIM.frameSize.height
      : sheet === 'aegis-sage' ? AEGIS_SAGE_ANIM.groundAnchor.y / AEGIS_SAGE_ANIM.frameSize.height
      : sheet === 'alchemist' ? ALCHEMIST_ANIM.groundAnchor.y / ALCHEMIST_ANIM.frameSize.height
      : isLanternClass(sheet) ? LANTERN_KITS[sheet].anim.groundAnchor.y / LANTERN_KITS[sheet].anim.frameSize.height
      : sheet === 'fencer' ? FENCER_ANIM.groundAnchor.y / FENCER_ANIM.frameSize.height : 45 / 48;
    const sprite = this.add.sprite(0, 0, key, 0).setOrigin(0.5, originY);
    const view = this.add.container(0, 0, [shadow, sprite]);
    const person: WalkerView = {
      walker,
      view,
      sprite,
      sheet,
      troopId,
      useClassAppearance,
      castShadow: new ActorCastShadow(this, this.activeShadowStyle),
    };
    if (hasBlenderKit(sheet) || (useClassAppearance && (sheet === 'dragoon' || sheet === 'alchemist'))) {
      person.gear = this.add.sprite(0, 0, this.walkerGearKey(sheet, 'idle'), 0).setOrigin(0.5, originY);
      view.add(person.gear);
      if (sheet === 'crusader') {
        person.shield = this.add.sprite(0, 0, crusaderShieldKey('idle'), 0).setOrigin(0.5, originY);
        view.add(person.shield);
      }
    }
    if (sheet === 'samurai') {
      const main = this.add.sprite(0, 0, samuraiMainKatanaKey('idle'), 0).setOrigin(0.5, originY);
      const off = this.add.sprite(0, 0, samuraiOffKatanaKey('idle'), 0).setOrigin(0.5, originY);
      view.add([main, off]);
      person.katanas = { main, off };
    }
    this.drawPerson(person);
    return person;
  }

  private drawPerson({ walker, view, sprite, sheet, idleOffsetMs, katanas, gear, shield, troopId, npcArt, useClassAppearance, castShadow }: WalkerView): void {
    const p = project(this.projection, this.mapId === 'town' ? townWalkerGround(walker.pos) : walker.pos);
    if (npcArt) {
      const row = npcArt.rows.indexOf(walker.facing);
      sprite.setFrame(row * npcArt.clip.framesPerDirection + frameAt(npcArt.clip, this.time.now));
      view.setPosition(Math.round(p.x), Math.round(p.y));
      return;
    }
    const row = DIRECTIONS.indexOf(walker.facing);
    const walking = walker.walkMs > 0;
    const walkFrames = sheet === 'rogue' ? ROGUE_ANIM.clips.walk.framesPerDirection
      : sheet === 'ninja' || sheet === 'brawler' || sheet === 'crusader' || sheet === 'gunner' || sheet === 'reaper' || sheet === 'dragoon' || sheet === 'alchemist' || sheet === 'fencer' ? 6 : 4;
    const idle = TROOP_IDLE_SPRITES[sheet === 'lantern-warden' || sheet === 'crimson-knight' ? 'warden' : sheet]?.clip;
    const frame = walking
      ? row * walkFrames + Math.floor(walker.walkMs / 100) % walkFrames
      : idle ? row * idle.framesPerDirection + frameAt(idle, this.time.now + (idleOffsetMs ?? 0)) : row;
    const action = walking ? 'walk' : 'idle';
    const bodyKey = this.overworldSpriteKey(sheet, action, useClassAppearance);
    if (gear) {
      const clip = hasBlenderKit(sheet) ? blenderLoop(sheet, action) : undefined;
      const frameId = clip ? row * clip.framesPerDirection
        + frameAt(clip, walking ? walker.walkMs : this.time.now + (idleOffsetMs ?? 0)) : frame;
      const weapon = useClassAppearance ? undefined : this.walkerEquipment[troopId ?? sheet]?.weapon ?? this.walkerEquipment[sheet]?.weapon;
      sprite.setTexture(bodyKey, sheet === 'reaper' ? reaperBodyFrame(bodyKey, action, frameId) : frameId);
      gear.setTexture(resolveWeaponOverlayKey(weapon, sheet, action) ?? this.walkerGearKey(sheet, action), frameId);
      shield?.setTexture(resolveWeaponOverlayKey(weapon, sheet, action, true) ?? crusaderShieldKey(action), frameId);
    } else if (katanas) {
      const clip = SAMURAI_ANIM.clips[action];
      const index = frameAt(clip, walking ? walker.walkMs : this.time.now + (idleOffsetMs ?? 0));
      const samuraiFrame = SAMURAI_ANIM.rowOrder.indexOf(walker.facing) * clip.framesPerDirection + index;
      sprite.setTexture(bodyKey, samuraiFrame);
      katanas.main.setTexture(samuraiMainKatanaKey(action), samuraiFrame);
      katanas.off.setTexture(samuraiOffKatanaKey(action), samuraiFrame);
      const topHand = SAMURAI_CLIP_META[action].sockets[walker.facing][index].drawOrder[1];
      view.bringToTop(topHand === 'main' ? katanas.main : katanas.off);
    } else {
      sprite.setTexture(bodyKey, frame);
    }
    view.setPosition(Math.round(p.x), Math.round(p.y));
    castShadow?.sync({
      key: sprite.texture.key,
      frame: sprite.frame.name,
      x: p.x,
      y: p.y,
      originX: sprite.originX,
      originY: sprite.originY,
      scaleX: sprite.scaleX,
      scaleY: sprite.scaleY,
      flipX: sprite.flipX,
      visible: view.visible && sprite.visible,
      alpha: sprite.alpha * view.alpha,
    });
    // Home and Lanternhold order people in sortSceneDepths.
    if (this.mapId !== 'home' && this.mapId !== 'town') setDepthIfChanged(view, p.y + 1);
  }

  private sortSceneDepths(): void {
    if (this.mapId !== 'home' && this.mapId !== 'town') return;
    const entries: DepthEntry[] = this.mapId === 'home' ? this.homeView.getDepthEntries() : this.townView.getDepthEntries();
    if (this.raid && this.mapId === 'home') {
      for (const actor of this.raid.encounter.actors) {
        if (actor.state === 'gone') continue;
        const view = this.raidViews.get(actor.id);
        if (!view) continue;
        const g = project(this.projection, actor.pos);
        const tieY = actor.state === 'dead' ? g.y - 3 : g.y;
        entries.push({
          obj: view.container,
          dynamic: true,
          box: {
            minGx: actor.pos.gx - 0.15, maxGx: actor.pos.gx + 0.15,
            minGy: actor.pos.gy - 0.15, maxGy: actor.pos.gy + 0.15,
            tieY,
          },
        });
      }
    } else {
      for (const person of [...this.people, ...this.townsfolk]) {
        const pos = this.mapId === 'town' ? townWalkerGround(person.walker.pos) : person.walker.pos;
        const p = project(this.projection, pos);
        entries.push({
          obj: person.view,
          dynamic: true,
          box: {
            minGx: person.walker.pos.gx - 0.15, maxGx: person.walker.pos.gx + 0.15,
            minGy: person.walker.pos.gy - 0.15, maxGy: person.walker.pos.gy + 0.15,
            tieY: p.y + 1,
          },
        });
      }
    }
    // The full topological sort is O(n²) over every building, fence and crop. Statics never
    // move, so sort them once per layout and only slot the few moving entries in each frame.
    const statics: IsoBox[] = [];
    const staticObjs: DepthEntry['obj'][] = [];
    let sig = 0;
    for (const e of entries) {
      if (e.dynamic) continue;
      const b = e.box;
      statics.push(b);
      staticObjs.push(e.obj);
      sig = (sig * 31 + b.minGx * 7 + b.maxGx * 13 + b.minGy * 17 + b.maxGy * 19 + b.tieY) % 1e9;
    }
    const key = `${this.mapId}:${statics.length}:${sig}`;
    if (this.staticDepth?.sig !== key) this.staticDepth = { sig: key, ranks: sortIsoDepths(statics) };
    const { ranks } = this.staticDepth;
    for (let i = 0; i < staticObjs.length; i++) setDepthIfChanged(staticObjs[i], ranks[i]);
    this.rankedScenery = staticObjs;
    for (const e of entries) {
      if (e.dynamic) setDepthIfChanged(e.obj, placeAmongRanked(e.box, statics, ranks));
    }
  }

  private getFollowedFieldsHero(index: number) {
    return this.fieldsEnc?.encounter.actors.filter((actor) => !actor.summon && actor.team === 'hero' && actor.state !== 'gone')[index];
  }

  private prepareScenery(): void {
    this.culler.update();
    const targets: Phaser.GameObjects.Container[] = [];
    if (isWildMap(this.mapId)) {
      if (this.fieldsEnc) {
        for (const actor of this.fieldsEnc.encounter.actors) {
          if (actor.team !== 'hero' || actor.summon || actor.hp <= 0 || actor.state === 'gone') continue;
          const view = this.fieldsViews.get(actor.id);
          if (view) targets.push(view.container);
        }
      } else {
        for (const person of this.people) targets.push(person.view);
      }
    } else if (this.people[0]) {
      targets.push(this.people[0].view);
    }
    this.cutaway.update(targets, this.landscape, this.rankedScenery);
  }

  private drawLandscape(): void {
    for (const object of this.landscape) object.destroy();
    this.landscape = [];
    this.castShadowChunks = [];
    this.herbSprites.clear();
    this.interactiveStructures = [];
    this.culler.clear();
    if (this.mapId === 'home') return;
    // Flat ground is baked into chunks in depth order: tiles (-100), ponds (-96), contact shadows (-90).
    // Skewed silhouette cast shadows bake into their own chunks (-92) so night can soften them cleanly.
    const bio = getBiomeAtmosphere(this.mapId);
    const tiles: GroundPiece[] = [];
    const ponds: GroundPiece[] = [];
    this.ground = [];
    this.castShadows = [];
    const tileKey = `${this.mapId}-tiles`;
    const rows = terrainRows[this.mapId] ?? {};
    for (const tile of this.map.tiles) {
      // Lanternhold is fully open; the river art covers its own cells.
      if (this.map.town?.waterArt.has(cellKey(tile))) continue;
      const { x, y } = project(this.projection, cellCenter(tile.gx, tile.gy));
      tiles.push({ kind: 'frame', key: tileKey, frame: (rows[tile.ground] ?? 0) * 4 + tile.variant, x: x - 32, y: y - 16, width: 64, height: 32 });
      const anchored = tile.prop ? steppePropOrigins[tile.prop] : undefined;
      if (tile.prop && anchored) {
        const img = this.add.image(x, y, `map-prop-${tile.prop}`)
          .setOrigin(anchored.x, anchored.y).setFlipX(tile.flipped).setDepth(y);
        if (anchored.shadow) {
          this.groundShadow(x, y + 1, Math.round(anchored.shadow * 0.85), Math.round(anchored.shadow * 0.34), bio.shadowColor, bio.contactAlpha);
          this.addCastSilhouette(img, bio.shadowColor, bio.castAlpha);
        }
        this.landscape.push(img);
      } else if (tile.prop) {
        this.groundShadow(x, y + 1, 36, 14, bio.shadowColor, bio.contactAlpha);
        // The oak art has 8 px of empty space below its roots.
        const lift = tile.prop === 'oak' ? 15 : 7;
        const img = this.add.image(x, y + lift, `map-prop-${tile.prop}`)
          .setOrigin(0.5, 1).setFlipX(tile.flipped).setDepth(y);
        this.addCastSilhouette(img, bio.shadowColor, bio.castAlpha);
        this.landscape.push(img);
      }
    }
    // Multi-cell scenery (Emberstead Fields' ponds, Sunscar Steppe's oases), painted on the ground.
    for (const f of this.map.features ?? []) {
      const c = project(this.projection, { gx: f.at.gx + f.w / 2, gy: f.at.gy + f.h / 2 });
      if (f.kind === 'ice-lake') {
        // Ice lakes may be scaled (the Frostveil Town pond), so they are drawn rather than baked.
        this.landscape.push(this.add.image(Math.round(c.x), Math.round(c.y), 'frostveil-ice-lake')
          .setOrigin(0.5, 0.5).setScale(f.scale ?? 1).setDepth(-96));
        continue;
      }
      const key = f.kind === 'oasis' ? 'steppe-oasis' : f.kind === 'gloam-pool' ? 'gloam-pool' : 'fields-pond';
      const { width, height } = this.textures.getFrame(key);
      ponds.push({ kind: 'frame', key, x: Math.round(c.x) - width / 2, y: Math.round(c.y) - height / 2, width, height });
    }
    this.drawStructures();
    this.landscape.push(...bakeGround(this, [...tiles, ...ponds, ...this.ground], -100, this.magnifiedFilters));
    this.castShadowChunks = bakeGround(this, this.castShadows, -92, this.magnifiedFilters);
    this.landscape.push(...this.castShadowChunks);
    this.ground = [];
    this.castShadows = [];
    for (const object of this.landscape) this.culler.add(object);
    // Lanternhold no longer has locked districts.
  }

  /** A soft contact shadow, baked into the ground chunks. */
  private groundShadow(x: number, y: number, width: number, height: number, color: number, alpha = 0.22): void {
    this.ground.push({ kind: 'ellipse', x, y, width, height, color, alpha });
  }

  /** A skewed sprite-silhouette cast shadow, baked into the cast shadow chunk pass. */
  private addCastSilhouette(
    sprite: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite,
    color: number,
    alpha: number,
  ): void {
    this.castShadows.push({
      kind: 'silhouette',
      key: sprite.texture.key,
      frame: sprite.frame?.name,
      x: sprite.x,
      y: sprite.y,
      originX: sprite.originX,
      originY: sprite.originY,
      scaleX: sprite.scaleX,
      scaleY: sprite.scaleY,
      flipX: sprite.flipX,
      color,
      alpha,
    });
  }

  /** Show each herb plot's current stage (or hide it as bare soil), swaying within that stage's row. */
  private syncHerbPlots(nowMs: number): void {
    if (!this.herbSprites.size) return;
    const herb = herbCropKit['herb-crop'];
    const rows = herb.rowOrder as string[];
    const stages = herbPlots(this.siteWorkers, this.map, nowMs);
    for (const [key, plot] of this.herbSprites) {
      const stage = stages.get(key) ?? null;
      if (stage === plot.stage) continue;
      plot.stage = stage;
      if (!stage) { plot.sprite.stop().setVisible(false); continue; }
      const first = rows.indexOf(stage) * herb.framesPerState;
      const anim = `steppe-crop-${stage}`;
      if (!this.anims.exists(anim)) {
        this.anims.create({
          key: anim, repeat: -1,
          frames: herb.durationMs.map((duration, i) => ({ key: 'town-herb', frame: first + i, duration })),
        });
      }
      plot.sprite.setVisible(true).play(anim).anims.setProgress(plot.phase);
    }
  }

  /** Steppe Town's enlarged buildings, fences, stalls, wells, crops and farm names. */
  private drawStructures(): void {
    const herb = herbCropKit['herb-crop'];
    const bio = getBiomeAtmosphere(this.mapId);
    for (const s of this.map.structures ?? []) {
      const scale = s.scale ?? 1;
      const center = project(this.projection, { gx: s.at.gx + s.w / 2, gy: s.at.gy + s.h / 2 });
      const cx = Math.round(center.x);
      const cy = Math.round(center.y);
      const building = createBuildingSprite(this, s.kind, cx, cy, scale, false);
      if (building) {
        // A faint sun-bleached tint settles the Emberstead stonework into the steppe palette.
        building.setFlipX(!!s.flipped).setTint(0xfff1dc)
          .setDepth(center.y + (s.w + s.h) * this.projection.halfH / 2);
        this.addCastSilhouette(building, bio.shadowColor, bio.castAlpha);
        this.landscape.push(building);
        if (s.kind === 'tool-shop' || s.kind === 'blacksmith-forgery' || s.kind === 'alchemy-house') {
          this.interactiveStructures.push({ kind: s.kind, at: s.at, w: s.w, h: s.h, sprite: building });
        }
        continue;
      }
      switch (s.kind) {
        case 'wood-fence': case 'stone-fence': {
          const fence = this.add.image(cx, cy + 9, `home-${s.kind}${s.facing === 1 ? '-turn' : ''}`)
            .setOrigin(0.5, 1).setScale(scale).setDepth(center.y + 9);
          this.addCastSilhouette(fence, bio.shadowColor, bio.castAlpha);
          this.landscape.push(fence);
          break;
        }
        case 'stall': case 'well': {
          this.groundShadow(cx, cy + 1, 36 * scale, 14 * scale, bio.shadowColor, bio.contactAlpha);
          const prop = this.add.image(cx, cy + 7, `map-prop-${s.kind}`)
            .setOrigin(0.5, 1).setFlipX(!!s.flipped).setScale(scale).setDepth(center.y + 7);
          this.addCastSilhouette(prop, bio.shadowColor, bio.castAlpha);
          this.landscape.push(prop);
          break;
        }
        case 'crop': {
          // Herb plots start bare: they are sown and grow only while a rented farmer works the
          // field (`syncHerbPlots`). The crop's authored stage is unused.
          const crop = this.add.sprite(cx, cy + 4, 'town-herb', 0)
            .setOrigin(herb.groundAnchor.x / herb.frameSize.width, herb.groundAnchor.y / herb.frameSize.height)
            .setScale(scale).setDepth(center.y).setVisible(false);
          this.herbSprites.set(cellKey(s.at), { sprite: crop, stage: null, phase: ((s.at.gx * 97 + s.at.gy * 53) % 100) / 100 });
          this.landscape.push(crop);
          break;
        }
        case 'scenery': {
          const origin = s.art ? sceneryOrigins[s.art] : undefined;
          if (!origin) break;
          // Boardwalks are a walking surface: above the bog tiles, beneath everyone on them.
          const walk = s.art === 'wooden-swamp-boardwalk';
          const key = sceneryKey(s.art!);
          const art = this.add.sprite(cx, cy, key, 0)
            .setOrigin(origin.x, origin.y).setFlipX(!!s.flipped).setScale(scale)
            .setDepth(walk ? -94 : center.y);
          // Frostveil buildings loop their 5-frame idle strips (smoke, lanterns, banners).
          const idle = s.art!.startsWith('frostveil-town/')
            ? frostveilBuildings[s.art!.slice('frostveil-town/'.length) as keyof typeof frostveilBuildings]?.idle : undefined;
          if (idle) {
            if (!this.anims.exists(key)) {
              this.anims.create({ key, repeat: -1, frames: idle.durationMs.map((duration, frame) => ({ key, frame, duration })) });
            }
            art.play(key).anims.setProgress(((s.at.gx * 37 + s.at.gy * 11) % 100) / 100);
          }
          if (!walk) {
            this.addCastSilhouette(art, bio.shadowColor, bio.castAlpha);
          }
          // Register warm light pools for outdoor lanterns, braziers, and glowing flora
          const artName = s.art!;
          if (artName.includes('lantern-post')) {
            this.atmosphere?.addLight(cx, cy - 36 * scale, 64 * scale, 0xffc864, cy + 2);
          } else if (artName.includes('trail-brazier')) {
            this.atmosphere?.addLight(cx, cy - 22 * scale, 72 * scale, 0xffa84c, cy + 2);
          } else if (artName.includes('glowing-toadstools')) {
            this.atmosphere?.addLight(cx, cy - 6 * scale, 42 * scale, 0x6ef5c6, cy + 2);
          }
          this.landscape.push(art);
          break;
        }
        case 'oak': {
          // A full-grown oak from the gathering kit (first frame of its full row).
          const oak = herbCropKit['oak-tree'];
          const frame = oak.rowOrder.indexOf('full') * oak.framesPerState;
          this.groundShadow(cx, cy + 4, 40, 16, bio.shadowColor, bio.contactAlpha);
          const oakSprite = this.add.sprite(cx, cy + 6, 'town-oak', frame)
            .setOrigin(oak.groundAnchor.x / oak.frameSize.width, oak.groundAnchor.y / oak.frameSize.height)
            .setDepth(center.y + 6);
          this.addCastSilhouette(oakSprite, bio.shadowColor, bio.castAlpha);
          this.landscape.push(oakSprite);
          break;
        }
        default: break;
      }
    }
    for (const label of this.map.labels ?? []) {
      const c = project(this.projection, label.at);
      this.landscape.push(this.add.text(Math.round(c.x), Math.round(c.y), label.text, {
        fontFamily: 'Georgia, serif', fontSize: '15px', color: '#f1d9a8', stroke: '#08090d', strokeThickness: 3,
      }).setOrigin(0.5, 1).setDepth(50_000));
    }
  }

  private reportTownGoods(): void {
    if (!this.townGoodsListener || this.townGoodsSaving || Date.now() < this.townSaveRetryAt) return;
    const workerItems: Record<string, Partial<Record<GoodsId, number>>> = {};
    const rests: Record<string, WorkerRest> = {};
    const ev = this.townWork.events;
    const end = ev.length;
    for (let i = this.townGoodsSeen; i < end; i++) {
      const e = ev[i];
      if (e.type === 'goods') {
        const bucket = (workerItems[e.workerId] ??= {});
        bucket[e.item] = (bucket[e.item] ?? 0) + 1;
      } else if (e.type === 'rest') {
        rests[e.workerId] = e.rest;
      }
    }
    if (Object.keys(workerItems).length === 0 && Object.keys(rests).length === 0) {
      this.townGoodsSeen = end;
      return;
    }
    this.townGoodsSaving = true;
    void this.townGoodsListener(workerItems, rests)
      .then(() => { this.townGoodsSeen = end; })
      .catch(() => { this.townSaveRetryAt = Date.now() + 1000; })
      .finally(() => { this.townGoodsSaving = false; });
  }

  private syncArenaViews(): void {
    const enc = this.arenaView?.encounter ?? this.dummyTest?.encounter ?? this.bossRaid?.encounter;
    if (!enc) return;
    const wardenSkin = HERO_SKINS[0];
    const guardSkin = HERO_SKINS[1];
    const liveArenaIds = new Set(enc.actors.map((a) => a.id));
    for (const [id, view] of this.arenaViews) {
      if (!liveArenaIds.has(id)) {
        view.destroy();
        this.arenaViews.delete(id);
      }
    }
    for (const actor of enc.actors) {
      const fighter = this.arenaView?.fighters.find((entry) => entry.actor === actor);
      let view = this.arenaViews.get(actor.id);
      if (!view) {
        const scale = 1;
        view = actor.trainingDummy
          ? new ActorView(this, actor, null, null, actor.anim.id, scale, false)
          : actor.id === 'warden' || (this.arenaView && actor.anim.id === 'lantern-warden')
          ? new ActorView(this, actor, wardenSkin.grips as GripTable, wardenSkin.weapon, wardenSkin.sheetId, scale)
          : actor.bard
            ? new ActorView(this, actor, null, null, 'bard-cuff', scale)
            : actor.merchant
              ? new ActorView(this, actor, null, null, 'merchant-cuff', scale)
              : actor.rogue
                ? new ActorView(this, actor, null, null, 'rogue-cuff', scale)
                : (actor.ninja || actor.brawler || actor.crusader || actor.gunner || actor.reaper || actor.dragoon || actor.fencer || actor.samurai || actor.alchemist || actor.anim.id === 'aegis-sage' || isLanternClass(actor.anim.id) || actor.summon || actor.archer)
                  ? new ActorView(this, actor, null, null, actor.anim.id, scale)
                  : actor.caster
                    ? new ActorView(this, actor, CASTER_KITS[actor.caster].grips as GripTable, WANDS[actor.caster], casterSheetId(actor.caster), scale)
                    : actor.team === 'hero'
                      ? new ActorView(this, actor, guardSkin.grips as GripTable, guardSkin.weapon, guardSkin.sheetId, scale)
                      : new ActorView(this, actor, null, null, actor.anim.id, scale);
        if (fighter) view.showActiveHotkeys(actor, fighter.activeSkills);
        view.setShadowStyle(this.activeShadowStyle.color, this.activeShadowStyle.alpha);
        this.arenaViews.set(actor.id, view);
      }
      view.container.setVisible(actor.state !== 'gone');
      const pose = this.arenaView?.result && actor.state === 'dead'
        ? { ...actor, stateMs: clipLengthMs(actor.anim.clips.death) } : actor;
      const side = fighter?.side;
      view.sync(pose, this.projection, false, enc.timeMs, true, side === 'A' ? 0xefb16d : side === 'B' ? 0x8ecaf0 : undefined);
      const g = project(this.projection, actor.pos);
      setDepthIfChanged(view.container, actor.state === 'dead' ? g.y - 3 : g.y + 1);
    }
    this.updateArenaFireballs();
    this.arenaSkillFx?.sync(enc, Boolean(this.dummyTest || this.duelArena));
  }

  private updateArenaFireballs(): void {
    const enc = this.arenaView?.encounter ?? this.dummyTest?.encounter ?? this.bossRaid?.encounter;
    if (!enc) return;
    if (this.dummyTest) {
      for (const [id, { sprite }] of this.arenaFireballs) {
        if (enc.projectiles.some((p) => p.id === id)) continue;
        sprite.destroy();
        this.arenaFireballs.delete(id);
      }
    }
    for (const p of enc.projectiles) {
      const f = this.arenaFireballs.get(p.id);
      const target = enc.actors.find((a) => a.id === p.target);
      const endpoint = p.pierce?.end ?? p.groundAim ?? target?.pos;
      if (!f || !endpoint) continue;
      const remaining = Math.max(0, Math.hypot(endpoint.gx - p.pos.gx, endpoint.gy - p.pos.gy) - (p.pierce ? 0 : PROJECTILE.hitRadius));
      const k = p.travelled + remaining > 0 ? p.travelled / (p.travelled + remaining) : 1;
      const tg = project(this.projection, endpoint);
      const to = { x: tg.x, y: tg.y - (p.groundAim ? 0 : 20) };
      const { x, y, angle } = projectilePath(f.from, to, k, f.barrel, projectileArcPx(p.visual, this.projection.halfW));
      if (p.pierce) drawPiercingTrail(f.sprite, f.from, to, k, f.barrel);
      f.sprite.setPosition(Math.round(x), Math.round(y))
        .setRotation(angle)
        .setFrame(Math.floor(enc.timeMs / f.frameMs) % f.frameCount);
    }
  }

  private drainArenaEvents(): void {
    const enc = this.arenaView?.encounter ?? this.dummyTest?.encounter ?? this.bossRaid?.encounter;
    if (!enc) return;
    this.arenaSfx.sync(enc);
    for (; this.arenaConsumedEvents < enc.events.length; this.arenaConsumedEvents++) {
      const ev = enc.events[this.arenaConsumedEvents];
      if (ev.type === 'cast-release') {
        const p = enc.projectiles.find((x) => x.id === ev.projectileId);
        if (!p) continue;
        const shot = ev.archerShot ? archerShotSockets(ev.archerShot, this.projection, 1)
          : ev.gunnerShot && gunnerShotSockets(ev.gunnerShot, this.projection, 1);
        const from = shot?.muzzle ?? sageShotOrigin(ev.sageShot, this.projection, 1) ?? this.arenaViews.get(ev.caster)?.spellOrigin
          ?? project(this.projection, enc.actors.find((a) => a.id === ev.caster)!.pos);
        const barrel = shot && (ev.archerShot || ev.gunnerShot?.facing === 'nw' || ev.gunnerShot?.facing === 'ne')
          ? { angle: shot.angle, length: 10 } : undefined;
        const skillProj = resolveSkillProjectile(p.visual, p.weaponId, this.textures);
        const casterKind = p.kind === 'wizard' || p.kind === 'priest' ? p.kind : 'wizard';
        const baseProj = CASTER_KITS[casterKind].projectile;
        const fx = skillProj ? {
          key: skillProj.fx.key,
          w: skillProj.fx.frameSize.width,
          h: skillProj.fx.frameSize.height,
          frameCount: skillProj.fx.frameCount,
          frameMs: skillProj.fx.frameMs,
          origin: skillProj.fx.origin,
        } : {
          key: fireballKey(casterKind),
          w: baseProj.frameWidth,
          h: baseProj.frameHeight,
          frameCount: baseProj.frameCount,
          frameMs: baseProj.frameMs,
          origin: baseProj.origin,
        };
        // Skill projectile scales are authored for the 2x crypt; overworld actors draw at 1x.
        const scale = (skillProj ? skillProj.scale / ACTOR_SCALE : 1) * skillFxScale(ev.skillId ?? p.skillId);
        const sprite = this.add.sprite(Math.round(from.x), Math.round(from.y), fx.key, 0)
          .setOrigin(fx.origin.x / fx.w, fx.origin.y / fx.h)
          .setScale(scale).setDepth(5000);
        if (p.pierce) attachPiercingTrail(sprite);
        this.arenaFireballs.set(p.id, { sprite, from: { ...from }, frameMs: fx.frameMs, frameCount: fx.frameCount, barrel });
      } else if (ev.type === 'projectile-expire') {
        this.arenaFireballs.get(ev.projectileId)?.sprite.destroy();
        this.arenaFireballs.delete(ev.projectileId);
      } else if (ev.type === 'hit') {
        if (ev.projectileId !== undefined && !enc.projectiles.some((p) => p.id === ev.projectileId && p.pierce)) {
          this.arenaFireballs.get(ev.projectileId)?.sprite.destroy();
          this.arenaFireballs.delete(ev.projectileId);
        }
        if (ev.hpLost === 0 && ev.blocked) continue;
        const target = enc.actors.find((a) => a.id === ev.target);
        if (!target) continue;
        this.triggerHitReactionFor(this.arenaViews, enc, ev);
        const g = project(this.projection, target.pos);
        const iconOffset = target.team === 'hero' && ATTACK_ICONS[target.id] ? SKILL_ICON_POPUP_OFFSET * 0.5 : 0;
        const y = this.arenaView ? g.y - target.anim.groundAnchor.y - 30 : g.y - 28 - iconOffset;
        this.spawnHitPopup(g.x, y, ev, target.team);
      }
    }
  }

  private drawBossRaidAoes(): void {
    if (!this.bossRaid) return;
    if (!this.bossRaidAoeGfx) {
      this.bossRaidAoeGfx = this.add.graphics().setDepth(-50);
    }
    const g = this.bossRaidAoeGfx;
    g.clear();
    for (const aoe of this.bossRaid.activeAoes) {
      const c = project(this.projection, aoe.center);
      const rx = aoe.radius * this.projection.halfW;
      const ry = aoe.radius * this.projection.halfH;
      const progress = 1 - Math.max(0, Math.min(1, aoe.remainingMs / aoe.totalMs));
      g.lineStyle(2, 0xff5e57, 0.9);
      g.fillStyle(0xff4757, 0.16 + 0.18 * progress);
      g.fillEllipse(c.x, c.y, rx * 2, ry * 2);
      g.strokeEllipse(c.x, c.y, rx * 2, ry * 2);
      g.fillStyle(0xff6b81, 0.25);
      g.fillEllipse(c.x, c.y, rx * 2 * progress, ry * 2 * progress);
    }
  }

  private syncBossRaidDrops(dtMs: number): void {
    if (!this.bossRaid || (this.bossRaid.phase !== 'shower' && this.bossRaid.phase !== 'victory')) return;
    const raid = this.bossRaid;
    const pt = project(this.projection, raid.reliquaryPos);
    const cx = Math.round(pt.x);
    const cy = Math.round(pt.y);

    const spoils = buildBossSpoilsReveal(raid);
    const palette = spoils.highestRarity === 'mythic'
      ? { main: 0xff4d45, bright: 0xffc2b8 }
      : spoils.highestRarity === 'rare'
        ? { main: 0xf5c443, bright: 0xfff3b8 }
        : spoils.highestRarity === 'uncommon'
          ? { main: 0xc280ff, bright: 0xf0d4ff }
          : { main: 0x5bb8ff, bright: 0xc8f0ff };

    if (!this.bossReliquary && this.textures.exists(BOSS_RELIQUARY_ART.key)) {
      const fxGfx = this.add.graphics().setDepth(4997);
      const sprite = this.add.sprite(cx, cy, BOSS_RELIQUARY_ART.key, 0)
        .setOrigin(BOSS_RELIQUARY_ART.anchorX, BOSS_RELIQUARY_ART.anchorY)
        .setDepth(4999)
        .setInteractive({ useHandCursor: true });
      sprite.on('pointerdown', () => {
        if (openBossReliquary(raid)) {
          sound.play('hero_priest_radiant-windup');
          this.bossRaidTickListener?.(raid);
        }
      });
      this.bossReliquary = {
        sprite,
        fxGfx,
        lastPhase: '',
        slamSfxPlayed: false,
        burstSfxPlayed: false,
        particles: [],
      };
    }

    const rel = this.bossReliquary;
    if (!rel) return;

    const dt = Math.min(0.05, Math.max(0.001, dtMs / 1000));
    const tMs = raid.reliquaryElapsedMs;
    const rPhase = raid.phase === 'victory' ? 'victory' : raid.reliquaryPhase;

    if (rPhase !== rel.lastPhase) {
      if (rPhase === 'crack') {
        sound.play('hero_priest_radiant-windup');
      } else if (rPhase === 'open' && !rel.burstSfxPlayed) {
        rel.burstSfxPlayed = true;
        sound.play('hero_priest_radiant-impact');
        for (let i = 0; i < 24; i++) {
          const ang = -Math.PI * 0.12 - Math.random() * Math.PI * 0.76;
          const spd = 45 + Math.random() * 95;
          rel.particles.push({
            x: cx + (Math.random() - 0.5) * 18,
            y: cy - 22,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            life: 0.45 + Math.random() * 0.35,
            maxLife: 0.8,
            size: i % 3 === 0 ? 4 : 3,
            color: i % 3 === 0 ? 0xffffff : i % 2 === 0 ? palette.bright : palette.main,
          });
        }
      }
      rel.lastPhase = rPhase;
    }

    let frame = 0;
    let ox = 0;
    let oy = 0;
    let sx = 1;
    let sy = 1;
    let ringScale = 1;
    let ringAlpha = 0.7;
    let pillarW = 28;
    let pillarAlpha = 0.6;

    if (rPhase === 'drop') {
      const fallMs = RELIQUARY_DROP_MS * 0.48;
      if (tMs < fallMs) {
        const p = tMs / fallMs;
        oy = -135 * (1 - p * p);
        sx = 0.92;
        sy = 1.1;
        ringScale = 0.5 + 0.5 * p;
        ringAlpha = 0.2 + 0.4 * p;
        pillarAlpha = 0.2;
      } else {
        if (!rel.slamSfxPlayed) {
          rel.slamSfxPlayed = true;
          sound.play('ui_marks-gain');
          for (let i = 0; i < 12; i++) {
            const ang = (Math.PI * 2 * i) / 12;
            const spd = 24 + Math.random() * 34;
            rel.particles.push({
              x: cx + Math.cos(ang) * 12,
              y: cy + Math.sin(ang) * 6,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd * 0.45 - 6,
              life: 0.36 + Math.random() * 0.16,
              maxLife: 0.52,
              size: 3,
              color: i % 3 === 0 ? palette.main : 0x9b9384,
            });
          }
        }
        const b = Math.min(1, (tMs - fallMs) / (RELIQUARY_DROP_MS - fallMs));
        if (b < 0.5) {
          const s = Math.sin((b / 0.5) * Math.PI);
          sx = 1 + 0.18 * s;
          sy = 1 - 0.16 * s;
        }
        ringScale = 1 + 0.1 * Math.sin(b * Math.PI);
        ringAlpha = 0.85;
      }
    } else if (rPhase === 'idle') {
      const seq = [0, 1, 2, 1];
      frame = seq[Math.floor(tMs / 190) % seq.length];
      const pulse = 0.5 + 0.5 * Math.sin((tMs / 1000) * 4.5);
      ringScale = 0.98 + 0.05 * pulse;
      ringAlpha = 0.6 + 0.3 * pulse;
      pillarW = 24 + 10 * pulse;
      pillarAlpha = 0.55 + 0.3 * pulse;
      if (Math.random() < dt * 12) {
        rel.particles.push({
          x: cx + (Math.random() - 0.5) * 38,
          y: cy - 16 - Math.random() * 14,
          vx: (Math.random() - 0.5) * 8,
          vy: -(18 + Math.random() * 24),
          life: 0.55 + Math.random() * 0.35,
          maxLife: 0.9,
          size: 2,
          color: Math.random() < 0.35 ? palette.bright : palette.main,
        });
      }
    } else if (rPhase === 'crack') {
      const p = Math.min(1, tMs / RELIQUARY_CRACK_MS);
      frame = p < 0.45 ? 2 : 3;
      ox = Math.round(Math.sin(tMs * 0.08) * (2.5 + 4 * p));
      sx = 1 + 0.07 * p;
      sy = 1 + 0.07 * p;
      pillarW = 32 + 22 * p;
      pillarAlpha = 0.8 + 0.3 * p;
    } else if (rPhase === 'open') {
      const p = Math.min(1, tMs / RELIQUARY_OPEN_MS);
      frame = p < 0.2 ? 4 : p < 0.4 ? 5 : p < 0.85 ? 6 : 7;
      pillarW = 54;
      pillarAlpha = Math.max(0, 1 - p);
      ringAlpha = Math.max(0.25, 0.9 - p * 0.6);
    } else {
      frame = 7;
      pillarAlpha = 0.12;
      ringAlpha = 0.25;
      rel.sprite.disableInteractive();
    }

    rel.sprite
      .setFrame(frame)
      .setPosition(Math.round(cx + ox), Math.round(cy + oy))
      .setScale(sx, sy);

    rel.particles = rel.particles.filter((pt) => {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      return pt.life > 0;
    });

    const g = rel.fxGfx;
    g.clear();
    // Runic floor ring
    g.lineStyle(2, palette.main, ringAlpha);
    g.strokeEllipse(cx, cy - 2, 92 * ringScale, 46 * ringScale);
    g.lineStyle(1, palette.bright, ringAlpha * 0.75);
    g.strokeEllipse(cx, cy - 2, 78 * ringScale, 39 * ringScale);

    // Stepped vertical pixel light pillar
    if (pillarAlpha > 0.02) {
      const h = 220;
      g.fillStyle(palette.main, 0.2 * pillarAlpha);
      g.fillRect(Math.round(cx - pillarW / 2), cy - h, Math.round(pillarW), h - 4);
      g.fillStyle(palette.main, 0.35 * pillarAlpha);
      g.fillRect(Math.round(cx - pillarW * 0.28), cy - h, Math.round(pillarW * 0.56), h - 4);
      g.fillStyle(palette.bright, 0.5 * pillarAlpha);
      g.fillRect(Math.round(cx - pillarW * 0.12), cy - h, Math.round(pillarW * 0.24), h - 4);
    }

    // Pixel embers / burst particles
    for (const pt of rel.particles) {
      const a = Math.max(0, Math.min(1, pt.life / pt.maxLife));
      g.fillStyle(pt.color, a);
      g.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
    }
  }

  private updateGuildWarCrystal(): void {
    if (!this.guildWar) return;
    const { owner, pos } = this.guildWar.crystal;
    const pt = project(this.projection, pos);
    const sheet = owner === 'enemy' ? crystalSheetKey('purple') : crystalSheetKey('cyan');
    if (!this.guildWarCrystalAura) {
      this.guildWarCrystalAura = this.add.ellipse(pt.x, pt.y + 2, 130, 65, 0x9aa4b2, 0.14)
        .setStrokeStyle(1.5, 0x9aa4b2, 0.55)
        .setDepth(-85);
    }
    const auraColor = owner === 'player' ? 0x4deeea : owner === 'enemy' ? 0xff4d6d : 0x9aa4b2;
    this.guildWarCrystalAura.setPosition(pt.x, pt.y + 2).setFillStyle(auraColor, 0.16).setStrokeStyle(1.5, auraColor, 0.65);

    if (!this.guildWarCrystalSprite) {
      this.guildWarCrystalSprite = this.add.sprite(pt.x, pt.y, sheet, 0)
        .setOrigin(CRYSTAL_META.groundAnchor.x / 48, CRYSTAL_META.groundAnchor.y / 48)
        .setScale(2.5);
    }
    if (this.guildWarCrystalSprite.texture.key !== sheet) {
      this.guildWarCrystalSprite.setTexture(sheet, 0);
    }
    const frameDuration = typeof CRYSTAL_META.durationMs === 'number' ? CRYSTAL_META.durationMs : 1200;
    const frameIdx = Math.floor(this.guildWar.encounter.timeMs / (frameDuration / CRYSTAL_META.framesPerState)) % CRYSTAL_META.framesPerState;
    this.guildWarCrystalSprite
      .setPosition(pt.x, pt.y)
      .setFrame(frameIdx)
      .setTint(owner === 'neutral' ? 0xb4bec8 : owner === 'player' ? 0xffffff : 0xff9bb0)
      .setDepth(pt.y + 2);
  }

  private syncGuildWarViews(): void {
    if (!this.guildWar) return;
    const enc = this.guildWar.encounter;
    const wardenSkin = HERO_SKINS[0];
    const guardSkin = HERO_SKINS[1];
    const liveGwIds = new Set(enc.actors.map((a) => a.id));
    for (const [id, view] of this.guildWarViews) {
      if (!liveGwIds.has(id)) {
        view.destroy();
        this.guildWarViews.delete(id);
      }
    }
    for (const actor of enc.actors) {
      if (actor.id === 'crystal-seal') continue;
      let view = this.guildWarViews.get(actor.id);
      if (!view) {
        const scale = actor.boss ? 1.15 : 1;
        const baseId = actor.id.replace(/^enemy-/, '').replace(/-\d+$/, '');
        view = baseId === 'warden'
          ? new ActorView(this, actor, wardenSkin.grips as GripTable, wardenSkin.weapon, wardenSkin.sheetId, scale)
          : actor.bard
            ? new ActorView(this, actor, null, null, 'bard-cuff', scale)
            : actor.merchant
              ? new ActorView(this, actor, null, null, 'merchant-cuff', scale)
              : actor.rogue
                ? new ActorView(this, actor, null, null, 'rogue-cuff', scale)
                : (actor.ninja || actor.brawler || actor.crusader || actor.gunner || actor.reaper || actor.dragoon || actor.fencer || actor.samurai || actor.alchemist || actor.anim.id === 'aegis-sage' || isLanternClass(actor.anim.id) || actor.summon || actor.archer)
                  ? new ActorView(this, actor, null, null, actor.anim.id, scale)
                  : actor.caster
                    ? new ActorView(this, actor, CASTER_KITS[actor.caster].grips as GripTable, WANDS[actor.caster], casterSheetId(actor.caster), scale)
                    : actor.team === 'hero'
                      ? new ActorView(this, actor, guardSkin.grips as GripTable, guardSkin.weapon, guardSkin.sheetId, scale)
                      : new ActorView(this, actor, null, null, actor.anim.id, scale);
        view.setShadowStyle(this.activeShadowStyle.color, this.activeShadowStyle.alpha);
        this.guildWarViews.set(actor.id, view);
      }
      view.container.setVisible(actor.state !== 'gone');
      view.sync(actor, this.projection, false, enc.timeMs, true);
      const g = project(this.projection, actor.pos);
      setDepthIfChanged(view.container, actor.state === 'dead' ? g.y - 3 : g.y + 1);
    }
    this.updateGuildWarFireballs();
    this.guildWarSkillFx?.sync(enc);
  }

  private updateGuildWarFireballs(): void {
    if (!this.guildWar) return;
    const enc = this.guildWar.encounter;
    for (const p of enc.projectiles) {
      const f = this.guildWarFireballs.get(p.id);
      const target = enc.actors.find((a) => a.id === p.target);
      const endpoint = p.pierce?.end ?? p.groundAim ?? target?.pos;
      if (!f || !endpoint) continue;
      const remaining = Math.max(0, Math.hypot(endpoint.gx - p.pos.gx, endpoint.gy - p.pos.gy) - (p.pierce ? 0 : PROJECTILE.hitRadius));
      const k = p.travelled + remaining > 0 ? p.travelled / (p.travelled + remaining) : 1;
      const tg = project(this.projection, endpoint);
      const to = { x: tg.x, y: tg.y - (p.groundAim ? 0 : 20) };
      const { x, y, angle } = projectilePath(f.from, to, k, f.barrel, projectileArcPx(p.visual, this.projection.halfW));
      if (p.pierce) drawPiercingTrail(f.sprite, f.from, to, k, f.barrel);
      f.sprite.setPosition(Math.round(x), Math.round(y))
        .setRotation(angle)
        .setFrame(Math.floor(enc.timeMs / f.frameMs) % f.frameCount);
    }
  }

  private drainGuildWarEvents(): void {
    if (!this.guildWar) return;
    const enc = this.guildWar.encounter;
    this.guildWarSfx.sync(enc);
    if (this.guildWarStats) consumeBattleEvents(this.guildWarStats, enc.events);
    for (; this.guildWarConsumedEvents < enc.events.length; this.guildWarConsumedEvents++) {
      const ev = enc.events[this.guildWarConsumedEvents];
      if (ev.type === 'cast-release') {
        const p = enc.projectiles.find((x) => x.id === ev.projectileId);
        if (!p) continue;
        const shot = ev.archerShot ? archerShotSockets(ev.archerShot, this.projection, 1)
          : ev.gunnerShot && gunnerShotSockets(ev.gunnerShot, this.projection, 1);
        const from = shot?.muzzle ?? sageShotOrigin(ev.sageShot, this.projection, 1) ?? this.guildWarViews.get(ev.caster)?.spellOrigin
          ?? project(this.projection, enc.actors.find((a) => a.id === ev.caster)!.pos);
        const barrel = shot && (ev.archerShot || ev.gunnerShot?.facing === 'nw' || ev.gunnerShot?.facing === 'ne')
          ? { angle: shot.angle, length: 10 } : undefined;
        const skillProj = resolveSkillProjectile(p.visual, p.weaponId, this.textures);
        const casterKind = p.kind === 'wizard' || p.kind === 'priest' ? p.kind : 'wizard';
        const baseProj = CASTER_KITS[casterKind].projectile;
        const fx = skillProj ? {
          key: skillProj.fx.key,
          w: skillProj.fx.frameSize.width,
          h: skillProj.fx.frameSize.height,
          frameCount: skillProj.fx.frameCount,
          frameMs: skillProj.fx.frameMs,
          origin: skillProj.fx.origin,
        } : {
          key: fireballKey(casterKind),
          w: baseProj.frameWidth,
          h: baseProj.frameHeight,
          frameCount: baseProj.frameCount,
          frameMs: baseProj.frameMs,
          origin: baseProj.origin,
        };
        // Skill projectile scales are authored for the 2x crypt; overworld actors draw at 1x.
        const scale = (skillProj ? skillProj.scale / ACTOR_SCALE : 1) * skillFxScale(ev.skillId ?? p.skillId);
        const sprite = this.add.sprite(Math.round(from.x), Math.round(from.y), fx.key, 0)
          .setOrigin(fx.origin.x / fx.w, fx.origin.y / fx.h)
          .setScale(scale).setDepth(5000);
        if (p.pierce) attachPiercingTrail(sprite);
        this.guildWarFireballs.set(p.id, { sprite, from: { ...from }, frameMs: fx.frameMs, frameCount: fx.frameCount, barrel });
      } else if (ev.type === 'projectile-expire') {
        this.guildWarFireballs.get(ev.projectileId)?.sprite.destroy();
        this.guildWarFireballs.delete(ev.projectileId);
      } else if (ev.type === 'hit') {
        if (ev.projectileId !== undefined && !enc.projectiles.some((p) => p.id === ev.projectileId && p.pierce)) {
          this.guildWarFireballs.get(ev.projectileId)?.sprite.destroy();
          this.guildWarFireballs.delete(ev.projectileId);
        }
        if (ev.hpLost === 0 && ev.blocked) continue;
        const target = enc.actors.find((a) => a.id === ev.target);
        if (!target) continue;
        this.triggerHitReactionFor(this.guildWarViews, enc, ev);
        const g = project(this.projection, target.pos);
        const y = g.y - (target.id === 'crystal-seal' ? 54 : 28);
        this.spawnHitPopup(g.x, y, ev, target.team);
      }
    }
  }
}

/** setDepth always queues a display-list re-sort; skip it when nothing changed. */
function setDepthIfChanged(obj: { depth: number; setDepth(depth: number): unknown }, depth: number): void {
  if (obj.depth !== depth) obj.setDepth(depth);
}
