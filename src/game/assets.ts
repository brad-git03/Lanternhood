import { LANTERN_CLASSES, LANTERN_KITS, SKELETON_WARRIOR_ANIM, type LanternClass } from '../sim/class/lanternhood';
import { getEquipmentDef } from '../sim/equipment';
import dungeonRewardsConfig from '../sim/dungeonRewards.config.json';
import { AEGIS_SAGE_ANIM, AEGIS_SAGE_CLIPS, type AegisSageAction } from '../sim/class/aegisSage';
import type { Action, ActorAnimDef } from '../sim/clips';
import type { GripTable } from '../sim/animation';
import {
  WARDEN_ANIM, WIZARD_KIT, PRIEST_KIT, BARD_ANIM, MERCHANT_ANIM, ROGUE_ANIM,
  NINJA_ANIM, BRAWLER_ANIM, CRUSADER_ANIM, DRAGOON_ANIM, GUNNER_ANIM, REAPER_ANIM, SAMURAI_ANIM, ALCHEMIST_ANIM, ARCHER_ANIM, FENCER_ANIM,
  type FencerAction,
} from '../sim/class';
import type Phaser from 'phaser';
import { MONSTERS } from '../sim/monsters';

import roomUrl from '../../assets/generated/crypt-room-empty-world.png';
import veinUrl from '../../assets/generated/grave-iron-vein-world.png';
import swordUrl from '../../assets/characters/lantern-warden/modular/copper-short-sword.png';
import wardenIdle from '../../assets/characters/lantern-warden/modular/lantern-warden-body-idle-4dir.png';
import wardenWalk from '../../assets/characters/lantern-warden/modular/lantern-warden-body-walk-4dir.png';
import wardenAttack from '../../assets/characters/lantern-warden/modular/lantern-warden-body-attack-4dir.png';
import wardenDeath from '../../assets/characters/lantern-warden/modular/lantern-warden-body-death-4dir.png';
import skelIdle from '../../assets/monsters/crypt-skeleton/crypt-skeleton-idle-4dir.png';
import skelWalk from '../../assets/monsters/crypt-skeleton/crypt-skeleton-walk-4dir.png';
import skelAttack from '../../assets/monsters/crypt-skeleton/crypt-skeleton-attack-4dir.png';
import skelDeath from '../../assets/monsters/crypt-skeleton/crypt-skeleton-death-4dir.png';
import wardenGrips from '../../assets/characters/lantern-warden/modular/weapon-grips.json';
import crimsonSwordUrl from '../../assets/characters/crimson-knight/modular/crimson-steel-sword.png';
import crimsonIdle from '../../assets/characters/crimson-knight/modular/crimson-knight-body-idle-4dir.png';
import crimsonWalk from '../../assets/characters/crimson-knight/modular/crimson-knight-body-walk-4dir.png';
import crimsonAttack from '../../assets/characters/crimson-knight/modular/crimson-knight-body-attack-4dir.png';
import crimsonDeath from '../../assets/characters/crimson-knight/modular/crimson-knight-body-death-4dir.png';
import crimsonGrips from '../../assets/characters/crimson-knight/modular/weapon-grips.json';

import burstUrl from '../../assets/ui/critical-hit-burst.png';
import mvpUrl from '../../assets/ui/mvp.png';
import lootBeaconCommonUrl from '../../assets/ui/loot-beacons/loot-beacon-common.png';
import lootBeaconUncommonUrl from '../../assets/ui/loot-beacons/loot-beacon-uncommon.png';
import lootBeaconRareUrl from '../../assets/ui/loot-beacons/loot-beacon-rare.png';
import lootBeaconMythicUrl from '../../assets/ui/loot-beacons/loot-beacon-mythic.png';
import lootBeaconsMeta from '../../assets/ui/loot-beacons/loot-beacons.json';
import enchantChannelingUrl from '../../assets/ui/enchant/enchant-channeling.png';
import enchantChannelingMeta from '../../assets/ui/enchant/enchant-channeling.json';
import enchantSuccessUrl from '../../assets/ui/enchant/enchant-success.png';
import enchantSuccessMeta from '../../assets/ui/enchant/enchant-success.json';
import enchantFailedUrl from '../../assets/ui/enchant/enchant-failed.png';
import enchantFailedMeta from '../../assets/ui/enchant/enchant-failed.json';
import graveMarkUrl from '../../assets/ui/grave-mark.png';
import goldCoinUrl from '../../assets/ui/gold-coin.png';
import menuHomeIcon from '../../assets/ui/menu-icons/home-cartoon.png';
import menuMapIcon from '../../assets/ui/menu-icons/map-cartoon.png';
import menuRaidIcon from '../../assets/ui/menu-icons/raid-cartoon.png';
import menuTroopsIcon from '../../assets/ui/menu-icons/troops-cartoon.png';
import menuBagIcon from '../../assets/ui/menu-icons/bag-cartoon.png';
import menuShopIcon from '../../assets/ui/menu-icons/shop-cartoon.png';
import menuSummonIcon from '../../assets/ui/menu-icons/summon-cartoon.png';
import menuSettingsIcon from '../../assets/ui/menu-icons/settings-cartoon.png';
import menuEquipmentIcon from '../../assets/ui/menu-icons/equipment-cartoon.png';
import menuZoomIcon from '../../assets/ui/menu-icons/zoom-cartoon.png';
import menuBuilderIcon from '../../assets/ui/menu-icons/builder-cartoon.png';
import menuEyeIcon from '../../assets/ui/menu-icons/eye-cartoon.png';
import menuWorkerIcon from '../../assets/ui/menu-icons/worker-cartoon.png';
import wizardBodyIdle from '../../assets/characters/wizard/source/blender/out/wizard-body-idle-4dir.png';
import priestBodyIdle from '../../assets/characters/priest/source/blender/out/priest-body-idle-4dir.png';
import bardBodyIdle from '../../assets/generated/character-outlines/bard/modular/bard-body-idle-4dir.png';
import merchantBodyIdle from '../../assets/generated/character-outlines/merchant/modular/merchant-body-idle-4dir.png';
import rogueBodyIdle from '../../assets/characters/rogue/modular/rogue-body-idle-4dir.png';
import ninjaBodyIdle from '../../assets/characters/ninja/source/blender/out/ninja-body-idle-4dir.png';
import archerIdle from '../../assets/characters/archer/archer-idle-4dir.png';
import archerCuffIdle from '../../assets/characters/archer/archer-cuff-idle-4dir.png';
import swordSwingIcon from '../../assets/ui/skills/lantern-warden/sword-swing.png';
import temperedStrikeIcon from '../../assets/ui/skills/lantern-warden/tempered-strike.png';
import lanternGuardIcon from '../../assets/ui/skills/lantern-warden/lantern-guard.png';
import oathbladeFlurryIcon from '../../assets/ui/skills/warden-oathblade-flurry.png';
import swordSlashIcon from '../../assets/ui/skills/lantern-warden/sword-slash.png';
import moonSliceIcon from '../../assets/ui/skills/lantern-warden/moon-slice.png';
import wizardFireballIcon from '../../assets/ui/skills/wizard/fireball.png';
import wizardFireboltIcon from '../../assets/ui/skills/wizard/firebolt.png';
import wizardStormRainIcon from '../../assets/ui/skills/wizard/storm-rain.png';
import wizardMeteorStormIcon from '../../assets/ui/skills/wizard/meteor-storm.png';
import wizardArcaneWardIcon from '../../assets/ui/skills/wizard/arcane-ward.png';
import priestFireballIcon from '../../assets/ui/skills/priest/fireball.png';
import guardianAngelIcon from '../../assets/ui/skills/priest/guardian-angel.png';
import priestMendIcon from '../../assets/ui/skills/priest/mend.png';
import priestSanctuaryIcon from '../../assets/ui/skills/priest/sanctuary.png';
import priestBlessingIcon from '../../assets/ui/skills/priest/blessing.png';
import archerPredatorsTetherIcon from '../../assets/ui/skills/archer-predators-tether.png';
import archerHorizonPiercerIcon from '../../assets/ui/skills/archer-horizon-piercer.png';
import archerSkyfallArrowstormIcon from '../../assets/ui/skills/archer-skyfall-arrowstorm.png';
import archerQuickstepIcon from '../../assets/ui/skills/archer/quickstep.png';
import bardSoundWaveIcon from '../../assets/ui/skills/bard/sound-wave.png';
import bardGrandSymphonyIcon from '../../assets/ui/skills/bard/grand-symphony.png';
import bardBattleSongIcon from '../../assets/ui/skills/bard/battle-song.png';
import bardDiscordIcon from '../../assets/ui/skills/bard/discord.png';
import bardResonantChordIcon from '../../assets/ui/skills/bard/resonant-chord.png';
import bardInspiringAuraIcon from '../../assets/ui/skills/bard/inspiring-aura.png';
import merchantAxeSwingIcon from '../../assets/ui/skills/merchant/axe-swing.png';
import merchantAppraiseIcon from '../../assets/ui/skills/merchant/appraise-weakness.png';
import merchantCoinBurstIcon from '../../assets/ui/skills/merchant/coin-burst.png';
import merchantGreataxeCleaveIcon from '../../assets/ui/skills/merchant/greataxe-cleave.png';
import merchantGreedIcon from '../../assets/ui/skills/merchant/greed-is-good.png';
import rogueSlashIcon from '../../assets/ui/skills/rogue/dagger-slash.png';
import killingIntentIcon from '../../assets/ui/skills/rogue/killing-intent.png';
import rogueBackstabIcon from '../../assets/ui/skills/rogue/backstab.png';
import rogueFanOfKnivesIcon from '../../assets/ui/skills/rogue/fan-of-knives.png';
import rogueEvasionIcon from '../../assets/ui/skills/rogue/evasion.png';
import ninjaShurikenThrowIcon from '../../assets/ui/skills/ninja/shuriken-throw.png';
import ninjaShurikenFanIcon from '../../assets/ui/skills/ninja/shuriken-fan.png';
import ninjaShadowStarIcon from '../../assets/ui/skills/ninja/shadow-star.png';
import ninjaThunderSealIcon from '../../assets/ui/skills/ninja-thunder-seal.png';
import ninjaSmokeVeilIcon from '../../assets/ui/skills/ninja/smoke-veil.png';
import brawlerJabCrossIcon from '../../assets/ui/skills/brawler/jab-cross.png';
import brawlerFlurryIcon from '../../assets/ui/skills/brawler/flurry-of-blows.png';
import brawlerSpinningKickIcon from '../../assets/ui/skills/brawler/spinning-kick.png';
import brawlerCounterIcon from '../../assets/ui/skills/brawler/counter-stance.png';
import crusaderMaceStrikeIcon from '../../assets/ui/skills/crusader/mace-strike.png';
import crusaderEnrageCallIcon from '../../assets/ui/skills/crusader/enrage-call.png';
import crusaderJudgementSmiteIcon from '../../assets/ui/skills/crusader/judgement-smite.png';
import crusaderAegisReprisalIcon from '../../assets/ui/skills/crusader-aegis-reprisal.png';
import crusaderBastionIcon from '../../assets/ui/skills/crusader/bastion-of-faith.png';
import deathCarouselIcon from '../../assets/ui/skills/gunner/death-carousel.png';
import lastReapingIcon from '../../assets/ui/skills/reaper/last-reaping.png';
import heavenShatteringFistIcon from '../../assets/ui/skills/brawler/heaven-shattering-fist.png';
import thousandCutsIcon from '../../assets/ui/skills/rogue/thousand-cuts.png';
import runawayFortuneIcon from '../../assets/ui/skills/merchant/runaway-fortune.png';
import galePrismBarrageIcon from '../../assets/ui/skills/archer/gale-prism-barrage.png';
import starpointConstellationIcon from '../../assets/ui/skills/fencer/starpoint-constellation.png';
import phantomCloneAmbushIcon from '../../assets/ui/skills/ninja-phantom-clone-ambush.png';
import twinBreathCataclysmIcon from '../../assets/ui/skills/dragoon-twin-breath-cataclysm.png';
import seraphimSanctuaryIcon from '../../assets/ui/skills/priest-seraphim-sanctuary.png';
import briarThornMaelstromIcon from '../../assets/ui/skills/druid-briar-thorn-maelstrom.png';
import grandCrossCathedralIcon from '../../assets/ui/skills/crusader-grand-cross-cathedral.png';
import runicConvergenceIcon from '../../assets/ui/skills/aegis-sage-runic-convergence.png';
import abyssalDamnationIcon from '../../assets/ui/skills/necromancer-abyssal-damnation.png';
import glacialCataclysmIcon from '../../assets/ui/skills/cryomancer-glacial-cataclysm.png';
import trinitySeveranceIcon from '../../assets/ui/skills/warden-trinity-severance.png';
import heavensWrathIcon from '../../assets/ui/skills/wizard-heavens-wrath.png';
import gunnerCarbineShotIcon from '../../assets/ui/skills/gunner/carbine-shot.png';
import gunnerBuckshotIcon from '../../assets/ui/skills/gunner/buckshot-blast.png';
import gunnerTriggerRushIcon from '../../assets/ui/skills/gunner-trigger-rush.png';
import gunnerDeadeyeCannonIcon from '../../assets/ui/skills/gunner-deadeye-cannon.png';
import gunnerQuickReloadIcon from '../../assets/ui/skills/gunner/quick-reload.png';
import reaperScytheSweepIcon from '../../assets/ui/skills/reaper/scythe-sweep.png';
import reaperDeathsArrivalIcon from '../../assets/ui/skills/reaper/deaths-arrival.png';
import reaperBloodPactIcon from '../../assets/ui/skills/reaper/blood-pact.png';
import reaperBloodHarvestIcon from '../../assets/ui/skills/reaper/blood-harvest.png';
import reaperCrimsonEclipseIcon from '../../assets/ui/skills/reaper/crimson-eclipse.png';
import reaperExecutionersMarkIcon from '../../assets/ui/skills/reaper/executioners-mark.png';
import reaperGrimMomentumIcon from '../../assets/ui/skills/reaper/grim-momentum.png';
import lanternBulwarkIcon from '../../assets/ui/skills/warden-lantern-bulwark.png';
import wardenShieldedLungeIcon from '../../assets/ui/skills/lantern-warden/shielded-lunge.png';
import wardenEmberResolveIcon from '../../assets/ui/skills/lantern-warden/ember-resolve.png';
import wizardIgniteIcon from '../../assets/ui/skills/wizard/ignite.png';
import wizardFrostNovaIcon from '../../assets/ui/skills/wizard/frost-nova.png';
import wizardArcaneConduitIcon from '../../assets/ui/skills/wizard/arcane-conduit.png';
import priestPurifyingLightIcon from '../../assets/ui/skills/priest/purifying-light.png';
import priestConsecratedNovaIcon from '../../assets/ui/skills/priest/consecrated-nova.png';
import priestDevotionIcon from '../../assets/ui/skills/priest/devotion.png';
import bardHymnOfFocusIcon from '../../assets/ui/skills/bard/hymn-of-focus.png';
import bardTempoBreakIcon from '../../assets/ui/skills/bard-tempo-break.png';
import bardEncoreIcon from '../../assets/ui/skills/bard/encore.png';
import merchantBribeDistractIcon from '../../assets/ui/skills/merchant/bribe-distract.png';
import merchantHeavyOverheadIcon from '../../assets/ui/skills/merchant/heavy-overhead.png';
import merchantWarChestIcon from '../../assets/ui/skills/merchant/war-chest.png';
import rogueVenomCoatingIcon from '../../assets/ui/skills/rogue/venom-coating.png';
import rogueShadowStepIcon from '../../assets/ui/skills/rogue/shadow-step.png';
import rogueLethalityIcon from '../../assets/ui/skills/rogue/lethality.png';
import ninjaShadowCloneIcon from '../../assets/ui/skills/ninja-shadow-clone-technique.png';
import ninjaCaltropsIcon from '../../assets/ui/skills/ninja/caltrops.png';
import ninjaShadowReflexIcon from '../../assets/ui/skills/ninja/shadow-reflex.png';
import brawlerConcussiveBlowIcon from '../../assets/ui/skills/brawler/concussive-blow.png';
import brawlerComboRhythmIcon from '../../assets/ui/skills/brawler/combo-rhythm.png';
import crusaderSanctifiedBastionIcon from '../../assets/ui/skills/crusader-sanctified-bastion.png';
import crusaderDivineInterventionIcon from '../../assets/ui/skills/crusader/divine-intervention.png';
import crusaderGuardiansCovenantIcon from '../../assets/ui/skills/crusader-guardians-covenant.png';
import crusaderRetributionIcon from '../../assets/ui/skills/crusader/retribution.png';
import gunnerIncendiaryRoundIcon from '../../assets/ui/skills/gunner/incendiary-round.png';
import gunnerBackstepShotIcon from '../../assets/ui/skills/gunner/backstep-shot.png';
import gunnerSteadyAimIcon from '../../assets/ui/skills/gunner/steady-aim.png';
import archerLongbowShotIcon from '../../assets/ui/skills/archer/longbow-shot.png';
import archerMarkedPreyIcon from '../../assets/ui/skills/archer/marked-prey.png';
import archerEagleEyeIcon from '../../assets/ui/skills/archer/eagle-eye.png';
import dragoonHalberdThrustIcon from '../../assets/ui/skills/dragoon/halberd-thrust.png';
import dragoonSkywardLeapIcon from '../../assets/ui/skills/dragoon/skyward-leap.png';
import dragoonDragonFangIcon from '../../assets/ui/skills/dragoon/dragon-fang.png';
import dragoonDragonsSpiritIcon from '../../assets/ui/skills/dragoon/dragons-spirit.png';
import dragoonPiercingSkewerIcon from '../../assets/ui/skills/dragoon/piercing-skewer.png';
import dragoonDragonrendSweepIcon from '../../assets/ui/skills/dragoon/dragonrend-sweep.png';
import dragoonTailwindStrideIcon from '../../assets/ui/skills/dragoon/tailwind-stride.png';
import dragoonImpaleIcon from '../../assets/ui/skills/dragoon/impale.png';
import samuraiTwinKatanaIcon from '../../assets/ui/skills/samurai/twin-katana.png';
import samuraiBladeReversalIcon from '../../assets/ui/skills/samurai/blade-reversal.png';
import samuraiStillwaterDrawIcon from '../../assets/ui/skills/samurai-stillwater-draw.png';
import samuraiScarletCrescentIcon from '../../assets/ui/skills/samurai/scarlet-crescent.png';
import samuraiTripleSlashIcon from '../../assets/ui/skills/samurai/triple-slash.png';
import samuraiDeathMarkIcon from '../../assets/ui/skills/samurai/death-mark.png';
import samuraiCrimsonIaidoIcon from '../../assets/ui/skills/samurai/crimson-iaido.png';
import samuraiBladeRhythmIcon from '../../assets/ui/skills/samurai/blade-rhythm.png';
import samuraiHeartseekerIcon from '../../assets/ui/skills/samurai/heartseeker.png';
import catalyticReactionIcon from '../../assets/ui/skills/alchemist/catalytic-reaction.png';
import experimentalElixirIcon from '../../assets/ui/skills/alchemist/experimental-elixir.png';
import alchemistFlaskTossIcon from '../../assets/ui/skills/alchemist/flask-toss.png';
import alchemistMiasmaPoolIcon from '../../assets/ui/skills/alchemist/miasma-pool.png';
import alchemistTonicTossIcon from '../../assets/ui/skills/alchemist/tonic-toss.png';
import alchemistVolatileFlaskIcon from '../../assets/ui/skills/alchemist/volatile-flask.png';
import alchemistVolatileBrewIcon from '../../assets/ui/skills/alchemist/volatile-brew.png';
import alchemistAlchemicalHasteIcon from '../../assets/ui/skills/alchemist/alchemical-haste.png';

export const ROOM_URL = roomUrl;
export const BURST_URL = burstUrl;
export const MVP_URL = mvpUrl;
export const GRAVE_MARK_URL = graveMarkUrl;
export const GOLD_COIN_URL = goldCoinUrl;
export const VEIN_URL = veinUrl;

export const MENU_ICON_URLS = {
  home: menuHomeIcon,
  map: menuMapIcon,
  raid: menuRaidIcon,
  troops: menuTroopsIcon,
  bag: menuBagIcon,
  shop: menuShopIcon,
  summon: menuSummonIcon,
  settings: menuSettingsIcon,
  equipment: menuEquipmentIcon,
  zoom: menuZoomIcon,
  builder: menuBuilderIcon,
  eye: menuEyeIcon,
  worker: menuWorkerIcon,
} as const;

const idleSprite = (url: string, anim: ActorAnimDef, cuffUrl?: string) => ({
  url,
  clip: anim.clips.idle,
  cols: anim.clips.idle.framesPerDirection,
  groundAnchor: anim.groundAnchor,
  cuffUrl,
});
const lanternSheets = import.meta.glob<string>([
  '../../assets/characters/{druid,necromancer,cryomancer}/source/blender/out/*-{body,equipment}-*-4dir.png',
  '../../assets/characters/necromancer/summons/skeleton-warrior/*-4dir.png',
], { eager: true, import: 'default' });
const lanternIcons = Object.fromEntries(Object.entries(import.meta.glob<string>(
  '../../assets/ui/skills/{druid,necromancer,cryomancer}/*.png', { eager: true, import: 'default' },
)).map(([path, url]) => {
  const [id, file] = path.split('/').slice(-2);
  return [id + '-' + file.replace('.png', ''), url];
}));
type LanternLayer = 'body' | 'equipment';
export const lanternKey = (id: LanternClass, layer: LanternLayer, action: string) => id + '-' + layer + '-' + action;
export const lanternSheet = (id: LanternClass, layer: LanternLayer, action: string) =>
  lanternSheets['../../assets/characters/' + id + '/source/blender/out/' + lanternKey(id, layer, action) + '-4dir.png'];

export function preloadLanternClasses(scene: Phaser.Scene): void {
  for (const id of LANTERN_CLASSES) {
    const { anim, clips } = LANTERN_KITS[id];
    for (const action of Object.keys(clips)) {
      for (const layer of ['body', 'equipment'] as const) {
        const key = lanternKey(id, layer, action);
        if (!scene.textures.exists(key)) scene.load.spritesheet(key, lanternSheet(id, layer, action),
          { frameWidth: anim.frameSize.width, frameHeight: anim.frameSize.height });
      }
    }
  }
  const { width, height } = SKELETON_WARRIOR_ANIM.frameSize;
  for (const action of ['idle', 'walk', 'attack', 'death'] as const) {
    const key = sheetKey(SKELETON_WARRIOR_ANIM.id, action);
    const url = lanternSheets['../../assets/characters/necromancer/summons/skeleton-warrior/' + key + '-4dir.png'];
    if (!scene.textures.exists(key)) scene.load.spritesheet(key, url, { frameWidth: width, frameHeight: height });
  }
}

const fencerSheets = import.meta.glob<string>('../../assets/characters/fencer/source/blender/out/fencer-{body,hand-gear}-*-4dir.png',
  { eager: true, query: '?url', import: 'default' });
const retreatIconModules = import.meta.glob<string>('../../assets/ui/skills/*/escape-*.png',
  { eager: true, query: '?url', import: 'default' });
const retreatIcons = Object.fromEntries(Object.entries(retreatIconModules).map(([path, url]) => {
  const id = path.slice(path.lastIndexOf('/escape-') + '/escape-'.length, -4);
  return [id, url];
}));
const fencerIconModules = import.meta.glob<string>('../../assets/ui/skills/fencer/*.png',
  { eager: true, query: '?url', import: 'default' });
const fencerIcon = (name: string) => fencerIconModules[`../../assets/ui/skills/fencer/${name}.png`];
const FENCER_ACTIONS: readonly FencerAction[] = [
  'idle', 'walk', 'attack', 'cast', 'death', 'piercing-lunge', 'riposte', 'en-garde', 'thousandfold-thrust',
];
const fencerLayer = (layer: 'body' | 'hand-gear') => Object.fromEntries(FENCER_ACTIONS.map((action) => [
  action, fencerSheets[`../../assets/characters/fencer/source/blender/out/fencer-${layer}-${action}-4dir.png`],
])) as Record<FencerAction, string>;
/** Fencer layers: weaponless body, equipped (cuff) body, and the gloved hand with the rapier. */
export const FENCER_BODY_SHEETS = fencerLayer('body');
export const FENCER_CUFF_SHEETS = FENCER_BODY_SHEETS;
export const FENCER_HAND_GEAR_SHEETS = fencerLayer('hand-gear');
export const fencerCuffKey = (action: FencerAction) => `fencer-cuff-${action}`;
export const fencerHandGearKey = (action: FencerAction) => `fencer-hand-gear-${action}`;
export const fencerBodyKey = (action: FencerAction) => `fencer-body-${action}`;
/** Load the Fencer's body, cuff and rapier-hand sheets (all actions and skill clips). */
export function preloadFencer(scene: Phaser.Scene): void {
  const frame = { frameWidth: FENCER_ANIM.frameSize.width, frameHeight: FENCER_ANIM.frameSize.height };
  const layers = [[FENCER_BODY_SHEETS, fencerBodyKey], [FENCER_CUFF_SHEETS, fencerCuffKey], [FENCER_HAND_GEAR_SHEETS, fencerHandGearKey]] as const;
  for (const [sheets, keyFor] of layers) {
    for (const action of FENCER_ACTIONS) {
      const key = keyFor(action);
      if (!scene.textures.exists(key)) scene.load.spritesheet(key, sheets[action], frame);
    }
  }
}
const aegisSageSheets = import.meta.glob<string>('../../assets/characters/aegis-sage/source/blender/out/aegis-sage-{body,grimoire}-*-4dir.png',
  { eager: true, query: '?url', import: 'default' });
const aegisSageIcons = import.meta.glob<string>('../../assets/ui/skills/aegis-sage/*.png',
  { eager: true, query: '?url', import: 'default' });
const aegisSageSkillIcons = Object.fromEntries(Object.entries(aegisSageIcons).map(([path, url]) => [
  `aegis-sage-${path.split('/').at(-1)!.replace('.png', '')}`, url,
]));

export function aegisSageSheet(layer: 'body' | 'grimoire', action: AegisSageAction): string {
  return aegisSageSheets[`../../assets/characters/aegis-sage/source/blender/out/aegis-sage-${layer}-${action}-4dir.png`];
}

export const aegisSageBodyKey = (action: AegisSageAction) => `aegis-sage-body-${action}`;
export const aegisSageGrimoireKey = (action: AegisSageAction) => `aegis-sage-grimoire-${action}`;

export function preloadAegisSage(scene: Phaser.Scene): void {
  for (const action of Object.keys(AEGIS_SAGE_CLIPS) as AegisSageAction[]) {
    for (const [layer, keyFor] of [['body', aegisSageBodyKey], ['grimoire', aegisSageGrimoireKey]] as const) {
      const key = keyFor(action);
      if (!scene.textures.exists(key)) scene.load.spritesheet(key, aegisSageSheet(layer, action), { frameWidth: 64, frameHeight: 64 });
    }
  }
}

export const TROOP_IDLE_SPRITES: Readonly<Record<string, ReturnType<typeof idleSprite>>> = {
  warden: idleSprite(wardenIdle, WARDEN_ANIM),
  wizard: idleSprite(wizardBodyIdle, WIZARD_KIT.anim, wizardCuffIdle),
  priest: idleSprite(priestBodyIdle, PRIEST_KIT.anim, priestCuffIdle),
  bard: idleSprite(bardBodyIdle, BARD_ANIM, bardCuffIdle),
  merchant: idleSprite(merchantBodyIdle, MERCHANT_ANIM, merchantCuffIdle),
  rogue: idleSprite(rogueBodyIdle, ROGUE_ANIM, rogueCuffIdle),
  ninja: idleSprite(ninjaBodyIdle, NINJA_ANIM),
  brawler: idleSprite(brawlerBodyIdle, BRAWLER_ANIM),
  crusader: idleSprite(crusaderBodyIdle, CRUSADER_ANIM),
  gunner: idleSprite(gunnerBodyIdle, GUNNER_ANIM),
  reaper: idleSprite(reaperCuffIdle, REAPER_ANIM),
  dragoon: idleSprite(dragoonBodyIdle, DRAGOON_ANIM),
  samurai: idleSprite(samuraiBodyIdle, SAMURAI_ANIM),
  'aegis-sage': idleSprite(aegisSageSheet('body', 'idle'), AEGIS_SAGE_ANIM),
  alchemist: idleSprite(alchemistBodyIdle, ALCHEMIST_ANIM),
  archer: idleSprite(archerIdle, ARCHER_ANIM, archerCuffIdle),
  ...Object.fromEntries(LANTERN_CLASSES.map(id => [
    id, idleSprite(lanternSheet(id, 'body', 'idle'), LANTERN_KITS[id].anim),
  ])),
  fencer: idleSprite(FENCER_BODY_SHEETS.idle, FENCER_ANIM, FENCER_CUFF_SHEETS.idle),
};

export function overworldWalkerSheetId(troopId: string): string | undefined {
  const id = troopId.replace(/-\d+$/, '');
  if (id === 'warden') return 'lantern-warden';
  if (id === 'pyromancer') return 'wizard';
  if (id === 'cleric') return 'priest';
  return Object.hasOwn(TROOP_IDLE_SPRITES, id) ? id : undefined;
}

const ultimateIconModules = import.meta.glob<string>('../../assets/ui/skills/ultimates/*.png', {
  eager: true, import: 'default', query: '?url',
});
const ultimateIcons = Object.fromEntries(Object.entries(ultimateIconModules).map(([path, url]) => [
  path.slice(path.lastIndexOf('/') + 1, -4), url,
]));

import generatedSkillIcon0 from '../../assets/ui/skills/generated-combat/ninja-ninpou-flame.png';
import generatedSkillIcon1 from '../../assets/ui/skills/generated-combat/gunner-gunners-determination.png';
import generatedSkillIcon2 from '../../assets/ui/skills/generated-combat/dragoon-dragons-blood.png';
import generatedSkillIcon3 from '../../assets/ui/skills/generated-combat/priest-silenctum.png';
import generatedSkillIcon4 from '../../assets/ui/skills/generated-combat/aegis-sage-volcano.png';
import generatedSkillIcon5 from '../../assets/ui/skills/generated-combat/aegis-sage-deluge.png';
import generatedSkillIcon6 from '../../assets/ui/skills/generated-combat/aegis-sage-gale.png';
import generatedSkillIcon7 from '../../assets/ui/skills/generated-combat/archer-double-strafing.png';
import generatedSkillIcon8 from '../../assets/ui/skills/generated-combat/wizard-jupitel-blast.png';
import brawlerMeteorKnuckleIcon from '../../assets/ui/skills/brawler-meteor-knuckle.png';
import brawlerIronReversalIcon from '../../assets/ui/skills/brawler-iron-reversal.png';
import brawlerCometDriveIcon from '../../assets/ui/skills/brawler-comet-drive.png';
import generatedSkillIcon10 from '../../assets/ui/skills/generated-combat/alchemist-potion-pitcher.png';
import generatedSkillIcon11 from '../../assets/ui/skills/generated-combat/fencer-disarming-thrust.png';
import generatedSkillIcon12 from '../../assets/ui/skills/generated-combat/druid-guardian-of-thorns.png';
import necromancerWitheringBrandIcon from '../../assets/ui/skills/necromancer-withering-brand.png';
import necromancerGravebindFieldIcon from '../../assets/ui/skills/necromancer-gravebind-field.png';
import necromancerSoulboundLegionIcon from '../../assets/ui/skills/necromancer-soulbound-legion.png';
import generatedSkillIcon14 from '../../assets/ui/skills/generated-combat/cryomancer-frostbite-chain.png';

export const SKILL_ICONS: Readonly<Record<string, string>> = {
  'ninja-ninpou-flame': generatedSkillIcon0,
  'gunner-gunners-determination': generatedSkillIcon1,
  'dragoon-dragons-blood': generatedSkillIcon2,
  'priest-silenctum': generatedSkillIcon3,
  'aegis-sage-volcano': generatedSkillIcon4,
  'aegis-sage-deluge': generatedSkillIcon5,
  'aegis-sage-gale': generatedSkillIcon6,
  'archer-double-strafing': generatedSkillIcon7,
  'wizard-jupitel-blast': generatedSkillIcon8,
  'brawler-meteor-knuckle': brawlerMeteorKnuckleIcon,
  'alchemist-potion-pitcher': generatedSkillIcon10,
  'fencer-disarming-thrust': generatedSkillIcon11,
  'druid-guardian-of-thorns': generatedSkillIcon12,
  'necromancer-withering-brand': necromancerWitheringBrandIcon,
  'necromancer-gravebind-field': necromancerGravebindFieldIcon,
  'necromancer-soulbound-legion': necromancerSoulboundLegionIcon,
  'cryomancer-frostbite-chain': generatedSkillIcon14,
  ...retreatIcons,
  ...ultimateIcons,
  'warden-sword-swing': swordSwingIcon,
  'warden-tempered-strike': temperedStrikeIcon,
  'warden-lantern-guard': lanternGuardIcon,
  'warden-oathblade-flurry': oathbladeFlurryIcon,
  'warden-moon-slice': moonSliceIcon,
  'warden-sword-slash': swordSlashIcon,
  'wizard-fireball': wizardFireballIcon,
  'wizard-firebolt': wizardFireboltIcon,
  'wizard-storm-rain': wizardStormRainIcon,
  'wizard-meteor-storm': wizardMeteorStormIcon,
  'wizard-arcane-ward': wizardArcaneWardIcon,
  'priest-fireball': priestFireballIcon,
  'priest-mend': priestMendIcon,
  'priest-guardian-angel': guardianAngelIcon,
  'priest-sanctuary': priestSanctuaryIcon,
  'priest-blessing': priestBlessingIcon,
  'archer-predators-tether': archerPredatorsTetherIcon,
  'archer-horizon-piercer': archerHorizonPiercerIcon,
  'archer-skyfall-arrowstorm': archerSkyfallArrowstormIcon,
  'archer-quickstep': archerQuickstepIcon,
  'bard-sound-wave': bardSoundWaveIcon,
  'bard-battle-song': bardBattleSongIcon,
  'bard-grand-symphony': bardGrandSymphonyIcon,
  'bard-discord': bardDiscordIcon,
  'bard-resonant-chord': bardResonantChordIcon,
  'bard-inspiring-aura': bardInspiringAuraIcon,
  'merchant-axe-swing': merchantAxeSwingIcon,
  'merchant-appraise-weakness': merchantAppraiseIcon,
  'merchant-coin-burst': merchantCoinBurstIcon,
  'merchant-greataxe-cleave': merchantGreataxeCleaveIcon,
  'merchant-greed-is-good': merchantGreedIcon,
  'rogue-dagger-slash': rogueSlashIcon,
  'rogue-backstab': rogueBackstabIcon,
  'rogue-killing-intent': killingIntentIcon,
  'rogue-fan-of-knives': rogueFanOfKnivesIcon,
  'rogue-evasion': rogueEvasionIcon,
  'ninja-shuriken-throw': ninjaShurikenThrowIcon,
  'ninja-shuriken-fan': ninjaShurikenFanIcon,
  'ninja-shadow-star': ninjaShadowStarIcon,
  'ninja-thunder-seal': ninjaThunderSealIcon,
  'ninja-smoke-veil': ninjaSmokeVeilIcon,
  'brawler-jab-cross': brawlerJabCrossIcon,
  'brawler-flurry-of-blows': brawlerFlurryIcon,
  'brawler-spinning-kick': brawlerSpinningKickIcon,
  'brawler-comet-drive': brawlerCometDriveIcon,
  'brawler-counter-stance': brawlerCounterIcon,
  'crusader-mace-strike': crusaderMaceStrikeIcon,
  'crusader-enrage-call': crusaderEnrageCallIcon,
  'crusader-judgement-smite': crusaderJudgementSmiteIcon,
  'crusader-aegis-reprisal': crusaderAegisReprisalIcon,
  'crusader-bastion-of-faith': crusaderBastionIcon,
  'gunner-carbine-shot': gunnerCarbineShotIcon,
  'gunner-death-carousel': deathCarouselIcon,
  'reaper-last-reaping': lastReapingIcon,
  'brawler-heaven-shattering-fist': heavenShatteringFistIcon,
  'rogue-thousand-cuts': thousandCutsIcon,
  'merchant-runaway-fortune': runawayFortuneIcon,
  'archer-gale-prism-barrage': galePrismBarrageIcon,
  'fencer-starpoint-constellation': starpointConstellationIcon,
  'ninja-phantom-clone-ambush': phantomCloneAmbushIcon,
  'dragoon-twin-breath-cataclysm': twinBreathCataclysmIcon,
  'priest-seraphim-sanctuary': seraphimSanctuaryIcon,
  'druid-briar-thorn-maelstrom': briarThornMaelstromIcon,
  'crusader-grand-cross-cathedral': grandCrossCathedralIcon,
  'aegis-sage-runic-convergence': runicConvergenceIcon,
  'necromancer-abyssal-damnation': abyssalDamnationIcon,
  'cryomancer-glacial-cataclysm': glacialCataclysmIcon,
  'warden-trinity-severance': trinitySeveranceIcon,
  'wizard-heavens-wrath': heavensWrathIcon,
  'gunner-buckshot-blast': gunnerBuckshotIcon,
  'gunner-trigger-rush': gunnerTriggerRushIcon,
  'gunner-deadeye-cannon': gunnerDeadeyeCannonIcon,
  'gunner-quick-reload': gunnerQuickReloadIcon,
  'reaper-scythe-sweep': reaperScytheSweepIcon,
  'reaper-blood-harvest': reaperBloodHarvestIcon,
  'reaper-deaths-arrival': reaperDeathsArrivalIcon,
  'reaper-blood-pact': reaperBloodPactIcon,
  'reaper-crimson-eclipse': reaperCrimsonEclipseIcon,
  'reaper-executioners-mark': reaperExecutionersMarkIcon,
  'reaper-grim-momentum': reaperGrimMomentumIcon,
  'warden-lantern-bulwark': lanternBulwarkIcon,
  'warden-shielded-lunge': wardenShieldedLungeIcon,
  'warden-ember-resolve': wardenEmberResolveIcon,
  'wizard-ignite': wizardIgniteIcon,
  'wizard-frost-nova': wizardFrostNovaIcon,
  'wizard-arcane-conduit': wizardArcaneConduitIcon,
  'priest-purifying-light': priestPurifyingLightIcon,
  'priest-consecrated-nova': priestConsecratedNovaIcon,
  'priest-devotion': priestDevotionIcon,
  'bard-hymn-of-focus': bardHymnOfFocusIcon,
  'bard-tempo-break': bardTempoBreakIcon,
  'bard-encore': bardEncoreIcon,
  'merchant-bribe-distract': merchantBribeDistractIcon,
  'merchant-heavy-overhead': merchantHeavyOverheadIcon,
  'merchant-war-chest': merchantWarChestIcon,
  'rogue-venom-coating': rogueVenomCoatingIcon,
  'rogue-shadow-step': rogueShadowStepIcon,
  'rogue-lethality': rogueLethalityIcon,
  'ninja-shadow-clone-technique': ninjaShadowCloneIcon,
  'ninja-caltrops': ninjaCaltropsIcon,
  'ninja-shadow-reflex': ninjaShadowReflexIcon,
  'brawler-concussive-blow': brawlerConcussiveBlowIcon,
  'brawler-iron-reversal': brawlerIronReversalIcon,
  'brawler-combo-rhythm': brawlerComboRhythmIcon,
  'crusader-sanctified-bastion': crusaderSanctifiedBastionIcon,
  'crusader-divine-intervention': crusaderDivineInterventionIcon,
  'crusader-retribution': crusaderRetributionIcon,
  'crusader-guardians-covenant': crusaderGuardiansCovenantIcon,
  'gunner-incendiary-round': gunnerIncendiaryRoundIcon,
  'gunner-backstep-shot': gunnerBackstepShotIcon,
  'gunner-steady-aim': gunnerSteadyAimIcon,
  'archer-longbow-shot': archerLongbowShotIcon,
  'archer-marked-prey': archerMarkedPreyIcon,
  'archer-eagle-eye': archerEagleEyeIcon,
  'dragoon-halberd-thrust': dragoonHalberdThrustIcon,
  'dragoon-skyward-leap': dragoonSkywardLeapIcon,
  'dragoon-piercing-skewer': dragoonPiercingSkewerIcon,
  'dragoon-dragon-fang': dragoonDragonFangIcon,
  'dragoon-dragons-spirit': dragoonDragonsSpiritIcon,
  'dragoon-dragonrend-sweep': dragoonDragonrendSweepIcon,
  'dragoon-tailwind-stride': dragoonTailwindStrideIcon,
  'dragoon-impale': dragoonImpaleIcon,
  'samurai-twin-katana': samuraiTwinKatanaIcon,
  'samurai-triple-slash': samuraiTripleSlashIcon,
  'samurai-blade-reversal': samuraiBladeReversalIcon,
  'samurai-scarlet-crescent': samuraiScarletCrescentIcon,
  'samurai-stillwater-draw': samuraiStillwaterDrawIcon,
  'samurai-death-mark': samuraiDeathMarkIcon,
  'samurai-crimson-iaido': samuraiCrimsonIaidoIcon,
  'samurai-blade-rhythm': samuraiBladeRhythmIcon,
  'samurai-heartseeker': samuraiHeartseekerIcon,
  ...aegisSageSkillIcons,
  'alchemist-flask-toss': alchemistFlaskTossIcon,
  'alchemist-catalytic-reaction': catalyticReactionIcon,
  'alchemist-experimental-elixir': experimentalElixirIcon,
  'alchemist-miasma-pool': alchemistMiasmaPoolIcon,
  'alchemist-tonic-toss': alchemistTonicTossIcon,
  'alchemist-volatile-flask': alchemistVolatileFlaskIcon,
  'alchemist-volatile-brew': alchemistVolatileBrewIcon,
  'alchemist-alchemical-haste': alchemistAlchemicalHasteIcon,
  ...lanternIcons,
  'fencer-rapier-thrust': fencerIcon('piercing-lunge'),
  'fencer-piercing-lunge': fencerIcon('piercing-lunge'),
  'fencer-feinting-step': fencerIcon('feinting-step'),
  'fencer-riposte': fencerIcon('riposte'),
  'fencer-en-garde': fencerIcon('en-garde'),
  'fencer-duelists-precision': fencerIcon('duelists-precision'),
  'fencer-masterful-parry': fencerIcon('masterful-parry'),
  'fencer-exploit-weakness': fencerIcon('exploit-weakness'),
  'fencer-thousandfold-thrust': fencerIcon('thousandfold-thrust'),
};

export const ATTACK_ICONS: Readonly<Record<string, { key: string; url: string } | undefined>> = {
  warden: { key: 'skill-sword-swing', url: swordSwingIcon },
  wizard: { key: 'skill-wizard-fireball', url: wizardFireballIcon },
  priest: { key: 'skill-priest-fireball', url: priestFireballIcon },
  bard: { key: 'skill-bard-sound-wave', url: bardSoundWaveIcon },
  merchant: { key: 'skill-merchant-axe-swing', url: merchantAxeSwingIcon },
  rogue: { key: 'skill-rogue-dagger-slash', url: rogueSlashIcon },
  ninja: { key: 'skill-ninja-shuriken-throw', url: ninjaShurikenThrowIcon },
  brawler: { key: 'skill-brawler-jab-cross', url: brawlerJabCrossIcon },
  crusader: { key: 'skill-crusader-mace-strike', url: crusaderMaceStrikeIcon },
  gunner: { key: 'skill-gunner-carbine-shot', url: gunnerCarbineShotIcon },
  archer: { key: 'skill-archer-longbow-shot', url: archerLongbowShotIcon },
  reaper: { key: 'skill-reaper-scythe-sweep', url: reaperScytheSweepIcon },
  dragoon: { key: 'skill-dragoon-halberd-thrust', url: dragoonHalberdThrustIcon },
  samurai: { key: 'skill-samurai-twin-katana', url: samuraiTwinKatanaIcon },
  'aegis-sage': { key: 'skill-aegis-sage-gold-dart', url: aegisSageSkillIcons['aegis-sage-gold-dart'] },
  alchemist: { key: 'skill-alchemist-flask-toss', url: alchemistFlaskTossIcon },
  ...Object.fromEntries(Object.entries(lanternIcons)
    .filter(([id]) => ['druid-nature-bolt', 'necromancer-soul-bolt', 'cryomancer-ice-shard'].includes(id))
    .map(([id, url]) => [id.split('-')[0], { key: 'skill-' + id, url }])),
  fencer: { key: 'skill-fencer-rapier-thrust' , url: fencerIcon('piercing-lunge') },
};

export const skillIconKey = (skillId: string) => `skill-icon-${skillId}`;

type SheetExtraAction = 'cast' | 'hurt' | 'attack-thrust' | 'attack-slam' | 'attack-guillotine' | 'attack-hook' | 'phase-transition' | 'attack-trail' | 'slam-trail' | 'hit-chips';

const SHEETS: Record<string, Record<Action, string> & Partial<Record<SheetExtraAction, string>>> = {
  'lantern-warden': { idle: wardenIdle, walk: wardenWalk, attack: wardenAttack, death: wardenDeath },
  'crimson-knight': { idle: crimsonIdle, walk: crimsonWalk, attack: crimsonAttack, death: crimsonDeath },
  'crypt-skeleton': { idle: skelIdle, walk: skelWalk, attack: skelAttack, death: skelDeath },
};

export const sheetKey = (actorId: string, action: Action | SheetExtraAction) => `${actorId}-${action}`;

export interface WeaponDef {
  id: string;
  label: string;
  textureKey: string;
  width: number;
  height: number;
  pivot: { x: number; y: number };
  /** Wands: where a released spell starts, in the weapon's own pixels. */
  spellOrigin?: { x: number; y: number };
}

export const COPPER_SWORD: WeaponDef = {
  id: 'copper-short-sword',
  label: 'Copper short sword',
  textureKey: 'weapon-copper-short-sword',
  width: wardenGrips.weaponTemplate.width,
  height: wardenGrips.weaponTemplate.height,
  pivot: wardenGrips.weaponTemplate.pivot,
};
export const SWORD_URL = swordUrl;

/** A generated test weapon with a deliberately different size and pivot. */
export const TEST_GLAIVE: WeaponDef = {
  id: 'test-glaive',
  label: 'Test glaive (pivot check)',
  textureKey: 'weapon-test-glaive',
  width: 34,
  height: 10,
  pivot: { x: 12, y: 5 },
};

export const CRIMSON_SWORD: WeaponDef = {
  id: 'crimson-steel-sword',
  label: 'Crimson steel sword',
  textureKey: 'weapon-crimson-steel-sword',
  width: crimsonGrips.weaponTemplate.width,
  height: crimsonGrips.weaponTemplate.height,
  pivot: crimsonGrips.weaponTemplate.pivot,
};
export const CRIMSON_SWORD_URL = crimsonSwordUrl;

export const WEAPONS: WeaponDef[] = [COPPER_SWORD, CRIMSON_SWORD, TEST_GLAIVE];
export const WARDEN_GRIPS = wardenGrips.frames;

/**
 * Visual-only hero skins. A skin swaps the body sheets, grip table and default weapon;
 * the simulation (stats, timing, outcome) is unchanged.
 */
export interface HeroSkin {
  id: string;
  label: string;
  /** Prefix for sheetKey(); must be a key of SHEETS. */
  sheetId: string;
  grips: GripTable;
  weapon: WeaponDef;
}

export const HERO_SKINS: HeroSkin[] = [
  { id: 'lantern-warden', label: 'Lantern Warden', sheetId: 'lantern-warden', grips: wardenGrips.frames, weapon: COPPER_SWORD },
  { id: 'crimson-knight', label: 'Crimson Knight', sheetId: 'crimson-knight', grips: crimsonGrips.frames, weapon: CRIMSON_SWORD },
];

// ---- Mining (DUNGEON_MINING.md) ----
import minerCuffIdle from '../../assets/characters/miner/modular/miner-cuff-idle-4dir.png';
import minerCuffWalk from '../../assets/characters/miner/modular/miner-cuff-walk-4dir.png';
import minerCuffMine from '../../assets/characters/miner/modular/miner-cuff-mine-4dir.png';
import pickaxeUrl from '../../assets/characters/miner/modular/miner-pickaxe-with-grip.png';
import minerKit from '../../assets/characters/miner/modular/animation-and-equipment.json';
import cyanShimmer from '../../assets/crypt/resources/crystals/cyan/cyan-crystal-shimmer.png';
import purpleShimmer from '../../assets/crypt/resources/crystals/purple/purple-crystal-shimmer.png';
import cyanFragments from '../../assets/crypt/resources/crystals/cyan/cyan-crystal-fragments.png';
import purpleFragments from '../../assets/crypt/resources/crystals/purple/purple-crystal-fragments.png';
import crystalMeta from '../../assets/crypt/resources/crystals/crystal-animation.json';
import type { CrystalColor, MinerAction } from '../sim/mining';
import type { Direction } from '../sim/clips';

/** The miner wears the cuff sheets because the pickaxe is attached (with its own hand). */
export const MINER_SHEETS: Record<MinerAction, string> = { idle: minerCuffIdle, walk: minerCuffWalk, mine: minerCuffMine };
export const minerSheetKey = (action: MinerAction) => `miner-cuff-${action}`;

export interface ToolGrip { x: number; y: number; angleDegrees: number; flipX: boolean; visible: boolean }
export const PICKAXE = {
  url: pickaxeUrl,
  textureKey: 'miner-pickaxe',
  width: minerKit.weapon.width,
  height: minerKit.weapon.height,
  cuffPivot: minerKit.weapon.cuffPivot,
  strikeTip: minerKit.weapon.strikeTip,
  frames: minerKit.frames as Record<Direction, Record<MinerAction, ToolGrip[]>>,
};

export const CRYSTAL_SHEETS: Record<CrystalColor, string> = { cyan: cyanShimmer, purple: purpleShimmer };
export const CRYSTAL_FRAGMENT_URLS: Record<CrystalColor, string> = { cyan: cyanFragments, purple: purpleFragments };
export const crystalSheetKey = (c: CrystalColor) => `crystal-${c}`;
export const crystalIconKey = (c: CrystalColor) => `crystal-${c}-fragments`;
export const CRYSTAL_META = {
  groundAnchor: crystalMeta.groundAnchor,
  framesPerState: crystalMeta.shimmer.framesPerState,
  durationMs: crystalMeta.shimmer.durationMs,
  rows: crystalMeta.rowOrder as ('full' | 'medium' | 'fragments')[],
};

// ---- Party casters: Wizard and Priest (CHARACTER_LOGIC.md) ----
import wizardCuffIdle from '../../assets/characters/wizard/source/blender/out/wizard-body-idle-4dir.png';
import wizardCuffWalk from '../../assets/characters/wizard/source/blender/out/wizard-body-walk-4dir.png';
import wizardCuffCast from '../../assets/characters/wizard/source/blender/out/wizard-body-cast-4dir.png';
import wizardCuffDeath from '../../assets/characters/wizard/source/blender/out/wizard-body-death-4dir.png';
import wizardWandUrl from '../../assets/characters/wizard/modular/wizard-wand-with-grip.png';
import wizardFireballUrl from '../../assets/characters/wizard/modular/wizard-fireball.png';
import priestCuffIdle from '../../assets/characters/priest/source/blender/out/priest-body-idle-4dir.png';
import priestCuffWalk from '../../assets/characters/priest/source/blender/out/priest-body-walk-4dir.png';
import priestCuffCast from '../../assets/characters/priest/source/blender/out/priest-body-cast-4dir.png';
import priestCuffDeath from '../../assets/characters/priest/source/blender/out/priest-body-death-4dir.png';
import priestWandUrl from '../../assets/characters/priest/modular/priest-wand-with-grip.png';
import priestFireballUrl from '../../assets/characters/priest/modular/priest-fireball.png';
import bardCuffIdle from '../../assets/generated/character-outlines/bard/modular/bard-cuff-idle-4dir.png';
import bardCuffWalk from '../../assets/generated/character-outlines/bard/modular/bard-cuff-walk-4dir.png';
import bardCuffAttack from '../../assets/generated/character-outlines/bard/modular/bard-cuff-attack-4dir.png';
import bardCuffDeath from '../../assets/generated/character-outlines/bard/modular/bard-cuff-death-4dir.png';
import bardCuffBattleSong from '../../assets/generated/character-outlines/bard/modular/bard-cuff-battle-song-4dir.png';
import bardCuffDiscord from '../../assets/generated/character-outlines/bard/modular/bard-cuff-discord-4dir.png';
import bardGearIdle from '../../assets/generated/character-outlines/bard/modular/bard-hand-gear-idle-4dir.png';
import bardGearWalk from '../../assets/generated/character-outlines/bard/modular/bard-hand-gear-walk-4dir.png';
import bardGearAttack from '../../assets/generated/character-outlines/bard/modular/bard-hand-gear-attack-4dir.png';
import bardGearDeath from '../../assets/generated/character-outlines/bard/modular/bard-hand-gear-death-4dir.png';
import bardGearBattleSong from '../../assets/generated/character-outlines/bard/modular/bard-hand-gear-battle-song-4dir.png';
import bardGearDiscord from '../../assets/generated/character-outlines/bard/modular/bard-hand-gear-discord-4dir.png';
import merchantCuffIdle from '../../assets/generated/character-outlines/merchant/modular/merchant-cuff-idle-4dir.png';
import merchantCuffWalk from '../../assets/generated/character-outlines/merchant/modular/merchant-cuff-walk-4dir.png';
import merchantCuffAttack from '../../assets/generated/character-outlines/merchant/modular/merchant-cuff-attack-4dir.png';
import merchantCuffDeath from '../../assets/generated/character-outlines/merchant/modular/merchant-cuff-death-4dir.png';
import merchantCuffAppraise from '../../assets/generated/character-outlines/merchant/modular/merchant-cuff-appraise-weakness-4dir.png';
import merchantGearIdle from '../../assets/generated/character-outlines/merchant/modular/merchant-hand-axe-idle-4dir.png';
import merchantGearWalk from '../../assets/generated/character-outlines/merchant/modular/merchant-hand-axe-walk-4dir.png';
import merchantGearAttack from '../../assets/generated/character-outlines/merchant/modular/merchant-hand-axe-attack-4dir.png';
import merchantGearDeath from '../../assets/generated/character-outlines/merchant/modular/merchant-hand-axe-death-4dir.png';
import merchantGearAppraise from '../../assets/generated/character-outlines/merchant/modular/merchant-hand-axe-appraise-weakness-4dir.png';
import merchantAppraisalTag from '../../assets/characters/merchant/modular/merchant-appraisal-tag-4dir.png';
import merchantAxeGoldGlow from '../../assets/characters/merchant/modular/merchant-axe-gold-glow-4dir.png';
import rogueCuffIdle from '../../assets/characters/rogue/modular/rogue-cuff-idle-4dir.png';
import rogueCuffWalk from '../../assets/characters/rogue/modular/rogue-cuff-walk-4dir.png';
import rogueCuffAttack from '../../assets/characters/rogue/modular/rogue-cuff-attack-4dir.png';
import rogueCuffDeath from '../../assets/characters/rogue/modular/rogue-cuff-death-4dir.png';
import rogueCuffBackstab from '../../assets/characters/rogue/modular/rogue-cuff-backstab-4dir.png';
import rogueCuffTwinStrike from '../../assets/characters/rogue/modular/rogue-cuff-twin-strike-4dir.png';
import rogueCuffAttackOff from '../../assets/characters/rogue/modular/rogue-cuff-attack-off-4dir.png';
import rogueCuffFanOfKnives from '../../assets/characters/rogue/modular/rogue-cuff-fan-of-knives-4dir.png';
import rogueCuffShadowEvade from '../../assets/characters/rogue/modular/rogue-cuff-shadow-evade-4dir.png';
import rogueCuffSonicSlash from '../../assets/characters/rogue/modular/rogue-cuff-sonic-slash-4dir.png';
import rogueGearIdle from '../../assets/characters/rogue/modular/rogue-hand-gear-idle-4dir.png';
import rogueGearWalk from '../../assets/characters/rogue/modular/rogue-hand-gear-walk-4dir.png';
import rogueGearAttack from '../../assets/characters/rogue/modular/rogue-hand-gear-attack-4dir.png';
import rogueGearDeath from '../../assets/characters/rogue/modular/rogue-hand-gear-death-4dir.png';
import rogueGearBackstab from '../../assets/characters/rogue/modular/rogue-hand-gear-backstab-4dir.png';
import rogueGearTwinStrike from '../../assets/characters/rogue/modular/rogue-hand-gear-twin-strike-4dir.png';
import rogueGearAttackOff from '../../assets/characters/rogue/modular/rogue-hand-gear-attack-off-4dir.png';
import rogueGearFanOfKnives from '../../assets/characters/rogue/modular/rogue-hand-gear-fan-of-knives-4dir.png';
import rogueGearShadowEvade from '../../assets/characters/rogue/modular/rogue-hand-gear-shadow-evade-4dir.png';
import rogueGearSonicSlash from '../../assets/characters/rogue/modular/rogue-hand-gear-sonic-slash-4dir.png';
import { CASTER_KITS, type BardSkillClip, type CasterId } from '../sim/class';
import type { RogueSkillClip } from '../sim/class';
import type { AlchemistSkillClip, BrawlerSkillClip, CrusaderSkillClip, DragoonSkillClip, GunnerSkillClip, NinjaSkillClip, ReaperSkillClip, SamuraiAction } from '../sim/class';
import alchemistElixirBody from '../../assets/characters/alchemist/modular/alchemist-body-experimental-elixir-4dir.png';
import alchemistElixirFlask from '../../assets/characters/alchemist/modular/alchemist-hand-flask-experimental-elixir-4dir.png';
import alchemistBodyIdle from '../../assets/characters/alchemist/modular/alchemist-body-idle-4dir.png';
import alchemistBodyWalk from '../../assets/characters/alchemist/modular/alchemist-body-walk-4dir.png';
import alchemistBodyAttack from '../../assets/characters/alchemist/modular/alchemist-body-attack-4dir.png';
import alchemistBodyDeath from '../../assets/characters/alchemist/modular/alchemist-body-death-4dir.png';
import alchemistBodyMiasmaPool from '../../assets/characters/alchemist/modular/alchemist-body-miasma-pool-4dir.png';
import alchemistBodyTonicToss from '../../assets/characters/alchemist/modular/alchemist-body-tonic-toss-4dir.png';
import alchemistBodyVolatileFlask from '../../assets/characters/alchemist/modular/alchemist-body-volatile-flask-4dir.png';
import alchemistFlaskIdle from '../../assets/characters/alchemist/modular/alchemist-hand-flask-idle-4dir.png';
import alchemistFlaskWalk from '../../assets/characters/alchemist/modular/alchemist-hand-flask-walk-4dir.png';
import alchemistFlaskAttack from '../../assets/characters/alchemist/modular/alchemist-hand-flask-attack-4dir.png';
import alchemistFlaskDeath from '../../assets/characters/alchemist/modular/alchemist-hand-flask-death-4dir.png';
import alchemistFlaskMiasmaPool from '../../assets/characters/alchemist/modular/alchemist-hand-flask-miasma-pool-4dir.png';
import alchemistFlaskTonicToss from '../../assets/characters/alchemist/modular/alchemist-hand-flask-tonic-toss-4dir.png';
import alchemistFlaskVolatileFlask from '../../assets/characters/alchemist/modular/alchemist-hand-flask-volatile-flask-4dir.png';
import samuraiBodyIdle from '../../assets/characters/samurai/modular/samurai-body-idle-4dir.png';
import samuraiBodyWalk from '../../assets/characters/samurai/modular/samurai-body-walk-4dir.png';
import samuraiBodyCast from '../../assets/characters/samurai/modular/samurai-body-cast-4dir.png';
import samuraiBodyAttackOff from '../../assets/characters/samurai/modular/samurai-body-attack-off-4dir.png';
import samuraiBodyAttackMain from '../../assets/characters/samurai/modular/samurai-body-attack-main-4dir.png';
import samuraiBodyDeath from '../../assets/characters/samurai/modular/samurai-body-death-4dir.png';
import samuraiBodyTripleSlash from '../../assets/characters/samurai/modular/samurai-body-triple-slash-4dir.png';
import samuraiBodyDeathMark from '../../assets/characters/samurai/modular/samurai-body-death-mark-4dir.png';
import samuraiBodyCrimsonIaido from '../../assets/characters/samurai/modular/samurai-body-crimson-iaido-4dir.png';
import samuraiMainIdle from '../../assets/characters/samurai/modular/samurai-main-hand-katana-idle-4dir.png';
import samuraiMainWalk from '../../assets/characters/samurai/modular/samurai-main-hand-katana-walk-4dir.png';
import samuraiMainCast from '../../assets/characters/samurai/modular/samurai-main-hand-katana-cast-4dir.png';
import samuraiMainAttackOff from '../../assets/characters/samurai/modular/samurai-main-hand-katana-attack-off-4dir.png';
import samuraiMainAttackMain from '../../assets/characters/samurai/modular/samurai-main-hand-katana-attack-main-4dir.png';
import samuraiMainDeath from '../../assets/characters/samurai/modular/samurai-main-hand-katana-death-4dir.png';
import samuraiMainTripleSlash from '../../assets/characters/samurai/modular/samurai-main-hand-katana-triple-slash-4dir.png';
import samuraiMainDeathMark from '../../assets/characters/samurai/modular/samurai-main-hand-katana-death-mark-4dir.png';
import samuraiMainCrimsonIaido from '../../assets/characters/samurai/modular/samurai-main-hand-katana-crimson-iaido-4dir.png';
import samuraiOffIdle from '../../assets/characters/samurai/modular/samurai-off-hand-katana-idle-4dir.png';
import samuraiOffWalk from '../../assets/characters/samurai/modular/samurai-off-hand-katana-walk-4dir.png';
import samuraiOffCast from '../../assets/characters/samurai/modular/samurai-off-hand-katana-cast-4dir.png';
import samuraiOffAttackOff from '../../assets/characters/samurai/modular/samurai-off-hand-katana-attack-off-4dir.png';
import samuraiOffAttackMain from '../../assets/characters/samurai/modular/samurai-off-hand-katana-attack-main-4dir.png';
import samuraiOffDeath from '../../assets/characters/samurai/modular/samurai-off-hand-katana-death-4dir.png';
import samuraiOffTripleSlash from '../../assets/characters/samurai/modular/samurai-off-hand-katana-triple-slash-4dir.png';
import samuraiOffDeathMark from '../../assets/characters/samurai/modular/samurai-off-hand-katana-death-mark-4dir.png';
import samuraiOffCrimsonIaido from '../../assets/characters/samurai/modular/samurai-off-hand-katana-crimson-iaido-4dir.png';
import dragoonBodyIdle from '../../assets/characters/dragoon/modular/dragoon-body-idle-4dir.png';
import dragoonBodyWalk from '../../assets/characters/dragoon/modular/dragoon-body-walk-4dir.png';
import dragoonBodyAttack from '../../assets/characters/dragoon/modular/dragoon-body-attack-4dir.png';
import dragoonBodyDeath from '../../assets/characters/dragoon/modular/dragoon-body-death-4dir.png';
import dragoonBodySkywardLeap from '../../assets/characters/dragoon/modular/dragoon-body-skyward-leap-4dir.png';
import dragoonBodyPiercingSkewer from '../../assets/characters/dragoon/modular/dragoon-body-piercing-skewer-4dir.png';
import dragoonBodyDragonrendSweep from '../../assets/characters/dragoon/modular/dragoon-body-dragonrend-sweep-4dir.png';
import dragoonHalberdIdle from '../../assets/characters/dragoon/modular/dragoon-hand-halberd-idle-4dir.png';
import dragoonHalberdWalk from '../../assets/characters/dragoon/modular/dragoon-hand-halberd-walk-4dir.png';
import dragoonHalberdAttack from '../../assets/characters/dragoon/modular/dragoon-hand-halberd-attack-4dir.png';
import dragoonHalberdDeath from '../../assets/characters/dragoon/modular/dragoon-hand-halberd-death-4dir.png';
import dragoonHalberdSkywardLeap from '../../assets/characters/dragoon/modular/dragoon-hand-halberd-skyward-leap-4dir.png';
import dragoonHalberdPiercingSkewer from '../../assets/characters/dragoon/modular/dragoon-hand-halberd-piercing-skewer-4dir.png';
import dragoonHalberdDragonrendSweep from '../../assets/characters/dragoon/modular/dragoon-hand-halberd-dragonrend-sweep-4dir.png';
import reaperCast from '../../assets/characters/reaper/source/blender/out/reaper-body-cast-4dir.png';
import reaperScytheCast from '../../assets/characters/reaper/source/blender/out/reaper-hand-scythe-cast-4dir.png';
import reaperCuffIdle from '../../assets/characters/reaper/source/blender/out/reaper-body-idle-4dir.png';
import reaperCuffWalk from '../../assets/characters/reaper/source/blender/out/reaper-body-walk-4dir.png';
import reaperCuffAttack from '../../assets/characters/reaper/source/blender/out/reaper-body-attack-4dir.png';
import reaperCuffDeath from '../../assets/characters/reaper/source/blender/out/reaper-body-death-4dir.png';
import reaperCuffBloodHarvest from '../../assets/characters/reaper/source/blender/out/reaper-body-blood-harvest-4dir.png';
import reaperCuffExecutionersMark from '../../assets/characters/reaper/source/blender/out/reaper-body-executioners-mark-4dir.png';
import reaperScytheIdle from '../../assets/characters/reaper/source/blender/out/reaper-hand-scythe-idle-4dir.png';
import reaperScytheWalk from '../../assets/characters/reaper/source/blender/out/reaper-hand-scythe-walk-4dir.png';
import reaperScytheAttack from '../../assets/characters/reaper/source/blender/out/reaper-hand-scythe-attack-4dir.png';
import reaperScytheDeath from '../../assets/characters/reaper/source/blender/out/reaper-hand-scythe-death-4dir.png';
import reaperScytheBloodHarvest from '../../assets/characters/reaper/source/blender/out/reaper-hand-scythe-blood-harvest-4dir.png';
import reaperScytheExecutionersMark from '../../assets/characters/reaper/source/blender/out/reaper-hand-scythe-executioners-mark-4dir.png';
import ninjaCuffIdle from '../../assets/characters/ninja/source/blender/out/ninja-body-idle-4dir.png';
import ninjaCuffWalk from '../../assets/characters/ninja/source/blender/out/ninja-body-walk-4dir.png';
import ninjaCuffAttack from '../../assets/characters/ninja/source/blender/out/ninja-body-attack-4dir.png';
import ninjaCuffDeath from '../../assets/characters/ninja/source/blender/out/ninja-body-death-4dir.png';
import ninjaCuffSmokeVeil from '../../assets/characters/ninja/source/blender/out/ninja-body-smoke-veil-4dir.png';
import ninjaGearIdle from '../../assets/characters/ninja/source/blender/out/ninja-hand-shuriken-idle-4dir.png';
import ninjaGearWalk from '../../assets/characters/ninja/source/blender/out/ninja-hand-shuriken-walk-4dir.png';
import ninjaGearAttack from '../../assets/characters/ninja/source/blender/out/ninja-hand-shuriken-attack-4dir.png';
import ninjaGearDeath from '../../assets/characters/ninja/source/blender/out/ninja-hand-shuriken-death-4dir.png';
import ninjaGearSmokeVeil from '../../assets/characters/ninja/source/blender/out/ninja-hand-shuriken-smoke-veil-4dir.png';
import brawlerBodyIdle from '../../assets/generated/character-outlines/brawler/modular/brawler-body-idle-4dir.png';
import brawlerBodyWalk from '../../assets/generated/character-outlines/brawler/modular/brawler-body-walk-4dir.png';
import brawlerBodyAttack from '../../assets/generated/character-outlines/brawler/modular/brawler-body-attack-4dir.png';
import brawlerBodyDeath from '../../assets/generated/character-outlines/brawler/modular/brawler-body-death-4dir.png';
import brawlerBodyFlurry from '../../assets/generated/character-outlines/brawler/modular/brawler-body-flurry-4dir.png';
import brawlerBodyKick from '../../assets/generated/character-outlines/brawler/modular/brawler-body-spinning-kick-4dir.png';
import brawlerBodyCounter from '../../assets/generated/character-outlines/brawler/modular/brawler-body-counter-4dir.png';
import brawlerBracerIdle from '../../assets/generated/character-outlines/brawler/modular/brawler-bracers-idle-4dir.png';
import brawlerBracerWalk from '../../assets/generated/character-outlines/brawler/modular/brawler-bracers-walk-4dir.png';
import brawlerBracerAttack from '../../assets/generated/character-outlines/brawler/modular/brawler-bracers-attack-4dir.png';
import brawlerBracerDeath from '../../assets/generated/character-outlines/brawler/modular/brawler-bracers-death-4dir.png';
import brawlerBracerFlurry from '../../assets/generated/character-outlines/brawler/modular/brawler-bracers-flurry-4dir.png';
import brawlerBracerKick from '../../assets/generated/character-outlines/brawler/modular/brawler-bracers-spinning-kick-4dir.png';
import brawlerBracerCounter from '../../assets/generated/character-outlines/brawler/modular/brawler-bracers-counter-4dir.png';
import crusaderBodyIdle from '../../assets/characters/crusader/source/blender/out/crusader-body-idle-4dir.png';
import crusaderBodyWalk from '../../assets/characters/crusader/source/blender/out/crusader-body-walk-4dir.png';
import crusaderBodyAttack from '../../assets/characters/crusader/source/blender/out/crusader-body-attack-4dir.png';
import crusaderBodyDeath from '../../assets/characters/crusader/source/blender/out/crusader-body-death-4dir.png';
import crusaderBodyEnrage from '../../assets/characters/crusader/source/blender/out/crusader-body-enrage-call-4dir.png';
import crusaderBodySmite from '../../assets/characters/crusader/source/blender/out/crusader-body-judgement-smite-4dir.png';
import crusaderBodyBastion from '../../assets/characters/crusader/source/blender/out/crusader-body-bastion-of-faith-4dir.png';
import crusaderMaceIdle from '../../assets/characters/crusader/source/blender/out/crusader-hand-mace-idle-4dir.png';
import crusaderMaceWalk from '../../assets/characters/crusader/source/blender/out/crusader-hand-mace-walk-4dir.png';
import crusaderMaceAttack from '../../assets/characters/crusader/source/blender/out/crusader-hand-mace-attack-4dir.png';
import crusaderMaceDeath from '../../assets/characters/crusader/source/blender/out/crusader-hand-mace-death-4dir.png';
import crusaderMaceEnrage from '../../assets/characters/crusader/source/blender/out/crusader-hand-mace-enrage-call-4dir.png';
import crusaderMaceSmite from '../../assets/characters/crusader/source/blender/out/crusader-hand-mace-judgement-smite-4dir.png';
import crusaderMaceBastion from '../../assets/characters/crusader/source/blender/out/crusader-hand-mace-bastion-of-faith-4dir.png';
import crusaderShieldIdle from '../../assets/characters/crusader/source/blender/out/crusader-hand-shield-idle-4dir.png';
import crusaderShieldWalk from '../../assets/characters/crusader/source/blender/out/crusader-hand-shield-walk-4dir.png';
import crusaderShieldAttack from '../../assets/characters/crusader/source/blender/out/crusader-hand-shield-attack-4dir.png';
import crusaderShieldDeath from '../../assets/characters/crusader/source/blender/out/crusader-hand-shield-death-4dir.png';
import crusaderShieldEnrage from '../../assets/characters/crusader/source/blender/out/crusader-hand-shield-enrage-call-4dir.png';
import crusaderShieldSmite from '../../assets/characters/crusader/source/blender/out/crusader-hand-shield-judgement-smite-4dir.png';
import crusaderShieldBastion from '../../assets/characters/crusader/source/blender/out/crusader-hand-shield-bastion-of-faith-4dir.png';
import gunnerBodyIdle from '../../assets/generated/character-outlines/gunner/modular/gunner-body-idle-4dir.png';
import gunnerBodyWalk from '../../assets/generated/character-outlines/gunner/modular/gunner-body-walk-4dir.png';
import gunnerBodyAttack from '../../assets/generated/character-outlines/gunner/modular/gunner-body-attack-4dir.png';
import gunnerBodyDeath from '../../assets/generated/character-outlines/gunner/modular/gunner-body-death-4dir.png';
import gunnerBodyBuckshot from '../../assets/generated/character-outlines/gunner/modular/gunner-body-buckshot-4dir.png';
import gunnerBodyAp from '../../assets/generated/character-outlines/gunner/modular/gunner-body-armor-piercing-4dir.png';
import gunnerBodyReload from '../../assets/generated/character-outlines/gunner/modular/gunner-body-quick-reload-4dir.png';
import gunnerCarbineIdle from '../../assets/generated/character-outlines/gunner/modular/gunner-hand-carbine-idle-4dir.png';
import gunnerCarbineWalk from '../../assets/generated/character-outlines/gunner/modular/gunner-hand-carbine-walk-4dir.png';
import gunnerCarbineAttack from '../../assets/generated/character-outlines/gunner/modular/gunner-hand-carbine-attack-4dir.png';
import gunnerCarbineDeath from '../../assets/generated/character-outlines/gunner/modular/gunner-hand-carbine-death-4dir.png';
import gunnerCarbineBuckshot from '../../assets/generated/character-outlines/gunner/modular/gunner-hand-carbine-buckshot-4dir.png';
import gunnerCarbineAp from '../../assets/generated/character-outlines/gunner/modular/gunner-hand-carbine-armor-piercing-4dir.png';
import gunnerCarbineReload from '../../assets/generated/character-outlines/gunner/modular/gunner-hand-carbine-quick-reload-4dir.png';

// Cuff sheets, because the wand is attached with its own gripping hand. The `-cuff` sheet
// ids keep these textures apart from the overworld's plain body sheets.
const wandLayers = import.meta.glob<string>('../../assets/characters/{wizard,priest}/source/blender/out/*-wand-*-4dir.png',
  { eager: true, import: 'default' });
export function wandSheet(id: CasterId, action: Action): string {
  const clip = action === 'attack' ? 'cast' : action;
  return wandLayers[`../../assets/characters/${id}/source/blender/out/${id}-wand-${clip}-4dir.png`];
}
for (const id of ['wizard', 'priest'] as const) {
  SHEETS[`${id}-wand`] = {
    idle: wandSheet(id, 'idle'), walk: wandSheet(id, 'walk'), attack: wandSheet(id, 'attack'), death: wandSheet(id, 'death'),
  };
}
SHEETS['wizard-cuff'] = { idle: wizardCuffIdle, walk: wizardCuffWalk, attack: wizardCuffCast, death: wizardCuffDeath };
SHEETS['priest-cuff'] = { idle: priestCuffIdle, walk: priestCuffWalk, attack: priestCuffCast, death: priestCuffDeath };
SHEETS['bard-cuff'] = { idle: bardCuffIdle, walk: bardCuffWalk, attack: bardCuffAttack, death: bardCuffDeath };
SHEETS['rogue-cuff'] = { idle: rogueCuffIdle, walk: rogueCuffWalk, attack: rogueCuffAttack, death: rogueCuffDeath };
export const casterSheetId = (id: CasterId) => `${id}-cuff`;

export const BARD_SKILL_CUFF_SHEETS: Record<BardSkillClip, string> = {
  'battle-song': bardCuffBattleSong,
  discord: bardCuffDiscord,
};
export const BARD_HAND_GEAR_SHEETS: Record<Action | BardSkillClip, string> = {
  idle: bardGearIdle,
  walk: bardGearWalk,
  attack: bardGearAttack,
  death: bardGearDeath,
  'battle-song': bardGearBattleSong,
  discord: bardGearDiscord,
};
export const bardSkillCuffKey = (clip: BardSkillClip) => `bard-cuff-${clip}`;
export const bardHandGearKey = (action: Action | BardSkillClip) => `bard-hand-gear-${action}`;

export const MERCHANT_CUFF_SHEETS: Record<Action | 'appraise-weakness', string> = {
  idle: merchantCuffIdle,
  walk: merchantCuffWalk,
  attack: merchantCuffAttack,
  death: merchantCuffDeath,
  'appraise-weakness': merchantCuffAppraise,
};
export const MERCHANT_HAND_GEAR_SHEETS: Record<Action | 'appraise-weakness', string> = {
  idle: merchantGearIdle,
  walk: merchantGearWalk,
  attack: merchantGearAttack,
  death: merchantGearDeath,
  'appraise-weakness': merchantGearAppraise,
};
export const MERCHANT_APPRAISAL_TAG_URL = merchantAppraisalTag;
export const MERCHANT_AXE_GOLD_GLOW_URL = merchantAxeGoldGlow;
export const merchantCuffKey = (action: Action | 'appraise-weakness') => `merchant-cuff-${action}`;
export const merchantHandGearKey = (action: Action | 'appraise-weakness') => `merchant-hand-gear-${action}`;
export const MERCHANT_APPRAISAL_TAG_KEY = 'merchant-appraisal-tag';
export const MERCHANT_AXE_GOLD_GLOW_KEY = 'merchant-axe-gold-glow';

export const ROGUE_SKILL_CUFF_SHEETS: Record<RogueSkillClip, string> = {
  backstab: rogueCuffBackstab,
  'twin-strike': rogueCuffTwinStrike,
  'attack-off': rogueCuffAttackOff,
  'fan-of-knives': rogueCuffFanOfKnives,
  'shadow-evade': rogueCuffShadowEvade,
  'sonic-slash': rogueCuffSonicSlash,
};
export const ROGUE_HAND_GEAR_SHEETS: Record<Action | RogueSkillClip, string> = {
  idle: rogueGearIdle,
  walk: rogueGearWalk,
  attack: rogueGearAttack,
  death: rogueGearDeath,
  backstab: rogueGearBackstab,
  'twin-strike': rogueGearTwinStrike,
  'attack-off': rogueGearAttackOff,
  'fan-of-knives': rogueGearFanOfKnives,
  'shadow-evade': rogueGearShadowEvade,
  'sonic-slash': rogueGearSonicSlash,
};
export const rogueSkillCuffKey = (clip: RogueSkillClip) => `rogue-cuff-${clip}`;
export const rogueHandGearKey = (action: Action | RogueSkillClip) => `rogue-hand-gear-${action}`;

export const NINJA_CUFF_SHEETS: Record<Action | NinjaSkillClip, string> = {
  idle: ninjaCuffIdle, walk: ninjaCuffWalk, attack: ninjaCuffAttack, death: ninjaCuffDeath, 'smoke-veil': ninjaCuffSmokeVeil,
};
export const NINJA_HAND_GEAR_SHEETS: Record<Action | NinjaSkillClip, string> = {
  idle: ninjaGearIdle, walk: ninjaGearWalk, attack: ninjaGearAttack, death: ninjaGearDeath, 'smoke-veil': ninjaGearSmokeVeil,
};
export const ninjaCuffKey = (action: Action | NinjaSkillClip) => `ninja-cuff-${action}`;
export const ninjaHandGearKey = (action: Action | NinjaSkillClip) => `ninja-hand-gear-${action}`;

export const BRAWLER_BODY_SHEETS: Record<Action | BrawlerSkillClip, string> = {
  idle: brawlerBodyIdle, walk: brawlerBodyWalk, attack: brawlerBodyAttack, death: brawlerBodyDeath,
  flurry: brawlerBodyFlurry, 'spinning-kick': brawlerBodyKick, counter: brawlerBodyCounter,
};
export const BRAWLER_BRACER_SHEETS: Record<Action | BrawlerSkillClip, string> = {
  idle: brawlerBracerIdle, walk: brawlerBracerWalk, attack: brawlerBracerAttack, death: brawlerBracerDeath,
  flurry: brawlerBracerFlurry, 'spinning-kick': brawlerBracerKick, counter: brawlerBracerCounter,
};
export const brawlerBodyKey = (action: Action | BrawlerSkillClip) => `brawler-body-${action}`;
export const brawlerBracerKey = (action: Action | BrawlerSkillClip) => `brawler-bracer-${action}`;

export const CRUSADER_BODY_SHEETS: Record<Action | CrusaderSkillClip, string> = {
  idle: crusaderBodyIdle, walk: crusaderBodyWalk, attack: crusaderBodyAttack, death: crusaderBodyDeath,
  'enrage-call': crusaderBodyEnrage, 'judgement-smite': crusaderBodySmite, 'bastion-of-faith': crusaderBodyBastion,
};
export const CRUSADER_MACE_SHEETS: Record<Action | CrusaderSkillClip, string> = {
  idle: crusaderMaceIdle, walk: crusaderMaceWalk, attack: crusaderMaceAttack, death: crusaderMaceDeath,
  'enrage-call': crusaderMaceEnrage, 'judgement-smite': crusaderMaceSmite, 'bastion-of-faith': crusaderMaceBastion,
};
export const CRUSADER_SHIELD_SHEETS: Record<Action | CrusaderSkillClip, string> = {
  idle: crusaderShieldIdle, walk: crusaderShieldWalk, attack: crusaderShieldAttack, death: crusaderShieldDeath,
  'enrage-call': crusaderShieldEnrage, 'judgement-smite': crusaderShieldSmite, 'bastion-of-faith': crusaderShieldBastion,
};
export const crusaderBodyKey = (action: Action | CrusaderSkillClip) => `crusader-body-${action}`;
export const crusaderMaceKey = (action: Action | CrusaderSkillClip) => `crusader-mace-${action}`;
export const crusaderShieldKey = (action: Action | CrusaderSkillClip) => `crusader-shield-${action}`;

export const GUNNER_BODY_SHEETS: Record<Action | GunnerSkillClip, string> = {
  idle: gunnerBodyIdle, walk: gunnerBodyWalk, attack: gunnerBodyAttack, death: gunnerBodyDeath,
  buckshot: gunnerBodyBuckshot, 'armor-piercing': gunnerBodyAp, 'quick-reload': gunnerBodyReload,
};
export const GUNNER_CARBINE_SHEETS: Record<Action | GunnerSkillClip, string> = {
  idle: gunnerCarbineIdle, walk: gunnerCarbineWalk, attack: gunnerCarbineAttack, death: gunnerCarbineDeath,
  buckshot: gunnerCarbineBuckshot, 'armor-piercing': gunnerCarbineAp, 'quick-reload': gunnerCarbineReload,
};
export const gunnerBodyKey = (action: Action | GunnerSkillClip) => `gunner-body-${action}`;
export const gunnerCarbineKey = (action: Action | GunnerSkillClip) => `gunner-carbine-${action}`;

export const REAPER_CUFF_SHEETS: Record<Action | ReaperSkillClip | 'cast', string> = {
  cast: reaperCast, idle: reaperCuffIdle, walk: reaperCuffWalk, attack: reaperCuffAttack, death: reaperCuffDeath,
  'blood-harvest': reaperCuffBloodHarvest, 'executioners-mark': reaperCuffExecutionersMark,
};
export const REAPER_SCYTHE_SHEETS: Record<Action | ReaperSkillClip | 'cast', string> = {
  cast: reaperScytheCast, idle: reaperScytheIdle, walk: reaperScytheWalk, attack: reaperScytheAttack, death: reaperScytheDeath,
  'blood-harvest': reaperScytheBloodHarvest, 'executioners-mark': reaperScytheExecutionersMark,
};
export const reaperCuffBaseKey = (action: Action | ReaperSkillClip | 'cast') => `reaper-cuff-${action}`;
/** Render key: the equipped skin's cuff sheet when there is one. Preload with `reaperCuffBaseKey`. */
export const reaperCuffKey = (action: Action | ReaperSkillClip | 'cast') => skinnedKey('reaper', 'cuff', action, reaperCuffBaseKey(action));
// The optional Lich skin still has four idle and six walk columns.
export function reaperBodyFrame(key: string, action: string, frame: number): number {
  if (!key.startsWith('lich-reaper-') || (action !== 'idle' && action !== 'walk')) return frame;
  const cols = REAPER_ANIM.clips[action].framesPerDirection;
  return Math.floor(frame * (cols - 2) / cols);
}
export const reaperScytheKey = (action: Action | ReaperSkillClip | 'cast') => `reaper-scythe-${action}`;

export const DRAGOON_BODY_SHEETS: Record<Action | DragoonSkillClip, string> = {
  idle: dragoonBodyIdle, walk: dragoonBodyWalk, attack: dragoonBodyAttack, death: dragoonBodyDeath,
  'skyward-leap': dragoonBodySkywardLeap, 'piercing-skewer': dragoonBodyPiercingSkewer, 'dragonrend-sweep': dragoonBodyDragonrendSweep,
};
export const DRAGOON_HALBERD_SHEETS: Record<Action | DragoonSkillClip, string> = {
  idle: dragoonHalberdIdle, walk: dragoonHalberdWalk, attack: dragoonHalberdAttack, death: dragoonHalberdDeath,
  'skyward-leap': dragoonHalberdSkywardLeap, 'piercing-skewer': dragoonHalberdPiercingSkewer, 'dragonrend-sweep': dragoonHalberdDragonrendSweep,
};
export const dragoonBodyKey = (action: Action | DragoonSkillClip) => `dragoon-body-${action}`;
export const dragoonHalberdKey = (action: Action | DragoonSkillClip) => `dragoon-halberd-${action}`;

/** Alchemist (64 × 64): weaponless body and the flask-in-hand overlay, per action and skill clip. */
export const ALCHEMIST_BODY_SHEETS: Record<Action | AlchemistSkillClip, string> = {
  'experimental-elixir': alchemistElixirBody,
  idle: alchemistBodyIdle, walk: alchemistBodyWalk, attack: alchemistBodyAttack, death: alchemistBodyDeath, 'miasma-pool': alchemistBodyMiasmaPool, 'tonic-toss': alchemistBodyTonicToss, 'volatile-flask': alchemistBodyVolatileFlask,
};
export const ALCHEMIST_FLASK_SHEETS: Record<Action | AlchemistSkillClip, string> = {
  'experimental-elixir': alchemistElixirFlask,
  idle: alchemistFlaskIdle, walk: alchemistFlaskWalk, attack: alchemistFlaskAttack, death: alchemistFlaskDeath, 'miasma-pool': alchemistFlaskMiasmaPool, 'tonic-toss': alchemistFlaskTonicToss, 'volatile-flask': alchemistFlaskVolatileFlask,
};
export const alchemistBodyKey = (action: Action | AlchemistSkillClip) => `alchemist-body-${action}`;
export const alchemistFlaskKey = (action: Action | AlchemistSkillClip) => `alchemist-flask-${action}`;

export const SAMURAI_BODY_SHEETS: Record<SamuraiAction, string> = {
  idle: samuraiBodyIdle, walk: samuraiBodyWalk, 'attack-main': samuraiBodyAttackMain, 'attack-off': samuraiBodyAttackOff, cast: samuraiBodyCast, death: samuraiBodyDeath,
  'triple-slash': samuraiBodyTripleSlash, 'death-mark': samuraiBodyDeathMark, 'crimson-iaido': samuraiBodyCrimsonIaido,
};
export const SAMURAI_MAIN_KATANA_SHEETS: Record<SamuraiAction, string> = {
  idle: samuraiMainIdle, walk: samuraiMainWalk, 'attack-main': samuraiMainAttackMain, 'attack-off': samuraiMainAttackOff, cast: samuraiMainCast, death: samuraiMainDeath,
  'triple-slash': samuraiMainTripleSlash, 'death-mark': samuraiMainDeathMark, 'crimson-iaido': samuraiMainCrimsonIaido,
};
export const SAMURAI_OFF_KATANA_SHEETS: Record<SamuraiAction, string> = {
  idle: samuraiOffIdle, walk: samuraiOffWalk, 'attack-main': samuraiOffAttackMain, 'attack-off': samuraiOffAttackOff, cast: samuraiOffCast, death: samuraiOffDeath,
  'triple-slash': samuraiOffTripleSlash, 'death-mark': samuraiOffDeathMark, 'crimson-iaido': samuraiOffCrimsonIaido,
};
export const samuraiBodyBaseKey = (action: SamuraiAction) => `samurai-body-${action}`;
/** Render key: the equipped skin's body sheet when there is one. Preload with `samuraiBodyBaseKey`. */
export const samuraiBodyKey = (action: SamuraiAction) => skinnedKey('samurai', 'body', action, samuraiBodyBaseKey(action));

// ── Cosmetic skins ─────────────────────────────────────────────────────────────
// Skin sheets live at assets/characters/<class>/skins/<skin>/modular/<skin>-<layer>-<action>-4dir.png,
// on the same frame grid as the class's own sheets. A skin is visual only: the render key functions
// above swap to `<skin>-<layer>-<action>` while the class has the skin equipped.
const SKIN_SHEET_GLOB = import.meta.glob('../../assets/characters/*/skins/*/modular/*-4dir.png', {
  eager: true, import: 'default',
}) as Record<string, string>;
/** classId → skin id → `${layer}-${action}` → url */
const SKIN_SHEETS: Record<string, Record<string, Record<string, string>>> = {};
for (const [path, url] of Object.entries(SKIN_SHEET_GLOB)) {
  const m = /characters\/([^/]+)\/skins\/([^/]+)\/modular\/(.+)-4dir\.png$/.exec(path);
  if (!m || !m[3].startsWith(`${m[2]}-`)) continue;
  ((SKIN_SHEETS[m[1]] ??= {})[m[2]] ??= {})[m[3].slice(m[2].length + 1)] = url;
}
let equippedSkins: Readonly<Record<string, string>> = {};
/** Set from progression (`skins.equipped`, class id → skin id). */
export function setEquippedSkins(equipped: Readonly<Record<string, string>>): void {
  equippedSkins = { ...equipped };
}
export function equippedSkinOf(classId: string): string | undefined {
  const skin = equippedSkins[classId];
  return skin && SKIN_SHEETS[classId]?.[skin] ? skin : undefined;
}
const SKIN_FRAME_SIZES: Record<string, { frameWidth: number; frameHeight: number }> = {};
const LOADED_SKINS = new Set<string>();

function skinnedKey(classId: string, layer: string, action: string, base: string): string {
  const skin = equippedSkins[classId];
  return skin && LOADED_SKINS.has(`${classId}:${skin}`) && SKIN_SHEETS[classId]?.[skin]?.[`${layer}-${action}`]
    ? `${skin}-${layer}-${action}`
    : base;
}

/** Queue only the currently equipped skin sheet for a class, keyed `<skin>-<layer>-<action>`. */
export function preloadClassSkins(scene: Phaser.Scene, classId: string, frameWidth: number, frameHeight: number): void {
  SKIN_FRAME_SIZES[classId] = { frameWidth, frameHeight };
  const skin = equippedSkins[classId];
  if (!skin) return;
  const sheets = SKIN_SHEETS[classId]?.[skin];
  if (!sheets) return;
  for (const [layerAction, url] of Object.entries(sheets)) {
    const key = `${skin}-${layerAction}`;
    if (!scene.textures.exists(key)) scene.load.spritesheet(key, url, { frameWidth, frameHeight });
  }
  LOADED_SKINS.add(`${classId}:${skin}`);
}

/** Lazily load any newly equipped skin textures on an active scene without bloating initial boot. */
export function loadEquippedSkins(scene: Phaser.Scene | null | undefined): void {
  if (!scene?.load || !scene.textures) return;
  const pending: string[] = [];
  for (const [classId, skin] of Object.entries(equippedSkins)) {
    const tag = `${classId}:${skin}`;
    const size = SKIN_FRAME_SIZES[classId];
    const sheets = SKIN_SHEETS[classId]?.[skin];
    if (!size || !sheets) continue;
    let missing = false;
    for (const [layerAction, url] of Object.entries(sheets)) {
      const key = `${skin}-${layerAction}`;
      if (!scene.textures.exists(key)) {
        scene.load.spritesheet(key, url, size);
        missing = true;
      }
    }
    if (missing) pending.push(tag);
    else LOADED_SKINS.add(tag);
  }
  if (pending.length > 0) {
    scene.load.once('complete', () => {
      for (const tag of pending) LOADED_SKINS.add(tag);
    });
    if (!scene.load.isLoading()) scene.load.start();
  }
}
/** The sheet layer each skinnable class's idle preview (`TROOP_IDLE_SPRITES`) shows. */
const IDLE_PREVIEW_LAYER: Readonly<Record<string, string>> = { reaper: 'cuff', samurai: 'body' };
/**
 * A troop's idle preview sprite in its equipped skin. Pass `skinId` to preview a skin that isn't
 * equipped, or null for the class's own look.
 */
export function troopIdleSprite(troopId: string, skinId?: string | null): (typeof TROOP_IDLE_SPRITES)[string] | undefined {
  const base = TROOP_IDLE_SPRITES[troopId];
  const skin = skinId === undefined ? equippedSkinOf(troopId) : skinId;
  const layer = IDLE_PREVIEW_LAYER[troopId];
  const url = skin && layer ? skinSheetUrl(troopId, skin, layer, 'idle') : undefined;
  return base && url ? { ...base, url } : base;
}
/** Url of a skin sheet, for DOM previews. */
export function skinSheetUrl(classId: string, skinId: string, layer: string, action: string): string | undefined {
  return SKIN_SHEETS[classId]?.[skinId]?.[`${layer}-${action}`];
}
export const samuraiMainKatanaKey = (action: SamuraiAction) => `samurai-main-katana-${action}`;
export const samuraiOffKatanaKey = (action: SamuraiAction) => `samurai-off-katana-${action}`;

const wand = (id: CasterId, label: string): WeaponDef => {
  const w = CASTER_KITS[id].wand;
  return { id: `${id}-wand`, label, textureKey: `weapon-${id}-wand`, width: w.width, height: w.height, pivot: w.cuffPivot, spellOrigin: w.spellOrigin };
};
export const WANDS: Record<CasterId, WeaponDef> = { wizard: wand('wizard', 'Wizard wand'), priest: wand('priest', 'Priest wand') };
export const WAND_URLS: Record<CasterId, string> = { wizard: wizardWandUrl, priest: priestWandUrl };
export const FIREBALL_URLS: Record<CasterId, string> = { wizard: wizardFireballUrl, priest: priestFireballUrl };
export const fireballKey = (id: CasterId) => `fireball-${id}`;

// ---- Crypt enemies for dungeon levels (Dungeon_progression.md) ----
import zombieIdle from '../../assets/monsters/zombie/zombie-idle-4dir.png';
import zombieWalk from '../../assets/monsters/zombie/zombie-walk-4dir.png';
import zombieAttack from '../../assets/monsters/zombie/zombie-attack-4dir.png';
import zombieDeath from '../../assets/monsters/zombie/zombie-death-4dir.png';
import slimeIdle from '../../assets/monsters/slime/slime-idle-4dir.png';
import slimeWalk from '../../assets/monsters/slime/slime-walk-4dir.png';
import slimeAttack from '../../assets/monsters/slime/slime-attack-4dir.png';
import slimeDeath from '../../assets/monsters/slime/slime-death-4dir.png';
import batIdle from '../../assets/monsters/bat-familiar/bat-familiar-idle-4dir.png';
import batWalk from '../../assets/monsters/bat-familiar/bat-familiar-walk-4dir.png';
import batAttack from '../../assets/monsters/bat-familiar/bat-familiar-attack-4dir.png';
import batDeath from '../../assets/monsters/bat-familiar/bat-familiar-death-4dir.png';
import earthliarIdle from '../../assets/monsters/earthliar/earthliar-idle-4dir.png';
import earthliarWalk from '../../assets/monsters/earthliar/earthliar-walk-4dir.png';
import earthliarAttack from '../../assets/monsters/earthliar/earthliar-attack-4dir.png';
import earthliarDeath from '../../assets/monsters/earthliar/earthliar-death-4dir.png';
import earthlimeIdle from '../../assets/monsters/earthlime/earthlime-idle-4dir.png';
import earthlimeWalk from '../../assets/monsters/earthlime/earthlime-walk-4dir.png';
import earthlimeAttack from '../../assets/monsters/earthlime/earthlime-attack-4dir.png';
import earthlimeDeath from '../../assets/monsters/earthlime/earthlime-death-4dir.png';
import treantIdle from '../../assets/monsters/treant/treant-idle-4dir.png';
import treantWalk from '../../assets/monsters/treant/treant-walk-4dir.png';
import treantAttack from '../../assets/monsters/treant/treant-attack-4dir.png';
import treantDeath from '../../assets/monsters/treant/treant-death-4dir.png';
import serpentIdle from '../../assets/monsters/two-headed-serpent/serpent-idle-4dir.png';
import serpentWalk from '../../assets/monsters/two-headed-serpent/serpent-walk-4dir.png';
import serpentAttack from '../../assets/monsters/two-headed-serpent/serpent-attack-4dir.png';
import serpentCast from '../../assets/monsters/two-headed-serpent/serpent-cast-4dir.png';
import serpentDeath from '../../assets/monsters/two-headed-serpent/serpent-death-4dir.png';
import duneStalkerIdle from '../../assets/monsters/dune-stalker/dune-stalker-idle-4dir.png';
import duneStalkerWalk from '../../assets/monsters/dune-stalker/dune-stalker-walk-4dir.png';
import duneStalkerAttack from '../../assets/monsters/dune-stalker/dune-stalker-attack-4dir.png';
import duneStalkerDeath from '../../assets/monsters/dune-stalker/dune-stalker-death-4dir.png';
import sunscaleIdle from '../../assets/monsters/sunscale-scorpion/sunscale-scorpion-idle-4dir.png';
import sunscaleWalk from '../../assets/monsters/sunscale-scorpion/sunscale-scorpion-walk-4dir.png';
import sunscaleAttack from '../../assets/monsters/sunscale-scorpion/sunscale-scorpion-attack-4dir.png';
import sunscaleDeath from '../../assets/monsters/sunscale-scorpion/sunscale-scorpion-death-4dir.png';
import dustwispIdle from '../../assets/monsters/dustwisp/dustwisp-idle-4dir.png';
import dustwispWalk from '../../assets/monsters/dustwisp/dustwisp-walk-4dir.png';
import dustwispAttack from '../../assets/monsters/dustwisp/dustwisp-attack-4dir.png';
import dustwispDeath from '../../assets/monsters/dustwisp/dustwisp-death-4dir.png';
import kharokIdle from '../../assets/monsters/kharok/kharok-idle-4dir.png';
import kharokWalk from '../../assets/monsters/kharok/kharok-walk-4dir.png';
import kharokAttack from '../../assets/monsters/kharok/kharok-attack-4dir.png';
import kharokCast from '../../assets/monsters/kharok/kharok-cast-4dir.png';
import kharokDeath from '../../assets/monsters/kharok/kharok-death-4dir.png';
import sporelingIdle from '../../assets/monsters/sporeling-dasher/sporeling-dasher-idle-4dir.png';
import sporelingWalk from '../../assets/monsters/sporeling-dasher/sporeling-dasher-walk-4dir.png';
import sporelingAttack from '../../assets/monsters/sporeling-dasher/sporeling-dasher-attack-4dir.png';
import sporelingDeath from '../../assets/monsters/sporeling-dasher/sporeling-dasher-death-4dir.png';
import blightcapIdle from '../../assets/monsters/blightcap-brute/blightcap-brute-idle-4dir.png';
import blightcapWalk from '../../assets/monsters/blightcap-brute/blightcap-brute-walk-4dir.png';
import blightcapAttack from '../../assets/monsters/blightcap-brute/blightcap-brute-attack-4dir.png';
import blightcapDeath from '../../assets/monsters/blightcap-brute/blightcap-brute-death-4dir.png';
import gloomsporeIdle from '../../assets/monsters/gloomspore-puffball/gloomspore-puffball-idle-4dir.png';
import gloomsporeWalk from '../../assets/monsters/gloomspore-puffball/gloomspore-puffball-walk-4dir.png';
import gloomsporeAttack from '../../assets/monsters/gloomspore-puffball/gloomspore-puffball-attack-4dir.png';
import gloomsporeDeath from '../../assets/monsters/gloomspore-puffball/gloomspore-puffball-death-4dir.png';
import mycelionIdle from '../../assets/monsters/mycelion/mycelion-idle-4dir.png';
import mycelionWalk from '../../assets/monsters/mycelion/mycelion-walk-4dir.png';
import mycelionAttack from '../../assets/monsters/mycelion/mycelion-attack-4dir.png';
import mycelionCast from '../../assets/monsters/mycelion/mycelion-cast-4dir.png';
import mycelionDeath from '../../assets/monsters/mycelion/mycelion-death-4dir.png';
import rimefangIdle from '../../assets/monsters/rimefang-wolf/rimefang-wolf-idle-4dir.png';
import rimefangWalk from '../../assets/monsters/rimefang-wolf/rimefang-wolf-walk-4dir.png';
import rimefangAttack from '../../assets/monsters/rimefang-wolf/rimefang-wolf-attack-4dir.png';
import rimefangDeath from '../../assets/monsters/rimefang-wolf/rimefang-wolf-death-4dir.png';
import frostbackIdle from '../../assets/monsters/frostback-brute/frostback-brute-idle-4dir.png';
import frostbackWalk from '../../assets/monsters/frostback-brute/frostback-brute-walk-4dir.png';
import frostbackAttack from '../../assets/monsters/frostback-brute/frostback-brute-attack-4dir.png';
import frostbackDeath from '../../assets/monsters/frostback-brute/frostback-brute-death-4dir.png';
import cryowispIdle from '../../assets/monsters/cryowisp/cryowisp-idle-4dir.png';
import cryowispWalk from '../../assets/monsters/cryowisp/cryowisp-walk-4dir.png';
import cryowispAttack from '../../assets/monsters/cryowisp/cryowisp-attack-4dir.png';
import cryowispDeath from '../../assets/monsters/cryowisp/cryowisp-death-4dir.png';
import skarrIdle from '../../assets/monsters/skarr/skarr-idle-4dir.png';
import skarrWalk from '../../assets/monsters/skarr/skarr-walk-4dir.png';
import skarrHurt from '../../assets/monsters/skarr/skarr-hurt-4dir.png';
import skarrAttack from '../../assets/monsters/skarr/skarr-attack-4dir.png';
import skarrCast from '../../assets/monsters/skarr/skarr-cast-4dir.png';
import skarrDeath from '../../assets/monsters/skarr/skarr-death-4dir.png';
import skarrAttackTrail from '../../assets/monsters/skarr/skarr-attack-trail-4dir.png';
import skarrSlamTrail from '../../assets/monsters/skarr/skarr-slam-trail-4dir.png';
import skarrHitChips from '../../assets/monsters/skarr/skarr-hit-chips-4dir.png';
import hollowRegentIdle from '../../assets/monsters/hollow-regent/hollow-regent-idle-4dir.png';
import hollowRegentWalk from '../../assets/monsters/hollow-regent/hollow-regent-walk-4dir.png';
import hollowRegentAttack from '../../assets/monsters/hollow-regent/hollow-regent-attack-4dir.png';
import hollowRegentThrust from '../../assets/monsters/hollow-regent/hollow-regent-attack-thrust-4dir.png';
import hollowRegentSlam from '../../assets/monsters/hollow-regent/hollow-regent-attack-slam-4dir.png';
import hollowRegentCast from '../../assets/monsters/hollow-regent/hollow-regent-cast-4dir.png';
import hollowRegentDeath from '../../assets/monsters/hollow-regent/hollow-regent-death-4dir.png';
import hollowRegentSigilUrl from '../../assets/monsters/hollow-regent/hollow-regent-violet-sigil.png';
import vharokIdle from '../../assets/monsters/abyssal-reaper/abyssal-reaper-idle-4dir.png';
import vharokWalk from '../../assets/monsters/abyssal-reaper/abyssal-reaper-walk-4dir.png';
import vharokHurt from '../../assets/monsters/abyssal-reaper/abyssal-reaper-hurt-4dir.png';
import vharokAttack from '../../assets/monsters/abyssal-reaper/abyssal-reaper-attack-4dir.png';
import vharokAttackHook from '../../assets/monsters/abyssal-reaper/abyssal-reaper-attack-hook-4dir.png';
import vharokGuillotine from '../../assets/monsters/abyssal-reaper/abyssal-reaper-attack-guillotine-4dir.png';
import vharokCast from '../../assets/monsters/abyssal-reaper/abyssal-reaper-cast-4dir.png';
import vharokPhase from '../../assets/monsters/abyssal-reaper/abyssal-reaper-phase-transition-4dir.png';
import vharokDeath from '../../assets/monsters/abyssal-reaper/abyssal-reaper-death-4dir.png';
import briarstalkerIdle from '../../assets/monsters/briarstalker/briarstalker-idle-4dir.png';
import briarstalkerWalk from '../../assets/monsters/briarstalker/briarstalker-walk-4dir.png';
import briarstalkerAttack from '../../assets/monsters/briarstalker/briarstalker-attack-4dir.png';
import briarstalkerDeath from '../../assets/monsters/briarstalker/briarstalker-death-4dir.png';
import gnarlrootIdle from '../../assets/monsters/gnarlroot-sentinel/gnarlroot-sentinel-idle-4dir.png';
import gnarlrootWalk from '../../assets/monsters/gnarlroot-sentinel/gnarlroot-sentinel-walk-4dir.png';
import gnarlrootAttack from '../../assets/monsters/gnarlroot-sentinel/gnarlroot-sentinel-attack-4dir.png';
import gnarlrootDeath from '../../assets/monsters/gnarlroot-sentinel/gnarlroot-sentinel-death-4dir.png';
import lanternshadeIdle from '../../assets/monsters/lanternshade/lanternshade-idle-4dir.png';
import lanternshadeWalk from '../../assets/monsters/lanternshade/lanternshade-walk-4dir.png';
import lanternshadeAttack from '../../assets/monsters/lanternshade/lanternshade-attack-4dir.png';
import lanternshadeDeath from '../../assets/monsters/lanternshade/lanternshade-death-4dir.png';
import vaelthornIdle from '../../assets/monsters/vaelthorn/vaelthorn-idle-4dir.png';
import vaelthornWalk from '../../assets/monsters/vaelthorn/vaelthorn-walk-4dir.png';
import vaelthornAttack from '../../assets/monsters/vaelthorn/vaelthorn-attack-4dir.png';
import vaelthornCast from '../../assets/monsters/vaelthorn/vaelthorn-cast-4dir.png';
import vaelthornDeath from '../../assets/monsters/vaelthorn/vaelthorn-death-4dir.png';
import fieldBoarIdle from '../../assets/monsters/field-boar/field-boar-idle-4dir.png';
import fieldBoarWalk from '../../assets/monsters/field-boar/field-boar-walk-4dir.png';
import fieldBoarAttack from '../../assets/monsters/field-boar/field-boar-attack-4dir.png';
import fieldBoarDeath from '../../assets/monsters/field-boar/field-boar-death-4dir.png';
import brambleHareIdle from '../../assets/monsters/bramble-hare/bramble-hare-idle-4dir.png';
import brambleHareWalk from '../../assets/monsters/bramble-hare/bramble-hare-walk-4dir.png';
import brambleHareAttack from '../../assets/monsters/bramble-hare/bramble-hare-attack-4dir.png';
import brambleHareDeath from '../../assets/monsters/bramble-hare/bramble-hare-death-4dir.png';
import mossBeetleIdle from '../../assets/monsters/moss-beetle/moss-beetle-idle-4dir.png';
import mossBeetleWalk from '../../assets/monsters/moss-beetle/moss-beetle-walk-4dir.png';
import mossBeetleAttack from '../../assets/monsters/moss-beetle/moss-beetle-attack-4dir.png';
import mossBeetleDeath from '../../assets/monsters/moss-beetle/moss-beetle-death-4dir.png';
import cinderCrowIdle from '../../assets/monsters/cinder-crow/cinder-crow-idle-4dir.png';
import cinderCrowWalk from '../../assets/monsters/cinder-crow/cinder-crow-walk-4dir.png';
import cinderCrowAttack from '../../assets/monsters/cinder-crow/cinder-crow-attack-4dir.png';
import cinderCrowDeath from '../../assets/monsters/cinder-crow/cinder-crow-death-4dir.png';
import sporeMothIdle from '../../assets/monsters/spore-moth/spore-moth-idle-4dir.png';
import sporeMothWalk from '../../assets/monsters/spore-moth/spore-moth-walk-4dir.png';
import sporeMothAttack from '../../assets/monsters/spore-moth/spore-moth-attack-4dir.png';
import sporeMothDeath from '../../assets/monsters/spore-moth/spore-moth-death-4dir.png';
import hollowHoundIdle from '../../assets/monsters/hollow-hound/hollow-hound-idle-4dir.png';
import hollowHoundWalk from '../../assets/monsters/hollow-hound/hollow-hound-walk-4dir.png';
import hollowHoundAttack from '../../assets/monsters/hollow-hound/hollow-hound-attack-4dir.png';
import hollowHoundDeath from '../../assets/monsters/hollow-hound/hollow-hound-death-4dir.png';
import rootCreeperIdle from '../../assets/monsters/root-creeper/root-creeper-idle-4dir.png';
import rootCreeperWalk from '../../assets/monsters/root-creeper/root-creeper-walk-4dir.png';
import rootCreeperAttack from '../../assets/monsters/root-creeper/root-creeper-attack-4dir.png';
import rootCreeperDeath from '../../assets/monsters/root-creeper/root-creeper-death-4dir.png';
import wispOwlIdle from '../../assets/monsters/wisp-owl/wisp-owl-idle-4dir.png';
import wispOwlWalk from '../../assets/monsters/wisp-owl/wisp-owl-walk-4dir.png';
import wispOwlAttack from '../../assets/monsters/wisp-owl/wisp-owl-attack-4dir.png';
import wispOwlDeath from '../../assets/monsters/wisp-owl/wisp-owl-death-4dir.png';
import sandViperIdle from '../../assets/monsters/sand-viper/sand-viper-idle-4dir.png';
import sandViperWalk from '../../assets/monsters/sand-viper/sand-viper-walk-4dir.png';
import sandViperAttack from '../../assets/monsters/sand-viper/sand-viper-attack-4dir.png';
import sandViperDeath from '../../assets/monsters/sand-viper/sand-viper-death-4dir.png';
import mirageJackalIdle from '../../assets/monsters/mirage-jackal/mirage-jackal-idle-4dir.png';
import mirageJackalWalk from '../../assets/monsters/mirage-jackal/mirage-jackal-walk-4dir.png';
import mirageJackalAttack from '../../assets/monsters/mirage-jackal/mirage-jackal-attack-4dir.png';
import mirageJackalDeath from '../../assets/monsters/mirage-jackal/mirage-jackal-death-4dir.png';
import cactusGolemIdle from '../../assets/monsters/cactus-golem/cactus-golem-idle-4dir.png';
import cactusGolemWalk from '../../assets/monsters/cactus-golem/cactus-golem-walk-4dir.png';
import cactusGolemAttack from '../../assets/monsters/cactus-golem/cactus-golem-attack-4dir.png';
import cactusGolemDeath from '../../assets/monsters/cactus-golem/cactus-golem-death-4dir.png';
import sunScarabIdle from '../../assets/monsters/sun-scarab/sun-scarab-idle-4dir.png';
import sunScarabWalk from '../../assets/monsters/sun-scarab/sun-scarab-walk-4dir.png';
import sunScarabAttack from '../../assets/monsters/sun-scarab/sun-scarab-attack-4dir.png';
import sunScarabDeath from '../../assets/monsters/sun-scarab/sun-scarab-death-4dir.png';
import bogToadIdle from '../../assets/monsters/bog-toad/bog-toad-idle-4dir.png';
import bogToadWalk from '../../assets/monsters/bog-toad/bog-toad-walk-4dir.png';
import bogToadAttack from '../../assets/monsters/bog-toad/bog-toad-attack-4dir.png';
import bogToadDeath from '../../assets/monsters/bog-toad/bog-toad-death-4dir.png';
import leechCrawlerIdle from '../../assets/monsters/leech-crawler/leech-crawler-idle-4dir.png';
import leechCrawlerWalk from '../../assets/monsters/leech-crawler/leech-crawler-walk-4dir.png';
import leechCrawlerAttack from '../../assets/monsters/leech-crawler/leech-crawler-attack-4dir.png';
import leechCrawlerDeath from '../../assets/monsters/leech-crawler/leech-crawler-death-4dir.png';
import fenWraithIdle from '../../assets/monsters/fen-wraith/fen-wraith-idle-4dir.png';
import fenWraithWalk from '../../assets/monsters/fen-wraith/fen-wraith-walk-4dir.png';
import fenWraithAttack from '../../assets/monsters/fen-wraith/fen-wraith-attack-4dir.png';
import fenWraithDeath from '../../assets/monsters/fen-wraith/fen-wraith-death-4dir.png';
import mireSnapperIdle from '../../assets/monsters/mire-snapper/mire-snapper-idle-4dir.png';
import mireSnapperWalk from '../../assets/monsters/mire-snapper/mire-snapper-walk-4dir.png';
import mireSnapperAttack from '../../assets/monsters/mire-snapper/mire-snapper-attack-4dir.png';
import mireSnapperDeath from '../../assets/monsters/mire-snapper/mire-snapper-death-4dir.png';
import icicleBatIdle from '../../assets/monsters/icicle-bat/icicle-bat-idle-4dir.png';
import icicleBatWalk from '../../assets/monsters/icicle-bat/icicle-bat-walk-4dir.png';
import icicleBatAttack from '../../assets/monsters/icicle-bat/icicle-bat-attack-4dir.png';
import icicleBatDeath from '../../assets/monsters/icicle-bat/icicle-bat-death-4dir.png';
import frostFoxIdle from '../../assets/monsters/frost-fox/frost-fox-idle-4dir.png';
import frostFoxWalk from '../../assets/monsters/frost-fox/frost-fox-walk-4dir.png';
import frostFoxAttack from '../../assets/monsters/frost-fox/frost-fox-attack-4dir.png';
import frostFoxDeath from '../../assets/monsters/frost-fox/frost-fox-death-4dir.png';
import glacierBeetleIdle from '../../assets/monsters/glacier-beetle/glacier-beetle-idle-4dir.png';
import glacierBeetleWalk from '../../assets/monsters/glacier-beetle/glacier-beetle-walk-4dir.png';
import glacierBeetleAttack from '../../assets/monsters/glacier-beetle/glacier-beetle-attack-4dir.png';
import glacierBeetleDeath from '../../assets/monsters/glacier-beetle/glacier-beetle-death-4dir.png';
import frostYetiIdle from '../../assets/monsters/frost-yeti/frost-yeti-idle-4dir.png';
import frostYetiWalk from '../../assets/monsters/frost-yeti/frost-yeti-walk-4dir.png';
import frostYetiAttack from '../../assets/monsters/frost-yeti/frost-yeti-attack-4dir.png';
import frostYetiDeath from '../../assets/monsters/frost-yeti/frost-yeti-death-4dir.png';

import archerCuffWalk from '../../assets/characters/archer/archer-cuff-walk-4dir.png';
import archerCuffAttack from '../../assets/characters/archer/archer-cuff-attack-4dir.png';
import archerCuffDeath from '../../assets/characters/archer/archer-cuff-death-4dir.png';
import archerBowIdle from '../../assets/characters/archer/archer-hand-bow-idle-4dir.png';
export const ARCHER_BOW_IDLE_URL = archerBowIdle;
import archerBowWalk from '../../assets/characters/archer/archer-hand-bow-walk-4dir.png';
import archerBowAttack from '../../assets/characters/archer/archer-hand-bow-attack-4dir.png';
import archerBowDeath from '../../assets/characters/archer/archer-hand-bow-death-4dir.png';
import archerIronwoodIdle from '../../assets/characters/archer/skills/archer-hand-ironwood-bow-idle-4dir.png';
import archerIronwoodWalk from '../../assets/characters/archer/skills/archer-hand-ironwood-bow-walk-4dir.png';
import archerIronwoodAttack from '../../assets/characters/archer/skills/archer-hand-ironwood-bow-attack-4dir.png';
import archerIronwoodDeath from '../../assets/characters/archer/skills/archer-hand-ironwood-bow-death-4dir.png';

import archerUnarmedIdle from '../../assets/characters/archer/archer-body-idle-4dir.png';
import archerUnarmedWalk from '../../assets/characters/archer/archer-body-walk-4dir.png';

import archerUnarmedAttack from '../../assets/characters/archer/archer-body-attack-4dir.png';
import archerUnarmedDeath from '../../assets/characters/archer/archer-body-death-4dir.png';

SHEETS['archer-unarmed'] = {
  idle: archerUnarmedIdle, walk: archerUnarmedWalk, attack: archerUnarmedAttack, death: archerUnarmedDeath,
};
SHEETS['archer-cuff'] = { idle: archerCuffIdle, walk: archerCuffWalk, attack: archerCuffAttack, death: archerCuffDeath };
SHEETS['archer-bow'] = { idle: archerBowIdle, walk: archerBowWalk, attack: archerBowAttack, death: archerBowDeath };
SHEETS['archer-ironwood'] = { idle: archerIronwoodIdle, walk: archerIronwoodWalk, attack: archerIronwoodAttack, death: archerIronwoodDeath };

// Keyed by each kit's animation id, which the ActorView uses as its sheet prefix.
SHEETS['zombie'] = { idle: zombieIdle, walk: zombieWalk, attack: zombieAttack, death: zombieDeath };
SHEETS['slime'] = { idle: slimeIdle, walk: slimeWalk, attack: slimeAttack, death: slimeDeath };
SHEETS['bat-familiar'] = { idle: batIdle, walk: batWalk, attack: batAttack, death: batDeath };
SHEETS['earthliar'] = { idle: earthliarIdle, walk: earthliarWalk, attack: earthliarAttack, death: earthliarDeath };
SHEETS['earthlime'] = { idle: earthlimeIdle, walk: earthlimeWalk, attack: earthlimeAttack, death: earthlimeDeath };
SHEETS['treant'] = { idle: treantIdle, walk: treantWalk, attack: treantAttack, death: treantDeath };
SHEETS['two-headed-serpent'] = {
  idle: serpentIdle, walk: serpentWalk, attack: serpentAttack, cast: serpentCast, death: serpentDeath,
};
SHEETS['dune-stalker'] = {
  idle: duneStalkerIdle, walk: duneStalkerWalk, attack: duneStalkerAttack, death: duneStalkerDeath,
};
SHEETS['sunscale-scorpion'] = {
  idle: sunscaleIdle, walk: sunscaleWalk, attack: sunscaleAttack, death: sunscaleDeath,
};
SHEETS['dustwisp'] = {
  idle: dustwispIdle, walk: dustwispWalk, attack: dustwispAttack, death: dustwispDeath,
};
SHEETS['kharok'] = {
  idle: kharokIdle, walk: kharokWalk, attack: kharokAttack, cast: kharokCast, death: kharokDeath,
};
SHEETS['sporeling-dasher'] = {
  idle: sporelingIdle, walk: sporelingWalk, attack: sporelingAttack, death: sporelingDeath,
};
SHEETS['blightcap-brute'] = {
  idle: blightcapIdle, walk: blightcapWalk, attack: blightcapAttack, death: blightcapDeath,
};
SHEETS['gloomspore-puffball'] = {
  idle: gloomsporeIdle, walk: gloomsporeWalk, attack: gloomsporeAttack, death: gloomsporeDeath,
};
SHEETS['mycelion'] = {
  idle: mycelionIdle, walk: mycelionWalk, attack: mycelionAttack, cast: mycelionCast, death: mycelionDeath,
};
SHEETS['rimefang-wolf'] = {
  idle: rimefangIdle, walk: rimefangWalk, attack: rimefangAttack, death: rimefangDeath,
};
SHEETS['frostback-brute'] = {
  idle: frostbackIdle, walk: frostbackWalk, attack: frostbackAttack, death: frostbackDeath,
};
SHEETS['cryowisp'] = {
  idle: cryowispIdle, walk: cryowispWalk, attack: cryowispAttack, death: cryowispDeath,
};
SHEETS['skarr'] = {
  idle: skarrIdle, walk: skarrWalk, hurt: skarrHurt, attack: skarrAttack, cast: skarrCast, death: skarrDeath,
  'attack-trail': skarrAttackTrail, 'slam-trail': skarrSlamTrail, 'hit-chips': skarrHitChips,
};
SHEETS['hollow-regent'] = {
  idle: hollowRegentIdle, walk: hollowRegentWalk, attack: hollowRegentAttack, cast: hollowRegentCast, death: hollowRegentDeath,
  'attack-thrust': hollowRegentThrust, 'attack-slam': hollowRegentSlam,
};
SHEETS['abyssal-reaper'] = {
  idle: vharokIdle, walk: vharokWalk, hurt: vharokHurt, attack: vharokAttack,
  'attack-hook': vharokAttackHook, 'attack-guillotine': vharokGuillotine, cast: vharokCast, 'phase-transition': vharokPhase, death: vharokDeath,
};
SHEETS['briarstalker'] = {
  idle: briarstalkerIdle, walk: briarstalkerWalk, attack: briarstalkerAttack, death: briarstalkerDeath,
};
SHEETS['gnarlroot-sentinel'] = {
  idle: gnarlrootIdle, walk: gnarlrootWalk, attack: gnarlrootAttack, death: gnarlrootDeath,
};
SHEETS['lanternshade'] = {
  idle: lanternshadeIdle, walk: lanternshadeWalk, attack: lanternshadeAttack, death: lanternshadeDeath,
};
SHEETS['vaelthorn'] = {
  idle: vaelthornIdle, walk: vaelthornWalk, attack: vaelthornAttack, cast: vaelthornCast, death: vaelthornDeath,
};
SHEETS['field-boar'] = { idle: fieldBoarIdle, walk: fieldBoarWalk, attack: fieldBoarAttack, death: fieldBoarDeath };
SHEETS['bramble-hare'] = { idle: brambleHareIdle, walk: brambleHareWalk, attack: brambleHareAttack, death: brambleHareDeath };
SHEETS['moss-beetle'] = { idle: mossBeetleIdle, walk: mossBeetleWalk, attack: mossBeetleAttack, death: mossBeetleDeath };
SHEETS['cinder-crow'] = { idle: cinderCrowIdle, walk: cinderCrowWalk, attack: cinderCrowAttack, death: cinderCrowDeath };
SHEETS['spore-moth'] = { idle: sporeMothIdle, walk: sporeMothWalk, attack: sporeMothAttack, death: sporeMothDeath };
SHEETS['hollow-hound'] = { idle: hollowHoundIdle, walk: hollowHoundWalk, attack: hollowHoundAttack, death: hollowHoundDeath };
SHEETS['root-creeper'] = { idle: rootCreeperIdle, walk: rootCreeperWalk, attack: rootCreeperAttack, death: rootCreeperDeath };
SHEETS['wisp-owl'] = { idle: wispOwlIdle, walk: wispOwlWalk, attack: wispOwlAttack, death: wispOwlDeath };
SHEETS['sand-viper'] = { idle: sandViperIdle, walk: sandViperWalk, attack: sandViperAttack, death: sandViperDeath };
SHEETS['mirage-jackal'] = { idle: mirageJackalIdle, walk: mirageJackalWalk, attack: mirageJackalAttack, death: mirageJackalDeath };
SHEETS['cactus-golem'] = { idle: cactusGolemIdle, walk: cactusGolemWalk, attack: cactusGolemAttack, death: cactusGolemDeath };
SHEETS['sun-scarab'] = { idle: sunScarabIdle, walk: sunScarabWalk, attack: sunScarabAttack, death: sunScarabDeath };
SHEETS['bog-toad'] = { idle: bogToadIdle, walk: bogToadWalk, attack: bogToadAttack, death: bogToadDeath };
SHEETS['leech-crawler'] = { idle: leechCrawlerIdle, walk: leechCrawlerWalk, attack: leechCrawlerAttack, death: leechCrawlerDeath };
SHEETS['fen-wraith'] = { idle: fenWraithIdle, walk: fenWraithWalk, attack: fenWraithAttack, death: fenWraithDeath };
SHEETS['mire-snapper'] = { idle: mireSnapperIdle, walk: mireSnapperWalk, attack: mireSnapperAttack, death: mireSnapperDeath };
SHEETS['icicle-bat'] = { idle: icicleBatIdle, walk: icicleBatWalk, attack: icicleBatAttack, death: icicleBatDeath };
SHEETS['frost-fox'] = { idle: frostFoxIdle, walk: frostFoxWalk, attack: frostFoxAttack, death: frostFoxDeath };
SHEETS['glacier-beetle'] = { idle: glacierBeetleIdle, walk: glacierBeetleWalk, attack: glacierBeetleAttack, death: glacierBeetleDeath };
SHEETS['frost-yeti'] = { idle: frostYetiIdle, walk: frostYetiWalk, attack: frostYetiAttack, death: frostYetiDeath };
export const HOLLOW_REGENT_SIGIL_URL = hollowRegentSigilUrl;

const MONSTER_FRAME_SIZES = new Map(Object.values(MONSTERS).map(({ anim }) => [anim.id, anim.frameSize]));

export function getActorIdleSheetUrl(id: string): string | undefined {
  return SHEETS[id]?.idle;
}

import { preloadWeaponAssets } from './weaponAssets';
import { preloadElementIcons } from './elementIcons';

/** Both scenes share Phaser's texture cache, so slice their actor sheets identically. */
export function preloadActorSheets(scene: Phaser.Scene, sheetIds?: ReadonlySet<string>, duelWeapons?: readonly string[]): void {
  preloadElementIcons(scene);
  if (!sheetIds) preloadWeaponAssets(scene, duelWeapons);
  for (const [id, sheets] of Object.entries(SHEETS)) {
    if (sheetIds && !sheetIds.has(id)) continue;
    if (duelWeapons && MONSTER_FRAME_SIZES.has(id)) continue;
    const size = id === 'rogue-cuff' ? ROGUE_ANIM.frameSize : (MONSTER_FRAME_SIZES.get(id) ?? { width: 48, height: 48 });
    for (const [action, url] of Object.entries(sheets)) {
      const key = sheetKey(id, action as Action | 'cast');
      if (!scene.textures.exists(key)) {
        scene.load.spritesheet(key, url, { frameWidth: size.width, frameHeight: size.height });
      }
    }
  }
}

const itemIconModules = import.meta.glob<string>('../../assets/ui/items/*.png', {
  eager: true,
  import: 'default',
});

/** Item icon URLs auto-loaded from `assets/ui/items/<itemId>.png`. */
export const ITEM_ICON_URLS: Record<string, string> = Object.fromEntries(
  Object.entries(itemIconModules)
    .map(([path, url]) => [path.split('/').pop()!.replace(/\.png$/, ''), url] as const)
    .filter(([id]) => id !== 'gathering-icons'),
);

export function getItemIconUrl(itemId: string): string | undefined {
  const dungeonItem = (dungeonRewardsConfig.items as Record<string, { icon: string }>)[itemId];
  if (dungeonItem) return ITEM_ICON_URLS[dungeonItem.icon];
  return ITEM_ICON_URLS[itemId] ?? (
    getEquipmentDef(itemId)?.allowedTroops?.includes('aegis-sage') ? ITEM_ICON_URLS['aegis-sage-grimoire'] : undefined
  );
}

export type LootBeaconRarity = 'common' | 'uncommon' | 'rare' | 'mythic';

export const LOOT_BEACONS = {
  frameWidth: lootBeaconsMeta.frameSize.width,
  frameHeight: lootBeaconsMeta.frameSize.height,
  frameCount: lootBeaconsMeta.frameCount,
  frameMs: lootBeaconsMeta.frameMs,
  groundAnchor: lootBeaconsMeta.groundAnchor,
  itemAnchor: lootBeaconsMeta.itemAnchor,
  urls: {
    common: lootBeaconCommonUrl,
    uncommon: lootBeaconUncommonUrl,
    rare: lootBeaconRareUrl,
    mythic: lootBeaconMythicUrl,
  } satisfies Record<LootBeaconRarity, string>,
};

export const lootBeaconKey = (rarity: LootBeaconRarity): string => `loot-beacon-${rarity}`;

export function beaconRarityForDrop(rarity: string): LootBeaconRarity {
  if (rarity === 'uncommon') return 'uncommon';
  if (rarity === 'rare') return 'rare';
  if (rarity === 'epic' || rarity === 'mythic') return 'mythic';
  return 'common';
}

import bossReliquaryStripUrl from '../../assets/ui/boss-raid/boss-reliquary-strip.png';
import bossCardBackUrl from '../../assets/ui/boss-raid/card-back.png';
import bossCardFrameCommonUrl from '../../assets/ui/boss-raid/card-frame-common.png';
import bossCardFrameUncommonUrl from '../../assets/ui/boss-raid/card-frame-uncommon.png';
import bossCardFrameRareUrl from '../../assets/ui/boss-raid/card-frame-rare.png';
import bossCardFrameMythicUrl from '../../assets/ui/boss-raid/card-frame-mythic.png';

export const BOSS_RELIQUARY_KEY = 'boss-reliquary-strip';
export const BOSS_RELIQUARY_ART = {
  key: BOSS_RELIQUARY_KEY,
  url: bossReliquaryStripUrl,
  frameWidth: 96,
  frameHeight: 96,
  frameCount: 8,
  anchorX: 48 / 96,
  anchorY: 88 / 96,
} as const;

export const BOSS_SPOILS_CARD_ART = {
  back: bossCardBackUrl,
  frames: {
    common: bossCardFrameCommonUrl,
    uncommon: bossCardFrameUncommonUrl,
    rare: bossCardFrameRareUrl,
    mythic: bossCardFrameMythicUrl,
  } satisfies Record<LootBeaconRarity, string>,
} as const;

export function preloadLootBeacons(scene: Phaser.Scene): void {
  for (const [rarity, url] of Object.entries(LOOT_BEACONS.urls) as [LootBeaconRarity, string][]) {
    const k = lootBeaconKey(rarity);
    if (!scene.textures.exists(k)) {
      scene.load.spritesheet(k, url, {
        frameWidth: LOOT_BEACONS.frameWidth,
        frameHeight: LOOT_BEACONS.frameHeight,
      });
    }
  }
  if (!scene.textures.exists(BOSS_RELIQUARY_ART.key)) {
    scene.load.spritesheet(BOSS_RELIQUARY_ART.key, BOSS_RELIQUARY_ART.url, {
      frameWidth: BOSS_RELIQUARY_ART.frameWidth,
      frameHeight: BOSS_RELIQUARY_ART.frameHeight,
    });
  }
}

export type EnchantVfxKind = 'channeling' | 'success' | 'failed';

export interface EnchantVfxFrame {
  x: number;
  y: number;
  w: number;
  h: number;
  durationMs: number;
}

export const ENCHANT_VFX: Record<EnchantVfxKind, {
  url: string;
  frameWidth: number;
  frameHeight: number;
  frames: readonly EnchantVfxFrame[];
}> = {
  channeling: {
    url: enchantChannelingUrl,
    frameWidth: enchantChannelingMeta.frameSize.width,
    frameHeight: enchantChannelingMeta.frameSize.height,
    frames: enchantChannelingMeta.rows[0].frames,
  },
  success: {
    url: enchantSuccessUrl,
    frameWidth: enchantSuccessMeta.frameSize.width,
    frameHeight: enchantSuccessMeta.frameSize.height,
    frames: enchantSuccessMeta.rows[0].frames,
  },
  failed: {
    url: enchantFailedUrl,
    frameWidth: enchantFailedMeta.frameSize.width,
    frameHeight: enchantFailedMeta.frameSize.height,
    frames: enchantFailedMeta.rows[0].frames,
  },
};

/** Load the Alchemist's body and flask-in-hand sheets (all actions and skill clips). */
export function preloadAlchemist(scene: Phaser.Scene): void {
  const frame = { frameWidth: ALCHEMIST_ANIM.frameSize.width, frameHeight: ALCHEMIST_ANIM.frameSize.height };
  const layers = [[ALCHEMIST_BODY_SHEETS, alchemistBodyKey], [ALCHEMIST_FLASK_SHEETS, alchemistFlaskKey]] as const;
  for (const [sheets, keyFor] of layers) {
    for (const [action, url] of Object.entries(sheets) as [Action | AlchemistSkillClip, string][]) {
      const key = keyFor(action);
      if (!scene.textures.exists(key)) scene.load.spritesheet(key, url, frame);
    }
  }
}

export function preloadSamurai(scene: Phaser.Scene): void {
  const frame = { frameWidth: SAMURAI_ANIM.frameSize.width, frameHeight: SAMURAI_ANIM.frameSize.height };
  const layers = [
    [SAMURAI_BODY_SHEETS, samuraiBodyBaseKey],
    [SAMURAI_MAIN_KATANA_SHEETS, samuraiMainKatanaKey],
    [SAMURAI_OFF_KATANA_SHEETS, samuraiOffKatanaKey],
  ] as const;
  for (const [sheets, keyFor] of layers) {
    for (const [action, url] of Object.entries(sheets) as [SamuraiAction, string][]) {
      const key = keyFor(action);
      if (!scene.textures.exists(key)) scene.load.spritesheet(key, url, frame);
    }
  }  preloadClassSkins(scene, 'samurai', frame.frameWidth, frame.frameHeight);
}
