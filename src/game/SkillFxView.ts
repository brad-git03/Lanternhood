import { SoulBurstView } from './SoulBurstView';
import { ninjaCuffKey } from './assets';
import blessingArt from '../../assets/characters/priest/modular/skills/blessing.json';
import blessingCast from '../../assets/characters/priest/modular/skills/blessing-cast.png';
import blessingAura from '../../assets/characters/priest/modular/skills/blessing-aura.png';
import druidFx from '../../assets/characters/druid/modular/skills/skill-effects.json';
import necromancerFx from '../../assets/characters/necromancer/modular/skills/skill-effects.json';
import cryomancerFx from '../../assets/characters/cryomancer/modular/skills/skill-effects.json';
import type { LanternFx } from '../sim/lanternhoodCombat';
import sageFx from '../../assets/characters/aegis-sage/modular/effects/effects.json';
import sageSkills from '../../assets/characters/aegis-sage/modular/skills/effects.json';
import barrierArt from '../../assets/fx/ultimates/aegis-sage-arcane-barrier/effects.json';
import { AEGIS_SAGE_ANIM, AEGIS_SAGE_SOCKETS } from '../sim/class/aegisSage';
import { SAGE } from '../sim/aegisSageCombat';
import { skillStatusEffect } from '../sim/statusEffects';
import { ARCHER_FX, ARCHER_PROJECTILE } from '../sim/class/archer';
// Visuals for live class skills (CHARACTER_LOGIC.md, Character skills). Everything is
// driven by encounter events and timed on simulation time, so Pause and Step hold it.
// Effect art is authored at world size (1×) except projectiles and hail, which the
// previews draw slightly enlarged.
import { ENCHANT_PROCS } from '../sim/enchanting';
import Phaser from 'phaser';
import { WarningTileOverlay } from './WarningTiles';
import priestFx from '../../assets/characters/priest/modular/skills/skill-effects.json';
import wizardFx from '../../assets/characters/wizard/modular/skills/skill-effects.json';
import bardFx from '../../assets/characters/bard/modular/skills/skill-effects.json';
import bardSoundWave from '../../assets/characters/bard/modular/skills/bard-sound-wave.png';
import bardDiscord from '../../assets/characters/bard/modular/skills/bard-discord.png';
import bardBattleSong from '../../assets/characters/bard/modular/skills/bard-battle-song.png';
import bardDiscordDebuff from '../../assets/characters/bard/modular/skills/bard-discord-debuff.png';
import bardInspiringAura from '../../assets/characters/bard/modular/skills/bard-inspiring-aura.png';
import merchantFx from '../../assets/characters/merchant/modular/skills/skill-effects.json';
import merchantBasicSlashArt from '../../assets/characters/merchant/modular/skills/basic-slash.json';
import merchantBasicSlashFx from '../../assets/characters/merchant/modular/skills/merchant-fx-basic-slash-4dir.png';
import merchantBasicHitSpark from '../../assets/characters/merchant/modular/skills/merchant-basic-hit-spark.png';
import merchantAppraiseGlint from '../../assets/characters/merchant/modular/skills/merchant-appraise-release-glint.png';
import merchantAppraiseCastPop from '../../assets/characters/merchant/modular/skills/merchant-appraise-cast-pop.png';
import merchantAppraiseMarkLoop from '../../assets/characters/merchant/modular/skills/merchant-appraise-mark-loop.png';
import merchantAppraiseMarkHit from '../../assets/characters/merchant/modular/skills/merchant-appraise-mark-hit.png';
import merchantCoinShockwave from '../../assets/characters/merchant/modular/skills/merchant-coin-shockwave.png';
import merchantCoinRain from '../../assets/characters/merchant/modular/skills/merchant-coin-rain.png';
import merchantCoinStunHalo from '../../assets/characters/merchant/modular/skills/merchant-coin-stun-halo.png';
import divineWardArt from '../../assets/characters/crusader/modular/skills/divine-retribution/effects.json';
import divineWardRing from '../../assets/characters/crusader/modular/skills/divine-retribution/ward-floor-ring.png';
import divineWardGlint from '../../assets/characters/crusader/modular/skills/divine-retribution/ally-shield-glint.png';
import divineWardFlash from '../../assets/characters/crusader/modular/skills/divine-retribution/ranged-hit-flash.png';
import { activeDivineWard, divineWardProtection } from '../sim/divineRetribution';
import youmuuArt from '../../assets/characters/samurai/modular/skills/youmuus-strike/effects.json';
import youmuuWake from '../../assets/characters/samurai/modular/skills/youmuus-strike/dash-wake.png';
import youmuuSpin from '../../assets/characters/samurai/modular/skills/youmuus-strike/landing-spin.png';
import youmuuContact from '../../assets/characters/samurai/modular/skills/youmuus-strike/edge-contact.png';
import swordSlashArt from '../../assets/characters/lantern-warden/modular/skills/sword-slash/effects.json';
import swordSlashSheen from '../../assets/characters/lantern-warden/modular/skills/sword-slash/blade-sheen.png';
import swordSlashWave from '../../assets/characters/lantern-warden/modular/skills/sword-slash/forward-crescent.png';
import swordSlashContact from '../../assets/characters/lantern-warden/modular/skills/sword-slash/secondary-contact.png';
import baseWardenGrips from '../../assets/characters/lantern-warden/modular/weapon-grips.json';
import greedCombatArt from '../../assets/characters/merchant/modular/skills/greed-is-good-combat/effects.json';
import greedWrap from '../../assets/characters/merchant/modular/skills/greed-is-good-combat/axe-gold-wrap.png';
import greedContact from '../../assets/characters/merchant/modular/skills/greed-is-good-combat/fire-contact.png';
import greedCoin from '../../assets/characters/merchant/modular/skills/greed-is-good-combat/coin-stun.png';
import merchantGreedPop from '../../assets/characters/merchant/modular/skills/merchant-greed-pop.png';
import rogueFx from '../../assets/characters/rogue/modular/skills/skill-effects.json';
import rogueThrustFx from '../../assets/characters/rogue/modular/skills/rogue-thrust-impact.png';
import rogueBasicSlashArt from '../../assets/characters/rogue/modular/skills/basic-slash.json';
import rogueBasicSlashFx from '../../assets/characters/rogue/modular/skills/rogue-fx-basic-slash-4dir.png';
import rogueBasicSlashOffFx from '../../assets/characters/rogue/modular/skills/rogue-fx-basic-slash-off-4dir.png';
import rogueBasicHitSpark from '../../assets/characters/rogue/modular/skills/rogue-basic-hit-spark.png';
import fencerBasicSlashArt from '../../assets/characters/fencer/modular/skills/basic-slash.json';
import fencerBasicSlashFx from '../../assets/characters/fencer/modular/skills/fencer-fx-basic-slash-4dir.png';
import fencerBasicHitSpark from '../../assets/characters/fencer/modular/skills/fencer-basic-hit-spark.png';
import brawlerBasicSlashArt from '../../assets/characters/brawler/modular/skills/basic-slash.json';
import brawlerBasicSlashFx from '../../assets/characters/brawler/modular/skills/brawler-fx-basic-slash-4dir.png';
import brawlerBasicHitSpark from '../../assets/characters/brawler/modular/skills/brawler-basic-hit-spark.png';
import samuraiBasicSlashArt from '../../assets/characters/samurai/modular/skills/basic-slash.json';
import samuraiBasicSlashMainFx from '../../assets/characters/samurai/modular/skills/samurai-fx-basic-slash-main-4dir.png';
import samuraiBasicSlashOffFx from '../../assets/characters/samurai/modular/skills/samurai-fx-basic-slash-off-4dir.png';
import samuraiBasicHitSpark from '../../assets/characters/samurai/modular/skills/samurai-basic-hit-spark.png';
import dragoonBasicSlashArt from '../../assets/characters/dragoon/modular/skills/basic-slash.json';
import dragoonBasicSlashFx from '../../assets/characters/dragoon/modular/skills/dragoon-fx-basic-slash-4dir.png';
import dragoonBasicHitSpark from '../../assets/characters/dragoon/modular/skills/dragoon-basic-hit-spark.png';
import { ROGUE_ANIM } from '../sim/class/rogue';
import rogueBackstabFx from '../../assets/characters/rogue/modular/skills/rogue-backstab.png';
import rogueTwinStrikeFx from '../../assets/characters/rogue/modular/skills/rogue-twin-strike.png';
import rogueEvasionFx from '../../assets/characters/rogue/modular/skills/rogue-evasion.png';
import { resolvePose } from '../sim/animation';
import { FENCER_FX, ALCHEMIST_FX, SAMURAI_ANIM, SAMURAI_CLIP_META, SAMURAI_FX, BRAWLER_FX, CRUSADER_FX, DRAGOON_FX, GUNNER_FX, NINJA_FX, REAPER_FX, SKYWARD_LEAP_CUES } from '../sim/class';
import { gunnerShotSockets, type GunnerShotCue } from '../sim/class/gunner';
import reaperActiveArt from '../../assets/characters/reaper/modular/skills/reaper-active-effects.json';
import reaperBasicSlashArt from '../../assets/characters/reaper/modular/skills/basic-slash.json';
import reaperBasicSlashFx from '../../assets/characters/reaper/modular/skills/reaper-fx-basic-slash-4dir.png';
import reaperBasicHitSpark from '../../assets/characters/reaper/modular/skills/reaper-basic-hit-spark.png';
import reaperBloodHarvestPng from '../../assets/characters/reaper/modular/skills/blood-harvest.png';
import reaperExecutionersMarkPng from '../../assets/characters/reaper/modular/skills/executioners-mark.png';
import reaperExecutionHookPng from '../../assets/characters/reaper/modular/skills/execution-hook.png';
import reaperGrimMomentumPng from '../../assets/characters/reaper/modular/skills/grim-momentum.png';
import reaperCrimsonEclipsePng from '../../assets/characters/reaper/modular/skills/crimson-eclipse.png';
import dragoonActiveArt from '../../assets/characters/dragoon/modular/skills/dragoon-active-effects.json';
import dragoonBasicThrustPng from '../../assets/characters/dragoon/modular/skills/basic-thrust.png';
import dragoonPiercingSkewerPng from '../../assets/characters/dragoon/modular/skills/piercing-skewer.png';
import dragoonPiercingHitSparkPng from '../../assets/characters/dragoon/modular/skills/piercing-hit-spark.png';
import dragoonSkywardTakeoffPng from '../../assets/characters/dragoon/modular/skills/skyward-takeoff.png';
import dragoonSkywardDescentPng from '../../assets/characters/dragoon/modular/skills/skyward-descent.png';
import dragoonSkywardDustPng from '../../assets/characters/dragoon/modular/skills/skyward-landing-dust.png';
import dragoonSkywardRingPng from '../../assets/characters/dragoon/modular/skills/skyward-landing-ring.png';
import dragoonSweepBackPng from '../../assets/characters/dragoon/modular/skills/dragonrend-sweep-back.png';
import dragoonSweepFrontPng from '../../assets/characters/dragoon/modular/skills/dragonrend-sweep-front.png';
import dragoonTailwindStridePng from '../../assets/characters/dragoon/modular/skills/tailwind-stride.png';
import dragoonImpaleGlintPng from '../../assets/characters/dragoon/modular/skills/impale-glint.png';
import ninjaShurikenProj from '../../assets/characters/ninja/modular/ninja-shuriken-projectile.png';
import ninjaShurikenImpact from '../../assets/characters/ninja/modular/ninja-shuriken-impact.png';
import ninjaShadowStarProj from '../../assets/characters/ninja/modular/ninja-shadow-star-projectile.png';
import ninjaShadowStarImpact from '../../assets/characters/ninja/modular/ninja-shadow-star-impact.png';
import ninjaSmokeVeilFx from '../../assets/characters/ninja/modular/ninja-smoke-veil-fx.png';
import ninjaFanRelease from '../../assets/characters/ninja/modular/ninja-shuriken-fan-release.png';
import ninjaBleed from '../../assets/characters/ninja/modular/ninja-shadow-star-bleed.png';
import brawlerPunchSe from '../../assets/characters/brawler/modular/brawler-punch-impact-se.png';
import brawlerCounterSe from '../../assets/characters/brawler/modular/brawler-counter-impact-se.png';
import brawlerPunchNe from '../../assets/characters/brawler/modular/brawler-punch-impact-ne.png';
import brawlerCounterNe from '../../assets/characters/brawler/modular/brawler-counter-impact-ne.png';
import brawlerKickDust from '../../assets/characters/brawler/modular/brawler-spinning-kick-dust.png';
import crusaderSmiteImpact from '../../assets/characters/crusader/modular/crusader-smite-impact.png';
import crusaderTauntRing from '../../assets/characters/crusader/modular/crusader-taunt-ring.png';
import crusaderWardForm from '../../assets/characters/crusader/modular/crusader-ward-form.png';
import crusaderBasicSlashArt from '../../assets/characters/crusader/modular/skills/basic-slash.json';
import crusaderBasicSlashFx from '../../assets/characters/crusader/modular/skills/crusader-fx-basic-slash-4dir.png';
import crusaderBasicHitSpark from '../../assets/characters/crusader/modular/skills/crusader-basic-hit-spark.png';
import crusaderWardLoop from '../../assets/characters/crusader/modular/crusader-ward-loop.png';
import crusaderTauntIcon from '../../assets/characters/crusader/modular/crusader-taunt-icon.png';
import gunnerBullet from '../../assets/characters/gunner/modular/gunner-bullet.png';
import gunnerBulletImpact from '../../assets/characters/gunner/modular/gunner-bullet-impact.png';
import gunnerApBullet from '../../assets/characters/gunner/modular/gunner-armor-piercing-bullet.png';
import gunnerApImpact from '../../assets/characters/gunner/modular/gunner-armor-piercing-impact.png';
import gunnerBuckshotCone from '../../assets/characters/gunner/modular/gunner-buckshot-cone.png';
import gunnerReloadGlint from '../../assets/characters/gunner/modular/gunner-reload-glint.png';
import gunnerMuzzle from '../../assets/characters/gunner/modular/gunner-muzzle-flash.png';
import gunnerApFlash from '../../assets/characters/gunner/modular/gunner-armor-piercing-flash.png';
import gunnerSmoke from '../../assets/characters/gunner/modular/gunner-gunsmoke.png';
import mendHeal from '../../assets/characters/priest/modular/skills/priest-mend-heal.png';
import mendMote from '../../assets/characters/priest/modular/skills/priest-mend-mote.png';
import radiantBolt from '../../assets/characters/priest/modular/skills/priest-radiant-bolt.png';
import radiantImpact from '../../assets/characters/priest/modular/skills/priest-radiant-impact.png';
import sanctuary from '../../assets/characters/priest/modular/skills/priest-sanctuary.png';
import arcaneWard from '../../assets/characters/wizard/modular/skills/wizard-arcane-ward.png';
import fireboltImpact from '../../assets/characters/wizard/modular/skills/wizard-firebolt-impact.png';
import firebolt from '../../assets/characters/wizard/modular/skills/wizard-firebolt.png';
import stormCircle from '../../assets/characters/wizard/modular/skills/wizard-storm-circle.png';
import stormHail from '../../assets/characters/wizard/modular/skills/wizard-storm-hail.png';
import stormImpact from '../../assets/characters/wizard/modular/skills/wizard-storm-impact.png';
import wardenGuardBody from '../../assets/characters/lantern-warden/modular/skills/lantern-warden-body-lantern-guard-4dir.png';
import wardenBasicSlashArt from '../../assets/characters/lantern-warden/modular/skills/basic-slash.json';
import wardenBasicSlashFx from '../../assets/characters/lantern-warden/modular/skills/lantern-warden-fx-basic-slash-4dir.png';
import wardenBasicHitSpark from '../../assets/characters/lantern-warden/modular/skills/lantern-warden-basic-hit-spark.png';
import wardenSweepBody from '../../assets/characters/lantern-warden/modular/skills/lantern-warden-body-sweeping-cut-4dir.png';
import wardenTemperBody from '../../assets/characters/lantern-warden/modular/skills/lantern-warden-body-tempered-strike-4dir.png';
import wardenGuardFx from '../../assets/characters/lantern-warden/modular/skills/lantern-warden-fx-lantern-guard-4dir.png';
import wardenSweepFx from '../../assets/characters/lantern-warden/modular/skills/lantern-warden-fx-sweeping-cut-4dir.png';
import wardenTemperFx from '../../assets/characters/lantern-warden/modular/skills/lantern-warden-fx-tempered-strike-4dir.png';
import wardenShield from '../../assets/characters/lantern-warden/modular/skills/copper-lantern-shield.png';
import moonSlicePng from '../../assets/characters/lantern-warden/modular/skills/moonlight-crescent-slash.png';
import moonSliceJson from '../../assets/characters/lantern-warden/modular/skills/moonlight-crescent-slash.json';
import meteorTelegraphPng from '../../assets/characters/wizard/modular/skills/meteor-storm-ground-telegraph.png';
import meteorTelegraphJson from '../../assets/characters/wizard/modular/skills/meteor-storm-ground-telegraph.json';
import meteorImpactPng from '../../assets/characters/wizard/modular/skills/meteor-storm-impact.png';
import meteorImpactJson from '../../assets/characters/wizard/modular/skills/meteor-storm-impact.json';
import shurikenSparksProjPng from '../../assets/characters/ninja/modular/skills/shuriken-sparks-projectile.png';
import shurikenSparksProjJson from '../../assets/characters/ninja/modular/skills/shuriken-sparks-projectile.json';
import shurikenSparksBurstPng from '../../assets/characters/ninja/modular/skills/shuriken-sparks-electric-burst.png';
import shurikenSparksBurstJson from '../../assets/characters/ninja/modular/skills/shuriken-sparks-electric-burst.json';
import shadowCloneSmokePng from '../../assets/characters/ninja/modular/skills/shadow-clone-smoke.png';
import shadowCloneStrikePng from '../../assets/characters/ninja/modular/skills/shadow-clone-strike.png';
import thunderSealStrikePng from '../../assets/characters/ninja/modular/skills/thunder-seal-strike.png';
import thunderSealMarkPng from '../../assets/characters/ninja/modular/skills/thunder-seal-mark.png';
import thunderSealOverloadPng from '../../assets/characters/ninja/modular/skills/thunder-seal-overload.png';
import thunderSealDischargePng from '../../assets/characters/ninja/modular/skills/thunder-seal-discharge.png';
import meteorKnuckleImpactPng from '../../assets/characters/brawler/modular/skills/meteor-knuckle-impact.png';
import ironReversalAuraPng from '../../assets/characters/brawler/modular/skills/iron-reversal-aura.png';
import ironReversalCounterPng from '../../assets/characters/brawler/modular/skills/iron-reversal-counter.png';
import cometDriveDashPng from '../../assets/characters/brawler/modular/skills/comet-drive-dash.png';
import cometDriveImpactPng from '../../assets/characters/brawler/modular/skills/comet-drive-impact.png';
import covenantAuraPng from '../../assets/characters/crusader/modular/skills/guardians-covenant-aura.png';
import covenantBeamPng from '../../assets/characters/crusader/modular/skills/guardians-covenant-beam.png';
import aegisReprisalWavePng from '../../assets/characters/crusader/modular/skills/aegis-reprisal-wave.png';
import sanctifiedBastionZonePng from '../../assets/characters/crusader/modular/skills/sanctified-bastion-zone.png';
import sanctifiedBastionPulsePng from '../../assets/characters/crusader/modular/skills/sanctified-bastion-pulse.png';
import triggerRushAuraPng from '../../assets/characters/gunner/modular/skills/trigger-rush-aura.png';
import triggerRushTracerPng from '../../assets/characters/gunner/modular/skills/trigger-rush-tracer.png';
import deadeyeCrosshairPng from '../../assets/characters/gunner/modular/skills/deadeye-crosshair.png';
import deadeyeBeamPng from '../../assets/characters/gunner/modular/skills/deadeye-beam.png';
import deadeyeImpactPng from '../../assets/characters/gunner/modular/skills/deadeye-impact.png';
import witheringBrandWavePng from '../../assets/characters/necromancer/modular/skills/withering-brand-wave.png';
import witheringBrandMarkPng from '../../assets/characters/necromancer/modular/skills/withering-brand-mark.png';
import gravebindFieldPng from '../../assets/characters/necromancer/modular/skills/gravebind-field.png';
import soulboundLegionAuraPng from '../../assets/characters/necromancer/modular/skills/soulbound-legion-aura.png';
import decayTickPng from '../../assets/characters/necromancer/modular/skills/decay-tick.png';
import horizonPiercerBurstPng from '../../assets/characters/archer/modular/skills/horizon-piercer-burst.png';
import skyfallTargetPng from '../../assets/characters/archer/modular/skills/skyfall-target.png';
import skyfallWavePng from '../../assets/characters/archer/modular/skills/skyfall-wave.png';
import predatorsTetherPng from '../../assets/characters/archer/modular/skills/predators-tether.png';
import lanternBulwarkPulsePng from '../../assets/characters/warden/modular/skills/lantern-bulwark-pulse.png';
import lanternBulwarkAuraPng from '../../assets/characters/warden/modular/skills/lantern-bulwark-aura.png';
import oathbladeFlurrySlashPng from '../../assets/characters/warden/modular/skills/oathblade-flurry-slash.png';
import oathbladeFlurryCritPng from '../../assets/characters/warden/modular/skills/oathblade-flurry-crit.png';
import stillwaterStancePng from '../../assets/characters/samurai/modular/skills/stillwater-stance.png';
import stillwaterIaidoSlashPng from '../../assets/characters/samurai/modular/skills/stillwater-iaido-slash.png';
import bulletRainPng from '../../assets/characters/gunner/modular/skills/bullet-rain.png';
import bulletRainJson from '../../assets/characters/gunner/modular/skills/bullet-rain.json';
import chargingWavePng from '../../assets/characters/brawler/modular/skills/charging-wave.png';
import chargingWaveJson from '../../assets/characters/brawler/modular/skills/charging-wave.json';
import fanOfKnivesPng from '../../assets/characters/rogue/modular/skills/fan-of-knives.png';
import fanOfKnivesJson from '../../assets/characters/rogue/modular/skills/fan-of-knives.json';
import shieldSlamPng from '../../assets/characters/crusader/modular/skills/shield-slam.png';
import shieldSlamJson from '../../assets/characters/crusader/modular/skills/shield-slam.json';
import archerArrow from '../../assets/characters/archer/archer-arrow.png';
import pinningArrow from '../../assets/characters/archer/skills/archer-pinning-arrow.png';
import piercingArrow from '../../assets/characters/archer/skills/archer-piercing-arrow.png';
import pinningImpact from '../../assets/characters/archer/skills/archer-pinning-impact.png';
import piercingImpact from '../../assets/characters/archer/skills/archer-piercing-impact.png';
import pinningSlow from '../../assets/characters/archer/skills/archer-pinning-slow.png';
import quickstepDust from '../../assets/characters/archer/skills/archer-quickstep-dust.png';
import volleyPng from '../../assets/characters/archer/skills/volley.png';
import volleyJson from '../../assets/characters/archer/skills/volley.json';
import resonantChordPng from '../../assets/characters/bard/modular/skills/resonant-chord.png';
import resonantChordJson from '../../assets/characters/bard/modular/skills/resonant-chord.json';
import tempoBreakWavePng from '../../assets/characters/bard/modular/skills/tempo-break-wave.png';
import tempoBreakDebuffPng from '../../assets/characters/bard/modular/skills/tempo-break-debuff.png';
import greataxeCleavePng from '../../assets/characters/merchant/modular/skills/greataxe-cleave.png';
import greataxeCleaveJson from '../../assets/characters/merchant/modular/skills/greataxe-cleave.json';
import holyHealingFieldPng from '../../assets/characters/priest/modular/skills/holy-healing-field.png';
import holyHealingFieldJson from '../../assets/characters/priest/modular/skills/holy-healing-field.json';
import duneClawArc from '../../assets/monsters/dune-stalker/dune-stalker-claw-arc.png';
import duneDeathDust from '../../assets/monsters/dune-stalker/dune-stalker-death-dust.png';
import scorpionVenom from '../../assets/monsters/sunscale-scorpion/sunscale-scorpion-venom-flash.png';
import dustwispBolt from '../../assets/monsters/dustwisp/dustwisp-sand-bolt.png';
import dustwispImpact from '../../assets/monsters/dustwisp/dustwisp-sand-impact.png';
import kharokSlam from '../../assets/monsters/kharok/kharok-slam-shockwave.png';
import kharokTelegraph from '../../assets/monsters/kharok/kharok-solar-rupture-telegraph.png';
import kharokEruption from '../../assets/monsters/kharok/kharok-solar-rupture-eruption.png';
import duneStalkerJson from '../../assets/monsters/dune-stalker/dune-stalker-animation.json';
import sunscaleJson from '../../assets/monsters/sunscale-scorpion/sunscale-scorpion-animation.json';
import dustwispJson from '../../assets/monsters/dustwisp/dustwisp-animation.json';
import kharokJson from '../../assets/monsters/kharok/kharok-animation.json';
import sporelingImpact from '../../assets/monsters/sporeling-dasher/sporeling-dasher-spore-impact.png';
import sporelingCollapse from '../../assets/monsters/sporeling-dasher/sporeling-dasher-collapse-spores.png';
import gloomsporeBolt from '../../assets/monsters/gloomspore-puffball/gloomspore-puffball-spore-bolt.png';
import gloomsporeImpact from '../../assets/monsters/gloomspore-puffball/gloomspore-puffball-spore-impact.png';
import mycelionSlam from '../../assets/monsters/mycelion/mycelion-slam-shockwave.png';
import mycelionTelegraph from '../../assets/monsters/mycelion/mycelion-sporefall-bloom-telegraph.png';
import mycelionEruption from '../../assets/monsters/mycelion/mycelion-sporefall-bloom-eruption.png';
import sporelingJson from '../../assets/monsters/sporeling-dasher/sporeling-dasher-animation.json';
import gloomsporeJson from '../../assets/monsters/gloomspore-puffball/gloomspore-puffball-animation.json';
import mycelionJson from '../../assets/monsters/mycelion/mycelion-animation.json';
import rimefangFrostArc from '../../assets/monsters/rimefang-wolf/rimefang-wolf-frost-arc.png';
import rimefangCollapseSnow from '../../assets/monsters/rimefang-wolf/rimefang-wolf-collapse-snow.png';
import cryowispIceLance from '../../assets/monsters/cryowisp/cryowisp-ice-lance.png';
import cryowispIceImpact from '../../assets/monsters/cryowisp/cryowisp-ice-impact.png';
import cryowispIceShatter from '../../assets/monsters/cryowisp/cryowisp-ice-shatter.png';
import absoluteZeroArt from '../../assets/monsters/skarr/absolute-zero/art.json';
import zeroTelegraph from '../../assets/monsters/skarr/absolute-zero/tile-telegraph.png';
import zeroEruption from '../../assets/monsters/skarr/absolute-zero/tile-eruption.png';
import zeroSnow from '../../assets/monsters/skarr/absolute-zero/channel-snow.png';
import zeroRune from '../../assets/monsters/skarr/absolute-zero/chest-rune.png';
import zeroShell from '../../assets/monsters/skarr/absolute-zero/ice-shell.png';
import zeroThaw from '../../assets/monsters/skarr/absolute-zero/thaw-shards.png';
import { ABSOLUTE_ZERO } from '../sim/absoluteZero';
import skarrSlam from '../../assets/monsters/skarr/skarr-slam-shockwave.png';
import skarrTelegraph from '../../assets/monsters/skarr/skarr-glacial-shatter-telegraph.png';
import skarrEruption from '../../assets/monsters/skarr/skarr-glacial-shatter-eruption.png';
import skarrAttackGround from '../../assets/monsters/skarr/skarr-attack-ground-4dir.png';
import skarrAttackIce from '../../assets/monsters/skarr/skarr-attack-ice-4dir.png';
import skarrSlamGround from '../../assets/monsters/skarr/skarr-slam-ground-4dir.png';
import skarrSlamIce from '../../assets/monsters/skarr/skarr-slam-ice-4dir.png';
import skarrIceBurstSmall from '../../assets/monsters/skarr/skarr-ice-burst-small.png';
import skarrIceBurstBig from '../../assets/monsters/skarr/skarr-ice-burst-big.png';
import rimefangJson from '../../assets/monsters/rimefang-wolf/rimefang-wolf-animation.json';
import cryowispJson from '../../assets/monsters/cryowisp/cryowisp-animation.json';
import skarrJson from '../../assets/monsters/skarr/skarr-animation.json';
import amberHexBoltUrl from '../../assets/monsters/lanternshade/amber-hex-bolt.png';
import amberHexImpactUrl from '../../assets/monsters/lanternshade/amber-hex-impact.png';
import lanternshadeJson from '../../assets/monsters/lanternshade/lanternshade-animation.json';
import vaelthornTelegraphUrl from '../../assets/monsters/vaelthorn/vaelthorn-pyre-telegraph.png';
import vaelthornEruptionUrl from '../../assets/monsters/vaelthorn/vaelthorn-pyre-eruption.png';
import vaelthornJson from '../../assets/monsters/vaelthorn/vaelthorn-animation.json';
import serpentFire from '../../assets/monsters/two-headed-serpent/serpent-fire-breath.png';
import serpentIce from '../../assets/monsters/two-headed-serpent/serpent-frost-breath.png';
import serpentFireImpact from '../../assets/monsters/two-headed-serpent/serpent-fire-impact.png';
import serpentIceImpact from '../../assets/monsters/two-headed-serpent/serpent-ice-impact.png';
import serpentFireMouth from '../../assets/monsters/two-headed-serpent/serpent-fire-mouth.png';
import serpentIceMouth from '../../assets/monsters/two-headed-serpent/serpent-frost-mouth.png';
import serpentFireResidue from '../../assets/monsters/two-headed-serpent/serpent-fire-residue.png';
import serpentIceResidue from '../../assets/monsters/two-headed-serpent/serpent-frost-residue.png';
import { SKILL_TUNING } from '../sim/combatSkills';
import { WARDEN_SKILL_META, type WardenSkillClip } from '../sim/class';
import { newSkillArt } from '../sim/newSkillArt';
import type { NewSkillFx } from '../sim/newSkills';
import { GUNNER_GRIPS } from '../sim/class/gunner';
import { newSkillTextures } from './newSkillArt';
import { clipLengthMs, DIRECTIONS, frameAt } from '../sim/clips';
import type { Combatant, Encounter, EncounterEvent } from '../sim/encounter';
import { project } from '../sim/iso';
import { SERPENT_COMBAT, SERPENT_KIT } from '../sim/serpent';
import { getWeaponEffect, resolveWeaponOverlayKey } from './weaponAssets';
import guardianArt from '../../assets/characters/priest/modular/skills/guardian-angel.json';
import intentArt from '../../assets/characters/rogue/modular/skills/killing-intent.json';
import retreatArt from '../../assets/fx/retreats/effects.json';
import { RETREAT_BY_ID, retreatProgress } from '../sim/emergencyRetreats';
import feintArt from '../../assets/characters/fencer/modular/skills/feinting-step.json';
import { preloadUltimateFx, UltimateFxView } from './UltimateFxView';
import { attackClipTime, skywardLandingPoint, VOID_SINGULARITY } from '../sim/encounter';
import { skillFxScale } from './skillFxScales';
import regentKit from '../../assets/monsters/hollow-regent/hollow-regent-animation.json';
import voidFx from '../../assets/monsters/hollow-regent/hollow-regent-void-effects.json';
import voidTelegraph from '../../assets/monsters/hollow-regent/hollow-regent-void-telegraph.png';
import voidSigil from '../../assets/monsters/hollow-regent/hollow-regent-violet-sigil.png';
import voidVortex from '../../assets/monsters/hollow-regent/hollow-regent-void-vortex.png';
import voidCollapse from '../../assets/monsters/hollow-regent/hollow-regent-void-collapse.png';
import voidMotes from '../../assets/monsters/hollow-regent/hollow-regent-void-motes.png';
import vharokJson from '../../assets/monsters/abyssal-reaper/abyssal-reaper-animation.json';
import vharokSlashUrl from '../../assets/monsters/abyssal-reaper/abyssal-reaper-slash.png';
import vharokCleaveUrl from '../../assets/monsters/abyssal-reaper/abyssal-reaper-cleave.png';
import vharokShockwaveUrl from '../../assets/monsters/abyssal-reaper/abyssal-reaper-shockwave.png';
import vharokPhantomUrl from '../../assets/monsters/abyssal-reaper/abyssal-reaper-phantom.png';
import vharokChainsUrl from '../../assets/monsters/abyssal-reaper/abyssal-reaper-chains.png';
import vharokSoulRingUrl from '../../assets/monsters/abyssal-reaper/abyssal-reaper-soul-ring.png';
import vharokEclipsePillarUrl from '../../assets/monsters/abyssal-reaper/abyssal-reaper-eclipse-pillar.png';
import vharokPhaseAuraUrl from '../../assets/monsters/abyssal-reaper/abyssal-reaper-phase-aura.png';
import frozenStatusPng from '../../assets/fx/frozen-status.png';
import frozenStatusJson from '../../assets/fx/frozen-status.json';

export interface FxSheet {
  key: string; url: string;
  frameSize: { width: number; height: number };
  frameCount: number; frameMs: number;
  durationMs?: number[];
  origin: { x: number; y: number };
}
const sheet = (key: string, url: string, spec: Omit<FxSheet, 'key' | 'url'>): FxSheet => ({
  key, url, ...spec,
});
const newSkillSheets: Readonly<Record<string, FxSheet>> = Object.fromEntries(
  Object.entries(newSkillArt).map(([key, art]) => [key, sheet('fx-new-' + key.replace('/', '-'), newSkillTextures[key], {
    frameSize: art.frameSize, frameCount: art.frameCount, origin: art.pivot,
    frameMs: art.durationMs[0], durationMs: [...art.durationMs],
  })]),
);
const flatSheet = (
  key: string, url: string,
  spec: { frameWidth: number; frameHeight: number; frameCount: number; frameMs: number; origin: { x: number; y: number } },
): FxSheet => ({
  key, url, frameSize: { width: spec.frameWidth, height: spec.frameHeight },
  frameCount: spec.frameCount, frameMs: spec.frameMs, origin: spec.origin,
});

function directionalOffset(
  meta: { rowOrder: readonly string[]; rowsPerDirection: number; columns: number },
  facing: string,
): number {
  const idx = meta.rowOrder.indexOf(facing);
  return idx >= 0 ? idx * meta.rowsPerDirection * meta.columns : 0;
}

type SamuraiFxName = keyof typeof SAMURAI_FX.effects;
import samuraiActiveArt from '../../assets/characters/samurai/modular/skills/samurai-active-effects.json';

const samuraiFxUrls = import.meta.glob<string>('../../assets/characters/samurai/modular/skills/*.png', {
  eager: true, query: '?url', import: 'default',
});
const samuraiFx = Object.fromEntries(
  (Object.entries(SAMURAI_FX.effects) as [SamuraiFxName, typeof SAMURAI_FX.effects[SamuraiFxName]][]).map(([name, meta]) => [
    name,
    sheet(`fx-samurai-${name}`, samuraiFxUrls[`../../assets/characters/samurai/modular/skills/${meta.file}`], {
      frameSize: meta.frameSize, frameCount: meta.frames, frameMs: meta.durationMs[0],
      durationMs: meta.durationMs, origin: meta.origin,
    }),
  ]),
) as Record<SamuraiFxName, FxSheet>;

type SamuraiActiveFx = keyof typeof samuraiActiveArt;
const samuraiActiveSheets = Object.fromEntries(Object.entries(samuraiActiveArt).map(([name, meta]) => [
  name, sheet(`fx-samurai-${name}`, samuraiFxUrls[`../../assets/characters/samurai/modular/skills/${meta.file}`], {
    frameSize: meta.frameSize, frameCount: meta.frames, frameMs: meta.frameMs, origin: meta.origin,
  }),
])) as Record<SamuraiActiveFx, FxSheet>;
export const SAMURAI_REVERSAL_GUARD = samuraiActiveSheets['reversal-guard'];

import alchemistActiveArt from '../../assets/characters/alchemist/modular/skills/alchemist-active-effects.json';

type AlchemistFxName = keyof typeof ALCHEMIST_FX.effects;
const alchemistFxUrls = import.meta.glob<string>('../../assets/characters/alchemist/modular/skills/*.png', {
  eager: true, query: '?url', import: 'default',
});
/** Alchemist flasks and splashes (64 × 32 reference tile, drawn at world size). */
export const ALCHEMIST_FX_SHEETS = Object.fromEntries(
  (Object.entries(ALCHEMIST_FX.effects) as [AlchemistFxName, typeof ALCHEMIST_FX.effects[AlchemistFxName]][]).map(([name, meta]) => [
    name,
    sheet(`fx-alchemist-${name}`, alchemistFxUrls[`../../assets/characters/alchemist/modular/skills/${meta.file}`], {
      frameSize: meta.frameSize, frameCount: meta.frames, frameMs: meta.durationMs[0],
      durationMs: meta.durationMs, origin: meta.origin,
    }),
  ]),
) as Record<AlchemistFxName, FxSheet>;

const reaperActiveUrls = import.meta.glob<string>('../../assets/characters/reaper/modular/skills/*.png', {
  eager: true, query: '?url', import: 'default',
});
type ReaperActiveFx = keyof typeof reaperActiveArt;
const reaperActiveSheets = Object.fromEntries(Object.entries(reaperActiveArt).map(([name, meta]) => [
  name, sheet(`fx-reaper-${name}`, reaperActiveUrls[`../../assets/characters/reaper/modular/skills/${meta.file}`], {
    frameSize: meta.frameSize, frameCount: meta.frames, frameMs: meta.frameMs, origin: meta.origin,
  }),
])) as Record<ReaperActiveFx, FxSheet>;

const dragoonActiveUrls = import.meta.glob<string>('../../assets/characters/dragoon/modular/skills/*.png', {
  eager: true, query: '?url', import: 'default',
});
type DragoonActiveFx = keyof typeof dragoonActiveArt;
const dragoonActiveSheets = Object.fromEntries(Object.entries(dragoonActiveArt).map(([name, meta]) => [
  name, sheet(`fx-dragoon-${name}`, dragoonActiveUrls[`../../assets/characters/dragoon/modular/skills/${meta.file}`], {
    frameSize: meta.frameSize, frameCount: meta.frames, frameMs: meta.frameMs, origin: meta.origin,
  }),
])) as Record<DragoonActiveFx, FxSheet>;
const dragoonActiveRows = ['se', 'sw', 'nw', 'ne'] as const;
export const DRAGOON_SPIRIT_WINGS = dragoonActiveSheets['spirit-wings'];

type AlchemistActiveFx = keyof typeof alchemistActiveArt;
const alchemistActiveSheets = Object.fromEntries(Object.entries(alchemistActiveArt).map(([name, meta]) => [
  name, sheet(`fx-alchemist-${name}`, alchemistFxUrls[`../../assets/characters/alchemist/modular/skills/${meta.file}`], {
    frameSize: meta.frameSize, frameCount: meta.frames, frameMs: meta.frameMs, origin: meta.origin,
  }),
])) as Record<AlchemistActiveFx, FxSheet>;

type FencerFxName = 'precision' | 'parry' | 'exposed' | 'lunge-trail' | 'lunge-impact' | 'riposte' | 'en-garde-aura' | 'en-garde-blade';
interface FencerFxMeta {
  file: string; frameSize: { width: number; height: number }; frames: number; columns?: number;
  durationMs: number[]; origin: { x: number; y: number }; directionOrder?: string[]; loopRange?: [number, number];
}
const fencerFxUrls = import.meta.glob<string>('../../assets/characters/fencer/modular/skills/*.png', {
  eager: true, query: '?url', import: 'default',
});
const fencerFxMeta = FENCER_FX.effects as unknown as Record<FencerFxName, FencerFxMeta>;
/** Fencer combat effects, drawn at the Fencer's own sprite density. Held and looping effects run on a fixed frame clock. */
const FENCER_FX_SHEETS = Object.fromEntries(
  (['precision', 'parry', 'exposed', 'lunge-trail', 'lunge-impact', 'riposte', 'en-garde-aura', 'en-garde-blade'] as const).map((name) => {
    const meta = fencerFxMeta[name];
    const held = name === 'exposed' || name === 'en-garde-aura';
    return [name, sheet(`fx-fencer-${name}`, fencerFxUrls[`../../assets/characters/fencer/modular/skills/${meta.file}`], {
      frameSize: meta.frameSize, frameCount: meta.frames, frameMs: meta.durationMs[0],
      ...(held ? {} : { durationMs: meta.durationMs }), origin: meta.origin,
    })];
  }),
) as Record<FencerFxName, FxSheet>;
const feintSheets = Object.fromEntries(Object.entries(feintArt).map(([name, meta]) => [
  name, sheet(`fx-fencer-feint-${name}`, fencerFxUrls[`../../assets/characters/fencer/modular/skills/${meta.file}`], {
    frameSize: meta.frameSize, frameCount: meta.frames, frameMs: meta.frameMs, origin: meta.origin,
  }),
])) as Record<keyof typeof feintArt, FxSheet>;
const feintRows = ['se', 'sw', 'nw', 'ne'] as const;
const retreatUrls = import.meta.glob<string>('../../assets/fx/retreats/*/*.png',
  { eager: true, query: '?url', import: 'default' });
const retreatSheets = Object.fromEntries(Object.entries(retreatArt).map(([id, effects]) => [
  id, Object.fromEntries(Object.entries(effects).map(([name, meta]) => [
    name, sheet(`fx-${id}-${name}`, retreatUrls[`../../assets/fx/retreats/${meta.file}`], {
      frameSize: meta.frameSize, frameCount: meta.frames, frameMs: meta.frameMs, origin: meta.origin,
    }),
  ])),
])) as Record<string, Partial<Record<'prepare' | 'depart' | 'trail' | 'land' | 'link' | 'accent', FxSheet>>>;
const supportArt = { ...guardianArt, ...intentArt };
const supportUrls = import.meta.glob<string>([
  '../../assets/characters/priest/modular/skills/*.png',
  '../../assets/characters/rogue/modular/skills/*.png',
], { eager: true, query: '?url', import: 'default' });
const supportSheets = Object.fromEntries(Object.entries(supportArt).map(([name, meta]) => [
  name, sheet(`fx-${name}`, supportUrls[`../../assets/characters/${meta.file}`], {
    frameSize: meta.frameSize, frameCount: meta.frames, frameMs: meta.frameMs, origin: meta.origin,
  }),
])) as Record<keyof typeof supportArt, FxSheet>;
export const GUARDIAN_ANGEL_WINGS = supportSheets['guardian-wings'];
export const KILLING_INTENT_DAGGERS = supportSheets['intent-daggers'];

const FENCER_FX_SCALE = 2;
const fencerRow = (name: FencerFxName, facing: string) => {
  const meta = fencerFxMeta[name];
  const row = meta.directionOrder?.indexOf(facing) ?? -1;
  return row > 0 ? row * (meta.columns ?? meta.frames) : 0;
};

const sigil = regentKit.castEffect;
const sigilMs = sigil.durationMs.reduce((total, ms) => total + ms, 0);
const frozenRow = frozenStatusJson.rows[0];

export const MERCHANT_GREED_WRAP = greedCombatArt.effects['axe-gold-wrap'];
const greedContactArt = greedCombatArt.effects['fire-contact'];
const greedCoinArt = greedCombatArt.effects['coin-stun'];

const wardRingArt = divineWardArt.effects['ward-floor-ring'];
const wardGlintArt = divineWardArt.effects['ally-shield-glint'];
const wardFlashArt = divineWardArt.effects['ranged-hit-flash'];

export const WARDEN_SWORD_SHEEN = swordSlashArt.effects['blade-sheen'];
const swordSlashWaveArt = swordSlashArt.effects['forward-crescent'];
const swordSlashContactArt = swordSlashArt.effects['secondary-contact'];

const youmuuWakeArt = youmuuArt.effects['dash-wake'];
const youmuuSpinArt = youmuuArt.effects['landing-spin'];
const youmuuContactArt = youmuuArt.effects['edge-contact'];

export const FX = {
  youmuuWake: sheet('fx-samurai-youmuu-wake', youmuuWake, {
    ...youmuuWakeArt, origin: youmuuWakeArt.pivot, frameMs: youmuuWakeArt.durationMs[0],
  }),
  youmuuSpin: sheet('fx-samurai-youmuu-spin', youmuuSpin, {
    ...youmuuSpinArt, origin: youmuuSpinArt.pivot, frameMs: youmuuSpinArt.durationMs[0],
  }),
  youmuuContact: sheet('fx-samurai-youmuu-contact', youmuuContact, {
    ...youmuuContactArt, origin: youmuuContactArt.pivot, frameMs: youmuuContactArt.durationMs[0],
  }),
  swordSlashSheen: sheet('fx-warden-sword-slash-sheen', swordSlashSheen, {
    ...WARDEN_SWORD_SHEEN, origin: WARDEN_SWORD_SHEEN.pivot, frameMs: WARDEN_SWORD_SHEEN.durationMs[0],
  }),
  swordSlashWave: sheet('fx-warden-sword-slash-wave', swordSlashWave, {
    ...swordSlashWaveArt, origin: swordSlashWaveArt.pivot, frameMs: swordSlashWaveArt.durationMs[0],
  }),
  swordSlashContact: sheet('fx-warden-sword-slash-contact', swordSlashContact, {
    ...swordSlashContactArt, origin: swordSlashContactArt.pivot, frameMs: swordSlashContactArt.durationMs[0],
  }),
  divineWardRing: sheet('fx-divine-retribution-ring', divineWardRing, {
    ...wardRingArt, origin: wardRingArt.pivot, frameMs: wardRingArt.durationMs[0],
  }),
  divineWardGlint: sheet('fx-divine-retribution-glint', divineWardGlint, {
    ...wardGlintArt, origin: wardGlintArt.pivot, frameMs: wardGlintArt.durationMs[0],
  }),
  divineWardFlash: sheet('fx-divine-retribution-block', divineWardFlash, {
    ...wardFlashArt, origin: wardFlashArt.pivot, frameMs: wardFlashArt.durationMs[0],
  }),
  greedWrap: sheet('fx-merchant-greed-wrap', greedWrap, {
    ...MERCHANT_GREED_WRAP, origin: MERCHANT_GREED_WRAP.pivot, frameMs: MERCHANT_GREED_WRAP.durationMs[0],
  }),
  greedFireContact: sheet('fx-merchant-greed-fire-contact', greedContact, {
    ...greedContactArt, origin: greedContactArt.pivot, frameMs: greedContactArt.durationMs[0],
  }),
  greedCoinStun: sheet('fx-merchant-greed-coin-stun', greedCoin, {
    ...greedCoinArt, origin: greedCoinArt.pivot, frameMs: greedCoinArt.durationMs[0],
  }),
  blessingCast: sheet('fx-priest-blessing-cast', blessingCast, blessingArt.effects['blessing-cast']),
  blessingAura: sheet('fx-priest-blessing-aura', blessingAura, blessingArt.effects['blessing-aura']),
  zeroTelegraph: sheet('fx-absolute-zero-telegraph', zeroTelegraph, absoluteZeroArt['tile-telegraph']),
  zeroEruption: sheet('fx-absolute-zero-eruption', zeroEruption, absoluteZeroArt['tile-eruption']),
  zeroSnow: sheet('fx-absolute-zero-snow', zeroSnow, absoluteZeroArt['channel-snow']),
  zeroRune: sheet('fx-absolute-zero-rune', zeroRune, absoluteZeroArt['chest-rune']),
  zeroShell: sheet('fx-absolute-zero-shell', zeroShell, absoluteZeroArt['ice-shell']),
  zeroThaw: sheet('fx-absolute-zero-thaw', zeroThaw, absoluteZeroArt['thaw-shards']),
  voidTelegraph: sheet('fx-void-telegraph', voidTelegraph, voidFx.effects.telegraph),
  voidSigil: sheet('fx-void-sigil', voidSigil, {
    frameSize: sigil.frameSize, frameCount: sigil.frameCount, origin: sigil.groundAnchor, frameMs: sigil.durationMs[0],
    durationMs: sigil.durationMs.map((ms) => ms * VOID_SINGULARITY.windupMs / sigilMs),
  }),
  voidVortex: sheet('fx-void-vortex', voidVortex, voidFx.effects.vortex),
  voidCollapse: sheet('fx-void-collapse', voidCollapse, voidFx.effects.collapse),
  voidMotes: sheet('fx-void-motes', voidMotes, voidFx.effects.motes),
  frozenStatus: sheet('fx-frozen-status', frozenStatusPng, {
    frameSize: frozenStatusJson.frameSize,
    frameCount: frozenRow.frames.length,
    frameMs: frozenRow.frames[0]?.durationMs ?? 75,
    durationMs: frozenRow.frames.map((f) => f.durationMs),
    origin: frozenRow.origin,
  }),
  serpentFire: sheet('fx-serpent-fire', serpentFire, {
    ...SERPENT_KIT.effects.fire, frameMs: SERPENT_KIT.effects.fire.durationMs[0],
  }),
  serpentIce: sheet('fx-serpent-ice', serpentIce, {
    ...SERPENT_KIT.effects.ice, frameMs: SERPENT_KIT.effects.ice.durationMs[0],
  }),
  serpentFireMouth: sheet('fx-serpent-fire-mouth', serpentFireMouth, {
    ...SERPENT_KIT.effects.fire.mouth, frameMs: SERPENT_KIT.effects.fire.mouth.durationMs[0],
  }),
  serpentIceMouth: sheet('fx-serpent-ice-mouth', serpentIceMouth, {
    ...SERPENT_KIT.effects.ice.mouth, frameMs: SERPENT_KIT.effects.ice.mouth.durationMs[0],
  }),
  serpentFireResidue: sheet('fx-serpent-fire-residue', serpentFireResidue, {
    ...SERPENT_KIT.effects.fire.residue, frameMs: SERPENT_KIT.effects.fire.residue.durationMs[0],
  }),
  serpentIceResidue: sheet('fx-serpent-ice-residue', serpentIceResidue, {
    ...SERPENT_KIT.effects.ice.residue, frameMs: SERPENT_KIT.effects.ice.residue.durationMs[0],
  }),
  serpentFireImpact: sheet('fx-serpent-fire-impact', serpentFireImpact, {
    ...SERPENT_KIT.effects.fire.impact, frameMs: SERPENT_KIT.effects.fire.impact.durationMs[0],
  }),
  serpentIceImpact: sheet('fx-serpent-ice-impact', serpentIceImpact, {
    ...SERPENT_KIT.effects.ice.impact, frameMs: SERPENT_KIT.effects.ice.impact.durationMs[0],
  }),
  firebolt: sheet('fx-firebolt', firebolt, wizardFx.firebolt.projectile),
  fireboltImpact: sheet('fx-firebolt-impact', fireboltImpact, wizardFx.firebolt.impact),
  stormCircle: sheet('fx-storm-circle', stormCircle, wizardFx['storm-rain'].circle),
  stormHail: sheet('fx-storm-hail', stormHail, wizardFx['storm-rain'].hail),
  stormImpact: sheet('fx-storm-impact', stormImpact, wizardFx['storm-rain'].impact),
  arcaneWard: sheet('fx-arcane-ward', arcaneWard, wizardFx['arcane-ward'].barrier),
  mendMote: sheet('fx-mend-mote', mendMote, priestFx.mend.mote),
  mendHeal: sheet('fx-mend-heal', mendHeal, priestFx.mend.heal),
  sanctuary: sheet('fx-sanctuary', sanctuary, priestFx.sanctuary.shield),
  radiantBolt: sheet('fx-radiant-bolt', radiantBolt, priestFx['radiant-bolt'].projectile),
  radiantImpact: sheet('fx-radiant-impact', radiantImpact, priestFx['radiant-bolt'].impact),
  soundWave: flatSheet('fx-bard-sound-wave', bardSoundWave, bardFx.effects['sound-wave']),
  discord: flatSheet('fx-bard-discord', bardDiscord, bardFx.effects.discord),
  battleSong: flatSheet('fx-bard-battle-song', bardBattleSong, bardFx.effects['battle-song']),
  discordDebuff: flatSheet('fx-bard-discord-debuff', bardDiscordDebuff, bardFx.effects['discord-debuff']),
  inspiringAura: flatSheet('fx-bard-inspiring-aura', bardInspiringAura, bardFx.effects['inspiring-aura']),
  axeSlash: sheet('fx-merchant-axe-slash', merchantBasicHitSpark, {
    frameSize: merchantBasicSlashArt.effects['basic-hit-spark'].frameSize,
    frameCount: merchantBasicSlashArt.effects['basic-hit-spark'].frames,
    frameMs: merchantBasicSlashArt.effects['basic-hit-spark'].durationMs[0],
    durationMs: merchantBasicSlashArt.effects['basic-hit-spark'].durationMs,
    origin: merchantBasicSlashArt.effects['basic-hit-spark'].origin,
  }),
  appraiseGlint: flatSheet('fx-merchant-appraise-glint', merchantAppraiseGlint, merchantFx.effects['appraise-release-glint']),
  appraiseCastPop: flatSheet('fx-merchant-appraise-cast-pop', merchantAppraiseCastPop, merchantFx.effects['appraise-cast-pop']),
  appraiseMarkLoop: flatSheet('fx-merchant-appraise-mark-loop', merchantAppraiseMarkLoop, merchantFx.effects['appraise-mark-loop']),
  appraiseMarkHit: flatSheet('fx-merchant-appraise-mark-hit', merchantAppraiseMarkHit, merchantFx.effects['appraise-mark-hit']),
  coinShockwave: flatSheet('fx-merchant-coin-shockwave', merchantCoinShockwave, merchantFx.effects['coin-shockwave']),
  coinRain: flatSheet('fx-merchant-coin-rain', merchantCoinRain, merchantFx.effects['coin-rain']),
  coinStunHalo: flatSheet('fx-merchant-coin-stun-halo', merchantCoinStunHalo, merchantFx.effects['coin-stun-halo']),
  greedPop: flatSheet('fx-merchant-greed-pop', merchantGreedPop, merchantFx.effects['greed-pop']),
  rogueThrust: sheet('fx-rogue-thrust', rogueThrustFx, {
    frameSize: { width: 72, height: 64 }, frameCount: 2, frameMs: 45, origin: { x: 36, y: 50 },
    durationMs: ROGUE_ANIM.clips.attack.durationMs.slice(2, 4),
  }),
  rogueBackstab: flatSheet('fx-rogue-backstab', rogueBackstabFx, rogueFx.effects.backstab),
  rogueTwinStrike: flatSheet('fx-rogue-twin-strike', rogueTwinStrikeFx, rogueFx.effects['twin-strike']),
  rogueEvasion: flatSheet('fx-rogue-evasion', rogueEvasionFx, rogueFx.effects.evasion),
  shuriken: sheet('fx-ninja-shuriken', ninjaShurikenProj, { ...NINJA_FX.shurikenProjectile, frameCount: NINJA_FX.shurikenProjectile.frames }),
  shurikenImpact: sheet('fx-ninja-shuriken-impact', ninjaShurikenImpact, { ...NINJA_FX.shurikenImpact, frameCount: NINJA_FX.shurikenImpact.frames }),
  shadowStar: sheet('fx-ninja-shadow-star', ninjaShadowStarProj, { ...NINJA_FX.shadowStarProjectile, frameCount: NINJA_FX.shadowStarProjectile.frames }),
  shadowStarImpact: sheet('fx-ninja-shadow-star-impact', ninjaShadowStarImpact, { ...NINJA_FX.shadowStarImpact, frameCount: NINJA_FX.shadowStarImpact.frames }),
  ninjaFanRelease: sheet('fx-ninja-fan-release', ninjaFanRelease, { ...NINJA_FX.shurikenFanRelease, frameCount: NINJA_FX.shurikenFanRelease.frames }),
  ninjaBleed: sheet('fx-ninja-bleed', ninjaBleed, { ...NINJA_FX.shadowStarBleed, frameCount: NINJA_FX.shadowStarBleed.frames }),
  smokeVeil: sheet('fx-ninja-smoke-veil', ninjaSmokeVeilFx, {
    frameSize: NINJA_FX.smokeVeil.frameSize, frameCount: NINJA_FX.smokeVeil.frames,
    frameMs: NINJA_FX.smokeVeil.frameMs, origin: NINJA_FX.smokeVeil.groundAnchor,
  }),
  brawlerPunch: sheet('fx-brawler-punch', brawlerPunchSe, { ...BRAWLER_FX.punch.se, frameCount: BRAWLER_FX.punch.se.frames }),
  brawlerCounter: sheet('fx-brawler-counter', brawlerCounterSe, { ...BRAWLER_FX.counter.se, frameCount: BRAWLER_FX.counter.se.frames }),
  brawlerPunchRear: sheet('fx-brawler-punch-ne', brawlerPunchNe, { ...BRAWLER_FX.punch.ne, frameCount: BRAWLER_FX.punch.ne.frames }),
  brawlerCounterRear: sheet('fx-brawler-counter-ne', brawlerCounterNe, { ...BRAWLER_FX.counter.ne, frameCount: BRAWLER_FX.counter.ne.frames }),
  brawlerKick: sheet('fx-brawler-kick', brawlerKickDust, { ...BRAWLER_FX.kick, frameCount: BRAWLER_FX.kick.frames }),
  rogueBasicHitSpark: sheet('fx-rogue-basic-hit-spark', rogueBasicHitSpark, {
    frameSize: rogueBasicSlashArt.effects['basic-hit-spark'].frameSize,
    frameCount: rogueBasicSlashArt.effects['basic-hit-spark'].frames,
    frameMs: rogueBasicSlashArt.effects['basic-hit-spark'].durationMs[0],
    durationMs: rogueBasicSlashArt.effects['basic-hit-spark'].durationMs,
    origin: rogueBasicSlashArt.effects['basic-hit-spark'].origin,
  }),
  fencerBasicHitSpark: sheet('fx-fencer-basic-hit-spark', fencerBasicHitSpark, {
    frameSize: fencerBasicSlashArt.effects['basic-hit-spark'].frameSize,
    frameCount: fencerBasicSlashArt.effects['basic-hit-spark'].frames,
    frameMs: fencerBasicSlashArt.effects['basic-hit-spark'].durationMs[0],
    durationMs: fencerBasicSlashArt.effects['basic-hit-spark'].durationMs,
    origin: fencerBasicSlashArt.effects['basic-hit-spark'].origin,
  }),
  brawlerBasicHitSpark: sheet('fx-brawler-basic-hit-spark', brawlerBasicHitSpark, {
    frameSize: brawlerBasicSlashArt.effects['basic-hit-spark'].frameSize,
    frameCount: brawlerBasicSlashArt.effects['basic-hit-spark'].frames,
    frameMs: brawlerBasicSlashArt.effects['basic-hit-spark'].durationMs[0],
    durationMs: brawlerBasicSlashArt.effects['basic-hit-spark'].durationMs,
    origin: brawlerBasicSlashArt.effects['basic-hit-spark'].origin,
  }),
  samuraiBasicHitSpark: sheet('fx-samurai-basic-hit-spark', samuraiBasicHitSpark, {
    frameSize: samuraiBasicSlashArt.effects['basic-hit-spark'].frameSize,
    frameCount: samuraiBasicSlashArt.effects['basic-hit-spark'].frames,
    frameMs: samuraiBasicSlashArt.effects['basic-hit-spark'].durationMs[0],
    durationMs: samuraiBasicSlashArt.effects['basic-hit-spark'].durationMs,
    origin: samuraiBasicSlashArt.effects['basic-hit-spark'].origin,
  }),
  dragoonBasicHitSpark: sheet('fx-dragoon-basic-hit-spark', dragoonBasicHitSpark, {
    frameSize: dragoonBasicSlashArt.effects['basic-hit-spark'].frameSize,
    frameCount: dragoonBasicSlashArt.effects['basic-hit-spark'].frames,
    frameMs: dragoonBasicSlashArt.effects['basic-hit-spark'].durationMs[0],
    durationMs: dragoonBasicSlashArt.effects['basic-hit-spark'].durationMs,
    origin: dragoonBasicSlashArt.effects['basic-hit-spark'].origin,
  }),
  wardenSwing: sheet('fx-warden-sword-swing', wardenBasicHitSpark, {
    frameSize: wardenBasicSlashArt.effects['basic-hit-spark'].frameSize,
    frameCount: wardenBasicSlashArt.effects['basic-hit-spark'].frames,
    frameMs: wardenBasicSlashArt.effects['basic-hit-spark'].durationMs[0],
    durationMs: wardenBasicSlashArt.effects['basic-hit-spark'].durationMs,
    origin: wardenBasicSlashArt.effects['basic-hit-spark'].origin,
  }),
  crusaderStrike: sheet('fx-crusader-strike', crusaderBasicHitSpark, {
    frameSize: crusaderBasicSlashArt.effects['basic-hit-spark'].frameSize,
    frameCount: crusaderBasicSlashArt.effects['basic-hit-spark'].frames,
    frameMs: crusaderBasicSlashArt.effects['basic-hit-spark'].durationMs[0],
    durationMs: crusaderBasicSlashArt.effects['basic-hit-spark'].durationMs,
    origin: crusaderBasicSlashArt.effects['basic-hit-spark'].origin,
  }),
  crusaderTaunt: sheet('fx-crusader-taunt-icon', crusaderTauntIcon, { ...CRUSADER_FX['taunt-icon'], frameCount: CRUSADER_FX['taunt-icon'].frames }),
  crusaderWardLoop: sheet('fx-crusader-ward-loop', crusaderWardLoop, { ...CRUSADER_FX['ward-loop'], frameCount: CRUSADER_FX['ward-loop'].frames }),
  crusaderSmite: sheet('fx-crusader-smite', crusaderSmiteImpact, { ...CRUSADER_FX['smite-impact'], frameCount: CRUSADER_FX['smite-impact'].frames }),
  crusaderTauntRing: sheet('fx-crusader-taunt-ring', crusaderTauntRing, { ...CRUSADER_FX['taunt-ring'], frameCount: CRUSADER_FX['taunt-ring'].frames }),
  crusaderWard: sheet('fx-crusader-ward', crusaderWardForm, { ...CRUSADER_FX['ward-form'], frameCount: CRUSADER_FX['ward-form'].frames }),
  gunnerMuzzle: sheet('fx-gunner-muzzle', gunnerMuzzle, { ...GUNNER_FX['muzzle-flash'], frameCount: GUNNER_FX['muzzle-flash'].frames }),
  gunnerApFlash: sheet('fx-gunner-ap-flash', gunnerApFlash, { ...GUNNER_FX['armor-piercing-flash'], frameCount: GUNNER_FX['armor-piercing-flash'].frames }),
  gunnerSmoke: sheet('fx-gunner-smoke', gunnerSmoke, { ...GUNNER_FX.gunsmoke, frameCount: GUNNER_FX.gunsmoke.frames }),
  gunnerBullet: sheet('fx-gunner-bullet', gunnerBullet, { ...GUNNER_FX.bullet, frameCount: GUNNER_FX.bullet.frames }),
  gunnerBulletImpact: sheet('fx-gunner-bullet-impact', gunnerBulletImpact, { ...GUNNER_FX['bullet-impact'], frameCount: GUNNER_FX['bullet-impact'].frames }),
  gunnerApBullet: sheet('fx-gunner-ap-bullet', gunnerApBullet, { ...GUNNER_FX['armor-piercing-bullet'], frameCount: GUNNER_FX['armor-piercing-bullet'].frames }),
  gunnerApImpact: sheet('fx-gunner-ap-impact', gunnerApImpact, { ...GUNNER_FX['armor-piercing-impact'], frameCount: GUNNER_FX['armor-piercing-impact'].frames }),
  gunnerBuckshot: sheet('fx-gunner-buckshot', gunnerBuckshotCone, { ...GUNNER_FX['buckshot-cone'], frameCount: GUNNER_FX['buckshot-cone'].frames }),
  gunnerReload: sheet('fx-gunner-reload', gunnerReloadGlint, { ...GUNNER_FX['reload-glint'], frameCount: GUNNER_FX['reload-glint'].frames }),
  reaperScytheSweep: sheet('fx-reaper-scythe-sweep', reaperBasicHitSpark, {
    frameSize: reaperBasicSlashArt.effects['basic-hit-spark'].frameSize,
    frameCount: reaperBasicSlashArt.effects['basic-hit-spark'].frames,
    frameMs: reaperBasicSlashArt.effects['basic-hit-spark'].durationMs[0],
    durationMs: reaperBasicSlashArt.effects['basic-hit-spark'].durationMs,
    origin: reaperBasicSlashArt.effects['basic-hit-spark'].origin,
  }),
  reaperBloodHarvest: sheet('fx-reaper-blood-harvest', reaperBloodHarvestPng, {
    frameSize: REAPER_FX['blood-harvest'].frameSize,
    frameCount: REAPER_FX['blood-harvest'].frames,
    frameMs: REAPER_FX['blood-harvest'].durationMs[0],
    durationMs: REAPER_FX['blood-harvest'].durationMs,
    origin: REAPER_FX['blood-harvest'].groundAnchor,
  }),
  reaperExecutionersMark: sheet('fx-reaper-executioners-mark', reaperExecutionersMarkPng, {
    frameSize: REAPER_FX['executioners-mark'].frameSize,
    frameCount: REAPER_FX['executioners-mark'].frames,
    frameMs: REAPER_FX['executioners-mark'].durationMs[0],
    durationMs: REAPER_FX['executioners-mark'].durationMs,
    origin: REAPER_FX['executioners-mark'].groundAnchor,
  }),
  reaperExecutionHook: sheet('fx-reaper-execution-hook', reaperExecutionHookPng, {
    frameSize: REAPER_FX['execution-hook'].frameSize,
    frameCount: REAPER_FX['execution-hook'].frames,
    frameMs: REAPER_FX['execution-hook'].durationMs[0],
    durationMs: REAPER_FX['execution-hook'].durationMs,
    origin: REAPER_FX['execution-hook'].groundAnchor,
  }),
  reaperGrimMomentum: sheet('fx-reaper-grim-momentum', reaperGrimMomentumPng, {
    frameSize: REAPER_FX['grim-momentum'].frameSize,
    frameCount: REAPER_FX['grim-momentum'].frames,
    frameMs: REAPER_FX['grim-momentum'].durationMs[0],
    durationMs: REAPER_FX['grim-momentum'].durationMs,
    origin: REAPER_FX['grim-momentum'].groundAnchor,
  }),
  reaperCrimsonEclipse: sheet('fx-reaper-crimson-eclipse', reaperCrimsonEclipsePng, {
    frameSize: REAPER_FX['crimson-eclipse'].frameSize,
    frameCount: REAPER_FX['crimson-eclipse'].frames,
    frameMs: REAPER_FX['crimson-eclipse'].durationMs[0],
    durationMs: REAPER_FX['crimson-eclipse'].durationMs,
    origin: REAPER_FX['crimson-eclipse'].groundAnchor,
  }),
  dragoonBasicThrust: sheet('fx-dragoon-basic-thrust', dragoonBasicThrustPng, {
    frameSize: DRAGOON_FX.effects['basic-thrust'].frameSize,
    frameCount: DRAGOON_FX.effects['basic-thrust'].frames,
    frameMs: DRAGOON_FX.effects['basic-thrust'].durationMs[0],
    durationMs: DRAGOON_FX.effects['basic-thrust'].durationMs,
    origin: DRAGOON_FX.effects['basic-thrust'].origin,
  }),
  dragoonPiercingSkewer: sheet('fx-dragoon-piercing-skewer', dragoonPiercingSkewerPng, {
    frameSize: DRAGOON_FX.effects['piercing-skewer'].frameSize,
    frameCount: DRAGOON_FX.effects['piercing-skewer'].frames,
    frameMs: DRAGOON_FX.effects['piercing-skewer'].durationMs[0],
    durationMs: DRAGOON_FX.effects['piercing-skewer'].durationMs,
    origin: DRAGOON_FX.effects['piercing-skewer'].origin,
  }),
  dragoonPiercingSpark: sheet('fx-dragoon-piercing-spark', dragoonPiercingHitSparkPng, {
    frameSize: DRAGOON_FX.effects['piercing-hit-spark'].frameSize,
    frameCount: DRAGOON_FX.effects['piercing-hit-spark'].frames,
    frameMs: DRAGOON_FX.effects['piercing-hit-spark'].durationMs[0],
    durationMs: DRAGOON_FX.effects['piercing-hit-spark'].durationMs,
    origin: DRAGOON_FX.effects['piercing-hit-spark'].origin,
  }),
  dragoonSkywardTakeoff: sheet('fx-dragoon-skyward-takeoff', dragoonSkywardTakeoffPng, {
    frameSize: DRAGOON_FX.effects['skyward-takeoff'].frameSize,
    frameCount: DRAGOON_FX.effects['skyward-takeoff'].frames,
    frameMs: DRAGOON_FX.effects['skyward-takeoff'].durationMs[0],
    durationMs: DRAGOON_FX.effects['skyward-takeoff'].durationMs,
    origin: DRAGOON_FX.effects['skyward-takeoff'].origin,
  }),
  dragoonSkywardDescent: sheet('fx-dragoon-skyward-descent', dragoonSkywardDescentPng, {
    frameSize: DRAGOON_FX.effects['skyward-descent'].frameSize,
    frameCount: DRAGOON_FX.effects['skyward-descent'].frames,
    frameMs: DRAGOON_FX.effects['skyward-descent'].durationMs[0],
    durationMs: DRAGOON_FX.effects['skyward-descent'].durationMs,
    origin: DRAGOON_FX.effects['skyward-descent'].origin,
  }),
  dragoonSkywardDust: sheet('fx-dragoon-skyward-dust', dragoonSkywardDustPng, {
    frameSize: DRAGOON_FX.effects['skyward-landing-dust'].frameSize,
    frameCount: DRAGOON_FX.effects['skyward-landing-dust'].frames,
    frameMs: DRAGOON_FX.effects['skyward-landing-dust'].durationMs[0],
    durationMs: DRAGOON_FX.effects['skyward-landing-dust'].durationMs,
    origin: DRAGOON_FX.effects['skyward-landing-dust'].origin,
  }),
  dragoonSkywardRing: sheet('fx-dragoon-skyward-ring', dragoonSkywardRingPng, {
    frameSize: DRAGOON_FX.effects['skyward-landing-ring'].frameSize,
    frameCount: DRAGOON_FX.effects['skyward-landing-ring'].frames,
    frameMs: DRAGOON_FX.effects['skyward-landing-ring'].durationMs[0],
    durationMs: DRAGOON_FX.effects['skyward-landing-ring'].durationMs,
    origin: DRAGOON_FX.effects['skyward-landing-ring'].origin,
  }),
  dragoonSweepBack: sheet('fx-dragoon-sweep-back', dragoonSweepBackPng, {
    frameSize: DRAGOON_FX.effects['dragonrend-sweep-back'].frameSize,
    frameCount: DRAGOON_FX.effects['dragonrend-sweep-back'].frames,
    frameMs: DRAGOON_FX.effects['dragonrend-sweep-back'].durationMs[0],
    durationMs: DRAGOON_FX.effects['dragonrend-sweep-back'].durationMs,
    origin: DRAGOON_FX.effects['dragonrend-sweep-back'].origin,
  }),
  dragoonSweepFront: sheet('fx-dragoon-sweep-front', dragoonSweepFrontPng, {
    frameSize: DRAGOON_FX.effects['dragonrend-sweep-front'].frameSize,
    frameCount: DRAGOON_FX.effects['dragonrend-sweep-front'].frames,
    frameMs: DRAGOON_FX.effects['dragonrend-sweep-front'].durationMs[0],
    durationMs: DRAGOON_FX.effects['dragonrend-sweep-front'].durationMs,
    origin: DRAGOON_FX.effects['dragonrend-sweep-front'].origin,
  }),
  dragoonTailwindStride: sheet('fx-dragoon-tailwind-stride', dragoonTailwindStridePng, {
    frameSize: DRAGOON_FX.effects['tailwind-stride'].frameSize,
    frameCount: DRAGOON_FX.effects['tailwind-stride'].frames,
    frameMs: DRAGOON_FX.effects['tailwind-stride'].durationMs[0],
    durationMs: DRAGOON_FX.effects['tailwind-stride'].durationMs,
    origin: DRAGOON_FX.effects['tailwind-stride'].origin,
  }),
  dragoonImpaleGlint: sheet('fx-dragoon-impale-glint', dragoonImpaleGlintPng, {
    frameSize: DRAGOON_FX.effects['impale-glint'].frameSize,
    frameCount: DRAGOON_FX.effects['impale-glint'].frames,
    frameMs: DRAGOON_FX.effects['impale-glint'].durationMs[0],
    durationMs: DRAGOON_FX.effects['impale-glint'].durationMs,
    origin: DRAGOON_FX.effects['impale-glint'].origin,
  }),
  moonSlice: sheet('fx-warden-moon-slice', moonSlicePng, {
    frameSize: moonSliceJson.frameSize,
    frameCount: moonSliceJson.columns,
    frameMs: moonSliceJson.rows[0].frames[0].durationMs,
    durationMs: moonSliceJson.rows[0].frames.map((f) => f.durationMs),
    origin: moonSliceJson.rows[0].origin,
  }),
  meteorTelegraph: sheet('fx-wizard-meteor-telegraph', meteorTelegraphPng, {
    frameSize: meteorTelegraphJson.frameSize,
    frameCount: meteorTelegraphJson.columns,
    frameMs: meteorTelegraphJson.rows[0].frames[0].durationMs,
    durationMs: meteorTelegraphJson.rows[0].frames.map((f) => f.durationMs),
    origin: meteorTelegraphJson.rows[0].origin,
  }),
  meteorImpact: sheet('fx-wizard-meteor-impact', meteorImpactPng, {
    frameSize: meteorImpactJson.frameSize,
    frameCount: meteorImpactJson.columns,
    frameMs: meteorImpactJson.rows[0].frames[0].durationMs,
    durationMs: meteorImpactJson.rows[0].frames.map((f) => f.durationMs),
    origin: meteorImpactJson.rows[0].origin,
  }),
  shurikenSparks: sheet('fx-ninja-shuriken-sparks', shurikenSparksProjPng, {
    frameSize: shurikenSparksProjJson.frameSize,
    frameCount: shurikenSparksProjJson.columns,
    frameMs: shurikenSparksProjJson.rows[0].frames[0].durationMs,
    origin: shurikenSparksProjJson.rows[0].origin,
  }),
  shurikenSparksBurst: sheet('fx-ninja-shuriken-sparks-burst', shurikenSparksBurstPng, {
    frameSize: shurikenSparksBurstJson.frameSize,
    frameCount: shurikenSparksBurstJson.columns,
    frameMs: shurikenSparksBurstJson.rows[0].frames[0].durationMs,
    durationMs: shurikenSparksBurstJson.rows[0].frames.map((f) => f.durationMs),
    origin: shurikenSparksBurstJson.rows[0].origin,
  }),
  shadowCloneSmoke: sheet('fx-ninja-shadow-clone-smoke', shadowCloneSmokePng, {
    frameSize: { width: 64, height: 56 }, frameCount: 8, frameMs: 55, origin: { x: 32, y: 44 },
  }),
  shadowCloneStrike: sheet('fx-ninja-shadow-clone-strike', shadowCloneStrikePng, {
    frameSize: { width: 64, height: 48 }, frameCount: 6, frameMs: 45, origin: { x: 32, y: 26 },
  }),
  thunderSealStrike: sheet('fx-ninja-thunder-seal-strike', thunderSealStrikePng, {
    frameSize: { width: 72, height: 112 }, frameCount: 8, frameMs: 48, origin: { x: 36, y: 96 },
  }),
  thunderSealMark: sheet('fx-ninja-thunder-seal-mark', thunderSealMarkPng, {
    frameSize: { width: 64, height: 36 }, frameCount: 8, frameMs: 75, origin: { x: 32, y: 18 },
  }),
  thunderSealOverload: sheet('fx-ninja-thunder-seal-overload', thunderSealOverloadPng, {
    frameSize: { width: 128, height: 88 }, frameCount: 8, frameMs: 55, origin: { x: 64, y: 52 },
  }),
  thunderSealDischarge: sheet('fx-ninja-thunder-seal-discharge', thunderSealDischargePng, {
    frameSize: { width: 96, height: 96 }, frameCount: 8, frameMs: 55, origin: { x: 48, y: 56 },
  }),
  meteorKnuckleImpact: sheet('fx-brawler-meteor-knuckle', meteorKnuckleImpactPng, {
    frameSize: { width: 128, height: 96 }, frameCount: 8, frameMs: 55, origin: { x: 64, y: 60 },
  }),
  ironReversalAura: sheet('fx-brawler-iron-reversal-aura', ironReversalAuraPng, {
    frameSize: { width: 64, height: 64 }, frameCount: 8, frameMs: 85, origin: { x: 32, y: 46 },
  }),
  ironReversalCounter: sheet('fx-brawler-iron-reversal-counter', ironReversalCounterPng, {
    frameSize: { width: 96, height: 88 }, frameCount: 8, frameMs: 50, origin: { x: 48, y: 56 },
  }),
  cometDriveDash: sheet('fx-brawler-comet-drive-dash', cometDriveDashPng, {
    frameSize: { width: 96, height: 56 }, frameCount: 6, frameMs: 42, origin: { x: 48, y: 36 },
  }),
  cometDriveImpact: sheet('fx-brawler-comet-drive-impact', cometDriveImpactPng, {
    frameSize: { width: 120, height: 84 }, frameCount: 8, frameMs: 50, origin: { x: 60, y: 50 },
  }),
  covenantAura: sheet('fx-crusader-covenant-aura', covenantAuraPng, {
    frameSize: { width: 160, height: 88 }, frameCount: 8, frameMs: 90, origin: { x: 80, y: 44 },
  }),
  covenantBeam: sheet('fx-crusader-covenant-beam', covenantBeamPng, {
    frameSize: { width: 96, height: 24 }, frameCount: 6, frameMs: 48, origin: { x: 48, y: 12 },
  }),
  aegisReprisalWave: sheet('fx-crusader-aegis-reprisal', aegisReprisalWavePng, {
    frameSize: { width: 144, height: 96 }, frameCount: 8, frameMs: 52, origin: { x: 72, y: 56 },
  }),
  sanctifiedBastionZone: sheet('fx-crusader-bastion-zone', sanctifiedBastionZonePng, {
    frameSize: { width: 160, height: 88 }, frameCount: 8, frameMs: 95, origin: { x: 80, y: 44 },
  }),
  sanctifiedBastionPulse: sheet('fx-crusader-bastion-pulse', sanctifiedBastionPulsePng, {
    frameSize: { width: 160, height: 96 }, frameCount: 6, frameMs: 55, origin: { x: 80, y: 52 },
  }),
  triggerRushAura: sheet('fx-gunner-trigger-rush-aura', triggerRushAuraPng, {
    frameSize: { width: 64, height: 64 }, frameCount: 8, frameMs: 75, origin: { x: 32, y: 46 },
  }),
  triggerRushTracer: sheet('fx-gunner-trigger-rush-tracer', triggerRushTracerPng, {
    frameSize: { width: 96, height: 24 }, frameCount: 6, frameMs: 42, origin: { x: 48, y: 12 },
  }),
  deadeyeCrosshair: sheet('fx-gunner-deadeye-crosshair', deadeyeCrosshairPng, {
    frameSize: { width: 64, height: 64 }, frameCount: 8, frameMs: 75, origin: { x: 32, y: 32 },
  }),
  deadeyeBeam: sheet('fx-gunner-deadeye-beam', deadeyeBeamPng, {
    frameSize: { width: 128, height: 28 }, frameCount: 6, frameMs: 46, origin: { x: 64, y: 14 },
  }),
  deadeyeImpact: sheet('fx-gunner-deadeye-impact', deadeyeImpactPng, {
    frameSize: { width: 96, height: 88 }, frameCount: 8, frameMs: 48, origin: { x: 48, y: 52 },
  }),
  witheringBrandWave: sheet('fx-necro-withering-wave', witheringBrandWavePng, {
    frameSize: { width: 128, height: 76 }, frameCount: 8, frameMs: 55, origin: { x: 64, y: 42 },
  }),
  witheringBrandMark: sheet('fx-necro-withering-mark', witheringBrandMarkPng, {
    frameSize: { width: 56, height: 64 }, frameCount: 8, frameMs: 85, origin: { x: 28, y: 48 },
  }),
  gravebindField: sheet('fx-necro-gravebind-field', gravebindFieldPng, {
    frameSize: { width: 176, height: 100 }, frameCount: 8, frameMs: 95, origin: { x: 88, y: 56 },
  }),
  soulboundLegionAura: sheet('fx-necro-legion-aura', soulboundLegionAuraPng, {
    frameSize: { width: 72, height: 72 }, frameCount: 8, frameMs: 80, origin: { x: 36, y: 52 },
  }),
  decayTick: sheet('fx-necro-decay-tick', decayTickPng, {
    frameSize: { width: 48, height: 56 }, frameCount: 6, frameMs: 52, origin: { x: 24, y: 38 },
  }),
  horizonPiercerBurst: sheet('fx-archer-horizon-burst', horizonPiercerBurstPng, {
    frameSize: { width: 72, height: 64 }, frameCount: 6, frameMs: 48, origin: { x: 36, y: 34 },
  }),
  skyfallTarget: sheet('fx-archer-skyfall-target', skyfallTargetPng, {
    frameSize: { width: 176, height: 96 }, frameCount: 8, frameMs: 90, origin: { x: 88, y: 50 },
  }),
  skyfallWave: sheet('fx-archer-skyfall-wave', skyfallWavePng, {
    frameSize: { width: 160, height: 136 }, frameCount: 8, frameMs: 52, origin: { x: 80, y: 96 },
  }),
  predatorsTether: sheet('fx-archer-predators-tether', predatorsTetherPng, {
    frameSize: { width: 76, height: 76 }, frameCount: 8, frameMs: 85, origin: { x: 38, y: 56 },
  }),
  lanternBulwarkPulse: sheet('fx-warden-bulwark-pulse', lanternBulwarkPulsePng, {
    frameSize: { width: 160, height: 92 }, frameCount: 8, frameMs: 52, origin: { x: 80, y: 52 },
  }),
  lanternBulwarkAura: sheet('fx-warden-bulwark-aura', lanternBulwarkAuraPng, {
    frameSize: { width: 76, height: 76 }, frameCount: 8, frameMs: 85, origin: { x: 38, y: 56 },
  }),
  oathbladeFlurrySlash: sheet('fx-warden-oathblade-slash', oathbladeFlurrySlashPng, {
    frameSize: { width: 160, height: 112 }, frameCount: 12, frameMs: 38, origin: { x: 80, y: 66 },
  }),
  oathbladeFlurryCrit: sheet('fx-warden-oathblade-crit', oathbladeFlurryCritPng, {
    frameSize: { width: 160, height: 112 }, frameCount: 12, frameMs: 38, origin: { x: 80, y: 66 },
  }),
  stillwaterStance: sheet('fx-samurai-stillwater-stance', stillwaterStancePng, {
    frameSize: { width: 84, height: 76 }, frameCount: 8, frameMs: 85, origin: { x: 42, y: 56 },
  }),
  stillwaterIaidoSlash: sheet('fx-samurai-stillwater-iaido', stillwaterIaidoSlashPng, {
    frameSize: { width: 160, height: 104 }, frameCount: 10, frameMs: 42, origin: { x: 80, y: 56 },
  }),
  bulletRain: sheet('fx-gunner-bullet-rain', bulletRainPng, {
    frameSize: bulletRainJson.frameSize,
    frameCount: bulletRainJson.columns,
    frameMs: bulletRainJson.rows[0].frames[0].durationMs,
    durationMs: bulletRainJson.rows[0].frames.map((f) => f.durationMs),
    origin: bulletRainJson.rows[0].origin,
  }),
  chargingWave: sheet('fx-brawler-charging-wave', chargingWavePng, {
    frameSize: chargingWaveJson.frameSize,
    frameCount: chargingWaveJson.columns,
    frameMs: chargingWaveJson.rows[0].frames[0].durationMs,
    durationMs: chargingWaveJson.rows[0].frames.map((f) => f.durationMs),
    origin: chargingWaveJson.rows[0].origin,
  }),
  fanOfKnives: sheet('fx-rogue-fan-of-knives', fanOfKnivesPng, {
    frameSize: fanOfKnivesJson.frameSize,
    frameCount: fanOfKnivesJson.columns,
    frameMs: fanOfKnivesJson.rows[0].frames[0].durationMs,
    durationMs: fanOfKnivesJson.rows[0].frames.map((f) => f.durationMs),
    origin: fanOfKnivesJson.rows[0].origin,
  }),
  shieldSlam: sheet('fx-crusader-shield-slam', shieldSlamPng, {
    frameSize: shieldSlamJson.frameSize,
    frameCount: shieldSlamJson.columns,
    frameMs: shieldSlamJson.rows[0].frames[0].durationMs,
    durationMs: shieldSlamJson.rows[0].frames.map((f) => f.durationMs),
    origin: shieldSlamJson.rows[0].origin,
  }),
  archerArrow: sheet('fx-archer-arrow', archerArrow, { ...ARCHER_PROJECTILE, frameMs: 70, origin: { x: 26, y: 6 } }),
  pinningArrow: sheet('fx-archer-pinning-arrow', pinningArrow, ARCHER_FX['pinning-shot'].projectile),
  piercingArrow: sheet('fx-archer-piercing-arrow', piercingArrow, ARCHER_FX['piercing-shot'].projectile),
  pinningImpact: sheet('fx-archer-pinning-impact', pinningImpact, ARCHER_FX['pinning-shot'].impact),
  piercingImpact: sheet('fx-archer-piercing-impact', piercingImpact, ARCHER_FX['piercing-shot'].impact),
  pinningSlow: sheet('fx-archer-pinning-slow', pinningSlow, ARCHER_FX['pinning-shot'].slow),
  quickstepDust: sheet('fx-archer-quickstep-dust', quickstepDust, ARCHER_FX.quickstep.dust),
  archerVolley: sheet('fx-archer-volley', volleyPng, {
    frameSize: volleyJson.frameSize,
    frameCount: volleyJson.columns,
    frameMs: volleyJson.rows[0].frames[0].durationMs,
    durationMs: volleyJson.rows[0].frames.map((f) => f.durationMs),
    origin: volleyJson.rows[0].origin,
  }),
  resonantChord: sheet('fx-bard-resonant-chord', resonantChordPng, {
    frameSize: resonantChordJson.frameSize,
    frameCount: resonantChordJson.columns,
    frameMs: resonantChordJson.rows[0].frames[0].durationMs,
    durationMs: resonantChordJson.rows[0].frames.map((f) => f.durationMs),
    origin: resonantChordJson.rows[0].origin,
  }),
  tempoBreakWave: sheet('fx-bard-tempo-break-wave', tempoBreakWavePng, {
    frameSize: { width: 160, height: 96 }, frameCount: 8, frameMs: 52, origin: { x: 80, y: 54 },
  }),
  tempoBreakDebuff: sheet('fx-bard-tempo-break-debuff', tempoBreakDebuffPng, {
    frameSize: { width: 60, height: 64 }, frameCount: 8, frameMs: 85, origin: { x: 30, y: 48 },
  }),
  greataxeCleave: sheet('fx-merchant-greataxe-cleave', greataxeCleavePng, {
    frameSize: greataxeCleaveJson.frameSize,
    frameCount: greataxeCleaveJson.columns,
    frameMs: greataxeCleaveJson.rows[0].frames[0].durationMs,
    durationMs: greataxeCleaveJson.rows[0].frames.map((f) => f.durationMs),
    origin: greataxeCleaveJson.rows[0].origin,
  }),
  sanctuaryField: sheet('fx-priest-sanctuary-field', holyHealingFieldPng, {
    frameSize: holyHealingFieldJson.frameSize,
    frameCount: holyHealingFieldJson.frameCount,
    frameMs: Math.round(1000 / holyHealingFieldJson.fps),
    origin: holyHealingFieldJson.origin,
  }),
  duneClawArc: sheet('fx-dune-claw-arc', duneClawArc, {
    ...duneStalkerJson.effects['claw-arc'], frameCount: duneStalkerJson.effects['claw-arc'].frames,
  }),
  duneDeathDust: sheet('fx-dune-death-dust', duneDeathDust, {
    ...duneStalkerJson.effects['death-dust'], frameCount: duneStalkerJson.effects['death-dust'].frames,
  }),
  scorpionVenom: sheet('fx-scorpion-venom', scorpionVenom, {
    ...sunscaleJson.effects['venom-flash'], frameCount: sunscaleJson.effects['venom-flash'].frames,
  }),
  dustwispBolt: sheet('fx-dustwisp-bolt', dustwispBolt, {
    ...dustwispJson.effects['sand-bolt'], frameCount: dustwispJson.effects['sand-bolt'].frames,
  }),
  dustwispImpact: sheet('fx-dustwisp-impact', dustwispImpact, {
    ...dustwispJson.effects['sand-impact'], frameCount: dustwispJson.effects['sand-impact'].frames,
  }),
  kharokSlam: sheet('fx-kharok-slam', kharokSlam, {
    frameSize: kharokJson.effects['slam-shockwave'].frameSize,
    frameCount: kharokJson.effects['slam-shockwave'].frames,
    frameMs: kharokJson.effects['slam-shockwave'].durationMs[0],
    origin: kharokJson.effects['slam-shockwave'].groundAnchor,
  }),
  kharokTelegraph: sheet('fx-kharok-telegraph', kharokTelegraph, {
    frameSize: kharokJson.effects['solar-rupture-telegraph'].frameSize,
    frameCount: kharokJson.effects['solar-rupture-telegraph'].frames,
    frameMs: kharokJson.effects['solar-rupture-telegraph'].durationMs[0],
    origin: kharokJson.effects['solar-rupture-telegraph'].groundAnchor,
  }),
  kharokEruption: sheet('fx-kharok-eruption', kharokEruption, {
    frameSize: kharokJson.effects['solar-rupture-eruption'].frameSize,
    frameCount: kharokJson.effects['solar-rupture-eruption'].frames,
    frameMs: kharokJson.effects['solar-rupture-eruption'].durationMs[0],
    origin: kharokJson.effects['solar-rupture-eruption'].groundAnchor,
  }),
  sporeImpact: sheet('fx-spore-impact', sporelingImpact, {
    ...sporelingJson.effects['spore-impact'], frameCount: sporelingJson.effects['spore-impact'].frames,
  }),
  sporeCollapse: sheet('fx-spore-collapse', sporelingCollapse, {
    ...sporelingJson.effects['collapse-spores'], frameCount: sporelingJson.effects['collapse-spores'].frames,
  }),
  sporeBolt: sheet('fx-spore-bolt', gloomsporeBolt, {
    ...gloomsporeJson.effects['spore-bolt'], frameCount: gloomsporeJson.effects['spore-bolt'].frames,
  }),
  sporeBoltImpact: sheet('fx-spore-bolt-impact', gloomsporeImpact, {
    ...gloomsporeJson.effects['spore-impact'], frameCount: gloomsporeJson.effects['spore-impact'].frames,
  }),
  mycelionSlam: sheet('fx-mycelion-slam', mycelionSlam, {
    frameSize: mycelionJson.effects['slam-shockwave'].frameSize,
    frameCount: mycelionJson.effects['slam-shockwave'].frames,
    frameMs: mycelionJson.effects['slam-shockwave'].durationMs[0],
    origin: mycelionJson.effects['slam-shockwave'].groundAnchor,
  }),
  mycelionTelegraph: sheet('fx-mycelion-telegraph', mycelionTelegraph, {
    frameSize: mycelionJson.effects['sporefall-bloom-telegraph'].frameSize,
    frameCount: mycelionJson.effects['sporefall-bloom-telegraph'].frames,
    frameMs: mycelionJson.effects['sporefall-bloom-telegraph'].durationMs[0],
    origin: mycelionJson.effects['sporefall-bloom-telegraph'].groundAnchor,
  }),
  mycelionEruption: sheet('fx-mycelion-eruption', mycelionEruption, {
    frameSize: mycelionJson.effects['sporefall-bloom-eruption'].frameSize,
    frameCount: mycelionJson.effects['sporefall-bloom-eruption'].frames,
    frameMs: mycelionJson.effects['sporefall-bloom-eruption'].durationMs[0],
    origin: mycelionJson.effects['sporefall-bloom-eruption'].groundAnchor,
  }),
  frostArc: sheet('fx-frost-arc', rimefangFrostArc, {
    ...rimefangJson.effects['frost-arc'], frameCount: rimefangJson.effects['frost-arc'].frames,
  }),
  collapseSnow: sheet('fx-collapse-snow', rimefangCollapseSnow, {
    ...rimefangJson.effects['collapse-snow'], frameCount: rimefangJson.effects['collapse-snow'].frames,
  }),
  iceLance: sheet('fx-ice-lance', cryowispIceLance, {
    ...cryowispJson.effects['ice-lance'], frameCount: cryowispJson.effects['ice-lance'].frames,
  }),
  iceImpact: sheet('fx-ice-impact', cryowispIceImpact, {
    ...cryowispJson.effects['ice-impact'], frameCount: cryowispJson.effects['ice-impact'].frames,
  }),
  iceShatter: sheet('fx-ice-shatter', cryowispIceShatter, {
    ...cryowispJson.effects['ice-shatter'], frameCount: cryowispJson.effects['ice-shatter'].frames,
  }),
  skarrSlam: sheet('fx-skarr-slam', skarrSlam, {
    frameSize: skarrJson.effects['slam-shockwave'].frameSize,
    frameCount: skarrJson.effects['slam-shockwave'].frames,
    frameMs: skarrJson.effects['slam-shockwave'].durationMs[0],
    origin: skarrJson.effects['slam-shockwave'].groundAnchor,
  }),
  skarrAttackGround: sheet('fx-skarr-attack-ground', skarrAttackGround, {
    frameSize: skarrJson.effects['attack-ground'].frameSize,
    frameCount: skarrJson.effects['attack-ground'].frames,
    frameMs: skarrJson.effects['attack-ground'].durationMs[0],
    origin: skarrJson.effects['attack-ground'].groundAnchor,
  }),
  skarrAttackIce: sheet('fx-skarr-attack-ice', skarrAttackIce, {
    frameSize: skarrJson.effects['attack-ice'].frameSize,
    frameCount: skarrJson.effects['attack-ice'].frames,
    frameMs: skarrJson.effects['attack-ice'].durationMs[0],
    origin: skarrJson.effects['attack-ice'].groundAnchor,
  }),
  skarrSlamGround: sheet('fx-skarr-slam-ground', skarrSlamGround, {
    frameSize: skarrJson.effects['slam-ground'].frameSize,
    frameCount: skarrJson.effects['slam-ground'].frames,
    frameMs: skarrJson.effects['slam-ground'].durationMs[0],
    origin: skarrJson.effects['slam-ground'].groundAnchor,
  }),
  skarrSlamIce: sheet('fx-skarr-slam-ice', skarrSlamIce, {
    frameSize: skarrJson.effects['slam-ice'].frameSize,
    frameCount: skarrJson.effects['slam-ice'].frames,
    frameMs: skarrJson.effects['slam-ice'].durationMs[0],
    origin: skarrJson.effects['slam-ice'].groundAnchor,
  }),
  skarrIceBurstSmall: sheet('fx-skarr-ice-burst-small', skarrIceBurstSmall, {
    frameSize: skarrJson.effects['ice-burst-small'].frameSize,
    frameCount: skarrJson.effects['ice-burst-small'].frames,
    frameMs: skarrJson.effects['ice-burst-small'].durationMs[0],
    origin: skarrJson.effects['ice-burst-small'].groundAnchor,
  }),
  skarrIceBurstBig: sheet('fx-skarr-ice-burst-big', skarrIceBurstBig, {
    frameSize: skarrJson.effects['ice-burst-big'].frameSize,
    frameCount: skarrJson.effects['ice-burst-big'].frames,
    frameMs: skarrJson.effects['ice-burst-big'].durationMs[0],
    origin: skarrJson.effects['ice-burst-big'].groundAnchor,
  }),
  skarrTelegraph: sheet('fx-skarr-telegraph', skarrTelegraph, {
    frameSize: skarrJson.effects['glacial-shatter-telegraph'].frameSize,
    frameCount: skarrJson.effects['glacial-shatter-telegraph'].frames,
    frameMs: skarrJson.effects['glacial-shatter-telegraph'].durationMs[0],
    origin: skarrJson.effects['glacial-shatter-telegraph'].groundAnchor,
  }),
  skarrEruption: sheet('fx-skarr-eruption', skarrEruption, {
    frameSize: skarrJson.effects['glacial-shatter-eruption'].frameSize,
    frameCount: skarrJson.effects['glacial-shatter-eruption'].frames,
    frameMs: skarrJson.effects['glacial-shatter-eruption'].durationMs[0],
    origin: skarrJson.effects['glacial-shatter-eruption'].groundAnchor,
  }),
  amberHexBolt: sheet('fx-amber-hex-bolt', amberHexBoltUrl, {
    frameSize: lanternshadeJson.effects['amber-hex-bolt'].frameSize,
    frameCount: lanternshadeJson.effects['amber-hex-bolt'].frames,
    frameMs: lanternshadeJson.effects['amber-hex-bolt'].durationMs[0],
    origin: lanternshadeJson.effects['amber-hex-bolt'].groundAnchor,
  }),
  amberHexImpact: sheet('fx-amber-hex-impact', amberHexImpactUrl, {
    frameSize: lanternshadeJson.effects['amber-hex-impact'].frameSize,
    frameCount: lanternshadeJson.effects['amber-hex-impact'].frames,
    frameMs: lanternshadeJson.effects['amber-hex-impact'].durationMs[0],
    origin: lanternshadeJson.effects['amber-hex-impact'].groundAnchor,
  }),
  vaelthornTelegraph: sheet('fx-vaelthorn-telegraph', vaelthornTelegraphUrl, {
    frameSize: vaelthornJson.effects['amber-pyre-telegraph'].frameSize,
    frameCount: vaelthornJson.effects['amber-pyre-telegraph'].frames,
    frameMs: vaelthornJson.effects['amber-pyre-telegraph'].durationMs[0],
    origin: vaelthornJson.effects['amber-pyre-telegraph'].groundAnchor,
  }),
  vaelthornEruption: sheet('fx-vaelthorn-eruption', vaelthornEruptionUrl, {
    frameSize: vaelthornJson.effects['amber-pyre-eruption'].frameSize,
    frameCount: vaelthornJson.effects['amber-pyre-eruption'].frames,
    frameMs: vaelthornJson.effects['amber-pyre-eruption'].durationMs[0],
    origin: vaelthornJson.effects['amber-pyre-eruption'].groundAnchor,
  }),
  vharokSlash: sheet('fx-vharok-slash', vharokSlashUrl, {
    frameSize: vharokJson.effects.slash.frameSize,
    frameCount: vharokJson.effects.slash.frames,
    frameMs: vharokJson.effects.slash.durationMs[0],
    origin: vharokJson.effects.slash.groundAnchor,
  }),
  vharokCleave: sheet('fx-vharok-cleave', vharokCleaveUrl, {
    frameSize: vharokJson.effects.cleave.frameSize,
    frameCount: vharokJson.effects.cleave.frames,
    frameMs: vharokJson.effects.cleave.durationMs[0],
    origin: vharokJson.effects.cleave.groundAnchor,
  }),
  vharokShockwave: sheet('fx-vharok-shockwave', vharokShockwaveUrl, {
    frameSize: vharokJson.effects.shockwave.frameSize,
    frameCount: vharokJson.effects.shockwave.frames,
    frameMs: vharokJson.effects.shockwave.durationMs[0],
    origin: vharokJson.effects.shockwave.groundAnchor,
  }),
  vharokPhantom: sheet('fx-vharok-phantom', vharokPhantomUrl, {
    frameSize: vharokJson.effects.phantom.frameSize,
    frameCount: vharokJson.effects.phantom.frames,
    frameMs: vharokJson.effects.phantom.durationMs[0],
    origin: vharokJson.effects.phantom.groundAnchor,
  }),
  vharokChains: sheet('fx-vharok-chains', vharokChainsUrl, {
    frameSize: vharokJson.effects.chains.frameSize,
    frameCount: vharokJson.effects.chains.frames,
    frameMs: vharokJson.effects.chains.durationMs[0],
    origin: vharokJson.effects.chains.groundAnchor,
  }),
  vharokSoulRing: sheet('fx-vharok-soul-ring', vharokSoulRingUrl, {
    frameSize: vharokJson.effects['soul-ring'].frameSize,
    frameCount: vharokJson.effects['soul-ring'].frames,
    frameMs: vharokJson.effects['soul-ring'].durationMs[0],
    origin: vharokJson.effects['soul-ring'].groundAnchor,
  }),
  vharokEclipsePillar: sheet('fx-vharok-eclipse-pillar', vharokEclipsePillarUrl, {
    frameSize: vharokJson.effects['eclipse-pillar'].frameSize,
    frameCount: vharokJson.effects['eclipse-pillar'].frames,
    frameMs: vharokJson.effects['eclipse-pillar'].durationMs[0],
    origin: vharokJson.effects['eclipse-pillar'].groundAnchor,
  }),
  vharokPhaseAura: sheet('fx-vharok-phase-aura', vharokPhaseAuraUrl, {
    frameSize: vharokJson.effects['phase-aura'].frameSize,
    frameCount: vharokJson.effects['phase-aura'].frames,
    frameMs: vharokJson.effects['phase-aura'].durationMs[0],
    origin: vharokJson.effects['phase-aura'].groundAnchor,
  }),
} as const;

const sageUrls = import.meta.glob<string>([
  '../../assets/characters/aegis-sage/modular/{effects,skills}/*.png',
  '../../assets/fx/ultimates/aegis-sage-arcane-barrier/*.png',
], { eager: true, query: '?url', import: 'default' });

const sageSheets = Object.fromEntries([
  ...Object.entries(sageFx.effects),
  ...Object.entries(sageSkills.effects),
  ...Object.entries(barrierArt.effects),
].map(([name, meta]) => {
  const url = Object.entries(sageUrls).find(([path]) => path.endsWith('/' + meta.file))![1];
  return [name, sheet(`fx-aegis-sage-${name}`, url, {
    frameSize: meta.frameSize, frameCount: meta.frames, frameMs: meta.durationMs[0],
    durationMs: meta.durationMs, origin: 'pivot' in meta ? meta.pivot : meta.origin,
  })];
}));

// Placeholder art slots, ready for the final character effects.
const sageRune = sageSheets['cast-channel-seal'];
const sageResistance = sageSheets['ward-shield'];
const sageManaParticle = sageSheets['gold-dart'];

/** Projectile sprites by visual, with the preview's enlargement. */
export const SKILL_PROJECTILES = {
  'scarlet-main': { fx: samuraiActiveSheets['scarlet-main'], scale: 1, impact: samuraiActiveSheets['scarlet-impact'] },
  'scarlet-off': { fx: samuraiActiveSheets['scarlet-off'], scale: 1, impact: samuraiActiveSheets['scarlet-impact'] },
  'gold-dart': { fx: sageSheets['gold-dart'], scale: 1.4, impact: null },
  'ward-ring': { fx: sageSheets['ward-ring'], scale: 1.4, impact: null },
  'archer-arrow': { fx: FX.archerArrow, scale: 2, impact: FX.pinningImpact },
  'archer-pinning-arrow': { fx: FX.pinningArrow, scale: 2, impact: FX.pinningImpact },
  'archer-piercing-arrow': { fx: FX.piercingArrow, scale: 2, impact: FX.piercingImpact },
  firebolt: { fx: FX.firebolt, scale: 1.15, impact: FX.fireboltImpact },
  radiant: { fx: FX.radiantBolt, scale: 1.4, impact: FX.radiantImpact },
  'sound-wave': { fx: FX.soundWave, scale: 2, impact: null },
  discord: { fx: FX.discord, scale: 2, impact: null },
  shuriken: { fx: FX.shuriken, scale: 2, impact: FX.shurikenImpact },
  'shadow-star': { fx: FX.shadowStar, scale: 2, impact: FX.shadowStarImpact },
  'shuriken-sparks': { fx: FX.shurikenSparks, scale: 2, impact: null },
  bullet: { fx: FX.gunnerBullet, scale: 2, impact: FX.gunnerBulletImpact },
  'armor-piercing-bullet': { fx: FX.gunnerApBullet, scale: 2, impact: FX.gunnerApImpact },
  'sand-bolt': { fx: FX.dustwispBolt, scale: 1.4, impact: null },
  'spore-bolt': { fx: FX.sporeBolt, scale: 1.4, impact: null },
  'ice-lance': { fx: FX.iceLance, scale: 1.4, impact: null },
  'amber-hex-bolt': { fx: FX.amberHexBolt, scale: 1.4, impact: null },
  // Alchemist flasks; their splashes come from the hit and skill events.
  'catalytic-flask': { fx: alchemistActiveSheets['catalytic-flask'], scale: 1.35, impact: null },
  'basic-flask': { fx: ALCHEMIST_FX_SHEETS['basic-flask'], scale: 2, impact: null },
  'miasma-flask': { fx: ALCHEMIST_FX_SHEETS['miasma-flask'], scale: 2, impact: null },
  'tonic-flask': { fx: ALCHEMIST_FX_SHEETS['tonic-flask'], scale: 2, impact: null },
  'volatile-flask': { fx: ALCHEMIST_FX_SHEETS['volatile-flask'], scale: 2, impact: null },
} as const;

const WEAPON_PROJECTILE_FX: Record<string, [projectile: string, impact?: string]> = {
  'armor-piercing-bullet': ['ap-bullet', 'ap-impact'],
  firebolt: ['firebolt', 'firebolt-impact'],
  radiant: ['radiant-bolt', 'radiant-impact'],
  discord: ['discord'],
  shuriken: ['shuriken-projectile', 'shuriken-impact'],
  'shadow-star': ['shadow-star-projectile', 'shadow-star-impact'],
  'archer-piercing-arrow': ['piercing-arrow', 'piercing-impact'],
  'miasma-flask': ['miasma-flask'],
};

export function resolveSkillProjectile(visual: string, weaponId: string | null | undefined,
  textures: Phaser.Textures.TextureManager): { fx: FxSheet; impact: FxSheet | null; scale: number } | undefined {
  if (!Object.hasOwn(SKILL_PROJECTILES, visual)) return undefined;
  const original = SKILL_PROJECTILES[visual as keyof typeof SKILL_PROJECTILES];
  const keys = WEAPON_PROJECTILE_FX[visual];
  if (!keys || !weaponId) return original;
  const bullet = getWeaponEffect(weaponId, keys[0]);
  const impact = keys[1] ? getWeaponEffect(weaponId, keys[1]) : undefined;
  return {
    fx: bullet && textures.exists(bullet.key) ? bullet : original.fx,
    impact: impact && textures.exists(impact.key) ? impact : original.impact,
    scale: original.scale,
  };
}

/** Warden skill body sheets (48 × 48 cells) and effect overlays (80 × 72 cells). */
export const WARDEN_SKILL_SHEETS: Record<WardenSkillClip, { body: string; fx: string }> = {
  'tempered-strike': { body: wardenTemperBody, fx: wardenTemperFx },
  'sweeping-cut': { body: wardenSweepBody, fx: wardenSweepFx },
  'lantern-guard': { body: wardenGuardBody, fx: wardenGuardFx },
};
export const wardenSkillBodyKey = (sheetId: string, clip: WardenSkillClip) => `${sheetId}-skill-${clip}`;
export const wardenSkillFxKey = (clip: WardenSkillClip) => `warden-fx-${clip}`;
export const WARDEN_BASIC_SLASH_KEY = 'warden-fx-basic-slash';
export const WARDEN_SHIELD_KEY = 'warden-lantern-shield';

/** Pose-locked 4-directional basic-attack slash overlays drawn in the actor's container. */
export const BASIC_SLASH_OVERLAYS: Record<string, {
  key: string;
  url: string;
  frameSize: { width: number; height: number };
  effectOffset: { x: number; y: number };
}> = {
  'warden-sword-swing': {
    key: WARDEN_BASIC_SLASH_KEY,
    url: wardenBasicSlashFx,
    frameSize: wardenBasicSlashArt.effects['basic-slash'].frameSize,
    effectOffset: wardenBasicSlashArt.effects['basic-slash'].effectOffset,
  },
  'crusader-mace-strike': {
    key: 'crusader-fx-basic-slash',
    url: crusaderBasicSlashFx,
    frameSize: crusaderBasicSlashArt.effects['basic-slash'].frameSize,
    effectOffset: crusaderBasicSlashArt.effects['basic-slash'].effectOffset,
  },
  'merchant-axe-swing': {
    key: 'merchant-fx-basic-slash',
    url: merchantBasicSlashFx,
    frameSize: merchantBasicSlashArt.effects['basic-slash'].frameSize,
    effectOffset: merchantBasicSlashArt.effects['basic-slash'].effectOffset,
  },
  'reaper-scythe-sweep': {
    key: 'reaper-fx-basic-slash',
    url: reaperBasicSlashFx,
    frameSize: reaperBasicSlashArt.effects['basic-slash'].frameSize,
    effectOffset: reaperBasicSlashArt.effects['basic-slash'].effectOffset,
  },
  'rogue-dagger-slash': {
    key: 'rogue-fx-basic-slash',
    url: rogueBasicSlashFx,
    frameSize: rogueBasicSlashArt.effects['basic-slash'].frameSize,
    effectOffset: rogueBasicSlashArt.effects['basic-slash'].effectOffset,
  },
  'rogue-dagger-slash:off': {
    key: 'rogue-fx-basic-slash-off',
    url: rogueBasicSlashOffFx,
    frameSize: rogueBasicSlashArt.effects['basic-slash-off'].frameSize,
    effectOffset: rogueBasicSlashArt.effects['basic-slash-off'].effectOffset,
  },
  'fencer-rapier-thrust': {
    key: 'fencer-fx-basic-slash',
    url: fencerBasicSlashFx,
    frameSize: fencerBasicSlashArt.effects['basic-slash'].frameSize,
    effectOffset: fencerBasicSlashArt.effects['basic-slash'].effectOffset,
  },
  'brawler-jab-cross': {
    key: 'brawler-fx-basic-slash',
    url: brawlerBasicSlashFx,
    frameSize: brawlerBasicSlashArt.effects['basic-slash'].frameSize,
    effectOffset: brawlerBasicSlashArt.effects['basic-slash'].effectOffset,
  },
  'samurai-twin-katana': {
    key: 'samurai-fx-basic-slash-main',
    url: samuraiBasicSlashMainFx,
    frameSize: samuraiBasicSlashArt.effects['basic-slash-main'].frameSize,
    effectOffset: samuraiBasicSlashArt.effects['basic-slash-main'].effectOffset,
  },
  'samurai-twin-katana:off': {
    key: 'samurai-fx-basic-slash-off',
    url: samuraiBasicSlashOffFx,
    frameSize: samuraiBasicSlashArt.effects['basic-slash-off'].frameSize,
    effectOffset: samuraiBasicSlashArt.effects['basic-slash-off'].effectOffset,
  },
  'dragoon-halberd-thrust': {
    key: 'dragoon-fx-basic-slash',
    url: dragoonBasicSlashFx,
    frameSize: dragoonBasicSlashArt.effects['basic-slash'].frameSize,
    effectOffset: dragoonBasicSlashArt.effects['basic-slash'].effectOffset,
  },
};

interface LanternFxArt {
  file: string;
  frameSize: FxSheet['frameSize'];
  origin: FxSheet['origin'];
  frames: number;
  attachTo: string;
  durationMs: number[];
  lifetimeMs: number;
  phaseFrames: Partial<Record<'in' | 'loop' | 'out', number[]>>;
  rotateToVelocity?: boolean;
  directional?: boolean;
  travelOnGround?: boolean;
}

const lanternFxImages = import.meta.glob<string>(
  '../../assets/characters/{druid,necromancer,cryomancer}/modular/skills/*.png',
  { eager: true, import: 'default' },
);
const lanternFxArt = Object.fromEntries([druidFx, necromancerFx, cryomancerFx].flatMap((manifest) =>
  Object.entries<LanternFxArt>(manifest.effects).map(([name, art]) => {
    const key = 'fx-' + manifest.character + '-' + name;
    const url = lanternFxImages['../../assets/characters/' + manifest.character + '/modular/skills/' + art.file];
    return [key, { ...art, key, url, frameCount: art.frames, frameMs: art.durationMs[0] }];
  }),
));

function lanternFxFrame(art: LanternFxArt, elapsed: number, lifetime: number): number {
  const { in: opening, loop, out } = art.phaseFrames;
  const total = (range?: number[]) => range
    ? art.durationMs.slice(range[0], range[1] + 1).reduce((sum, ms) => sum + ms, 0) : 0;
  const openMs = total(opening);
  const outMs = total(out);
  const outAt = Math.max(openMs, lifetime - outMs);
  const range = opening && elapsed < openMs ? opening : out && (!loop || elapsed >= outAt)
    ? out : loop ?? [0, art.frames - 1];
  let remaining = range === opening ? elapsed : range === out ? Math.max(0, elapsed - (loop ? outAt : openMs))
    : (Math.max(0, elapsed - openMs) % Math.max(1, total(range)));
  for (let index = range[0]; index < range[1]; index++) {
    if (remaining < art.durationMs[index]) return index;
    remaining -= art.durationMs[index];
  }
  return range[1];
}

export function preloadSkillFx(scene: Phaser.Scene, campSkills?: readonly string[], deferUltimates = false): void {
  if (!deferUltimates) preloadUltimateFx(scene, campSkills);
  const sheets = campSkills ? [
    // Lantern Flare and Frost Nova reuse these two combat events.
    FX.shieldSlam, FX.resonantChord,
    FX.wardenSwing, FX.firebolt, FX.fireboltImpact, FX.stormCircle, FX.stormHail, FX.stormImpact,
    FX.frozenStatus, FX.meteorTelegraph, FX.meteorImpact, FX.rogueThrust, FX.rogueBackstab,
    FX.rogueEvasion, FX.rogueBasicHitSpark, FX.fanOfKnives, FX.archerArrow, FX.pinningArrow,
    FX.piercingArrow, FX.pinningImpact, FX.piercingImpact, FX.pinningSlow, FX.archerVolley,
    ...Object.entries(newSkillSheets).filter(([id]) => id.startsWith('double-strafing/')).map(([, fx]) => fx),
  ] : [...Object.values(lanternFxArt), ...Object.values(newSkillSheets), ...Object.values(FX), ...Object.values(samuraiFx), ...Object.values(samuraiActiveSheets), ...Object.values(ALCHEMIST_FX_SHEETS), ...Object.values(alchemistActiveSheets), ...Object.values(FENCER_FX_SHEETS), ...Object.values(feintSheets), ...Object.values(supportSheets), ...Object.values(retreatSheets).flatMap((fx) => Object.values(fx)), ...Object.values(reaperActiveSheets), ...Object.values(dragoonActiveSheets), ...Object.values(sageSheets)];
  for (const f of sheets) {
    if (!scene.textures.exists(f.key)) {
      scene.load.spritesheet(f.key, f.url, { frameWidth: f.frameSize.width, frameHeight: f.frameSize.height });
    }
  }
  const { width, height } = WARDEN_SKILL_META.effectFrameSize;
  for (const [clip, s] of Object.entries(WARDEN_SKILL_SHEETS) as [WardenSkillClip, { body: string; fx: string }][]) {
    // Only the Lantern Warden has skill body art; other skins fall back to their attack sheet.
    scene.load.spritesheet(wardenSkillBodyKey('lantern-warden', clip), s.body, { frameWidth: 48, frameHeight: 48 });
    scene.load.spritesheet(wardenSkillFxKey(clip), s.fx, { frameWidth: width, frameHeight: height });
  }
  for (const ov of Object.values(BASIC_SLASH_OVERLAYS)) {
    if (!scene.textures.exists(ov.key)) {
      scene.load.spritesheet(ov.key, ov.url, { frameWidth: ov.frameSize.width, frameHeight: ov.frameSize.height });
    }
  }
  scene.load.image(WARDEN_SHIELD_KEY, wardenShield);
}

const CHEST = 40; // world px above the ground point where effects meet a body
const FX_DEPTH = 95_000;
type SerpentSpellEvent = Extract<EncounterEvent, { type: 'serpent-windup' | 'serpent-release' }>;
const SERPENT_SIGIL_FADE_MS = 420;
const SERPENT_COLORS = {
  fire: { fill: 0xcb412b, ring: 0xff8050, rune: 0xffce82 },
  ice: { fill: 0x3b93b8, ring: 0x63d7f1, rune: 0xc0f5ff },
};

interface Anim {
  sprite: Phaser.GameObjects.Sprite;
  fx: FxSheet;
  t0: number;
  /** Loop the clip (until removed) instead of playing it once. */
  loop: boolean;
  /** Follow an actor's ground point each frame. */
  follow?: string;
  offsetY?: number;
  /** Remove at this simulation time even if looping. */
  untilMs?: number;
  /** Frames to loop between, when looping a sub-range. */
  range?: [number, number];
  /** Frame index offset for 4-row directional sheets. */
  frameOffset?: number;
  /** Parent transform for effects projected into map space. */
  container?: Phaser.GameObjects.Container;
  playbackRate?: number;
  track?: (enc: Encounter, sprite: Phaser.GameObjects.Sprite) => boolean;
  keepScale?: boolean;
  skillId?: string;
  lantern?: true;
  lanternReplace?: string;
}

// Older effect cues describe the animation without carrying the originating skill ID.
const EFFECT_SKILLS: Partial<Record<EncounterEvent['type'], string>> = {
  'alchemical-haste': 'alchemist-alchemical-haste',
  'appraise-mark': 'merchant-appraise-weakness',
  'archer-marked': 'archer-marked-prey',
  'archer-pinned': 'archer-predators-tether',
  'archer-quickstep': 'archer-quickstep',
  'archer-volley': 'archer-skyfall-arrowstorm',
  'skyfall-arrowstorm-start': 'archer-skyfall-arrowstorm',
  'skyfall-arrowstorm-wave': 'archer-skyfall-arrowstorm',
  'horizon-piercer-hit': 'archer-horizon-piercer',
  'predators-tether': 'archer-predators-tether',
  'lantern-bulwark-cast': 'warden-lantern-bulwark',
  'oathblade-flurry': 'warden-oathblade-flurry',
  'stillwater-draw-cast': 'samurai-stillwater-draw',
  'battle-song': 'bard-battle-song',
  'blade-rhythm': 'samurai-blade-rhythm',
  'blood-harvest': 'reaper-blood-harvest',
  'buckshot-blast': 'gunner-buckshot-blast',
  'bullet-rain': 'gunner-trigger-rush',
  'trigger-rush-cast': 'gunner-trigger-rush',
  'trigger-rush-followup': 'gunner-trigger-rush',
  'deadeye-aim': 'gunner-deadeye-cannon',
  'deadeye-fire': 'gunner-deadeye-cannon',
  'withering-brand-cast': 'necromancer-withering-brand',
  'gravebind-field-spawn': 'necromancer-gravebind-field',
  'soulbound-legion-cast': 'necromancer-soulbound-legion',
  'necromancer-decay-tick': 'necromancer-withering-brand',
  'charging-wave': 'brawler-charging-wave',
  'coin-burst': 'merchant-coin-burst',
  'counter-stance': 'brawler-counter-stance',
  'crimson-eclipse': 'reaper-crimson-eclipse',
  'crimson-iaido': 'samurai-crimson-iaido',
  'death-mark': 'samurai-death-mark',
  'discord-debuff': 'bard-discord',
  'dragonrend-sweep': 'dragoon-dragonrend-sweep',
  'enrage-call': 'crusader-enrage-call',
  'fan-of-knives': 'rogue-fan-of-knives',
  'greataxe-cleave': 'merchant-greataxe-cleave',
  'grim-momentum': 'reaper-grim-momentum',
  'gunner-backstep-fire': 'gunner-backstep-shot',
  'heartseeker-cut': 'samurai-heartseeker',
  'iaido-charge': 'samurai-crimson-iaido',
  'iaido-dash': 'samurai-crimson-iaido',
  'iaido-slashes': 'samurai-crimson-iaido',
  'impale-glint': 'dragoon-impale',
  'mana-restore': SAGE.recovery,
  'mend-release': 'priest-mend',
  'miasma-pool': 'alchemist-miasma-pool',
  'moon-slice': 'warden-moon-slice',
  'mystic-resistance': SAGE.resistance,
  'piercing-skewer': 'dragoon-piercing-skewer',
  'quick-reload': 'gunner-quick-reload',
  'resonant-chord': 'bard-resonant-chord',
  'tempo-break-cast': 'bard-tempo-break',
  'sanctuary-field': 'priest-sanctuary',
  'shield-slam': 'crusader-shield-slam',
  'shuriken-sparks-burst': 'ninja-shuriken-sparks',
  'skyward-descent': 'dragoon-skyward-leap',
  'skyward-leap': 'dragoon-skyward-leap',
  'skyward-takeoff': 'dragoon-skyward-leap',
  'smoke-veil': 'ninja-smoke-veil',
  'spinning-kick': 'brawler-spinning-kick',
  'storm-volley': 'wizard-storm-rain',
  'tailwind-stride': 'dragoon-tailwind-stride',
  'fencer-exposed': 'fencer-exploit-weakness',
  'fencer-precision': 'fencer-duelists-precision',
  'fencer-parry': 'fencer-masterful-parry',
  'fencer-riposte-guard': 'fencer-riposte',
  'fencer-lunge': 'fencer-piercing-lunge',
  'fencer-en-garde': 'fencer-en-garde',
  'tonic-burst': 'alchemist-tonic-toss',
  'triple-slash': 'samurai-triple-slash',
  'volatile-brew': 'alchemist-volatile-brew',
  'volatile-impact': 'alchemist-volatile-flask',
};

function effectSkillId(enc: Encounter, event: EncounterEvent): string | undefined {
  if ('skillId' in event && event.skillId) return event.skillId;
  if (event.type === 'hit') return enc.actors.find((actor) => actor.id === event.attacker)?.basicSkillId;
  return EFFECT_SKILLS[event.type];
}

/**
 * Consumes skill events once each (however many fixed steps ran) and plays their effects.
 * The scene supplies the encounter, troops' wand origins, and a popup hook for heals.
 */
export class SkillFxView {
  private anims: Anim[] = [];
  private divineWards = new Map<string, Phaser.GameObjects.Sprite>();
  private divineGlints = new Map<string, Phaser.GameObjects.Sprite>();
  private sageOverlays = new Map<string, Phaser.GameObjects.Sprite>();
  private sageFlares = new Map<string, number>();
  private motes: { sprite: Phaser.GameObjects.Sprite; fx: FxSheet; t0: number; arrive: number; from: { x: number; y: number }; target: string }[] = [];
  private hail: { sprite: Phaser.GameObjects.Sprite; fx: FxSheet; impact: FxSheet; start: number; at: { x: number; y: number } }[] = [];
  private storms = new Map<number, { anim: Anim; source: string; released: boolean }>();
  private shields = new Map<string, Anim>();
  private fencerMarks = new Map<string, Anim>();
  private serpentSigils = new Map<number, {
    graphics: Phaser.GameObjects.Graphics;
    actor: string;
    startedAt: number;
    releasedAt?: number;
  }>();
  private voidVisual?: { attackId: number; opened: boolean; layers: Anim[]; trailAt?: number };
  private readonly warningTiles: WarningTileOverlay;
  private readonly ultimateFx: UltimateFxView;
  private readonly soulBurstFx: SoulBurstView;
  private lastUltimateEncounter?: Encounter;
  private consumed = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly origin: (actorId: string) => { x: number; y: number } | null,
    private readonly popup: (x: number, y: number, text: string, color: string, t: number) => void,
    private readonly fxScale = 1,
    private readonly options: { stormCircleDepth?: number; wizardImpactScale?: number; showWarningTiles?: boolean } = {},
  ) {
    this.warningTiles = new WarningTileOverlay(scene);
    this.soulBurstFx = new SoulBurstView(scene, options.stormCircleDepth ?? -4000);
    this.ultimateFx = new UltimateFxView(scene, 2 * fxScale, origin);
  }

  /** Scale that fits art drawn on the 64 × 32 reference tile to this room's tile (before fxScale). */
  private tileScale(enc: Encounter): number {
    return (2 * enc.room.projection.halfW) / 64 / this.fxScale;
  }

  private ground(enc: Encounter, id: string): { x: number; y: number } | null {
    const a = enc.actors.find((x) => x.id === id);
    return a ? project(enc.room.projection, a.pos) : null;
  }

  private equippedEffect(actor: Combatant | undefined, name: string) {
    const effect = getWeaponEffect(actor?.equippedWeaponId, name);
    return effect && this.scene.textures.exists(effect.key) ? effect : undefined;
  }

  private playGunnerFire(enc: Encounter, shot: GunnerShotCue, t: number, buckshot = false) {
    const { muzzle, angle } = gunnerShotSockets(shot, enc.room.projection, 2 * this.fxScale);
    const weapon = shot.weaponId;
    const custom = weapon === 'brassfire-carbine' ? getWeaponEffect(weapon, buckshot ? 'muzzle-flash' : 'standard-muzzle')
      : weapon === 'cryo-lock-rifle' ? getWeaponEffect(weapon, 'frost-muzzle') : undefined;
    const ap = shot.clip === 'armor-piercing' ? getWeaponEffect(weapon, 'ap-flash') : undefined;
    const smoke = buckshot ? getWeaponEffect(weapon, 'gunsmoke') : undefined;
    const flash = ap && this.scene.textures.exists(ap.key) ? ap : custom && this.scene.textures.exists(custom.key) ? custom
      : shot.clip === 'armor-piercing' ? FX.gunnerApFlash : FX.gunnerMuzzle;
    this.play(flash, muzzle.x, muzzle.y, t).sprite.setRotation(angle);
    this.play(smoke && this.scene.textures.exists(smoke.key) ? smoke : FX.gunnerSmoke, muzzle.x, muzzle.y, t).sprite.setRotation(angle);
    return { muzzle, angle };
  }

  private play(fx: FxSheet, x: number, y: number, t0: number, opts: Partial<Anim> = {}, scale = 1): Anim {
    const offset = opts.frameOffset ?? 0;
    const sprite = this.scene.add.sprite(Math.round(x), Math.round(y), fx.key, offset)
      .setOrigin(fx.origin.x / fx.frameSize.width, fx.origin.y / fx.frameSize.height)
      .setScale(scale * this.fxScale).setDepth(FX_DEPTH);
    const a: Anim = { sprite, fx, t0, loop: false, ...opts };
    this.anims.push(a);
    return a;
  }

  private playSamurai(
    name: SamuraiFxName, x: number, y: number, time: number,
    facing = 'all', options: Partial<Anim> = {}, scale = 1,
  ): Anim {
    return this.play(samuraiFx[name], x, y, time, {
      frameOffset: directionalOffset(SAMURAI_FX.effects[name], facing), ...options,
    }, scale);
  }

  private samuraiSocket(actor: Combatant, enc: Encounter, hand: 'main' | 'off') {
    const pose = resolvePose(actor, enc.timeMs);
    const action = pose.samuraiAction ?? (pose.action === 'attack' ? 'attack-main' : pose.action);
    const socket = SAMURAI_CLIP_META[action].sockets[pose.direction][pose.index][hand];
    return { ...socket, ground: project(enc.room.projection, actor.pos) };
  }

  private trackSamuraiSocket(
    enc: Encounter, sprite: Phaser.GameObjects.Sprite, source: string, hand: 'main' | 'off', tip = false,
  ): boolean {
    const actor = enc.actors.find((candidate) => candidate.id === source && candidate.hp > 0 && candidate.state !== 'gone');
    if (!actor) return false;
    const socket = this.samuraiSocket(actor, enc, hand);
    const point = tip ? socket.tip : socket.grip;
    if (!point) return false;
    const anchor = SAMURAI_ANIM.groundAnchor;
    const scale = 2 * this.fxScale;
    sprite.setPosition(
      Math.round(socket.ground.x + (point.x - anchor.x) * scale),
      Math.round(socket.ground.y + (point.y - anchor.y) * scale),
    ).setRotation(socket.angleRadians);
    return true;
  }

  private playDirectional(
    fx: FxSheet,
    meta: { columns: number; rows: readonly { direction: string; origin: { x: number; y: number } }[] },
    facing: 'se' | 'sw' | 'nw' | 'ne',
    x: number,
    y: number,
    t0: number,
    scale = 1,
  ): Anim {
    const rowIdx = Math.max(0, meta.rows.findIndex((r) => r.direction === facing));
    const row = meta.rows[rowIdx] ?? meta.rows[0];
    const anim = this.play(fx, x, y, t0, { frameOffset: rowIdx * meta.columns }, scale);
    anim.sprite.setOrigin(row.origin.x / fx.frameSize.width, row.origin.y / fx.frameSize.height);
    return anim;
  }

  private playNewSkill(enc: Encounter, e: NewSkillFx): void {
    const art = newSkillArt[e.key];
    const original = newSkillSheets[e.key];
    if (!art || !original) return;
    const first = e.firstFrame ?? 0;
    const frameCount = e.frameCount ?? art.frameCount;
    const fx = { ...original, frameCount, durationMs: original.durationMs?.slice(first, first + frameCount) };
    const facing = art.rows.indexOf(e.facing ?? 'all');
    const frameOffset = Math.max(0, facing) * art.frameCount + first;
    const scale = 2 * this.fxScale;

    const position = (battle: Encounter, ground: { gx: number; gy: number }, follow = false) => {
      const caster = battle.actors.find((actor) => actor.id === (follow ? e.follow : e.source));
      const base = project(battle.room.projection, follow && caster ? caster.pos : ground);
      const anchor = caster?.anim.groundAnchor;
      let socket = e.socket;
      if (caster && e.key === 'determination/amber-weapon-glint') {
        const pose = resolvePose(caster, battle.timeMs);
        const clip = pose.gunnerSkillClip ?? pose.action;
        const gun = GUNNER_GRIPS[clip as keyof typeof GUNNER_GRIPS];
        const grips = gun?.grips?.[pose.direction];
        socket = grips?.[pose.index]?.lock;
      }
      if (socket && anchor) return { x: base.x + (socket.x - anchor.x) * scale, y: base.y + (socket.y - anchor.y) * scale };
      if (e.source && (e.key === 'silenctum/snapped-rune' || e.key === 'dragons-blood/halberd-release-glint'
        || e.key === 'death-wish/scythe-crescent')) {
        const live = this.origin(e.source);
        if (live) return live;
      }
      return { x: base.x, y: base.y - (e.height ?? 0) * this.fxScale };
    };

    const start = position(enc, e.at, !!e.follow);
    const dest = e.to ? project(enc.room.projection, e.to) : undefined;
    const end = dest && { x: dest.x, y: dest.y - (e.toHeight ?? e.height ?? 0) * this.fxScale };
    const angle = end ? Math.atan2(end.y - start.y, end.x - start.x) : 0;
    const isWake = e.key === 'death-wish/dash-wake';
    const wakeOrigin = isWake ? project(enc.room.projection, e.at) : undefined;
    const animation = this.play(fx, start.x, start.y, e.t, {
      frameOffset,
      loop: e.loop ?? art.playback === 'loop',
      track: (battle, sprite) => {
        if (battle !== enc) return false;
        const age = battle.timeMs - e.t;
        if (e.untilMs !== undefined && battle.timeMs >= e.untilMs) return false;
        if (e.travelMs !== undefined && age >= e.travelMs) return false;
        const actor = e.follow ? battle.actors.find((entry) => entry.id === e.follow && entry.hp > 0 && entry.state !== 'gone') : undefined;
        if (e.follow && !actor) return false;
        if (actor) {
          const status = actor.newSkillStatus;
          if (e.key === 'death-wish/taunt-chevron' && actor.taunt?.untilMs !== e.untilMs) return false;
          if (e.key === 'death-wish/guard-outline' && actor.deathArrivalGuardUntilMs !== e.untilMs) return false;
          if (e.key === 'lullaby/crescent-sleep-glyph' && status?.sleepUntil !== e.untilMs) return false;
          if (e.key === 'silenctum/crossed-speech-rune' && status?.silenceUntil !== e.untilMs) return false;
          if (e.key === 'disarming-thrust/broken-sword-mark' && status?.disarmUntil !== e.untilMs) return false;
          if (e.key.startsWith('frostbite-chain/freeze-shell') && actor.freezeUntilMs !== e.untilMs) return false;
          if (e.key.startsWith('guardian-of-thorns/thorn-guard-loop') && status?.thorns?.until !== e.untilMs) return false;
        }
        let point = e.follow ? position(battle, e.at, true) : start;
        if (wakeOrigin) {
          const attack = actor?.attack;
          if (!attack || attack.id !== e.attackId || attack.hitApplied || !attack.deathArrival
            || attack.elapsedMs >= attack.impactMs * .84) return false;
          sprite.setScale(Math.min(1, Math.hypot(point.x - wakeOrigin.x, point.y - wakeOrigin.y) / 60));
        }
        if (end && e.travelMs) {
          const t = Math.max(0, Math.min(1, age / e.travelMs));
          const ally = e.toActor && battle.actors.find((other) => other.id === e.toActor && other.hp > 0);
          const landing = ally ? project(battle.room.projection, ally.pos) : end;
          point = { x: start.x + (landing.x - start.x) * t,
            y: start.y + (landing.y - start.y) * t - 4 * t * (1 - t) * (e.lobHeight ?? 0) * this.fxScale };
        }
        sprite.setPosition(Math.round(point.x), Math.round(point.y));
        const groundY = project(battle.room.projection, actor ? actor.pos : e.at).y;
        if (art.layer === 'below-actors' || art.layer === 'behind-actor' || isWake) {
          sprite.setDepth(this.options.stormCircleDepth ?? groundY - 100);
        } else if (art.layer === 'actor-front-overlay') sprite.setDepth(groundY + .25);
        if (e.untilMs !== undefined && e.fadeMs) sprite.setAlpha(Math.min(1, (e.untilMs - battle.timeMs) / e.fadeMs));
        return true;
      },
    }, 1 / this.fxScale);
    if (art.rows[0] === 'right') animation.sprite.setRotation(angle);
    if (wakeOrigin && end && e.facing) {
      const forward = Math.atan2(end.y - wakeOrigin.y, end.x - wakeOrigin.x);
      const basis = { se: [32,16], sw: [-32,16], nw: [-32,-16], ne: [32,-16] }[e.facing];
      animation.sprite.setRotation(forward - Math.atan2(basis[1], basis[0]));
    }
    if (e.strength !== undefined) {
      if (isWake) animation.sprite.setScale(Math.max(.1, e.strength));
      else {
        const gain = Math.round((.58 + .42 * Math.max(0, Math.min(1, e.strength))) * 255);
        animation.sprite.setTint(gain * 0x010101);
      }
    }
  }

  private playFollowing(fx: FxSheet, enc: Encounter, actor: string, time: number, offsetY = 0, options: Partial<Anim> = {}): Anim | undefined {
    const g = this.ground(enc, actor);
    if (g) return this.play(fx, g.x, g.y + offsetY, time, { follow: actor, offsetY, ...options });
  }

  private playMeleeImpact(fx: FxSheet, enc: Encounter, attacker: string, target: string, time: number): void {
    const effect = this.playFollowing(fx, enc, target, time, -CHEST * this.fxScale);
    const from = this.ground(enc, attacker);
    const to = this.ground(enc, target);
    if (effect && from && to && from.x > to.x) effect.sprite.setFlipX(true);
  }

  private playWeaponFx(
    weaponId: string | null | undefined,
    effectName: string,
    enc: Encounter,
    actorId: string,
    targetId: string | null,
    time: number,
    groundAnchored = false,
  ): void {
    const fx = getWeaponEffect(weaponId, effectName);
    if (!fx || !this.scene.textures.exists(fx.key)) return;
    const followId = targetId ?? actorId;
    if (fx.facing === 'right' && targetId && !groundAnchored) {
      this.playMeleeImpact(fx, enc, actorId, targetId, time);
      return;
    }
    this.playFollowing(fx, enc, followId, time, groundAnchored ? 0 : -CHEST * this.fxScale);
  }

  sync(enc: Encounter, freshEvents = false): void {
    if (this.lastUltimateEncounter !== enc) {
      this.lastUltimateEncounter = enc;
      this.clearSageOverlays();
      this.clearDivineWards();
      for (const a of this.anims) if (a.lantern) a.sprite.destroy();
      this.consumed = 0;
      this.ultimateFx.clear();
    }
    if (freshEvents || this.consumed > enc.events.length) {
      // Dummy Test drains each batch after rendering. Active effects outlive the batch.
      this.consumed = 0;
    }
    this.consume(enc);
    this.update(enc);
    this.syncSageOverlays(enc);
    this.syncDivineWards(enc);
    this.soulBurstFx.sync(enc);
    this.ultimateFx.update(enc, this.options.stormCircleDepth ?? -4000);
  }

  private playLantern(enc: Encounter, event: LanternFx): void {
    const caster = enc.actors.find(actor => actor.id === (event.source ?? event.actor));
    const weaponFx = getWeaponEffect(event.weaponId ?? caster?.equippedWeaponId, event.effect);
    const baseFx = lanternFxArt['fx-' + event.classId + '-' + event.effect];
    const fx: (LanternFxArt & FxSheet) | undefined = weaponFx
      ? {
          file: '',
          frameSize: weaponFx.frameSize,
          frames: weaponFx.frameCount,
          durationMs: weaponFx.durationMs,
          lifetimeMs: weaponFx.durationMs.reduce((a, b) => a + b, 0),
          attachTo: event.effect === 'sanctuary-seed-orbit' ? 'caster-chest' : 'ground',
          origin: weaponFx.origin,
          phaseFrames: weaponFx.playback === 'loop'
            ? { loop: [0, weaponFx.frameCount - 1] }
            : { in: [0, weaponFx.frameCount - 1] },
          key: weaponFx.key,
          url: weaponFx.url,
          frameCount: weaponFx.frameCount,
          frameMs: weaponFx.frameMs,
        }
      : baseFx;
    if (!fx) return;
    const from = project(enc.room.projection, event.at);
    const travel = event.travelMs ?? 0;
    const start = event.t + (event.delayMs ?? 0);
    const lifetime = Math.max(1, event.duration ?? (travel || fx.lifetimeMs || fx.durationMs.reduce((a, b) => a + b)));
    const height = this.fxScale * CHEST;
    const chest = fx.attachTo.endsWith('-chest') || fx.attachTo.endsWith('-head');
    const y = fx.attachTo.endsWith('-head') ? -1.55 * height : chest ? -height : 0;
    const equipment = fx.attachTo === 'equipment';
    const release = equipment && event.actor ? this.origin(event.actor) : null;
    const travelY = fx.travelOnGround ? 0 : event.effect === 'dread-skull-flight' ? -height * .65 : -height;
    const launch = release ?? (event.socket && caster
      ? { x: from.x + (event.socket.x - caster.anim.groundAnchor.x) * 2 * this.fxScale,
          y: from.y + (event.socket.y - caster.anim.groundAnchor.y) * 2 * this.fxScale }
      : { x: from.x, y: from.y + (travel ? travelY : y) });
    const targetGround = event.destination && project(enc.room.projection, event.destination);
    const destination = targetGround
      ? { x: targetGround.x, y: targetGround.y + (event.groundDestination ? 0 : travelY) }
      : undefined;
    const replacement = event.replace ? (event.actor ?? '') + '|' + event.replace : undefined;
    if (replacement) {
      for (const a of this.anims) if (a.lanternReplace === replacement) a.sprite.destroy();
    }
    const ground = fx.travelOnGround || (!travel && (fx.attachTo.endsWith('-ground') || fx.attachTo === 'ground'));
    const rowOffset = fx.directional ? DIRECTIONS.indexOf(event.facing ?? 'se') * fx.frameCount : 0;
    const anim = this.play(fx, launch.x, launch.y, start, {
      lantern: true, lanternReplace: replacement, keepScale: true, frameOffset: rowOffset,
      track: (state, sprite) => {
        const age = state.timeMs - start;
        if (age >= lifetime || (event.effect.startsWith('dread-skull-')
          && (state.winner || state.waveClearedAt !== null))) return false;
        if (event.attackId !== undefined && !state.actors.some(a =>
          a.id === (event.source ?? event.actor) && a.attack?.id === event.attackId)) return false;
        sprite.setVisible(age >= 0);
        if (age < 0) return true;
        if (destination && travel) {
          const p = Math.min(1, age / travel);
          const liveTarget = event.target && this.ground(state, event.target);
          const end = liveTarget ? { x: liveTarget.x, y: liveTarget.y - height } : destination;
          sprite.setPosition(launch.x + (end.x - launch.x) * p, launch.y + (end.y - launch.y) * p);
          if (fx.rotateToVelocity) sprite.setRotation(Math.atan2(end.y - launch.y, end.x - launch.x));
        } else if (event.actor) {
          const actor = state.actors.find(a => a.id === event.actor);
          if (!actor || actor.state === 'gone' || (fx.phaseFrames.loop && actor.hp <= 0)) return false;
          const at = (equipment ? this.origin(event.actor) : null) ?? project(state.room.projection, actor.pos);
          sprite.setPosition(Math.round(at.x), Math.round(at.y + y));
        }
        if (fx.travelOnGround) {
          sprite.setScale(state.room.projection.halfW / 32, state.room.projection.halfH / 16);
          sprite.setAlpha(.66 * Math.min(1, (lifetime - age) / 100));
        }
        sprite.setFrame(rowOffset + lanternFxFrame(fx, age, lifetime));
        return true;
      },
    }, ground ? this.tileScale(enc) : 1);
    if (ground) anim.sprite.setDepth(this.options.stormCircleDepth ?? -4_000);
    if (start > enc.timeMs) anim.sprite.setVisible(false);
  }

  private consume(enc: Encounter): void {
    const { events } = enc;
    const fanReleases = new Set<number>();
    for (; this.consumed < events.length; this.consumed++) {
      const e = events[this.consumed];
      const firstAnim = this.anims.length;
      switch (e.type) {
        case 'lantern-fx': this.playLantern(enc, e); break;
        case 'sage-release':
          this.playSageRelease(enc, e);
          break;
        case 'mana-restore':
          this.playSageMana(enc, e);
          break;
        case 'mystic-resistance':
          this.playFollowing(sageResistance, enc, e.target, e.t, -CHEST * this.fxScale,
            { playbackRate: 384 / 300 })?.sprite.setTint(0xaaddff).setAlpha(0.6);
          break;
        case 'ultimate-fx':
          this.ultimateFx.play(e, enc.actors.find((actor) => actor.id === e.source)?.equippedWeaponId);
          break;
        case 'ultimate-end': this.ultimateFx.end(e.castId, e.t, e.cancelled); break;
        case 'ultimate-cost': {
          const point = this.ground(enc, e.actor);
          if (point) this.popup(point.x, point.y - CHEST * this.fxScale,
            `−${Math.round(e.amount)}`, e.cost === 'drain' ? '#c86877' : '#ffd786', e.t);
          break;
        }
        case 'void-singularity-windup':
          this.warningTiles.add(enc, {
            cells: e.cells, startMs: e.t, durationMs: VOID_SINGULARITY.windupMs, tone: 'void',
            depth: (this.options.stormCircleDepth ?? -4_000) - 1, source: e.source, cancelOnDeath: true,
          });
          break;
        case 'void-singularity-collapse':
          this.playVoidOnGround(FX.voidCollapse, enc, e.center, e.t, false);
          break;
        case 'serpent-windup':
          this.drawSerpentSigil(enc, e);
          break;
        case 'serpent-release':
          this.playSerpentRelease(enc, e);
          break;
        case 'skill-cast': {
          const caster = enc.actors.find((a) => a.id === e.actor);
          const cw = caster?.equippedWeaponId;
          if (cw === 'cinderheart-rod') this.playWeaponFx(cw, 'cast-sparks', enc, e.actor, null, e.t);
          else if (cw === 'glacial-spire-wand') this.playWeaponFx(cw, 'cast-frost-ring', enc, e.actor, null, e.t, true);
          else if (cw === 'gilded-oasis-lute') {
            this.playWeaponFx(cw, e.skillId === 'bard-battle-song' ? 'oasis-encore' : 'oasis-notes', enc, e.actor, null, e.t, true);
          } else if (cw === 'hollowbone-lute' && e.skillId !== 'bard-discord') this.playWeaponFx(cw, 'shadow-soundwave', enc, e.actor, null, e.t);
          else if (cw === 'mirebloom-staff-wand') this.playWeaponFx(cw, 'mirebloom-spores', enc, e.actor, null, e.t, true);
          else if (cw === 'sunpetal-scepter') this.playWeaponFx(cw, 'sunpetal-motes', enc, e.actor, null, e.t, true);

          break;
        }
        case 'priest-blessing': {
          for (const id of e.targets) {
            const track: Anim['track'] = (next, sprite) => {
              const target = next.actors.find((actor) => actor.id === id);
              if (!target || target.hp <= 0 || target.blessing?.untilMs !== e.untilMs
                || target.blessing.source !== e.source || next.timeMs >= e.untilMs) return false;
              sprite.setDepth(project(next.room.projection, target.pos).y + 1);
              return true;
            };
            this.playFollowing(FX.blessingCast, enc, id, e.t, 0, { track });
            this.playFollowing(FX.blessingAura, enc, id, e.t + FX.blessingCast.frameCount * FX.blessingCast.frameMs,
              0, { track, loop: true });
          }
          break;
        }
        case 'archer-volley': {
          const ground = project(enc.room.projection, e.center);
          this.play(FX.archerVolley, ground.x, ground.y, e.t);
          break;
        }
        case 'archer-quickstep': {
          const ground = project(enc.room.projection, e.from);
          this.play(FX.quickstepDust, ground.x, ground.y, e.t);
          break;
        }
        case 'archer-pinned':
          this.playFollowing(FX.pinningSlow, enc, e.target, e.t, 0, { loop: true, untilMs: e.untilMs });
          break;
        case 'archer-marked':
          this.playFollowing(FX.appraiseMarkLoop, enc, e.target, e.t, -CHEST * this.fxScale, { loop: true, untilMs: e.untilMs });
          break;
        case 'cast-release': {
          if (e.gunnerShot) {
            this.playGunnerFire(enc, e.gunnerShot, e.t);
            break;
          }
          const casterActor = enc.actors.find((a) => a.id === e.caster);
          const rw = casterActor?.equippedWeaponId;
          if (rw === 'cinderheart-rod') this.playWeaponFx(rw, 'cast-sparks', enc, e.caster, null, e.t);
          else if (rw === 'glacial-spire-wand') this.playWeaponFx(rw, 'cast-frost-ring', enc, e.caster, null, e.t, true);

          const projectile = enc.projectiles.find((shot) => shot.id === e.projectileId);
          const isFan = projectile?.skillId === 'ninja-shuriken-fan' && !fanReleases.has(e.attackId);
          if (!isFan) break;
          const ground = this.ground(enc, e.caster);
          const from = this.origin(e.caster) ?? (ground && { x: ground.x, y: ground.y - CHEST * this.fxScale });
          const target = this.ground(enc, e.target);
          if (!from || !target) break;
          const angle = Math.atan2(target.y - CHEST * this.fxScale - from.y, target.x - from.x);
          fanReleases.add(e.attackId);
          const release = this.equippedEffect(casterActor, 'fan-release') ?? FX.ninjaFanRelease;
          this.play(release, from.x, from.y, e.t).sprite.setRotation(angle);
          break;
        }
        case 'mend-release': {
          const from = this.origin(e.source) ?? this.ground(enc, e.source);
          if (!from) break;
          const healer = enc.actors.find((actor) => actor.id === e.source);
          const fx = this.equippedEffect(healer, 'mend-mote') ?? FX.mendMote;
          const sprite = this.scene.add.sprite(Math.round(from.x), Math.round(from.y), fx.key, 0)
            .setOrigin(fx.origin.x / fx.frameSize.width, fx.origin.y / fx.frameSize.height)
            .setScale(this.fxScale * skillFxScale('priest-mend'))
            .setDepth(FX_DEPTH);
          this.motes.push({ sprite, fx, t0: e.t, arrive: e.arriveMs, from: { ...from }, target: e.target });
          break;
        }
        case 'enchant-proc': {
          const g = this.ground(enc, e.target);
          if (!g) break;
          const color = {
            blazing: '#ffae72', frostbite: '#a5eaff', vampiric: '#ff909c',
            tempest: '#c4b1ff', executioner: '#ffc480', aegis: '#f4db93',
            arcane: '#c58bff', radiance: '#ffe99b', rupture: '#ad72cc', momentum: '#60eba3',
          }[e.affix];
          this.popup(g.x, g.y - Math.round(68 * this.fxScale), ENCHANT_PROCS[e.affix].name, color, e.t);
          break;
        }
        case 'heal': {
          const g = this.ground(enc, e.target);
          if (!g) break;
          if (e.skillId === 'enchant-vampiric' || e.skillId?.startsWith('druid-')) {
            this.popup(g.x, g.y - Math.round((94 + 28) * this.fxScale), `+${e.amount}`, '#9ff0b0', e.t);
            break;
          }
          const healer = enc.actors.find((actor) => actor.id === e.source);
          const heal = e.skillId === 'priest-mend' ? this.equippedEffect(healer, 'mend-heal') : undefined;
          this.play(heal ?? FX.mendHeal, g.x, g.y, e.t, { follow: e.target });
          const hw = healer?.equippedWeaponId;
          if (hw === 'mirebloom-staff-wand') this.playWeaponFx(hw, 'mend-renewal', enc, healer!.id, e.target, e.t, true);
          else if (hw === 'sunpetal-scepter' && !heal) this.playWeaponFx(hw, 'lotus-blessing', enc, healer!.id, e.target, e.t, true);
          // Above the troop's skill icon tray, like damage numbers.
          this.popup(g.x, g.y - Math.round((94 + 28) * this.fxScale), `+${e.amount}`, '#9ff0b0', e.t);
          break;
        }
        case 'shield': {
          const g = this.ground(enc, e.target);
          if (!g) break;
          if (e.skillId === 'enchant-aegis') break;
          const shielded = enc.actors.find((a) => a.id === e.target);
          const sw = shielded?.equippedWeaponId;
          if (sw === 'dawnbreaker-mace-aegis') this.playWeaponFx(sw, 'guard-heal', enc, e.target, e.target, e.t, true);
          else if (sw === 'permafrost-morning-star-bulwark') this.playWeaponFx(sw, 'shield-chill', enc, e.target, e.target, e.t, true);
          if (e.skillId === SAGE.ward) {
            const old = this.shields.get(e.target);
            old?.sprite.destroy();
            this.shields.delete(e.target);
            break;
          }
          if (e.skillId === 'bard-inspiring-aura') {
            this.playFollowing(FX.inspiringAura, enc, e.target, e.t, -6 * this.fxScale);
            break;
          }
          this.shields.get(e.target)?.sprite.destroy();
          let fx: FxSheet = FX.sanctuary;
          let start = e.t;
          if (e.skillId === 'wizard-arcane-ward') fx = FX.arcaneWard;
          if (e.skillId === 'crusader-bastion-of-faith') {
            this.play(FX.crusaderWard, g.x, g.y, e.t, { follow: e.target });
            fx = FX.crusaderWardLoop;
            start += FX.crusaderWard.frameCount * FX.crusaderWard.frameMs;
          }
          const a = this.play(fx, g.x, g.y, start, {
            loop: true, follow: e.target, untilMs: e.untilMs,
            range: fx === FX.sanctuary ? [1, 2] : [0, fx.frameCount - 1],
          });
          a.sprite.setAlpha(0.9);
          this.shields.set(e.target, a);
          break;
        }
        case 'battle-song': {
          const singer = enc.actors.find((actor) => actor.id === e.source);
          const ribbon = this.equippedEffect(singer, 'battle-song');
          if (ribbon) {
            this.playFollowing(ribbon, enc, e.source, e.t, -4 * this.fxScale);
          } else {
            for (const targetId of e.targets) {
              this.playFollowing(FX.battleSong, enc, targetId, e.t, -4 * this.fxScale);
            }
          }
          break;
        }
        case 'discord-debuff': {
          const singer = enc.actors.find((actor) => actor.id === e.source);
          this.playFollowing(this.equippedEffect(singer, 'discord-debuff') ?? FX.discordDebuff, enc, e.target, e.t, -6 * this.fxScale);
          break;
        }
        case 'appraise-mark': {
          const src = this.ground(enc, e.source);
          if (src) this.playFollowing(FX.appraiseGlint, enc, e.source, e.t, -CHEST * this.fxScale);
          const g = this.ground(enc, e.target);
          if (g) {
            this.playFollowing(FX.appraiseCastPop, enc, e.target, e.t, -CHEST * this.fxScale);
            this.playFollowing(FX.appraiseMarkLoop, enc, e.target, e.t, -CHEST * this.fxScale, { loop: true, untilMs: e.untilMs });
          }
          break;
        }
        case 'coin-burst': {
          const g = this.ground(enc, e.target);
          if (g) {
            const merchant = enc.actors.find((actor) => actor.id === e.source);
            this.play(this.equippedEffect(merchant, 'coin-shockwave') ?? FX.coinShockwave, g.x, g.y, e.t);
            this.play(this.equippedEffect(merchant, 'coin-rain') ?? FX.coinRain, g.x, g.y, e.t, { follow: e.target });
            const halo = this.equippedEffect(merchant, 'coin-stun-halo') ?? FX.coinStunHalo;
            this.playFollowing(halo, enc, e.target, e.t, -Math.round(44 * this.fxScale), { loop: true, untilMs: e.stunUntilMs });
          }
          break;
        }
        case 'freeze': {
          if (e.skillId === 'cryomancer-frostbite-chain') break;
          const g = this.ground(enc, e.target);
          if (g) {
            if (e.skillId === ABSOLUTE_ZERO.id) {
              this.playFollowing(FX.zeroShell, enc, e.target, e.t, 0, {
                loop: true,
                track: (next, sprite) => {
                  const target = next.actors.find((actor) => actor.id === e.target);
                  if (!target || target.hp <= 0 || target.freezeUntilMs !== e.freezeUntilMs) return false;
                  sprite.setDepth(project(next.room.projection, target.pos).y + 1);
                  return next.timeMs < e.freezeUntilMs;
                },
              })?.sprite.setAlpha(0.82).setScale(2 * this.fxScale);
            } else this.playFollowing(FX.frozenStatus, enc, e.target, e.t, 0, { loop: true, untilMs: e.freezeUntilMs });
          }
          break;
        }
        case 'divine-ward-block': {
          const p = project(enc.room.projection, e.at);
          const from = project(enc.room.projection, e.from);
          const flash = this.play(FX.divineWardFlash, p.x, p.y - CHEST * this.fxScale, e.t);
          flash.sprite.setRotation(Math.atan2(from.y - p.y, from.x - p.x));
          break;
        }
        case 'greed-combat-hit': {
          const point = project(enc.room.projection, e.at);
          this.play(FX.greedFireContact, point.x, point.y - CHEST * this.fxScale, e.t);
          const stunUntil = e.stunUntilMs;
          if (stunUntil !== undefined) {
            const victim = enc.actors.find((actor) => actor.id === e.target);
            const height = (victim?.anim.groundAnchor.y ?? 45) * 2 * this.fxScale;
            this.playFollowing(FX.greedCoinStun, enc, e.target, e.t, -height, {
              track: (battle) => battle.timeMs < stunUntil && battle.actors.some((actor) =>
                actor.id === e.target && actor.hp > 0 && actor.stunUntilMs === stunUntil),
            });
          }
          break;
        }
        case 'greed-pop': {
          const g = this.ground(enc, e.source);
          if (g) {
            this.playFollowing(FX.greedPop, enc, e.source, e.t, -Math.round(48 * this.fxScale));
            this.popup(g.x, g.y - Math.round(96 * this.fxScale), `+${e.bonusMarks} Marks`, '#fbce79', e.t);
          }
          break;
        }
        case 'storm-windup':
        case 'storm-mark': {
          const isMeteor = e.skillId === 'wizard-meteor-storm';
          const t = isMeteor ? SKILL_TUNING.meteorStorm : SKILL_TUNING.stormRain;
          const tileKey = `storm-${e.stormId}`;
          if (e.type === 'storm-mark') this.warningTiles.markReleased(tileKey);
          const castImpactMs = e.type === 'storm-windup'
            ? (enc.actors.find((actor) => actor.id === e.source)?.attack?.impactMs ?? 0)
            : 0;
          if (this.options.showWarningTiles !== false) this.warningTiles.add(enc, {
            key: tileKey,
            cells: e.cells,
            startMs: e.t,
            durationMs: castImpactMs + t.warningMs,
            tone: isMeteor ? 'arcane' : 'ally',
            depth: (this.options.stormCircleDepth ?? -4_000) - 1,
            source: e.source,
            castingStormId: e.type === 'storm-windup' ? e.stormId : undefined,
          });
          const existing = this.storms.get(e.stormId);
          if (existing) {
            if (e.type === 'storm-mark') existing.released = true;
            break;
          }
          const c = project(enc.room.projection, e.center);
          const end = 'untilMs' in e
            ? e.untilMs
            : (e.t + t.warningMs + t.volleyIntervalMs * (t.volleys - 1) + (isMeteor ? 500 : wizardFx['storm-rain'].fallMs + 200));
          const wizard = enc.actors.find((actor) => actor.id === e.source);
          const circleFx = isMeteor ? FX.meteorTelegraph : this.equippedEffect(wizard, 'storm-circle') ?? FX.stormCircle;
          const a = this.play(circleFx, c.x, c.y, e.t, { loop: true, untilMs: end, keepScale: true }, 1 / this.fxScale);
          // The circle belongs above the floor but below the actors.
          a.sprite.setAlpha(0.85).setDepth(this.options.stormCircleDepth ?? -4_000);
          this.storms.set(e.stormId, { anim: a, source: e.source, released: e.type === 'storm-mark' });
          break;
        }
        case 'storm-volley': {
          const storm = this.storms.get(e.stormId);
          if (!storm) break;
          const circle = storm.anim;
          if (e.skillId === 'wizard-meteor-storm') {
            this.play(FX.meteorImpact, circle.sprite.x, circle.sprite.y, e.t, {}, 1 / this.fxScale)
              .sprite.setDepth(circle.sprite.y + 40);
            break;
          }
          const volleys = wizardFx['storm-rain'].volleys as number[][][];
          const tiles = volleys[e.volley % volleys.length];
          const proj = enc.room.projection;
          const center = { x: circle.sprite.x, y: circle.sprite.y };
          const wizard = enc.actors.find((actor) => actor.id === storm.source);
          const fx = this.equippedEffect(wizard, 'storm-hail') ?? FX.stormHail;
          const impact = this.equippedEffect(wizard, 'storm-impact') ?? FX.stormImpact;
          for (const [dx, dy, delay] of tiles) {
            // Offsets are in tiles around the centre of the area.
            const at = { x: center.x + (dx - dy) * proj.halfW, y: center.y + (dx + dy) * proj.halfH };
            const sprite = this.scene.add.sprite(at.x, at.y, fx.key, 0)
              .setOrigin(fx.origin.x / fx.frameSize.width, fx.origin.y / fx.frameSize.height)
              .setScale(1.5 * skillFxScale('wizard-storm-rain')).setDepth(FX_DEPTH).setVisible(false);
            this.hail.push({ sprite, fx, impact, start: e.t + delay, at });
          }
          break;
        }
        case 'evasion': {
          const g = this.ground(enc, e.actor);
          if (g) this.play(FX.rogueEvasion, g.x, g.y - 4 * this.fxScale, e.t, { follow: e.actor, offsetY: -4 * this.fxScale });
          break;
        }
        case 'smoke-veil': {
          const g = this.ground(enc, e.actor);
          if (g) this.play(FX.smokeVeil, g.x, g.y, e.t);
          break;
        }
        case 'spinning-kick': {
          this.playFollowing(FX.brawlerKick, enc, e.actor, e.t, -4 * this.fxScale);
          break;
        }
        case 'counter-stance': {
          const facing = enc.actors.find((actor) => actor.id === e.actor)?.facing;
          const fx = facing === 'ne' || facing === 'nw' ? FX.brawlerCounterRear : FX.brawlerCounter;
          this.playMeleeImpact(fx, enc, e.actor, e.target, e.t);
          break;
        }
        case 'enrage-call': {
          const g = this.ground(enc, e.source);
          if (g) this.play(FX.crusaderTauntRing, g.x, g.y, e.t, { follow: e.source });
          for (const target of e.targets) {
            this.playFollowing(FX.crusaderTaunt, enc, target, e.t, -62 * this.fxScale, { loop: true, untilMs: e.untilMs });
          }
          break;
        }
        case 'buckshot-blast': {
          const { muzzle, angle } = this.playGunnerFire(enc, e.shot, e.t, true);
          const cone = getWeaponEffect(e.shot.weaponId, 'buckshot-cone');
          this.play(cone && this.scene.textures.exists(cone.key) ? cone : FX.gunnerBuckshot,
            muzzle.x, muzzle.y, e.t).sprite.setRotation(angle);
          break;
        }
        case 'gunner-backstep-fire':
          this.playGunnerFire(enc, e.shot, e.t);
          break;
        case 'quick-reload': {
          const { lock } = gunnerShotSockets(e.shot, enc.room.projection, 2 * this.fxScale);
          this.play(FX.gunnerReload, lock.x, lock.y, e.t);
          break;
        }
        case 'grim-momentum': {
          this.playFollowing(FX.reaperGrimMomentum, enc, e.actor, e.t, -Math.round(36 * this.fxScale));
          break;
        }
        case 'blood-harvest': {
          const g = this.ground(enc, e.source);
          const source = enc.actors.find((actor) => actor.id === e.source);
          const slash = this.equippedEffect(source, 'blood-harvest');
          if (g && slash) {
            const visual = this.play(slash, g.x, g.y, e.t, {}, REAPER_FX['blood-harvest'].scale);
            visual.sprite.setFlipX(source?.facing === 'sw' || source?.facing === 'nw');
          }
          break;
        }
        case 'crimson-eclipse': {
          const g = this.ground(enc, e.source);
          const source = enc.actors.find((actor) => actor.id === e.source);
          const slash = this.equippedEffect(source, 'crimson-eclipse');
          if (g) {
            const visual = this.play(slash ?? FX.reaperCrimsonEclipse, g.x, g.y, e.t, {},
              REAPER_FX['crimson-eclipse'].scale / this.fxScale);
            if (slash) visual.sprite.setFlipX(source?.facing === 'sw' || source?.facing === 'nw');
          }
          break;
        }
        case 'frozen-harvest': {
          const atPx = project(enc.room.projection, e.at);
          const source = enc.actors.find((actor) => actor.id === e.source);
          const slash = this.equippedEffect(source, 'blood-harvest');
          const visual = this.play(slash ?? FX.reaperCrimsonEclipse, atPx.x, atPx.y, e.t, {},
            (slash ? REAPER_FX['blood-harvest'].scale : REAPER_FX['crimson-eclipse'].scale) / this.fxScale);
          visual.sprite.setFlipX(source?.facing === 'sw' || source?.facing === 'nw');
          if (!slash) visual.sprite.setTint(0x7fd8ff);
          break;
        }
        case 'blood-dominion': {
          const atPx = project(enc.room.projection, e.at);
          const rx = e.radius * enc.room.projection.halfW;
          const ry = e.radius * enc.room.projection.halfH;
          const ring = this.scene.add.ellipse(atPx.x, atPx.y, rx * 2, ry * 2, 0x991122, 0.22);
          ring.setStrokeStyle(2, 0xff3b52, 0.72);
          ring.setDepth(2);
          this.scene.tweens.add({
            targets: ring,
            alpha: 0,
            duration: e.durationMs,
            ease: 'Quad.easeIn',
            onComplete: () => ring.destroy(),
          });
          break;
        }
        case 'sanctuary-aegis': {
          const atPx = project(enc.room.projection, e.at);
          const rx = enc.room.projection.halfW * 0.85;
          const ry = enc.room.projection.halfH * 0.85;
          const rune = this.scene.add.ellipse(atPx.x, atPx.y, rx * 2, ry * 2, 0x4fb8ff, 0.2);
          rune.setStrokeStyle(2, 0xf4c95d, 0.9);
          rune.setDepth(3);
          this.scene.tweens.add({
            targets: rune,
            alpha: 0,
            duration: Math.min(900, e.durationMs),
            ease: 'Quad.easeOut',
            onComplete: () => rune.destroy(),
          });
          break;
        }
        case 'eternal-sanctuary': {
          const atPx = project(enc.room.projection, e.at);
          const rx = e.radius * enc.room.projection.halfW;
          const ry = e.radius * enc.room.projection.halfH;
          const circle = this.scene.add.ellipse(atPx.x, atPx.y, rx * 2, ry * 2, 0x2f8cff, 0.18);
          circle.setStrokeStyle(2, 0xf4c95d, 0.85);
          circle.setDepth(2);
          this.scene.tweens.add({
            targets: circle,
            alpha: 0,
            duration: e.durationMs,
            ease: 'Quad.easeIn',
            onComplete: () => circle.destroy(),
          });
          break;
        }
        case 'alchemical-overreaction': {
          const atPx = project(enc.room.projection, e.at);
          const rx = e.radius * enc.room.projection.halfW;
          const ry = e.radius * enc.room.projection.halfH;
          const blast = this.scene.add.ellipse(atPx.x, atPx.y, rx * 2, ry * 2, 0x57d84b, 0.34);
          blast.setStrokeStyle(2, 0xf4c95d, 0.92);
          blast.setDepth(4);
          this.scene.tweens.add({
            targets: blast,
            alpha: 0,
            scaleX: 1.15,
            scaleY: 1.15,
            duration: 420,
            ease: 'Quad.easeOut',
            onComplete: () => blast.destroy(),
          });
          break;
        }
        case 'grand-reaction-mark': {
          const atPx = project(enc.room.projection, e.at);
          const rx = enc.room.projection.halfW * 0.7;
          const ry = enc.room.projection.halfH * 0.7;
          const mark = this.scene.add.ellipse(atPx.x, atPx.y, rx * 2, ry * 2, 0xf4c95d, 0.22);
          mark.setStrokeStyle(2, 0x62e65a, 0.85);
          mark.setDepth(3);
          this.scene.tweens.add({
            targets: mark,
            alpha: 0.7,
            scaleX: 1.25,
            scaleY: 1.25,
            duration: e.durationMs,
            ease: 'Quad.easeIn',
            onComplete: () => mark.destroy(),
          });
          break;
        }
        case 'grand-reaction-blast': {
          const atPx = project(enc.room.projection, e.at);
          const rx = e.radius * enc.room.projection.halfW;
          const ry = e.radius * enc.room.projection.halfH;
          const blast = this.scene.add.ellipse(atPx.x, atPx.y, rx * 2, ry * 2, 0xf4c95d, 0.42);
          blast.setStrokeStyle(2, 0x62e65a, 0.95);
          blast.setDepth(4);
          const smoke = this.scene.add.ellipse(atPx.x, atPx.y - 8, rx * 1.9, ry * 1.7, 0x2c382c, 0.36);
          smoke.setDepth(3);
          this.scene.tweens.add({
            targets: blast,
            alpha: 0,
            scaleX: 1.2,
            scaleY: 1.2,
            duration: 380,
            ease: 'Quad.easeOut',
            onComplete: () => blast.destroy(),
          });
          this.scene.tweens.add({
            targets: smoke,
            alpha: 0,
            y: atPx.y - 26,
            scaleX: 1.35,
            scaleY: 1.25,
            duration: 850,
            ease: 'Quad.easeOut',
            onComplete: () => smoke.destroy(),
          });
          break;
        }
        case 'frostveil-ricochet': {
          const fromPx = project(enc.room.projection, e.from);
          const toPx = project(enc.room.projection, e.to);
          const line = this.scene.add.line(0, 0, fromPx.x, fromPx.y - 12, toPx.x, toPx.y - 12, 0x9ce2ff, 0.9);
          line.setOrigin(0, 0).setLineWidth(2).setDepth(4);
          const burst = this.scene.add.ellipse(toPx.x, toPx.y - 8, 22, 12, 0x7fd8ff, 0.6);
          burst.setStrokeStyle(1, 0xe8fbff, 0.9).setDepth(4);
          this.scene.tweens.add({ targets: [line, burst], alpha: 0, duration: 280, ease: 'Quad.easeOut', onComplete: () => { line.destroy(); burst.destroy(); } });
          break;
        }
        case 'celestial-arrowfall': {
          const center = { gx: e.origin.gx + e.aim.gx * 4, gy: e.origin.gy + e.aim.gy * 4 };
          const atPx = project(enc.room.projection, center);
          const rx = enc.room.projection.halfW * 2.4;
          const ry = enc.room.projection.halfH * 2.4;
          const glow = this.scene.add.ellipse(atPx.x, atPx.y, rx * 2, ry * 2, 0xf6cf62, 0.16);
          glow.setStrokeStyle(2, 0xfff0b3, 0.75).setDepth(2);
          this.scene.tweens.add({ targets: glow, alpha: 0, duration: e.durationMs, ease: 'Quad.easeIn', onComplete: () => glow.destroy() });
          break;
        }
        case 'harmonic-resonance': {
          const source = enc.actors.find((a) => a.id === e.source);
          if (source) {
            const atPx = project(enc.room.projection, source.pos);
            const rx = enc.room.projection.halfW * 1.4;
            const ry = enc.room.projection.halfH * 1.4;
            const wave = this.scene.add.ellipse(atPx.x, atPx.y, rx * 2, ry * 2, 0xf5d061, 0.14);
            wave.setStrokeStyle(2, 0xffe484, 0.85).setDepth(3);
            this.scene.tweens.add({ targets: wave, alpha: 0, scaleX: 2.2, scaleY: 2.2, duration: 700, ease: 'Quad.easeOut', onComplete: () => wave.destroy() });
          }
          break;
        }
        case 'eternal-symphony': {
          const atPx = project(enc.room.projection, e.at);
          const rx = e.radius * enc.room.projection.halfW;
          const ry = e.radius * enc.room.projection.halfH;
          const ring = this.scene.add.ellipse(atPx.x, atPx.y, rx * 2, ry * 2, 0x9b5de5, 0.18);
          ring.setStrokeStyle(2, 0xf5d061, 0.9).setDepth(2);
          this.scene.tweens.add({ targets: ring, alpha: 0, duration: e.durationMs, ease: 'Quad.easeIn', onComplete: () => ring.destroy() });
          break;
        }
        case 'relentless-combination': {
          const atPx = project(enc.room.projection, e.at);
          const burst = this.scene.add.ellipse(atPx.x, atPx.y - 14, 30, 16, 0xd63649, 0.55);
          burst.setStrokeStyle(2, 0xff9aa6, 0.9).setDepth(4);
          this.scene.tweens.add({ targets: burst, alpha: 0, scaleX: 1.4, scaleY: 1.3, duration: 220, ease: 'Quad.easeOut', onComplete: () => burst.destroy() });
          break;
        }
        case 'titans-final-impact': {
          const atPx = project(enc.room.projection, e.at);
          const rx = e.radius * enc.room.projection.halfW;
          const ry = e.radius * enc.room.projection.halfH;
          const ring = this.scene.add.ellipse(atPx.x, atPx.y, rx * 2, ry * 2, 0xd99b26, 0.25);
          ring.setStrokeStyle(3, 0xffd27a, 0.95).setDepth(3);
          this.scene.tweens.add({ targets: ring, alpha: 0, scaleX: 1.12, scaleY: 1.12, duration: 520, ease: 'Quad.easeOut', onComplete: () => ring.destroy() });
          break;
        }
        case 'dawnbreakers-protection': {
          const atPx = project(enc.room.projection, e.at);
          const halo = this.scene.add.ellipse(atPx.x, atPx.y - 10, 42, 24, 0xf6cf62, 0.3);
          halo.setStrokeStyle(2, 0xfff0b3, 0.95).setDepth(4);
          this.scene.tweens.add({ targets: halo, alpha: 0, scaleX: 1.3, scaleY: 1.25, duration: 500, ease: 'Quad.easeOut', onComplete: () => halo.destroy() });
          break;
        }
        case 'divine-bastion': {
          const atPx = project(enc.room.projection, e.at);
          const rx = e.radius * enc.room.projection.halfW;
          const ry = e.radius * enc.room.projection.halfH;
          const sanctuary = this.scene.add.ellipse(atPx.x, atPx.y, rx * 2, ry * 2, 0xf6cf62, 0.16);
          sanctuary.setStrokeStyle(2, 0xfff2c2, 0.9).setDepth(2);
          this.scene.tweens.add({ targets: sanctuary, alpha: 0, duration: e.durationMs, ease: 'Quad.easeIn', onComplete: () => sanctuary.destroy() });
          break;
        }
        case 'permafrost-shatter': {
          const atPx = project(enc.room.projection, e.at);
          const rx = e.radius * enc.room.projection.halfW;
          const ry = e.radius * enc.room.projection.halfH;
          const burst = this.scene.add.ellipse(atPx.x, atPx.y, rx * 2, ry * 2, 0x7fd8ff, 0.28);
          burst.setStrokeStyle(2, 0xe8fbff, 0.95).setDepth(4);
          this.scene.tweens.add({ targets: burst, alpha: 0, scaleX: 1.18, scaleY: 1.18, duration: 360, ease: 'Quad.easeOut', onComplete: () => burst.destroy() });
          break;
        }
        case 'boreal-collapse': {
          const atPx = project(enc.room.projection, e.at);
          const rx = enc.room.projection.halfW * 2.6;
          const ry = enc.room.projection.halfH * 2.6;
          const wave = this.scene.add.ellipse(atPx.x, atPx.y, rx * 2, ry * 2, 0x5cc4ff, 0.25);
          wave.setStrokeStyle(3, 0xe8fbff, 0.95).setDepth(3);
          this.scene.tweens.add({ targets: wave, alpha: 0, scaleX: 1.15, scaleY: 1.15, duration: 550, ease: 'Quad.easeOut', onComplete: () => wave.destroy() });
          break;
        }
        case 'dragons-piercing-fang': {
          const atPx = project(enc.room.projection, e.at);
          const burst = this.scene.add.ellipse(atPx.x, atPx.y - 10, 56, 20, 0x7fd8ff, 0.45);
          burst.setStrokeStyle(2, 0xe8fbff, 0.95).setDepth(4);
          this.scene.tweens.add({ targets: burst, alpha: 0, scaleX: 1.35, scaleY: 1.2, duration: 300, ease: 'Quad.easeOut', onComplete: () => burst.destroy() });
          break;
        }
        case 'sovereign-dragonfall': {
          const atPx = project(enc.room.projection, e.at);
          const rx = e.radius * enc.room.projection.halfW;
          const ry = e.radius * enc.room.projection.halfH;
          const ring = this.scene.add.ellipse(atPx.x, atPx.y, rx * 2, ry * 2, 0x3b82f6, 0.22);
          ring.setStrokeStyle(3, 0xf6cf62, 0.95).setDepth(3);
          this.scene.tweens.add({ targets: ring, alpha: 0, scaleX: 1.18, scaleY: 1.18, duration: 520, ease: 'Quad.easeOut', onComplete: () => ring.destroy() });
          break;
        }
        case 'primordial-forest': {
          const atPx = project(enc.room.projection, e.at);
          const rx = e.radius * enc.room.projection.halfW;
          const ry = e.radius * enc.room.projection.halfH;
          const grove = this.scene.add.ellipse(atPx.x, atPx.y, rx * 2, ry * 2, 0x2e8b57, 0.22);
          grove.setStrokeStyle(2, 0x7ef29d, 0.9).setDepth(2);
          this.scene.tweens.add({ targets: grove, alpha: 0, duration: e.durationMs, ease: 'Quad.easeIn', onComplete: () => grove.destroy() });
          break;
        }
        case 'glacial-riposte': {
          const atPx = project(enc.room.projection, e.at);
          const burst = this.scene.add.ellipse(atPx.x, atPx.y - 12, 46, 18, 0x7fd8ff, 0.55);
          burst.setStrokeStyle(2, 0xe8fbff, 0.95).setDepth(4);
          this.scene.tweens.add({ targets: burst, alpha: 0, scaleX: 1.35, scaleY: 1.2, duration: 280, ease: 'Quad.easeOut', onComplete: () => burst.destroy() });
          break;
        }
        case 'thousandfold-execution': {
          const atPx = project(enc.room.projection, e.at);
          const flash = this.scene.add.ellipse(atPx.x, atPx.y - 14, 38, 22, 0xfff3c4, 0.6);
          flash.setStrokeStyle(2, 0xf6cf62, 0.95).setDepth(4);
          this.scene.tweens.add({ targets: flash, alpha: 0, scaleX: 1.4, scaleY: 1.35, duration: 240, ease: 'Quad.easeOut', onComplete: () => flash.destroy() });
          break;
        }
        case 'overclocked-barrage': {
          const fromPx = project(enc.room.projection, e.from);
          const toPx = project(enc.room.projection, e.to);
          const flash = this.scene.add.circle(fromPx.x, fromPx.y - 18, 9, 0xffe49e, 0.9).setDepth(5);
          this.scene.tweens.add({ targets: flash, alpha: 0, scale: 1.6, duration: 140, ease: 'Quad.easeOut', onComplete: () => flash.destroy() });
          const tracer = this.scene.add.line(0, 0, fromPx.x, fromPx.y - 18, toPx.x, toPx.y - 14, 0xffd27a, 0.95).setLineWidth(2).setDepth(5);
          this.scene.tweens.add({ targets: tracer, alpha: 0, duration: 120, onComplete: () => tracer.destroy() });
          const shell = this.scene.add.ellipse(toPx.x, toPx.y - 12, 18, 12, 0xffb347, 0.65).setDepth(4);
          this.scene.tweens.add({ targets: shell, alpha: 0, scale: 1.5, duration: 180, ease: 'Quad.easeOut', onComplete: () => shell.destroy() });
          break;
        }
        case 'sovereign-artillery': {
          const atPx = project(enc.room.projection, e.at);
          const rx = e.radius * 46;
          const scorch = this.scene.add.ellipse(atPx.x, atPx.y, rx * 1.9, rx * 0.95, 0x2b1d14, 0.45).setDepth(2);
          this.scene.tweens.add({ targets: scorch, alpha: 0, duration: 900, onComplete: () => scorch.destroy() });
          const blast = this.scene.add.ellipse(atPx.x, atPx.y - 8, rx * 1.8, rx * 1.1, 0xff8c3b, 0.6);
          blast.setStrokeStyle(3, 0xffe49e, 0.95).setDepth(5);
          this.scene.tweens.add({ targets: blast, alpha: 0, scaleX: 1.35, scaleY: 1.3, duration: 340, ease: 'Quad.easeOut', onComplete: () => blast.destroy() });
          const smoke = this.scene.add.circle(atPx.x, atPx.y - 16, rx * 0.55, 0x5c534c, 0.5).setDepth(4);
          this.scene.tweens.add({ targets: smoke, alpha: 0, y: atPx.y - 44, scale: 1.45, duration: 520, ease: 'Quad.easeOut', onComplete: () => smoke.destroy() });
          break;
        }
        case 'golden-crushing-blow': {
          const atPx = project(enc.room.projection, e.at);
          const rx = e.radius * 44;
          const wave = this.scene.add.ellipse(atPx.x, atPx.y, rx * 2, rx, 0xf6cf62, 0.45);
          wave.setStrokeStyle(3, 0xfff3c4, 0.95).setDepth(4);
          this.scene.tweens.add({ targets: wave, alpha: 0, scaleX: 1.35, scaleY: 1.3, duration: 340, ease: 'Quad.easeOut', onComplete: () => wave.destroy() });
          for (let i = 0; i < 6; i++) {
            const ang = (i / 6) * Math.PI * 2;
            const coin = this.scene.add.circle(atPx.x, atPx.y - 12, 4, 0xffd700, 0.95).setDepth(5);
            this.scene.tweens.add({ targets: coin, x: atPx.x + Math.cos(ang) * 32, y: atPx.y + Math.sin(ang) * 18 - 10, alpha: 0, duration: 360, ease: 'Quad.easeOut', onComplete: () => coin.destroy() });
          }
          break;
        }
        case 'bullion-cataclysm': {
          const atPx = project(enc.room.projection, e.at);
          const rx = e.radius * 46;
          const ring = this.scene.add.ellipse(atPx.x, atPx.y, rx * 2, rx, 0xe8b923, 0.5);
          ring.setStrokeStyle(4, 0xfff6cf, 0.95).setDepth(4);
          this.scene.tweens.add({ targets: ring, alpha: 0, scaleX: 1.4, scaleY: 1.35, duration: 520, ease: 'Quad.easeOut', onComplete: () => ring.destroy() });
          for (let i = 0; i < 10; i++) {
            const dx = (i - 4.5) * 16;
            const coin = this.scene.add.circle(atPx.x + dx, atPx.y - 68, 4, 0xffd700, 0.95).setDepth(5);
            this.scene.tweens.add({ targets: coin, y: atPx.y + 6, alpha: 0, duration: 480, delay: i * 25, ease: 'Quad.easeIn', onComplete: () => coin.destroy() });
          }
          break;
        }
        case 'contagion-of-the-fallen': {
          const fromPx = project(enc.room.projection, e.from);
          const toPx = project(enc.room.projection, e.to);
          const tendril = this.scene.add.line(0, 0, fromPx.x, fromPx.y - 16, toPx.x, toPx.y - 16, 0x7b2cbf, 0.9).setLineWidth(2.5).setDepth(5);
          this.scene.tweens.add({ targets: tendril, alpha: 0, duration: 360, onComplete: () => tendril.destroy() });
          break;
        }
        case 'covenant-of-the-abyss': {
          const atPx = project(enc.room.projection, e.at);
          const rx = e.radius * 44;
          const zone = this.scene.add.ellipse(atPx.x, atPx.y, rx * 2, rx, 0x3b0f5c, 0.28);
          zone.setStrokeStyle(2.5, 0x9d4edd, 0.85).setDepth(2);
          this.scene.tweens.add({ targets: zone, alpha: 0.08, duration: 500, yoyo: true, repeat: Math.max(1, Math.floor(e.durationMs / 1000)), onComplete: () => zone.destroy() });
          break;
        }
        case 'eclipse-shuriken-storm': {
          const atPx = project(enc.room.projection, e.at);
          const eclipse = this.scene.add.ellipse(atPx.x, atPx.y - 14, 52, 28, 0x1a0b2e, 0.7);
          eclipse.setStrokeStyle(3, 0xff2a55, 0.95).setDepth(5);
          this.scene.tweens.add({ targets: eclipse, alpha: 0, scaleX: 1.45, scaleY: 1.35, duration: 320, ease: 'Quad.easeOut', onComplete: () => eclipse.destroy() });
          break;
        }
        case 'sunpetal-grace': {
          const fromPx = project(enc.room.projection, e.from);
          const toPx = project(enc.room.projection, e.to);
          const beam = this.scene.add.line(0, 0, fromPx.x, fromPx.y - 16, toPx.x, toPx.y - 16, 0xffe484, 0.85).setLineWidth(2).setDepth(5);
          this.scene.tweens.add({ targets: beam, alpha: 0, duration: 320, onComplete: () => beam.destroy() });
          break;
        }
        case 'seraphic-sanctuary': {
          const atPx = project(enc.room.projection, e.at);
          const rx = e.radius * 44;
          const halo = this.scene.add.ellipse(atPx.x, atPx.y, rx * 2, rx, 0xfff3c4, 0.24);
          halo.setStrokeStyle(2.5, 0xf6cf62, 0.9).setDepth(2);
          this.scene.tweens.add({ targets: halo, alpha: 0.08, duration: 500, yoyo: true, repeat: Math.max(1, Math.floor(e.durationMs / 1000)), onComplete: () => halo.destroy() });
          break;
        }
        case 'venomfang-rupture': {
          const atPx = project(enc.room.projection, e.at);
          const slash = this.scene.add.ellipse(atPx.x, atPx.y - 14, 44, 16, 0x2f9e44, 0.65);
          slash.setStrokeStyle(2, 0x8ce99a, 0.95).setDepth(5);
          this.scene.tweens.add({ targets: slash, alpha: 0, scaleX: 1.4, scaleY: 1.25, duration: 260, ease: 'Quad.easeOut', onComplete: () => slash.destroy() });
          break;
        }
        case 'nightshade-massacre': {
          const atPx = project(enc.room.projection, e.at);
          const flash = this.scene.add.ellipse(atPx.x, atPx.y - 14, 48, 22, 0x8a1c3a, 0.65);
          flash.setStrokeStyle(2, 0x5c1a7a, 0.95).setDepth(5);
          this.scene.tweens.add({ targets: flash, alpha: 0, scaleX: 1.45, scaleY: 1.35, duration: 220, ease: 'Quad.easeOut', onComplete: () => flash.destroy() });
          break;
        }
        case 'emberglass-retaliation': {
          const atPx = project(enc.room.projection, e.at);
          const flame = this.scene.add.ellipse(atPx.x, atPx.y - 14, 48, 20, 0xff6b2b, 0.65);
          flame.setStrokeStyle(2, 0xffd27a, 0.95).setDepth(5);
          this.scene.tweens.add({ targets: flame, alpha: 0, scaleX: 1.4, scaleY: 1.3, duration: 280, ease: 'Quad.easeOut', onComplete: () => flame.destroy() });
          break;
        }
        case 'sovereigns-judgment': {
          const atPx = project(enc.room.projection, e.at);
          const rx = e.radius * 46;
          const ring = this.scene.add.ellipse(atPx.x, atPx.y, rx * 2, rx, 0xfff3c4, 0.45);
          ring.setStrokeStyle(3.5, 0xf6cf62, 0.95).setDepth(4);
          this.scene.tweens.add({ targets: ring, alpha: 0, scaleX: 1.4, scaleY: 1.35, duration: 420, ease: 'Quad.easeOut', onComplete: () => ring.destroy() });
          break;
        }
        case 'cinderheart-cataclysm': {
          const atPx = project(enc.room.projection, e.at);
          const rx = e.radius * 44;
          const burst = this.scene.add.ellipse(atPx.x, atPx.y - 8, rx * 1.9, rx * 1.1, 0xff4d1a, 0.65);
          burst.setStrokeStyle(3, 0xffc078, 0.95).setDepth(5);
          this.scene.tweens.add({ targets: burst, alpha: 0, scaleX: 1.4, scaleY: 1.35, duration: 340, ease: 'Quad.easeOut', onComplete: () => burst.destroy() });
          break;
        }
        case 'astral-convergence': {
          const atPx = project(enc.room.projection, e.at);
          const color = e.element === 'fire' ? 0xff6b2b : e.element === 'water' ? 0x5cc8ff : 0xffe066;
          const rx = e.radius * 44;
          const ring = this.scene.add.ellipse(atPx.x, atPx.y, rx * 2, rx, color, 0.35);
          ring.setStrokeStyle(3, 0xffffff, 0.9).setDepth(4);
          this.scene.tweens.add({ targets: ring, alpha: 0, scaleX: 1.35, scaleY: 1.3, duration: 400, ease: 'Quad.easeOut', onComplete: () => ring.destroy() });
          break;
        }
        case 'skyward-takeoff': {
          const src = enc.actors.find((a) => a.id === e.source);
          const fromPx = project(enc.room.projection, e.from);
          const custom = this.equippedEffect(src, e.type);
          const frameOffset = custom ? 0 : directionalOffset(DRAGOON_FX.effects[e.type], e.facing);
          this.play(custom ?? FX.dragoonSkywardTakeoff, fromPx.x, fromPx.y, e.t, { frameOffset });
          break;
        }
        case 'skyward-descent': {
          const src = enc.actors.find((a) => a.id === e.source);
          const fromPx = project(enc.room.projection, e.from);
          const custom = this.equippedEffect(src, e.type);
          const frameOffset = custom ? 0 : directionalOffset(DRAGOON_FX.effects[e.type], e.facing);
          const effect = this.play(custom ?? FX.dragoonSkywardDescent, fromPx.x, fromPx.y, e.t, {
            frameOffset,
            track: (encounter, sprite) => {
              const actor = encounter.actors.find((candidate) => candidate.id === e.source);
              const attack = actor?.attack;
              if (actor?.state !== 'attack' || !attack || attack.id !== e.attackId || attack.hitApplied) return false;
              const target = encounter.actors.find((candidate) => candidate.id === attack.targetId && candidate.hp > 0);
              if (!target) return false;
              const to = skywardLandingPoint(encounter.room, e.from, target.pos);
              const toPx = project(encounter.room.projection, to);
              const progress = Phaser.Math.Clamp((attackClipTime(attack) - SKYWARD_LEAP_CUES.descent)
                / (SKYWARD_LEAP_CUES.landing - SKYWARD_LEAP_CUES.descent), 0, 1);
              sprite.setPosition(
                Math.round(Phaser.Math.Linear(fromPx.x, toPx.x, progress)),
                Math.round(Phaser.Math.Linear(fromPx.y, toPx.y, progress) - 54 * this.fxScale * (1 - progress)),
              );
              return true;
            },
          });
          if (custom && (e.facing === 'sw' || e.facing === 'nw')) effect.sprite.setFlipX(true);
          break;
        }
        case 'skyward-leap': {
          const src = enc.actors.find((a) => a.id === e.source);
          const toPx = project(enc.room.projection, e.to);
          const scale = 2 / 1.6;
          this.play(this.equippedEffect(src, 'skyward-landing-ring') ?? FX.dragoonSkywardRing, toPx.x, toPx.y, e.t, {}, scale);
          this.play(this.equippedEffect(src, 'skyward-landing-dust') ?? FX.dragoonSkywardDust, toPx.x, toPx.y, e.t, {}, scale);
          break;
        }
        case 'piercing-skewer': {
          const src = enc.actors.find((a) => a.id === e.source);
          const g = this.ground(enc, e.source);
          if (g && src) {
            const cone = this.equippedEffect(src, 'piercing-skewer');
            if (cone) {
              const dx = e.facing === 'se' || e.facing === 'ne' ? 1 : -1;
              const dy = e.facing === 'se' || e.facing === 'sw' ? 1 : -1;
              const { halfW, halfH } = enc.room.projection;
              const angle = Math.atan2(dy * halfH, dx * halfW);
              this.play(cone, g.x, g.y - CHEST * this.fxScale, e.t).sprite.setRotation(angle);
            } else {
              const off = directionalOffset(DRAGOON_FX.effects['piercing-skewer'], e.facing);
              this.play(FX.dragoonPiercingSkewer, g.x, g.y - CHEST * this.fxScale, e.t, { frameOffset: off });
            }
          }
          const spark = this.equippedEffect(src, 'piercing-hit-spark');
          const sparkOff = spark ? 0 : directionalOffset(DRAGOON_FX.effects['piercing-hit-spark'], e.facing);
          for (const pt of e.hitTargets) {
            const p = project(enc.room.projection, pt);
            this.play(spark ?? FX.dragoonPiercingSpark, p.x, p.y - CHEST * this.fxScale, e.t, { frameOffset: sparkOff });
          }
          break;
        }
        case 'dragonrend-sweep': {
          const g = this.ground(enc, e.source);
          if (g) {
            const backOff = directionalOffset(DRAGOON_FX.effects['dragonrend-sweep-back'], e.facing);
            const frontOff = directionalOffset(DRAGOON_FX.effects['dragonrend-sweep-front'], e.facing);
            this.play(FX.dragoonSweepBack, g.x, g.y, e.t, { frameOffset: backOff }, 2.5);
            this.play(FX.dragoonSweepFront, g.x, g.y, e.t, { frameOffset: frontOff }, 2.5);
          }
          break;
        }
        case 'dragon-fang-charge': {
          const origin = this.origin(e.actor) ?? this.ground(enc, e.actor);
          if (!origin) break;
          const charge = dragoonActiveSheets['fang-charge'];
          this.play(charge, origin.x, origin.y, e.t, {
            loop: true,
            playbackRate: charge.frameMs * charge.frameCount / Math.max(1, e.windupMs),
            track: (battle, sprite) => {
              const a = battle.actors.find((actor) => actor.id === e.actor);
              if (!a || a.hp <= 0 || a.attack?.id !== e.attackId || a.attack.hitApplied) return false;
              const socket = this.origin(e.actor);
              if (socket) sprite.setPosition(Math.round(socket.x), Math.round(socket.y));
              return true;
            },
          });
          break;
        }
        case 'dragon-fang-thrust': {
          const g = this.ground(enc, e.actor);
          if (!g) break;
          const from = this.origin(e.actor) ?? { x: g.x, y: g.y - CHEST * this.fxScale };
          const to = project(enc.room.projection, e.at);
          to.y -= CHEST * this.fxScale;
          const row = dragoonActiveRows.indexOf(e.facing);
          const head = dragoonActiveSheets['fang-thrust'];
          this.play(head, from.x, from.y, e.t, {
            frameOffset: row * head.frameCount,
            track: (battle, sprite) => {
              const progress = Math.min(1, Math.max(0, (battle.timeMs - e.t) / 130));
              sprite.setPosition(Math.round(from.x + (to.x - from.x) * progress),
                Math.round(from.y + (to.y - from.y) * progress));
              return true;
            },
          });
          if (e.landed) this.play(dragoonActiveSheets['fang-impact'], to.x, to.y, e.t + 75);
          break;
        }
        case 'dragons-spirit': {
          const active = (a: Combatant | undefined, battle: Encounter) =>
            !!a && a.hp > 0 && a.state !== 'leaving' && !battle.winner && (a.dragonsSpiritUntilMs ?? 0) > battle.timeMs;
          const g = this.origin(e.actor) ?? this.ground(enc, e.actor);
          if (g) this.play(dragoonActiveSheets['spirit-ribbons'], g.x, g.y, e.t, {
            loop: true, untilMs: e.untilMs,
            track: (battle, sprite) => {
              if (!active(battle.actors.find((a) => a.id === e.actor), battle)) return false;
              const socket = this.origin(e.actor);
              if (socket) sprite.setPosition(Math.round(socket.x), Math.round(socket.y));
              return true;
            },
          });
          break;
        }
        case 'tailwind-stride': {
          const src = enc.actors.find((a) => a.id === e.actor);
          const off = directionalOffset(DRAGOON_FX.effects['tailwind-stride'], src?.facing ?? 'se');
          const anim = this.playFollowing(FX.dragoonTailwindStride, enc, e.actor, e.t, 0, {
            loop: true, untilMs: e.untilMs, frameOffset: off,
            track: (battle) => {
              const song = battle.actors.find((a) => a.id === e.actor && a.hp > 0)?.songBuff;
              if (song?.tailwind?.startedAt === e.t && anim) anim.untilMs = song.untilMs;
              return !!song;
            },
          });
          break;
        }
        case 'miasma-pool': {
          const c = project(enc.room.projection, e.center);
          const tile = this.tileScale(enc);
          const caster = enc.actors.find((actor) => actor.id === e.source);
          const shatter = this.equippedEffect(caster, 'miasma-shatter') ?? ALCHEMIST_FX_SHEETS['miasma-shatter'];
          const ground = this.equippedEffect(caster, 'miasma-pool') ?? ALCHEMIST_FX_SHEETS['miasma-pool'];
          this.play(shatter, c.x, c.y, e.t, {}, tile);
          const pool = this.play(ground, c.x, c.y, e.t, { loop: true, untilMs: e.untilMs, keepScale: true }, tile);
          pool.sprite.setAlpha(0.9).setDepth(this.options.stormCircleDepth ?? c.y - 300);
          break;
        }
        case 'emergency-retreat-fx': {
          const art = retreatSheets[e.skillId];
          const profile = RETREAT_BY_ID[e.skillId];
          const sheet = art?.[e.phase];
          if (!sheet || !profile) break;
          const at = project(enc.room.projection, e.at);
          const row = DIRECTIONS.indexOf(e.facing);
          this.play(sheet, at.x, at.y, e.t, { frameOffset: row * sheet.frameCount });
          if (e.phase === 'prepare' && art.accent) {
            const fx = art.accent;
            const flying = profile.mode === 'vault';
            const bird = profile.theme === 'wyvern';
            this.play(fx, at.x, at.y, e.t, { frameOffset: row * fx.frameCount, loop: true,
              track: (battle, sprite) => {
                const actor = battle.actors.find((a) => a.id === e.actor);
                if (!actor?.emergencyRetreat || actor.hp <= 0) return false;
                const place = project(battle.room.projection, actor.pos);
                const lift = flying ? Math.sin(retreatProgress(actor.emergencyRetreat) * Math.PI) * 24 : 0;
                const forward = e.facing === 'ne' || e.facing === 'se' ? 1 : -1;
                sprite.setPosition(place.x + (bird ? 0 : forward * 13 * this.fxScale),
                  place.y - (bird ? 33 : 26) * this.fxScale - lift);
                if (bird) sprite.setDepth(place.y - 0.5);
                return true;
              },
            });
          }
          if (e.to && art.link) {
            const dest = project(enc.room.projection, e.to);
            const dx = dest.x - at.x, dy = dest.y - at.y;
            const beam = this.play(art.link, (at.x + dest.x) / 2, (at.y + dest.y) / 2 - 12 * this.fxScale, e.t);
            beam.sprite.setRotation(Math.atan2(dy, dx))
              .setScale(Math.hypot(dx, dy) / 102, this.fxScale);
          }
          break;
        }
        case 'guardian-angel': {
          const feathers = this.playFollowing(supportSheets['guardian-feathers'], enc, e.target, e.t, 0, {
            loop: true, untilMs: e.untilMs,
            track: (battle, sprite) => {
              const target = battle.actors.find((a) => a.id === e.target);
              if (!target || target.hp <= 0 || target.state === 'leaving' || battle.winner) return false;
              sprite.setAlpha(Math.min(1, (e.untilMs - battle.timeMs) / 800));
              return battle.timeMs < e.untilMs;
            },
          });
          if (feathers) feathers.sprite.setScale(1.6 * this.fxScale);
          break;
        }
        case 'killing-intent': {
          this.playFollowing(supportSheets['intent-smoke'], enc, e.actor, e.t);
          break;
        }
        case 'killing-intent-hit': {
          const at = project(enc.room.projection, e.at);
          const y = at.y - CHEST * this.fxScale;
          const slash = supportSheets['intent-hit-slash'];
          this.play(slash, at.x, y, e.t, { frameOffset: DIRECTIONS.indexOf(e.facing) * slash.frameCount });
          if (e.critical) this.play(supportSheets['intent-critical'], at.x, y, e.t);
          break;
        }
        case 'catalytic-impact': {
          const g = project(enc.room.projection, e.at);
          this.play(alchemistActiveSheets['catalytic-shatter'], g.x, g.y - CHEST * this.fxScale, e.t);
          for (const pos of e.poisoned) {
            const cloud = project(enc.room.projection, pos);
            this.play(alchemistActiveSheets['poison-catalysis'], cloud.x, cloud.y, e.t);
          }
          this.play(alchemistActiveSheets['catalytic-explosion'], g.x, g.y, e.t + 95, {}, this.tileScale(enc));
          break;
        }
        case 'experimental-elixir': {
          this.playFollowing(alchemistActiveSheets['elixir-bubbles'], enc, e.actor, e.t, 0, {
            untilMs: e.untilMs, loop: true,
            track: (battle) => !battle.winner && !!battle.actors.find((a) =>
              a.id === e.actor && a.hp > 0 && a.state !== 'leaving' && (a.experimentalElixirUntilMs ?? 0) > battle.timeMs),
          });
          break;
        }
        case 'tonic-burst':
          this.playFollowing(ALCHEMIST_FX_SHEETS['tonic-burst'], enc, e.target, e.t);
          break;
        case 'volatile-impact':
          this.playFollowing(ALCHEMIST_FX_SHEETS['volatile-impact'], enc, e.target, e.t, -CHEST * this.fxScale);
          break;
        case 'volatile-brew': {
          const c = project(enc.room.projection, e.center);
          this.play(ALCHEMIST_FX_SHEETS['volatile-brew'], c.x, c.y, e.t);
          break;
        }
        case 'alchemical-haste':
          this.playFollowing(ALCHEMIST_FX_SHEETS['alchemical-haste'], enc, e.actor, e.t);
          break;
        case 'death-arrival-start': {
          const g = project(enc.room.projection, e.from);
          this.play(reaperActiveSheets['mist-dissolve'], g.x, g.y, e.t);
          // The Death Wish wake follows resolved dash movement cues.
          break;
        }
        case 'blood-pact': {
          const alive = (battle: Encounter) => !battle.winner && !!battle.actors.find((a) =>
            a.id === e.source && a.hp > 0 && a.state !== 'leaving' && a.state !== 'gone');
          this.playFollowing(reaperActiveSheets['blood-pact-rise'], enc, e.source, e.t, 0, { track: alive });
          this.playFollowing(reaperActiveSheets['blood-pact'], enc, e.source, e.t + 250, 0,
            { loop: true, untilMs: e.untilMs, track: alive });
          break;
        }
        case 'feint-afterimage': {
          const at = project(enc.room.projection, e.at);
          const fx = feintSheets.afterimage;
          const row = feintRows.indexOf(e.facing);
          this.play(fx, at.x, at.y, e.t, { frameOffset: row * fx.frameCount }, FENCER_FX_SCALE)
            .sprite.setAlpha(0.66).setDepth(at.y - 0.5);
          break;
        }
        case 'feint-thrust': {
          const at = project(enc.room.projection, e.at);
          const fx = feintSheets.thrust;
          const row = feintRows.indexOf(e.facing);
          this.play(fx, at.x, at.y - 26 * this.fxScale, e.t,
            { frameOffset: row * fx.frameCount }, e.exposed ? 1.18 : 1);
          break;
        }
        case 'fencer-lunge': {
          const g = project(enc.room.projection, e.from);
          this.play(FENCER_FX_SHEETS['lunge-trail'], g.x, g.y, e.t, { frameOffset: fencerRow('lunge-trail', e.facing) }, FENCER_FX_SCALE);
          const weapon = enc.actors.find((actor) => actor.id === e.source)?.equippedWeaponId;
          const snow = getWeaponEffect(weapon, 'lunge-snowflakes');
          if (snow?.directional && this.scene.textures.exists(snow.key)) {
            const end = project(enc.room.projection, e.to);
            this.playDirectional(snow, snow.directional, e.facing,
              (g.x + end.x) / 2, (g.y + end.y) / 2 - 18 * this.fxScale, e.t);
          }
          break;
        }
        case 'fencer-exposed': {
          // One mark per target, held on its last frame over the head until the window closes.
          this.fencerMarks.get(e.target)?.sprite.destroy();
          const head = -(CHEST + 22) * this.fxScale;
          const mark = this.playFollowing(FENCER_FX_SHEETS.exposed, enc, e.target, e.t, head,
            { loop: true, range: [6, 6], untilMs: e.untilMs });
          mark?.sprite.setScale(FENCER_FX_SCALE * this.fxScale);
          if (mark) this.fencerMarks.set(e.target, mark);
          break;
        }
        case 'fencer-precision': {
          const g = this.ground(enc, e.target);
          if (g) this.play(FENCER_FX_SHEETS.precision, g.x, g.y - CHEST * this.fxScale, e.t, {}, FENCER_FX_SCALE);
          break;
        }
        case 'fencer-parry': {
          const g = this.ground(enc, e.actor);
          if (g) this.play(FENCER_FX_SHEETS.parry, g.x, g.y - CHEST * this.fxScale, e.t, {}, FENCER_FX_SCALE);
          break;
        }
        case 'blade-reversal-block': {
          this.playFollowing(samuraiActiveSheets['reversal-sparks'], enc, e.actor, e.t, -30 * this.fxScale);
          break;
        }
        case 'blade-reversal-slashes': {
          const at = project(enc.room.projection, e.at);
          const off = ['se', 'sw', 'nw', 'ne'].indexOf(e.facing) * samuraiActiveSheets['reversal-slash'].frameCount;
          this.play(samuraiActiveSheets['reversal-slash'], at.x, at.y - CHEST * this.fxScale, e.t, { frameOffset: off });
          break;
        }
        case 'fencer-riposte-guard': {
          // One sheet spans guard, block flash and counter, struck from the rapier.
          const at = this.origin(e.actor) ?? this.ground(enc, e.actor);
          if (at) this.play(FENCER_FX_SHEETS.riposte, at.x, at.y - (this.origin(e.actor) ? 0 : CHEST * this.fxScale), e.t, {}, FENCER_FX_SCALE);
          break;
        }
        case 'fencer-en-garde': {
          const aura = this.playFollowing(FENCER_FX_SHEETS['en-garde-aura'], enc, e.actor, e.t, 0,
            { loop: true, range: [4, 7], untilMs: e.untilMs });
          aura?.sprite.setScale(FENCER_FX_SCALE * this.fxScale).setDepth(FX_DEPTH - 1);
          const tip = this.origin(e.actor);
          if (tip) this.play(FENCER_FX_SHEETS['en-garde-blade'], tip.x, tip.y, e.t, {}, FENCER_FX_SCALE);
          break;
        }
        case 'impale-glint': {
          const g = this.ground(enc, e.target);
          if (g) this.play(FX.dragoonImpaleGlint, g.x, g.y - CHEST * this.fxScale, e.t);
          break;
        }
        case 'triple-slash': {
          const g = this.ground(enc, e.source);
          if (g) {
            const source = enc.actors.find((actor) => actor.id === e.source);
            const slash = this.equippedEffect(source, 'triple-slash');
            const scale = 2 * enc.room.projection.halfW / (SAMURAI_FX.tileSize.width * this.fxScale);
            const timing = { playbackRate: e.timeScale };
            if (slash) {
              this.play(slash, g.x, g.y, e.t, timing, scale).sprite.setFlipX(e.facing === 'sw' || e.facing === 'nw');
            } else {
              this.playSamurai('triple-slash-rings', g.x, g.y, e.t, e.facing, timing, scale);
            }
          }
          break;
        }
        case 'death-mark': {
          for (const [name, offset] of [['death-mark-seal', 0], ['death-mark-skull', CHEST]] as const) {
            this.playSamurai(name, 0, 0, e.t, 'all', {
              loop: true,
              track: (encounter, sprite) => {
                const target = encounter.actors.find((a) => a.id === e.target && a.hp > 0 && a.state !== 'gone');
                if (!target || target.deathMark?.untilMs !== e.untilMs || encounter.timeMs >= e.untilMs) return false;
                const g = project(encounter.room.projection, target.pos);
                sprite.setPosition(g.x, g.y - offset * this.fxScale);
                return true;
              },
            });
          }
          break;
        }
        case 'iaido-charge': {
          const active = (encounter: Encounter) => encounter.actors.find((a) => a.id === e.source
            && a.attack?.id === e.attackId && a.attack.elapsedMs < e.chargeMs);
          const aim = project(enc.room.projection, e.aim);
          this.playSamurai('iaido-charge-vortex', 0, 0, e.t, 'all', {
            loop: true, track: (encounter, sprite) => {
              const source = active(encounter);
              if (!source) return false;
              const g = project(encounter.room.projection, source.pos);
              sprite.setPosition(g.x, g.y);
              return true;
            }
          });
          this.playSamurai('iaido-blade-glint', 0, 0, e.t, 'all', {
            loop: true, track: (encounter, sprite) =>
              !!active(encounter) && this.trackSamuraiSocket(encounter, sprite, e.source, 'main', true)
          });
          this.playSamurai('iaido-target-line', 0, 0, e.t, 'all', {
            loop: true, keepScale: true, track: (encounter, sprite) => {
              const source = active(encounter);
              if (!source) return false;
              const g = project(encounter.room.projection, source.pos);
              const dx = aim.x - g.x;
              const dy = aim.y - g.y;
              sprite.setPosition(g.x + dx / 2, g.y + dy / 2).setRotation(Math.atan2(dy, dx))
                .setScale(Math.hypot(dx, dy) / samuraiFx['iaido-target-line'].frameSize.width, this.fxScale);
              return true;
            }
          });
          break;
        }
        case 'iaido-dash': {
          for (const at of SAMURAI_FX.effects['iaido-afterimage'].positions) {
            if (e.from.gx === e.to.gx && e.from.gy === e.to.gy) break;
            const g = project(enc.room.projection, {
              gx: e.from.gx + (e.to.gx - e.from.gx) * at, gy: e.from.gy + (e.to.gy - e.from.gy) * at,
            });
            this.playSamurai('iaido-afterimage', g.x, g.y, e.t, e.facing);
          }
          break;
        }
        case 'iaido-slashes': {
          const g = project(enc.room.projection, e.target);
          const y = g.y - CHEST * this.fxScale;
          const source = enc.actors.find((actor) => actor.id === e.source);
          const slash = this.equippedEffect(source, 'crimson-iaido');
          if (e.stillwater) {
            const enhanced = this.play(FX.stillwaterIaidoSlash, g.x, y, e.t, { playbackRate: e.timeScale });
            enhanced.sprite.setFlipX(e.facing === 'sw' || e.facing === 'nw');
          } else if (slash) {
            const effect = this.play(slash, g.x, y, e.t, { playbackRate: e.timeScale });
            effect.sprite.setFlipX(e.facing === 'sw' || e.facing === 'nw');
          } else {
            this.playSamurai('iaido-z-slashes', g.x, y, e.t, e.facing, { playbackRate: e.timeScale });
          }
          break;
        }
        case 'crimson-iaido': {
          for (const target of e.hitTargets) {
            const g = project(enc.room.projection, target);
            this.playSamurai('iaido-ground-flash', g.x, g.y, e.finisherMs);
            this.playSamurai('iaido-kanji', g.x, g.y - 54 * this.fxScale, e.finisherMs);
          }
          break;
        }
        case 'blade-rhythm': {
          for (const hand of ['main', 'off'] as const) {
            this.playSamurai('rhythm-wrist-ribbons', 0, 0, e.t, 'all', {
              loop: true, track: (encounter, sprite) =>
                encounter.timeMs < e.untilMs
                && encounter.actors.some((a) => a.id === e.actor && a.bladeRhythm?.untilMs === e.untilMs)
                && this.trackSamuraiSocket(encounter, sprite, e.actor, hand)
            });
          }
          break;
        }
        case 'heartseeker-cut': {
          const g = this.ground(enc, e.target);
          if (g) this.playSamurai('heartseeker-cut', g.x, g.y - CHEST * this.fxScale, e.t);
          break;
        }
        case 'youmuu-wake': {
          const projection = enc.room.projection;
          const from = project(projection, e.from);
          const to = project(projection, e.to);
          const [dx, dy] = youmuuArt.directions[e.facing];
          const rotation = Math.atan2(to.y - from.y, to.x - from.x) - Math.atan2(dy, dx);
          this.play(FX.youmuuWake, from.x, from.y, e.t, {
            frameOffset: youmuuWakeArt.rows.indexOf(e.facing) * FX.youmuuWake.frameCount,
            track: (battle, sprite) => {
              const actor = battle.actors.find((entry) => entry.id === e.source);
              if (!actor || actor.hp <= 0 || actor.attack?.id !== e.attackId || actor.attack.youmuu?.landing) return false;
              const point = project(battle.room.projection, actor.pos);
              const travelled = Math.hypot(point.x - from.x, point.y - from.y);
              // The authored wake extends at most 54 px behind its pivot.
              sprite.setPosition(Math.round(point.x), Math.round(point.y))
                .setScale(Math.min(1, travelled / 54)).setRotation(rotation).setDepth(point.y - 1);
              return true;
            },
          }, 1 / this.fxScale);
          break;
        }
        case 'youmuu-spin': {
          const point = project(enc.room.projection, e.at);
          this.play(FX.youmuuSpin, point.x, point.y, e.t, {
            playbackRate: 0,
            track: (battle) => battle.actors.some((actor) => actor.id === e.source && actor.hp > 0
              && actor.attack?.id === e.attackId && !actor.attack.hitApplied),
          }, 1 / this.fxScale).sprite.setScale(
            enc.room.projection.halfW / (youmuuArt.tileSize.width / 2),
            enc.room.projection.halfH / (youmuuArt.tileSize.height / 2),
          );
          break;
        }
        case 'youmuu-impact': {
          const point = project(enc.room.projection, e.at);
          const hitIndex = youmuuSpinArt.cueFrames.landingHit;
          const lead = youmuuSpinArt.durationMs.slice(0, hitIndex).reduce((sum, ms) => sum + ms, 0);
          this.play(FX.youmuuSpin, point.x, point.y, e.t - lead, {
            track: e.confirmed ? undefined : (battle, sprite) => {
              if (battle.timeMs < e.t + youmuuSpinArt.durationMs[hitIndex]) sprite.setTint(0xff8da9);
              else sprite.clearTint();
              return true;
            },
          }, 1 / this.fxScale).sprite.setScale(
            enc.room.projection.halfW / (youmuuArt.tileSize.width / 2),
            enc.room.projection.halfH / (youmuuArt.tileSize.height / 2),
          );
          break;
        }
        case 'youmuu-contact': {
          const point = project(enc.room.projection, e.at);
          this.play(FX.youmuuContact, point.x, point.y - CHEST * this.fxScale, e.t, {}, 1 / this.fxScale);
          break;
        }
        case 'new-skill-fx':
          this.playNewSkill(enc, e);
          break;
        case 'sword-slash-release': {
          const from = project(enc.room.projection, e.from);
          const grip = baseWardenGrips.frames[e.facing].attack[WARDEN_SWORD_SHEEN.referenceSword.index];
          const actorScale = 2 * this.fxScale;
          const angle = grip.angleDegrees * Math.PI / 180;
          const tip = WARDEN_SWORD_SHEEN.referenceSword.bladeTipFromHilt.x;
          const origin = this.origin(e.source);
          const ground = this.ground(enc, e.source);
          const offset = origin && ground ? { x: origin.x - ground.x, y: origin.y - ground.y }
            : { x: (grip.x - 24 + Math.cos(angle) * tip) * actorScale,
              y: (grip.y - 45 + Math.sin(angle) * tip) * actorScale };
          this.play(FX.swordSlashWave, from.x + offset.x, from.y + offset.y, e.t, {
            frameOffset: swordSlashWaveArt.rows.indexOf(e.facing) * FX.swordSlashWave.frameCount,
            track: (battle, sprite) => {
              const wave = battle.swordSlashWaves?.find((entry) => entry.id === e.id);
              if (!wave) return false;
              const pos = project(battle.room.projection, wave.pos);
              sprite.setPosition(Math.round(pos.x + offset.x), Math.round(pos.y + offset.y));
              return true;
            },
          }, 1 / this.fxScale);
          break;
        }
        case 'sword-slash-contact': {
          const point = project(enc.room.projection, e.at);
          this.play(FX.swordSlashContact, point.x, point.y - CHEST * this.fxScale, e.t, {}, 1 / this.fxScale);
          break;
        }
        case 'moon-slice': {
          const g = this.ground(enc, e.source);
          if (g) this.playDirectional(FX.moonSlice, moonSliceJson, e.facing, g.x, g.y - CHEST * this.fxScale, e.t);
          break;
        }
        case 'shuriken-sparks-burst': {
          const c = project(enc.room.projection, e.center);
          this.play(FX.shurikenSparksBurst, c.x, c.y, e.t);
          break;
        }
        case 'shadow-clone-summon': {
          const g = this.ground(enc, e.actor);
          if (g) {
            this.play(FX.shadowCloneSmoke, g.x - 24 * this.fxScale, g.y - 4 * this.fxScale, e.t);
            this.play(FX.shadowCloneSmoke, g.x + 24 * this.fxScale, g.y - 4 * this.fxScale, e.t);
          }
          break;
        }
        case 'shadow-clone-echo': {
          const at = project(enc.room.projection, e.at);
          this.play(FX.shadowCloneStrike, at.x, at.y - CHEST * this.fxScale, e.t);
          if (e.remainingCharges <= 0) {
            const g = this.ground(enc, e.source);
            if (g) {
              this.play(FX.shadowCloneSmoke, g.x - 22 * this.fxScale, g.y - 4 * this.fxScale, e.t);
              this.play(FX.shadowCloneSmoke, g.x + 22 * this.fxScale, g.y - 4 * this.fxScale, e.t);
            }
          }
          break;
        }
        case 'thunder-seal-cast': {
          const at = project(enc.room.projection, e.at);
          this.play(FX.thunderSealStrike, at.x, at.y, e.t);
          break;
        }
        case 'thunder-seal-reaction': {
          const at = project(enc.room.projection, e.at);
          const fx = e.kind === 'overload' ? FX.thunderSealOverload : FX.thunderSealDischarge;
          this.play(fx, at.x, at.y, e.t);
          break;
        }
        case 'meteor-knuckle': {
          const at = project(enc.room.projection, e.at);
          const stackScale = e.stacks >= 6 ? 1.32 : e.stacks >= 5 ? 1.16 : 1.0;
          this.play(FX.meteorKnuckleImpact, at.x, at.y, e.t, undefined, stackScale);
          break;
        }
        case 'iron-reversal-counter': {
          const at = project(enc.room.projection, e.at);
          this.play(FX.ironReversalCounter, at.x, at.y, e.t);
          break;
        }
        case 'comet-drive': {
          const from = project(enc.room.projection, e.from);
          const to = project(enc.room.projection, e.to);
          const midX = (from.x + to.x) * 0.5;
          const midY = (from.y + to.y) * 0.5 - 16 * this.fxScale;
          const dashScale = e.empowered ? 1.25 : 1.0;
          const dash = this.play(FX.cometDriveDash, midX, midY, e.t, undefined, dashScale);
          dash.sprite.setRotation(Math.atan2(to.y - from.y, to.x - from.x));
          this.play(FX.cometDriveImpact, to.x, to.y, e.t, undefined, e.empowered ? 1.28 : 0.96);
          break;
        }
        case 'covenant-intercept': {
          const from = project(enc.room.projection, e.from);
          const to = project(enc.room.projection, e.to);
          const midX = (from.x + to.x) * 0.5;
          const midY = (from.y + to.y) * 0.5 - CHEST * 0.65 * this.fxScale;
          const distPx = Math.max(24, Math.hypot(to.x - from.x, to.y - from.y));
          const beam = this.play(FX.covenantBeam, midX, midY, e.t);
          beam.sprite.setRotation(Math.atan2(to.y - from.y, to.x - from.x));
          beam.sprite.setScale((distPx / 96) * this.fxScale, this.fxScale);
          break;
        }
        case 'aegis-reprisal': {
          const at = project(enc.room.projection, e.at);
          const scale = 1.0 + e.storedRatio * 0.35;
          this.play(FX.aegisReprisalWave, at.x, at.y, e.t, undefined, scale);
          break;
        }
        case 'sanctified-bastion-pulse': {
          const at = project(enc.room.projection, e.center);
          this.play(FX.sanctifiedBastionPulse, at.x, at.y, e.t);
          break;
        }
        case 'trigger-rush-followup': {
          const from = project(enc.room.projection, e.from);
          const to = project(enc.room.projection, e.to);
          const midX = (from.x + to.x) * 0.5;
          const midY = (from.y + to.y) * 0.5 - CHEST * 0.72 * this.fxScale;
          const distPx = Math.max(24, Math.hypot(to.x - from.x, to.y - from.y));
          const tracer = this.play(FX.triggerRushTracer, midX, midY, e.t);
          tracer.sprite.setRotation(Math.atan2(to.y - from.y, to.x - from.x));
          tracer.sprite.setScale((distPx / 96) * this.fxScale, this.fxScale);
          break;
        }
        case 'deadeye-aim': {
          const tgt = enc.actors.find((a) => a.id === e.target);
          if (tgt) {
            const at = project(enc.room.projection, tgt.pos);
            this.play(FX.deadeyeCrosshair, at.x, at.y - CHEST * 0.65 * this.fxScale, e.t, undefined, e.empowered ? 1.18 : 1.0);
          }
          break;
        }
        case 'deadeye-fire': {
          this.playGunnerFire(enc, e.shot, e.t);
          const from = project(enc.room.projection, e.from);
          const to = project(enc.room.projection, e.to);
          const midX = (from.x + to.x) * 0.5;
          const midY = (from.y + to.y) * 0.5 - CHEST * 0.72 * this.fxScale;
          const distPx = Math.max(36, Math.hypot(to.x - from.x, to.y - from.y));
          const beam = this.play(FX.deadeyeBeam, midX, midY, e.t);
          beam.sprite.setRotation(Math.atan2(to.y - from.y, to.x - from.x));
          beam.sprite.setScale((distPx / 128) * this.fxScale, (e.empowered ? 1.32 : 1.0) * this.fxScale);
          this.play(FX.deadeyeImpact, to.x, to.y - CHEST * 0.4 * this.fxScale, e.t, undefined, e.empowered ? 1.28 : 1.0);
          break;
        }
        case 'withering-brand-cast': {
          const at = project(enc.room.projection, e.center);
          this.play(FX.witheringBrandWave, at.x, at.y, e.t);
          break;
        }
        case 'necromancer-decay-tick': {
          const at = project(enc.room.projection, e.at);
          this.play(FX.decayTick, at.x, at.y, e.t, undefined, 0.85 + Math.min(5, e.stacks) * 0.08);
          break;
        }
        case 'horizon-piercer-hit': {
          const at = project(enc.room.projection, e.at);
          this.play(FX.horizonPiercerBurst, at.x, at.y - CHEST * 0.4 * this.fxScale, e.t, undefined, e.longshot ? 1.25 : 1.0);
          break;
        }
        case 'skyfall-arrowstorm-wave': {
          const at = project(enc.room.projection, e.center);
          this.play(FX.skyfallWave, at.x, at.y, e.t);
          break;
        }
        case 'lantern-bulwark-cast': {
          const at = project(enc.room.projection, e.at);
          this.play(FX.lanternBulwarkPulse, at.x, at.y, e.t);
          break;
        }
        case 'oathblade-flurry': {
          const src = enc.actors.find((a) => a.id === e.source);
          if (src) {
            const at = project(enc.room.projection, src.pos);
            const anim = this.play(e.anyCrit ? FX.oathbladeFlurryCrit : FX.oathbladeFlurrySlash, at.x, at.y - CHEST * 0.25 * this.fxScale, e.t);
            if (e.facing === 'sw' || e.facing === 'nw') anim.sprite.setFlipX(true);
          }
          break;
        }
        case 'bullet-rain': {
          const { muzzle, angle } = this.playGunnerFire(enc, e.shot, e.t);
          const rain = this.playDirectional(FX.bulletRain, bulletRainJson, e.facing, muzzle.x, muzzle.y, e.t);
          if (e.facing === 'nw' || e.facing === 'ne') {
            rain.sprite.setRotation(angle - Math.atan2(-1, e.facing === 'nw' ? -2 : 2));
          }
          break;
        }
        case 'charging-wave': {
          const g = this.ground(enc, e.source);
          if (g) {
            const source = enc.actors.find((actor) => actor.id === e.source);
            const wave = this.equippedEffect(source, 'charging-wave');
            if (wave?.directional) {
              this.playDirectional(wave, wave.directional, e.facing, g.x, g.y - CHEST * this.fxScale, e.t);
            } else {
              this.playDirectional(FX.chargingWave, chargingWaveJson, e.facing, g.x, g.y - CHEST * this.fxScale, e.t);
            }
          }
          break;
        }
        case 'sanctuary-field': {
          const g = this.ground(enc, e.source);
          if (g) {
            const a = this.play(FX.sanctuaryField, g.x, g.y, e.t, { loop: true, follow: e.source, untilMs: e.untilMs, keepScale: true });
            const { halfW, halfH } = enc.room.projection;
            const tile = holyHealingFieldJson.tileSize;
            a.sprite.setScale(2 * halfW / tile.width, 2 * halfH / tile.height)
              .setAlpha(0.9).setDepth(this.options.stormCircleDepth ?? -4_000);
          }
          break;
        }
        case 'resonant-chord': {
          const c = project(enc.room.projection, e.center);
          this.play(FX.resonantChord, c.x, c.y, e.t, {}, 1 / this.fxScale);
          break;
        }
        case 'tempo-break-cast': {
          const c = project(enc.room.projection, e.center);
          this.play(FX.tempoBreakWave, c.x, c.y, e.t, {}, skillFxScale('bard-tempo-break'));
          break;
        }
        case 'greataxe-cleave': {
          const g = this.ground(enc, e.source);
          if (g) {
            const merchant = enc.actors.find((actor) => actor.id === e.source);
            const cleave = this.equippedEffect(merchant, 'greataxe-cleave');
            const cleaveScale = (3 / 2.5) / this.fxScale;
            if (cleave?.directional) {
              this.playDirectional(cleave, cleave.directional, e.facing, g.x, g.y - CHEST * this.fxScale, e.t, cleaveScale);
            } else {
              this.playDirectional(FX.greataxeCleave, greataxeCleaveJson, e.facing, g.x, g.y - CHEST * this.fxScale, e.t, cleaveScale);
            }
          }
          break;
        }
        case 'fan-of-knives': {
          const g = this.ground(enc, e.source);
          if (g) this.play(FX.fanOfKnives, g.x, g.y, e.t, { follow: e.source }, 1 / this.fxScale);
          break;
        }
        case 'shield-slam': {
          const g = this.ground(enc, e.source);
          if (g) this.play(FX.shieldSlam, g.x, g.y, e.t, {}, 1 / this.fxScale);
          break;
        }
        case 'kharok-rupture-mark': {
          const c = project(enc.room.projection, e.center);
          const depth = this.options.stormCircleDepth ?? c.y - 300;
          this.warningTiles.add(enc, {
            cells: e.cells, startMs: e.t, durationMs: e.warningMs, tone: 'solar', depth: depth - 1,
          });
          const a = this.play(FX.kharokTelegraph, c.x, c.y, e.t, { loop: true, untilMs: e.t + e.warningMs }, 1 / this.fxScale);
          a.sprite.setDepth(depth);
          break;
        }
        case 'kharok-rupture-erupt': {
          const c = project(enc.room.projection, e.center);
          const a = this.play(FX.kharokEruption, c.x, c.y, e.t, {}, 1 / this.fxScale);
          a.sprite.setDepth(c.y + 40);
          break;
        }
        case 'mycelion-bloom-mark': {
          const c = project(enc.room.projection, e.center);
          const depth = this.options.stormCircleDepth ?? c.y - 300;
          this.warningTiles.add(enc, {
            cells: e.cells, startMs: e.t, durationMs: e.warningMs, tone: 'poison', depth: depth - 1,
          });
          const a = this.play(FX.mycelionTelegraph, c.x, c.y, e.t, { loop: true, untilMs: e.t + e.warningMs }, 1 / this.fxScale);
          a.sprite.setDepth(depth);
          break;
        }
        case 'mycelion-bloom-erupt': {
          const c = project(enc.room.projection, e.center);
          const a = this.play(FX.mycelionEruption, c.x, c.y, e.t, {}, 1 / this.fxScale);
          a.sprite.setDepth(c.y + 40);
          break;
        }
        case 'absolute-zero-windup': {
          const depth = this.options.stormCircleDepth ?? -4_000;
          const caster = (next: Encounter) => next.actors.find((actor) => !next.winner && actor.hp > 0
            && actor.id === e.source && actor.attack?.id === e.attackId && !actor.attack.hitApplied);
          const casting = (next: Encounter) => Boolean(caster(next));
          for (const cell of e.cells) {
            const g = project(enc.room.projection, { gx: cell.gx + 0.5, gy: cell.gy + 0.5 });
            this.play(FX.zeroTelegraph, g.x, g.y, e.t, { track: casting }, 1 / this.fxScale)
              .sprite.setDepth(depth);
          }
          this.playFollowing(FX.zeroSnow, enc, e.source, e.t, 0, { track: casting });
          this.play(FX.zeroRune, 0, 0, e.t, {
            track: (next, sprite) => {
              const actor = caster(next);
              if (!actor) return false;
              const pose = resolvePose(actor);
              const front = pose.direction === 'se' || pose.direction === 'sw';
              const g = project(next.room.projection, actor.pos);
              const [x, y] = [[5, -52], [-5, -55], [3, -50]][Math.min(pose.index, 2)];
              const scale = 2 * this.fxScale;
              sprite.setVisible(front);
              sprite.setAlpha(front ? 1 : 0);
              sprite.setPosition(Math.round(g.x + x * scale * (pose.direction === 'sw' ? -1 : 1)), Math.round(g.y + y * scale));
              return true;
            },
          }, 2);
          break;
        }
        case 'absolute-zero-impact': {
          const boss = enc.actors.find((actor) => actor.id === e.source);
          if (boss?.monster === 'skarr') {
            const bg = project(enc.room.projection, boss.pos);
            const row = Math.max(0, boss.anim.rowOrder.indexOf(boss.facing));
            this.play(FX.skarrSlamGround, bg.x, bg.y, e.t, { frameOffset: row * FX.skarrSlamGround.frameCount }, 2)
              .sprite.setDepth(bg.y - 2);
            this.play(FX.skarrSlamIce, bg.x, bg.y, e.t, { frameOffset: row * FX.skarrSlamIce.frameCount }, 2)
              .sprite.setDepth(bg.y + 4);
          }
          for (const cell of e.cells) {
            const g = project(enc.room.projection, { gx: cell.gx + 0.5, gy: cell.gy + 0.5 });
            const spikes = this.play(FX.zeroEruption, g.x, g.y, e.t, {}, 1 / this.fxScale);
            spikes.sprite.setDepth(g.y + 0.5).setFlipX((cell.gx + cell.gy) % 2 !== 0);
          }
          break;
        }
        case 'absolute-zero-thaw':
          this.playFollowing(FX.zeroThaw, enc, e.target, e.t, -25 * this.fxScale);
          break;
        case 'vharok-phase-transition': {
          const g = project(enc.room.projection, e.at);
          const aura = this.play(FX.vharokPhaseAura, g.x, g.y, e.t, {}, 1 / this.fxScale);
          aura.sprite.setDepth(g.y - 2);
          break;
        }
        case 'vharok-impact': {
          const orig = project(enc.room.projection, e.origin);
          if (e.skillId === 'abyssal-cleave') {
            const aim = project(enc.room.projection, e.targetPos);
            const fx = this.play(FX.vharokCleave, (orig.x + aim.x) * 0.5, (orig.y + aim.y) * 0.5, e.t, {}, 1 / this.fxScale);
            fx.sprite.setFlipX(aim.x < orig.x).setDepth(Math.max(orig.y, aim.y) + 20);
          } else if (e.skillId === 'earthbreaker') {
            const fx = this.play(FX.vharokShockwave, orig.x, orig.y, e.t, {}, 1 / this.fxScale);
            fx.sprite.setDepth(orig.y - 2);
          } else if (e.skillId === 'phantom-reap') {
            const aim = project(enc.room.projection, e.targetPos);
            const rot = Math.atan2(aim.y - orig.y, aim.x - orig.x);
            for (const cell of e.cells) {
              const g = project(enc.room.projection, { gx: cell.gx + 0.5, gy: cell.gy + 0.5 });
              const fx = this.play(FX.vharokPhantom, g.x, g.y - 12, e.t, {}, 0.7 / this.fxScale);
              fx.sprite.setRotation(rot).setDepth(g.y + 15);
            }
          } else if (e.skillId === 'chains-of-damnation') {
            const pts = e.hitTargets.length > 0 ? e.hitTargets : [e.targetPos];
            for (const pt of pts) {
              const g = project(enc.room.projection, pt);
              const fx = this.play(FX.vharokChains, g.x, g.y, e.t, { loop: true, untilMs: e.t + 1500 }, 1 / this.fxScale);
              fx.sprite.setDepth(g.y + 8);
            }
          } else if (e.skillId === 'soul-harvest') {
            const fx = this.play(FX.vharokSoulRing, orig.x, orig.y, e.t, {}, 1.25 / this.fxScale);
            fx.sprite.setDepth(orig.y - 2);
          } else if (e.skillId === 'eclipse-of-the-damned') {
            for (const cell of e.cells) {
              const g = project(enc.room.projection, { gx: cell.gx + 0.5, gy: cell.gy + 0.5 });
              const fx = this.play(FX.vharokEclipsePillar, g.x, g.y, e.t, {}, 0.85 / this.fxScale);
              fx.sprite.setDepth(g.y + 10);
            }
          }
          break;
        }
        case 'skarr-shatter-mark': {
          const c = project(enc.room.projection, e.center);
          const depth = this.options.stormCircleDepth ?? c.y - 300;
          this.warningTiles.add(enc, {
            cells: e.cells, startMs: e.t, durationMs: e.warningMs, tone: 'frost', depth: depth - 1,
          });
          const a = this.play(FX.skarrTelegraph, c.x, c.y, e.t, { loop: true, untilMs: e.t + e.warningMs }, 1 / this.fxScale);
          a.sprite.setDepth(depth);
          break;
        }
        case 'warning-tiles': {
          this.warningTiles.add(enc, {
            cells: e.cells,
            startMs: e.t,
            durationMs: e.warningMs,
            tone: e.tone ?? 'danger',
            depth: (this.options.stormCircleDepth ?? -4_000) - 1,
            source: e.source,
            cancelOnDeath: e.cancelOnDeath,
          });
          break;
        }
        case 'skarr-shatter-erupt': {
          const c = project(enc.room.projection, e.center);
          const a = this.play(FX.skarrEruption, c.x, c.y, e.t, {}, 1 / this.fxScale);
          a.sprite.setDepth(c.y + 40);
          const boss = enc.actors.find((actor) => actor.id === e.source);
          if (boss?.monster === 'skarr') {
            const bg = project(enc.room.projection, boss.pos);
            const row = Math.max(0, boss.anim.rowOrder.indexOf(boss.facing));
            this.play(FX.skarrSlamGround, bg.x, bg.y, e.t, { frameOffset: row * FX.skarrSlamGround.frameCount }, 2)
              .sprite.setDepth(bg.y - 2);
            this.play(FX.skarrSlamIce, bg.x, bg.y, e.t, { frameOffset: row * FX.skarrSlamIce.frameCount }, 2)
              .sprite.setDepth(bg.y + 4);
          }
          this.play(FX.skarrIceBurstBig, c.x, c.y, e.t, {}, 2).sprite.setDepth(c.y + 42);
          break;
        }
        case 'vaelthorn-pyre-mark': {
          const c = project(enc.room.projection, e.center);
          const depth = this.options.stormCircleDepth ?? c.y - 300;
          this.warningTiles.add(enc, {
            cells: e.cells, startMs: e.t, durationMs: e.warningMs, tone: 'solar', depth: depth - 1,
          });
          const a = this.play(FX.vaelthornTelegraph, c.x, c.y, e.t, { loop: true, untilMs: e.t + e.warningMs }, 1 / this.fxScale);
          a.sprite.setDepth(depth);
          break;
        }
        case 'vaelthorn-pyre-erupt': {
          const c = project(enc.room.projection, e.center);
          const a = this.play(FX.vaelthornEruption, c.x, c.y, e.t, {}, 1 / this.fxScale);
          a.sprite.setDepth(c.y + 40);
          break;
        }
        case 'death': {
          const actor = enc.actors.find((a) => a.id === e.actor);
          if (actor?.monster === 'dune-stalker') {
            const g = this.ground(enc, e.actor);
            if (g) this.play(FX.duneDeathDust, g.x, g.y, e.t);
          } else if (actor?.monster === 'sporeling-dasher' || actor?.monster === 'blightcap-brute' || actor?.monster === 'gloomspore-puffball') {
            const g = this.ground(enc, e.actor);
            if (g) this.play(FX.sporeCollapse, g.x, g.y, e.t);
          } else if (actor?.monster === 'rimefang-wolf') {
            const g = this.ground(enc, e.actor);
            if (g) this.play(FX.collapseSnow, g.x, g.y, e.t);
          } else if (actor?.monster === 'frostback-brute' || actor?.monster === 'cryowisp') {
            const g = this.ground(enc, e.actor);
            if (g) this.play(FX.iceShatter, g.x, g.y, e.t);
          }
          break;
        }
        case 'bleed-tick': {
          const source = enc.actors.find((actor) => actor.id === e.source);
          const bleed = e.skillId === 'ninja-shadow-star' ? this.equippedEffect(source, 'shadow-star-bleed') : undefined;
          this.playFollowing(bleed ?? FX.ninjaBleed, enc, e.target, e.t, -CHEST * this.fxScale);
          break;
        }
        case 'dodge': {
          const g = this.ground(enc, e.target);
          if (g) this.popup(g.x, g.y - Math.round(64 * this.fxScale), 'DODGE', '#d8e8ff', e.t);
          break;
        }
        case 'hit': {
          const fencer = enc.actors.find((a) => a.id === e.attacker && a.fencer);
          if (fencer && (!e.skillId || e.skillId === 'fencer-rapier-thrust' || e.skillId === 'fencer-piercing-lunge')) {
            const g = this.ground(enc, e.target);
            const lunge = e.skillId === 'fencer-piercing-lunge';
            if (lunge) {
              if (g) this.play(FENCER_FX_SHEETS['lunge-impact'], g.x, g.y, e.t,
                { frameOffset: fencerRow('lunge-impact', fencer.facing) }, FENCER_FX_SCALE);
              this.playWeaponFx(fencer.equippedWeaponId, 'lunge-frost-impact', enc, fencer.id, e.target, e.t);
            } else {
              this.playMeleeImpact(FX.fencerBasicHitSpark, enc, e.attacker, e.target, e.t);
            }
          }
          if (e.skillId === 'serpent-fire' || e.skillId === 'serpent-ice') {
            const g = this.ground(enc, e.target);
            const fx = e.skillId === 'serpent-fire' ? FX.serpentFireImpact : FX.serpentIceImpact;
            if (g) this.play(fx, g.x, g.y - CHEST * this.fxScale, e.t, {}, 1.65);
          }
          const attacker = enc.actors.find((a) => a.id === e.attacker);
          if (attacker?.monster === 'dune-stalker') {
            const g = this.ground(enc, e.target);
            if (g) this.play(FX.duneClawArc, g.x, g.y - CHEST * this.fxScale, e.t);
          } else if (attacker?.monster === 'sunscale-scorpion') {
            const g = this.ground(enc, e.target);
            if (g) this.play(FX.scorpionVenom, g.x, g.y - CHEST * this.fxScale, e.t);
          } else if (attacker?.monster === 'dustwisp') {
            const g = this.ground(enc, e.target);
            if (g) this.play(FX.dustwispImpact, g.x, g.y - CHEST * this.fxScale, e.t);
          } else if (attacker?.monster === 'kharok' && !e.skillId) {
            const g = this.ground(enc, e.target);
            if (g) this.play(FX.kharokSlam, g.x, g.y, e.t);
          } else if (attacker?.monster === 'sporeling-dasher' || attacker?.monster === 'blightcap-brute') {
            const g = this.ground(enc, e.target);
            if (g) this.play(FX.sporeImpact, g.x, g.y - CHEST * this.fxScale, e.t);
          } else if (attacker?.monster === 'gloomspore-puffball') {
            const g = this.ground(enc, e.target);
            if (g) this.play(FX.sporeBoltImpact, g.x, g.y - CHEST * this.fxScale, e.t);
          } else if (attacker?.monster === 'mycelion' && !e.skillId) {
            const g = this.ground(enc, e.target);
            if (g) this.play(FX.mycelionSlam, g.x, g.y, e.t);
          } else if (attacker?.monster === 'rimefang-wolf' || attacker?.monster === 'frostback-brute') {
            const g = this.ground(enc, e.target);
            if (g) this.play(FX.frostArc, g.x, g.y - CHEST * this.fxScale, e.t);
          } else if (attacker?.monster === 'cryowisp') {
            const g = this.ground(enc, e.target);
            if (g) this.play(FX.iceImpact, g.x, g.y - CHEST * this.fxScale, e.t);
          } else if (attacker?.monster === 'lanternshade') {
            const g = this.ground(enc, e.target);
            if (g) this.play(FX.amberHexImpact, g.x, g.y - CHEST * this.fxScale, e.t);
          } else if (attacker?.monster === 'skarr' && !e.skillId) {
            const ag = project(enc.room.projection, attacker.pos);
            const row = Math.max(0, attacker.anim.rowOrder.indexOf(attacker.facing));
            this.play(FX.skarrAttackGround, ag.x, ag.y, e.t, { frameOffset: row * FX.skarrAttackGround.frameCount }, 2)
              .sprite.setDepth(ag.y - 2);
            this.play(FX.skarrAttackIce, ag.x, ag.y, e.t, { frameOffset: row * FX.skarrAttackIce.frameCount }, 2)
              .sprite.setDepth(ag.y + 4);
            const g = this.ground(enc, e.target);
            if (g) this.play(FX.skarrIceBurstSmall, g.x, g.y, e.t, {}, 2).sprite.setDepth(g.y + 6);
          } else if (attacker?.monster === 'abyssal-reaper' && !e.skillId) {
            const g = this.ground(enc, e.target);
            if (g) this.play(FX.vharokSlash, g.x, g.y - CHEST * this.fxScale, e.t);
          }
          if (e.samuraiBasicClip) {
            this.playMeleeImpact(FX.samuraiBasicHitSpark, enc, e.attacker, e.target, e.t);
          } else if (e.skillId === 'samurai-triple-slash' && !this.equippedEffect(attacker, 'triple-slash')) {
            const g = this.ground(enc, e.target);
            if (g) this.playSamurai('triple-cross-hit', g.x, g.y - CHEST * this.fxScale, e.t, attacker?.facing);
          }
          if (e.rogueThrust) {
            const { clip, facing, origin, timeScale } = e.rogueThrust;
            const offhand = clip === 'attack-off';
            const gearClip = offhand ? 'twin-strike' : 'attack';
            const named = resolveWeaponOverlayKey(attacker?.equippedWeaponId, 'rogue', gearClip);
            const rows = ROGUE_ANIM.rowOrder;
            const row = rows.indexOf(facing) + rows.length * (Number(offhand) + 2 * Number(Boolean(named)));
            const ground = project(enc.room.projection, origin);
            this.play(FX.rogueThrust, ground.x, ground.y, e.t, {
              frameOffset: row * FX.rogueThrust.frameCount, playbackRate: timeScale,
            }, 2);
          }
          let meleeFx: FxSheet | undefined;
          if (e.skillId === 'rogue-backstab') meleeFx = this.equippedEffect(attacker, 'backstab') ?? FX.rogueBackstab;
          else if (e.skillId === 'rogue-venom-coating') meleeFx = this.equippedEffect(attacker, 'twin-strike') ?? FX.rogueTwinStrike;
          else if (e.skillId === 'crusader-judgement-smite') {
            meleeFx = this.equippedEffect(attacker, 'judgement-smite') ?? FX.crusaderSmite;
          }
          else if (attacker?.brawler && (!e.skillId || e.skillId === 'brawler-jab-cross' || e.skillId === 'brawler-flurry-of-blows')) {
            const rear = attacker.facing === 'ne' || attacker.facing === 'nw';
            const flurry = e.skillId === 'brawler-flurry-of-blows';
            const move = flurry ? 'flurry' : 'punch';
            const punch = this.equippedEffect(attacker, `${move}-impact-${rear ? 'ne' : 'se'}`);
            if (punch) {
              const visual = this.playFollowing(punch, enc, e.target, e.t, -CHEST * this.fxScale);
              visual?.sprite.setFlipX(attacker.facing === 'sw' || attacker.facing === 'nw');
            } else {
              meleeFx = flurry ? (rear ? FX.brawlerPunchRear : FX.brawlerPunch) : FX.brawlerBasicHitSpark;
            }
          } else if (e.skillId === 'reaper-blood-harvest') {
            const g = this.ground(enc, e.target);
            if (g && !this.equippedEffect(attacker, 'blood-harvest')) {
              this.play(FX.reaperBloodHarvest, g.x, g.y, e.t, {}, REAPER_FX['blood-harvest'].scale);
            }
          } else if (e.skillId === 'reaper-executioners-mark') {
            const g = this.ground(enc, e.target);
            if (g) this.play(FX.reaperExecutionersMark, g.x, g.y, e.t, {}, REAPER_FX['executioners-mark'].scale);
          } else if (!e.skillId && e.projectileId === undefined && attacker?.dragoon) {
            meleeFx = FX.dragoonBasicHitSpark;
          } else if (e.skillId === SAGE.dart) {
            this.playFollowing(sageSheets['gold-dart-impact'], enc, e.target, e.t, -CHEST * this.fxScale);
          } else if (!e.skillId && e.projectileId !== undefined && attacker?.alchemist) {
            this.playFollowing(ALCHEMIST_FX_SHEETS['basic-splash'], enc, e.target, e.t, -CHEST * this.fxScale);
          } else if (!e.skillId && e.projectileId === undefined) {
            if (attacker?.crusader) meleeFx = FX.crusaderStrike;
            else if (attacker?.merchant) meleeFx = FX.axeSlash;
            else if (attacker?.reaper) meleeFx = FX.reaperScytheSweep;
            else if (attacker?.rogue) meleeFx = FX.rogueBasicHitSpark;
            else if (attacker?.basicSkillId === 'warden-sword-swing') meleeFx = FX.wardenSwing;
          }
          if (meleeFx) this.playMeleeImpact(meleeFx, enc, e.attacker, e.target, e.t);
          if (e.appraised) {
            const g = this.ground(enc, e.target);
            if (g) this.playFollowing(FX.appraiseMarkHit, enc, e.target, e.t, -CHEST * this.fxScale,
              { skillId: 'merchant-appraise-weakness' });
          }
          if (e.blocked) {
            const g = this.ground(enc, e.target);
            if (g) this.popup(g.x + Math.round(18 * this.fxScale), g.y - Math.round(74 * this.fxScale), `${e.blocked} blocked`, '#9fd6ff', e.t);
          }
          let proj: ReturnType<typeof resolveSkillProjectile>;
          if (e.skillId === 'samurai-scarlet-crescent' && e.projectileId !== undefined) {
            proj = SKILL_PROJECTILES['scarlet-main'];
          } else if (e.skillId === 'wizard-firebolt') proj = resolveSkillProjectile('firebolt', attacker?.equippedWeaponId, this.scene.textures);
          else if (e.projectileId !== undefined && attacker?.archer) {
            const arrow = e.skillId === 'archer-horizon-piercer' ? 'archer-piercing-arrow'
              : e.skillId === 'archer-predators-tether' ? 'archer-pinning-arrow' : 'archer-arrow';
            proj = resolveSkillProjectile(arrow, attacker.equippedWeaponId, this.scene.textures);
          }
          else if (e.projectileId !== undefined && attacker?.gunner) {
            proj = resolveSkillProjectile(e.skillId === 'gunner-armor-piercing-round' ? 'armor-piercing-bullet' : 'bullet',
              attacker.equippedWeaponId, this.scene.textures);
          } else if (e.projectileId !== undefined && attacker?.ninja) {
            const override = e.skillId === 'ninja-shadow-star' || e.skillId === 'ninja-shuriken-fan' ? attacker.equippedWeaponId : undefined;
            proj = resolveSkillProjectile(e.skillId === 'ninja-shadow-star' ? 'shadow-star' : 'shuriken', override, this.scene.textures);
          }
          if (proj?.impact) {
            const g = this.ground(enc, e.target);
            const impactScale = e.skillId === 'wizard-firebolt' ? this.wizardImpactScale : 1;
            if (g) this.play(proj.impact, g.x, g.y - CHEST * this.fxScale, e.t, {}, proj.scale * impactScale);
          }
          const aw = attacker?.equippedWeaponId;
          if (aw) {
            if (aw === 'emberglass-blade') {
              this.playWeaponFx(aw, 'ember-swing', enc, e.attacker, e.target, e.t);
              this.playWeaponFx(aw, 'burn-tick', enc, e.attacker, e.target, e.t, true);
            } else if (aw === 'frostbite-gladius') {
              this.playWeaponFx(aw, 'cold-impact', enc, e.attacker, e.target, e.t);
              this.playWeaponFx(aw, 'chill-mist', enc, e.attacker, e.target, e.t, true);
            } else if (aw === 'dawnbreaker-mace-aegis') {
              this.playWeaponFx(aw, 'holy-shockwave', enc, e.attacker, e.target, e.t, true);
            } else if (aw === 'permafrost-morning-star-bulwark') {
              this.playWeaponFx(aw, 'rime-impact', enc, e.attacker, e.target, e.t);
            } else if (aw === 'blood-bracers') {
              const rear = attacker?.facing === 'ne' || attacker?.facing === 'nw';
              const move = e.skillId === 'brawler-flurry-of-blows' ? 'flurry'
                : !e.skillId || e.skillId === 'brawler-jab-cross' ? 'punch' : null;
              if (!move || !this.equippedEffect(attacker, `${move}-impact-${rear ? 'ne' : 'se'}`)) {
                this.playWeaponFx(aw, 'impact', enc, e.attacker, e.target, e.t);
              }
            } else if (aw === 'rimeclaw-wraps') {
              this.playWeaponFx(aw, 'rimeclaw-swipe', enc, e.attacker, e.target, e.t);
              this.playWeaponFx(aw, 'armor-shred', enc, e.attacker, e.target, e.t, true);
            } else if (aw === 'gilded-ledger-cleaver' && e.skillId !== 'merchant-coin-burst') {
              this.playWeaponFx(aw, 'gilded-cleave', enc, e.attacker, e.target, e.t);
              if (e.critical) this.playWeaponFx(aw, 'ledger-glints', enc, e.attacker, e.target, e.t);
            } else if (aw === 'ironwood-woodsman-axe') {
              this.playWeaponFx(aw, 'iron-swing', enc, e.attacker, e.target, e.t);
              this.playWeaponFx(aw, 'heavy-metal-impact', enc, e.attacker, e.target, e.t);
            } else if (aw === 'crimson-crescent-star') {
              this.playWeaponFx(aw, 'bleed-impact', enc, e.attacker, e.target, e.t, true);
            } else if (aw === 'gloomspore-kunai-star') {
              this.playWeaponFx(aw, 'veil-spores', enc, e.attacker, e.target, e.t, true);
            } else if (aw === 'frostglass-shivs') {
              this.playWeaponFx(aw, 'glass-slash', enc, e.attacker, e.target, e.t);
              if (e.critical) this.playWeaponFx(aw, 'critical-shatter', enc, e.attacker, e.target, e.t, true);
            } else if (aw === 'venomfang-twin-daggers' && e.skillId !== 'rogue-twin-strike') {
              this.playWeaponFx(aw, 'venom-slash', enc, e.attacker, e.target, e.t);
              this.playWeaponFx(aw, 'poison-tick', enc, e.attacker, e.target, e.t, true);
            } else if (aw === 'brassfire-carbine' && e.skillId !== 'gunner-buckshot-blast') {
              this.playWeaponFx(aw, 'orange-tracer', enc, e.attacker, e.target, e.t);
            } else if (aw === 'cryo-lock-rifle') {
              this.playWeaponFx(aw, 'cryo-bolt', enc, e.attacker, e.target, e.t);
            } else if (aw === 'cinderheart-rod' && e.skillId !== 'wizard-firebolt') {
              this.playWeaponFx(aw, 'cinder-splash', enc, e.attacker, e.target, e.t, true);
            } else if (aw === 'hollowbone-lute') {
              this.playWeaponFx(aw, 'discord-weakness', enc, e.attacker, e.target, e.t, true);
            } else if (aw === 'fenwood-longbow' || aw === 'sunscar-hornbow') {
              this.playWeaponFx(aw, 'impact', enc, e.attacker, e.target, e.t);
            }
          }
          break;
        }
        case 'wave-start': {
          for (const a of this.anims) if (a.lantern) a.sprite.destroy();
          // Pending effects end with the wave.
          for (const s of this.storms.values()) s.anim.sprite.destroy();
          this.storms.clear();
          this.warningTiles.clear();
          break;
        }
        case 'outcome': {
          for (const a of this.anims) if (a.lantern && a.lanternReplace) a.sprite.destroy();
          this.warningTiles.clear();
          break;
        }
        default:
      }
      if (firstAnim === this.anims.length) continue;
      const skillId = effectSkillId(enc, e);
      for (let i = firstAnim; i < this.anims.length; i++) {
        const { sprite, keepScale, skillId: override } = this.anims[i];
        const multiplier = skillFxScale(override ?? skillId);
        if (!keepScale && multiplier !== 1) sprite.setScale(sprite.scaleX * multiplier, sprite.scaleY * multiplier);
      }
    }
  }

  private drawSerpentSigil(enc: Encounter, event: SerpentSpellEvent): void {
    const graphics = this.scene.add.graphics().setDepth(this.options.stormCircleDepth ?? -4_000);
    const colors = SERPENT_COLORS[event.element];
    const angle = Math.atan2(event.aim.gy, event.aim.gx);
    const { castRange, coneHalfAngle } = SERPENT_COMBAT;
    // Build the rings in map space so they lie on the same plane as the terrain.
    const ground = (gx: number, gy: number) => project(enc.room.projection, {
      gx: event.origin.gx + gx, gy: event.origin.gy + gy,
    });
    const forward = (radius: number, theta: number) => ground(radius * Math.cos(theta), radius * Math.sin(theta));
    const sector = [ground(0, 0), ...Array.from({ length: 25 }, (_, i) =>
      forward(castRange, angle + coneHalfAngle * (i / 12 - 1)))];
    graphics.fillStyle(colors.fill, 0.27).fillPoints(sector, true);
    graphics.lineStyle(1, colors.ring, 0.82).strokePoints(sector, true, true);

    for (const radius of [castRange * 0.48, castRange * 0.70, castRange * 0.89]) {
      const arc = Array.from({ length: 19 }, (_, i) =>
        forward(radius, angle + coneHalfAngle * (i / 9 - 1)));
      graphics.lineStyle(1, colors.ring, 0.64).strokePoints(arc);
    }
    for (let i = -2; i <= 2; i++) {
      const theta = angle + coneHalfAngle * i / 3;
      const r = castRange * 0.80;
      const rune = [forward(r - 0.09, theta), forward(r, theta + 0.036),
      forward(r + 0.09, theta), forward(r, theta - 0.036)];
      graphics.fillStyle(colors.rune, 0.88).fillPoints(rune, true);
    }
    this.serpentSigils.set(event.attackId, { graphics, actor: event.actor, startedAt: event.t });
  }

  private playSerpentRelease(enc: Encounter, event: SerpentSpellEvent): void {
    const sigil = this.serpentSigils.get(event.attackId);
    if (sigil) sigil.releasedAt = event.t;
    const proj = enc.room.projection;
    const ground = project(proj, event.origin);
    const mouth = SERPENT_KIT.castRelease.mouths[event.facing][event.element];
    const anchor = SERPENT_KIT.groundAnchor;
    const actorScale = 2 * this.fxScale;
    const from = { x: ground.x + (mouth.x - anchor.x) * actorScale, y: ground.y + (mouth.y - anchor.y) * actorScale };
    const fire = event.element === 'fire';
    const spec = SERPENT_KIT.effects[event.element];
    const aim = Math.atan2(event.aim.gy, event.aim.gx);
    const facingAngle = { se: 0, sw: Math.PI / 2, nw: Math.PI, ne: -Math.PI / 2 }[event.facing];
    const placeCone = (fx: FxSheet, meta: typeof spec | typeof spec.residue, t: number, depth: number) => {
      const anim = this.playDirectional(fx, meta, event.facing, 0, 0, t);
      // Apply aim rotation in square space, then project back onto this map's 2:1 plane.
      anim.sprite.setScale(1, 2).setRotation(aim - facingAngle);
      anim.container = this.scene.add.container(ground.x, ground.y)
        .setScale(2 * proj.halfW / spec.tileSize.width, proj.halfH / spec.tileSize.height)
        .setDepth(depth)
        .add(anim.sprite);
    };
    const groundDepth = this.options.stormCircleDepth ?? -4_000;
    const rear = event.facing === 'nw' || event.facing === 'ne';
    placeCone(fire ? FX.serpentFireResidue : FX.serpentIceResidue, spec.residue,
      event.t + spec.residue.startDelayMs, groundDepth);
    placeCone(fire ? FX.serpentFire : FX.serpentIce, spec, event.t, rear ? groundDepth + 1 : FX_DEPTH);

    const join = project(proj, {
      gx: event.origin.gx + event.aim.gx * spec.mouth.joinDistanceTiles,
      gy: event.origin.gy + event.aim.gy * spec.mouth.joinDistanceTiles,
    });
    const dx = join.x - from.x;
    const dy = join.y - 8 * 2 * proj.halfH / spec.tileSize.height - from.y;
    const jet = this.play(fire ? FX.serpentFireMouth : FX.serpentIceMouth, from.x, from.y, event.t);
    jet.sprite.setRotation(Math.atan2(dy, dx))
      .setScale(Math.hypot(dx, dy) / spec.mouth.reachPx, 0.85);
  }

  private playVoidOnGround(
    fx: FxSheet, enc: Encounter, center: { gx: number; gy: number }, t: number, loop: boolean,
  ): Anim {
    const projection = enc.room.projection;
    const g = project(projection, center);
    const a = this.play(fx, g.x, g.y, t, { loop });
    a.sprite.setScale(projection.halfW * 2 / voidFx.tileSize.width, projection.halfH * 2 / voidFx.tileSize.height)
      .setDepth(this.options.stormCircleDepth ?? -4_000);
    return a;
  }

  private syncVoid(enc: Encounter): void {
    const field = enc.voidSingularity;
    const visual = this.voidVisual;
    if (visual && (!field || visual.attackId !== field.attackId || visual.opened !== field.opened)) {
      for (const layer of visual.layers) if (layer.sprite.active) layer.sprite.destroy();
      this.voidVisual = undefined;
    }
    if (!field) return;
    if (!this.voidVisual) {
      const layers = field.opened
        ? [this.playVoidOnGround(FX.voidVortex, enc, field.center, field.opensAt, true)]
        : [
          this.playVoidOnGround(FX.voidTelegraph, enc, field.center, field.startedAt, true),
          this.playVoidOnGround(FX.voidSigil, enc, field.center, field.startedAt, false),
        ];
      this.voidVisual = { attackId: field.attackId, opened: field.opened, layers };
    }
    if (!field.opened) {
      const progress = (enc.timeMs - field.startedAt) / VOID_SINGULARITY.windupMs;
      this.voidVisual.layers[1].sprite.setAlpha(Math.min(0.9, progress * 1.5));
    }
    if (field.trail && field.trail.t !== this.voidVisual.trailAt) {
      this.voidVisual.trailAt = field.trail.t;
      for (const point of field.trail.points) {
        const g = project(enc.room.projection, point);
        const mote = this.play(FX.voidMotes, g.x, g.y, field.trail.t, {}, 0.8 / this.fxScale);
        mote.sprite.setDepth(g.y);
      }
    }
  }

  private update(enc: Encounter): void {
    this.syncVoid(enc);
    const now = enc.timeMs;
    this.warningTiles.update(enc);
    for (const [id, sigil] of this.serpentSigils) {
      const released = sigil.releasedAt !== undefined;
      const progress = (now - (sigil.releasedAt ?? sigil.startedAt))
        / (released ? SERPENT_SIGIL_FADE_MS : SERPENT_KIT.castRelease.delayMs);
      const active = released ? progress < 1
        : enc.actors.some((actor) => actor.id === sigil.actor && actor.state === 'attack' && actor.attack?.id === id);
      if (!active) {
        sigil.graphics.destroy();
        this.serpentSigils.delete(id);
        continue;
      }
      sigil.graphics.setAlpha(released ? 1 - progress : 0.28 + 0.44 * Math.min(1, progress));
    }
    for (const [stormId, entry] of this.storms) {
      if (entry.released) continue;
      const stillCasting = enc.actors.some((actor) => actor.id === entry.source && actor.state === 'attack' && actor.attack?.stormTarget?.id === stormId);
      if (!stillCasting && now >= entry.anim.t0) {
        entry.anim.sprite.destroy();
        this.storms.delete(stormId);
      }
    }
    this.anims = this.anims.filter((a) => {
      if (!a.sprite.active) {
        a.container?.destroy();
        return false;
      }
      if (a.track && !a.track(enc, a.sprite)) { a.sprite.destroy(); return false; }
      if (a.lantern) return true;
      const age = (now - a.t0) * (a.playbackRate ?? 1);
      if (age < 0) { a.sprite.setVisible(false); return true; }
      a.sprite.setVisible(true);
      if (a.follow) {
        const actor = enc.actors.find((x) => x.id === a.follow);
        if (!actor || actor.state === 'gone') { a.sprite.destroy(); this.forget(a); return false; }
        if (a.fx === FX.sanctuary || a.fx === FX.arcaneWard || a.fx === FX.crusaderWardLoop) {
          // A shield whose target fell or whose absorb ran out fades early.
          if (!this.shieldActive(actor, a)) a.untilMs = Math.min(a.untilMs ?? now, now);
        }
        const g = project(enc.room.projection, actor.pos);
        a.sprite.setPosition(Math.round(g.x), Math.round(g.y + (a.offsetY ?? 0)));
      }
      if (a.untilMs !== undefined && now >= a.untilMs) {
        // Shields fade on their last frame instead of vanishing.
        const fade = 1 - Math.min(1, (now - a.untilMs) / 250);
        if (fade <= 0) { a.sprite.destroy(); this.forget(a); return false; }
        a.sprite.setAlpha(0.9 * fade).setFrame(a.fx.frameCount - 1);
        return true;
      }
      if (a.fx.durationMs) {
        const clip = {
          framesPerDirection: a.fx.frameCount, durationMs: a.fx.durationMs,
          playback: a.loop ? 'loop' as const : 'once' as const,
        };
        if (!a.loop && age >= clipLengthMs(clip)) { (a.container ?? a.sprite).destroy(); return false; }
        a.sprite.setFrame((a.frameOffset ?? 0) + frameAt(clip, age));
        return true;
      }
      let frame = Math.floor(age / a.fx.frameMs);
      if (a.loop) {
        const [lo, hi] = a.range ?? [0, a.fx.frameCount - 1];
        frame = frame <= hi ? frame : lo + ((frame - lo) % (hi - lo + 1));
      } else if (frame >= a.fx.frameCount) {
        a.sprite.destroy(); this.forget(a); return false;
      }
      a.sprite.setFrame((a.frameOffset ?? 0) + Math.min(frame, a.fx.frameCount - 1));
      return true;
    });
    // Mend motes fly from the wand to the ally's chest, arriving with the heal.
    this.motes = this.motes.filter((m) => {
      const target = enc.actors.find((a) => a.id === m.target);
      if (!target || now >= m.arrive) { m.sprite.destroy(); return false; }
      const g = project(enc.room.projection, target.pos);
      const k = Math.max(0, Math.min(1, (now - m.t0) / Math.max(1, m.arrive - m.t0)));
      const to = { x: g.x, y: g.y - CHEST * this.fxScale };
      m.sprite.setPosition(Math.round(m.from.x + (to.x - m.from.x) * k), Math.round(m.from.y + (to.y - m.from.y) * k - Math.sin(Math.PI * k) * 18))
        .setFrame(Math.floor((now - m.t0) / m.fx.frameMs) % m.fx.frameCount);
      return true;
    });
    // Hail falls with a little wind, then bursts on the floor.
    const fall = wizardFx['storm-rain'];
    this.hail = this.hail.filter((h) => {
      const age = now - h.start;
      if (age < 0) return true;
      if (age >= fall.fallMs) {
        h.sprite.destroy();
        this.play(h.impact, h.at.x, h.at.y, h.start + fall.fallMs, {}, this.wizardImpactScale * skillFxScale('wizard-storm-rain'));
        return false;
      }
      const k = age / fall.fallMs;
      h.sprite.setVisible(true)
        .setPosition(Math.round(h.at.x + fall.windPx * (1 - k)), Math.round(h.at.y - fall.fallHeightPx * (1 - k)))
        .setFrame(Math.floor(age / h.fx.frameMs) % h.fx.frameCount);
      return true;
    });
  }

  private get wizardImpactScale(): number {
    return (this.options.wizardImpactScale ?? this.fxScale) / this.fxScale;
  }

  private shieldActive(actor: Combatant, a: Anim): boolean {
    return actor.state !== 'dead' && actor.shield !== null && (a.untilMs === undefined || actor.shield.untilMs >= a.t0);
  }

  private forget(a: Anim): void {
    for (const [k, v] of this.storms) if (v.anim === a) this.storms.delete(k);
    for (const [k, v] of this.shields) if (v === a) this.shields.delete(k);
    for (const [k, v] of this.fencerMarks) if (v === a) this.fencerMarks.delete(k);
  }

  private syncDivineWards(enc: Encounter): void {
    const now = enc.timeMs;
    const projection = enc.room.projection;
    const range = wardRingArt.ranges;
    const introMs = (range.drawIn[1] + 1) * wardRingArt.durationMs[0];
    const loopMs = (range.activeLoop[1] - range.activeLoop[0] + 1) * wardRingArt.durationMs[range.activeLoop[0]];
    const fadeMs = (range.fade[1] - range.fade[0] + 1) * wardRingArt.durationMs[range.fade[0]];
    const rings = new Set<string>();
    const glints = new Set<string>();
    let protectionPresent = false;
    for (const caster of enc.actors) {
      const ward = caster.divineWard;
      if (!ward || enc.winner || caster.hp <= 0 || caster.state === 'dead' || caster.state === 'gone' || caster.state === 'leaving'
        || now >= ward.endsAt + fadeMs) continue;
      const active = Boolean(activeDivineWard(enc, caster));
      protectionPresent ||= active;
      rings.add(caster.id);
      const fx = FX.divineWardRing;
      let ring = this.divineWards.get(caster.id);
      if (!ring) {
        ring = this.scene.add.sprite(0, 0, fx.key, 0)
          .setOrigin(fx.origin.x / fx.frameSize.width, fx.origin.y / fx.frameSize.height)
          .setScale(projection.halfW / 32, projection.halfH / 16)
          .setDepth(this.options.stormCircleDepth ?? -4_000);
        this.divineWards.set(caster.id, ring);
      }
      const point = project(projection, caster.pos);
      const elapsed = Math.max(0, now - ward.startedAt);
      const index = !active ? range.fade[0] + Math.floor((now - ward.endsAt) / wardRingArt.durationMs[range.fade[0]])
        : elapsed < introMs ? Math.floor(elapsed / fx.frameMs)
          : range.activeLoop[0] + Math.floor(((elapsed - introMs) % loopMs) / wardRingArt.durationMs[range.activeLoop[0]]);
      ring.setPosition(Math.round(point.x), Math.round(point.y)).setFrame(index);
    }
    if (protectionPresent) for (const ally of enc.actors) {
      const ward = divineWardProtection(enc, ally);
      if (!ward) continue;
      glints.add(ally.id);
      const fx = FX.divineWardGlint;
      let glint = this.divineGlints.get(ally.id);
      if (!glint) {
        glint = this.scene.add.sprite(0, 0, fx.key, 0)
          .setOrigin(fx.origin.x / fx.frameSize.width, fx.origin.y / fx.frameSize.height)
          .setScale(2 * this.fxScale);
        this.divineGlints.set(ally.id, glint);
      }
      const point = project(projection, ally.pos);
      const frame = Math.floor((now - ward.startedAt) / fx.frameMs) % fx.frameCount;
      glint.setPosition(Math.round(point.x + 5 * this.fxScale), Math.round(point.y - CHEST * this.fxScale))
        .setDepth(point.y + 1).setFrame(frame);
    }
    for (const [sprites, keep] of [[this.divineWards, rings], [this.divineGlints, glints]] as const) {
      for (const [id, sprite] of sprites) {
        if (keep.has(id)) continue;
        sprite.destroy();
        sprites.delete(id);
      }
    }
  }

  private clearDivineWards(): void {
    for (const sprites of [this.divineWards, this.divineGlints]) {
      for (const sprite of sprites.values()) sprite.destroy();
      sprites.clear();
    }
  }

  private clearSageOverlays(): void {
    for (const sprite of this.sageOverlays.values()) sprite.destroy();
    this.sageOverlays.clear();
    this.sageFlares.clear();
  }

  private playSageRelease(enc: Encounter, event: Extract<EncounterEvent, {type: 'sage-release'}>): void {
    const source = enc.actors.find((actor) => actor.id === event.source);
    const target = this.ground(enc, event.target);
    if (!source) return;
    const at = project(enc.room.projection, event.position);
    const palm = AEGIS_SAGE_SOCKETS['cast-release'].sockets[event.facing][2].rightPalm;
    if (palm) this.play(sageSheets['cast-release-flash'],
      at.x + (palm.x - 32) * 2 * this.fxScale, at.y + (palm.y - 51) * 2 * this.fxScale, event.t);
    if (event.skillId === SAGE.downpour) {
      const dropAt = target ?? project(enc.room.projection, event.center);
      const fx = sageSheets['arcane-downpour'];
      this.play(fx, dropAt.x, dropAt.y, event.t,
        { ...(target ? { follow: event.target } : {}), frameOffset: source.anim.rowOrder.indexOf(event.facing) * fx.frameCount },
        this.tileScale(enc) * 0.72);
    }
    if (event.skillId === SAGE.imprisonment && target) {
      const fx = this.equippedEffect(source, 'runic-imprisonment') ?? sageSheets['runic-imprisonment'];
      this.play(fx, target.x, target.y, event.t, {
        follow: event.target, frameOffset: source.anim.rowOrder.indexOf(event.facing) * fx.frameCount,
      });
    }
    if (event.empowered) {
      this.sageFlares.set(source.id, event.t);
      if (target) this.playFollowing(sageSheets['burst-fracture'], enc, event.target, event.t, -CHEST * this.fxScale,
        { skillId: SAGE.wisdom });
    }
  }

  private playSageMana(enc: Encounter, event: Extract<EncounterEvent, {type: 'mana-restore'}>): void {
    const from = this.ground(enc, event.target);
    if (!from) return;
    const flightMs = 450;
    for (let index = 0; index < 6; index++) {
      const phase = index * Math.PI / 3;
      this.play(sageManaParticle, from.x, from.y, event.t, {
        loop: true,
        track: (current, sprite) => {
          const to = this.ground(current, event.actor);
          if (!to) return false;
          const progress = Math.min(1, (current.timeMs - event.t) / flightMs);
          const chest = to.y - CHEST * this.fxScale;
          if (progress >= 1) {
            if (index === 0) this.popup(to.x, chest - 25 * this.fxScale, `+${Number(event.amount.toFixed(1))} MP`, '#7dd3fc', current.timeMs);
            return false;
          }
          const spread = Math.sin(progress * Math.PI) * 18 * this.fxScale;
          sprite.setPosition(Phaser.Math.Linear(from.x, to.x, progress) + Math.cos(phase) * spread,
            Phaser.Math.Linear(from.y - 14 * this.fxScale, chest, progress) + Math.sin(phase) * spread);
          return true;
        },
      }, 0.5).sprite.setTint(0x63bfff);
    }
  }

  private syncSageOverlays(enc: Encounter): void {
    const marked = new Set<string>();
    const now = enc.timeMs;
    const overlay = (id: string, fx: FxSheet, x: number, y: number, depth: number, scale: number, frame: number) => {
      marked.add(id);
      let sprite = this.sageOverlays.get(id);
      if (!sprite) {
        sprite = this.scene.add.sprite(x, y, fx.key, frame);
        this.sageOverlays.set(id, sprite);
      }
      return sprite.setPosition(x, y).setTexture(fx.key, frame).setDepth(depth).setScale(scale)
        .setOrigin(fx.origin.x / fx.frameSize.width, fx.origin.y / fx.frameSize.height);
    };
    for (const [team, field] of Object.entries(enc.arcaneBarriers ?? {})) {
      const collapseAge = now - field.endsAt;
      if (collapseAge >= skillStatusEffect(SAGE.barrier).modifiers.collapseMs) continue;
      const phase = collapseAge >= 0 ? 'collapse' : now >= field.protectsAt ? 'sustain' : 'raise';
      const age = now - (phase === 'collapse' ? field.endsAt : phase === 'sustain' ? field.protectsAt : field.startedAt);
      const at = project(enc.room.projection, field.center);
      const caster = enc.actors.find((actor) => actor.id === field.source);
      for (const layer of ['back', 'front'] as const) {
        const name = `${phase}-${layer}`;
        const fx = this.equippedEffect(caster, `barrier-${name}`) ?? sageSheets[name];
        const index = frameAt({ framesPerDirection: fx.frameCount, durationMs: fx.durationMs!,
          playback: phase === 'sustain' ? 'loop' : 'once' }, age);
        const row = barrierArt.effects['raise-back'].directionOrder.indexOf(field.facing);
        overlay(`barrier-${team}-${layer}`, fx, at.x, at.y,
          layer === 'back' ? this.options.stormCircleDepth ?? -4000 : FX_DEPTH,
          this.tileScale(enc) * this.fxScale * skillFxScale(SAGE.barrier), row * fx.frameCount + index);
      }
    }
    for (const actor of enc.actors) {
      if (actor.state === 'dead' || actor.state === 'gone') continue;
      const at = project(enc.room.projection, actor.pos);
      const chest = at.y - CHEST * this.fxScale;
      const key = actor.id;
      const shield = actor.shield;
      if (actor.crusader && actor.guardiansCovenant && now < actor.guardiansCovenant.untilMs) {
        const fx = FX.covenantAura;
        overlay(`${key}-covenant-aura`, fx, at.x, at.y, this.options.stormCircleDepth ?? -3950,
          this.fxScale * skillFxScale('crusader-guardians-covenant'), Math.floor(now / fx.frameMs) % fx.frameCount);
      }
      if (actor.lantern?.curse && now < actor.lantern.curse.until && actor.lantern.curse.healCutPct) {
        const fx = FX.witheringBrandMark;
        const stacks = actor.lantern.decay && now < actor.lantern.decay.until ? actor.lantern.decay.stacks : 1;
        overlay(`${key}-withering-brand`, fx, at.x, at.y, Math.max(1, Math.round(at.y) + 4),
          this.fxScale * (0.95 + stacks * 0.06) * skillFxScale('necromancer-withering-brand'),
          Math.floor(now / fx.frameMs) % fx.frameCount);
      }
      if (actor.summon) {
        const owner = enc.actors.find((o) => o.id === actor.summon!.owner);
        if (owner?.lantern?.empowerment && now < owner.lantern.empowerment.until) {
          const fx = FX.soulboundLegionAura;
          overlay(`${key}-legion-aura`, fx, at.x, at.y, Math.max(1, Math.round(at.y) + 2),
            this.fxScale * skillFxScale('necromancer-soulbound-legion'),
            Math.floor(now / fx.frameMs) % fx.frameCount);
        }
      }
      if (actor.samurai && actor.stillwaterDraw && now < actor.stillwaterDraw.untilMs) {
        const fx = FX.stillwaterStance;
        overlay(`${key}-stillwater-stance`, fx, at.x, at.y, Math.max(1, Math.round(at.y) + 2),
          this.fxScale * skillFxScale('samurai-stillwater-draw'), Math.floor(now / fx.frameMs) % fx.frameCount);
      }
      if (actor.tempoBreak && now < actor.tempoBreak.untilMs) {
        const fx = FX.tempoBreakDebuff;
        overlay(`${key}-tempo-break`, fx, at.x, at.y, Math.max(1, Math.round(at.y) + 2),
          this.fxScale * skillFxScale('bard-tempo-break'), Math.floor(now / fx.frameMs) % fx.frameCount);
      }
      if ((actor.wardenBulwarkDrUntilMs ?? 0) > now) {
        const fx = FX.lanternBulwarkAura;
        overlay(`${key}-bulwark-aura`, fx, at.x, at.y, Math.max(1, Math.round(at.y) + 2),
          this.fxScale * skillFxScale('warden-lantern-bulwark'), Math.floor(now / fx.frameMs) % fx.frameCount);
      }
      if (actor.archerSlow && now < actor.archerSlow.untilMs) {
        const fx = FX.predatorsTether;
        const rooted = Boolean(actor.rootUntilMs && now < actor.rootUntilMs);
        overlay(`${key}-predators-tether`, fx, at.x, at.y, Math.max(1, Math.round(at.y) + 2),
          this.fxScale * (rooted ? 1.15 : 0.95) * skillFxScale('archer-predators-tether'),
          Math.floor(now / fx.frameMs) % fx.frameCount);
      }
      if (actor.gunner && actor.triggerRush && now < actor.triggerRush.untilMs) {
        const fx = FX.triggerRushAura;
        overlay(`${key}-trigger-rush`, fx, at.x, at.y, Math.max(1, Math.round(at.y) + 2),
          this.fxScale * skillFxScale('gunner-trigger-rush'), Math.floor(now / fx.frameMs) % fx.frameCount);
      }
      if (actor.brawler && actor.ironReversal && now < actor.ironReversal.untilMs) {
        const fx = FX.ironReversalAura;
        overlay(`${key}-iron-reversal`, fx, at.x, at.y, Math.max(1, Math.round(at.y) + 2),
          this.fxScale * skillFxScale('brawler-iron-reversal'), Math.floor(now / fx.frameMs) % fx.frameCount);
      }
      if (actor.thunderSeal && now < actor.thunderSeal.untilMs) {
        const fx = FX.thunderSealMark;
        overlay(`${key}-thunder-seal`, fx, at.x, at.y, this.options.stormCircleDepth ?? -3900,
          this.fxScale * skillFxScale('ninja-thunder-seal'), Math.floor(now / fx.frameMs) % fx.frameCount);
      }
      if (actor.ninja && actor.shadowClones && now < actor.shadowClones.untilMs && actor.shadowClones.charges > 0) {
        const echoAge = now - (actor.shadowClones.lastEchoAt ?? -9999);
        const lunging = echoAge >= 0 && echoAge < 280;
        const lungeFrac = lunging ? Math.sin((echoAge / 280) * Math.PI) : 0;
        const texKey = ninjaCuffKey(lunging ? 'attack' : 'idle');
        if (this.scene.textures.exists(texKey)) {
          const pose = resolvePose(actor, now);
          const row = Math.max(0, actor.anim.rowOrder.indexOf(pose.direction));
          const clip = lunging ? actor.anim.clips.attack : actor.anim.clips.idle;
          const count = clip.durationMs.length;
          const frameIdx = lunging
            ? Math.min(count - 1, Math.floor((echoAge / 280) * count))
            : Math.floor(now / Math.max(40, clip.durationMs[0] ?? 120)) % count;
          const frame = row * count + frameIdx;
          const flankOffsets = [
            { dx: -24 * this.fxScale, dy: -6 * this.fxScale },
            { dx: 24 * this.fxScale, dy: -6 * this.fxScale },
          ];
          const targetPx = actor.shadowClones.lastEchoTarget
            ? project(enc.room.projection, actor.shadowClones.lastEchoTarget) : null;
          for (let ci = 0; ci < 2; ci++) {
            const id = `${key}-shadow-clone-${ci}`;
            marked.add(id);
            let cx = at.x + flankOffsets[ci].dx;
            let cy = at.y + flankOffsets[ci].dy;
            if (lungeFrac > 0 && targetPx) {
              cx += (targetPx.x - cx) * lungeFrac * 0.38;
              cy += (targetPx.y - cy) * lungeFrac * 0.38;
            }
            let sp = this.sageOverlays.get(id);
            if (!sp) {
              sp = this.scene.add.sprite(Math.round(cx), Math.round(cy), texKey, frame);
              this.sageOverlays.set(id, sp);
            } else if (sp.texture.key !== texKey) {
              sp.setTexture(texKey, frame);
            }
            sp.setOrigin(actor.anim.groundAnchor.x / actor.anim.frameSize.width,
              actor.anim.groundAnchor.y / actor.anim.frameSize.height)
              .setPosition(Math.round(cx), Math.round(cy))
              .setDepth(Math.max(1, Math.round(cy) - 2))
              .setScale(2 * this.fxScale)
              .setTint(0x7c3aed)
              .setAlpha(0.64)
              .setFrame(frame);
          }
        }
      }
      if (shield?.skillId === SAGE.ward && now < shield.untilMs) {
        const fx = sageSheets['ward-shield'];
        const age = now - (shield.untilMs - skillStatusEffect(SAGE.ward).durationMs);
        overlay(`${key}-ward`, fx, at.x, chest, FX_DEPTH, this.fxScale * skillFxScale(SAGE.ward),
          Math.min(fx.frameCount - 1, Math.floor(age / fx.frameMs)));
      }
      if (actor.anim !== AEGIS_SAGE_ANIM) continue;
      const pose = resolvePose(actor, now);
      const row = actor.anim.rowOrder.indexOf(pose.direction);
      if (pose.sageAction === 'cast-hold') {
        const fx = sageSheets['cast-channel-seal'];
        const socket = AEGIS_SAGE_SOCKETS['cast-hold'].sockets[pose.direction][pose.index].channelSeal;
        if (socket) overlay(`${key}-seal`, fx, at.x + (socket.x - 32) * 2 * this.fxScale,
          at.y + (socket.y - 51) * 2 * this.fxScale, FX_DEPTH, this.fxScale * skillFxScale(actor.attack?.skillId),
          Math.floor(now / fx.frameMs) % fx.frameCount);
      }
      if (actor.enlightenment && now < actor.enlightenment.untilMs) {
        const fx = sageSheets['arcane-enlightenment'];
        const age = now - (actor.enlightenment.untilMs - skillStatusEffect(SAGE.enlightenment).durationMs);
        overlay(`${key}-enlightenment`, fx, at.x, at.y, FX_DEPTH, this.fxScale * skillFxScale(SAGE.enlightenment),
          row * fx.frameCount + Math.floor(age / fx.frameMs) % fx.frameCount);
      }
      if (!actor.skillPower[SAGE.wisdom]) continue;
      const flare = Math.max(0, 1 - (now - (this.sageFlares.get(key) ?? -Infinity)) / 450);
      for (let rune = 0; rune < 3; rune++) {
        const angle = now * 0.002 + rune * Math.PI * 2 / 3;
        const lit = rune < (actor.arcaneWisdomCharges ?? 0);
        overlay(`${key}-rune-${rune}`, sageRune, at.x + Math.cos(angle) * 23 * this.fxScale,
          chest + Math.sin(angle) * 8 * this.fxScale, FX_DEPTH, (0.28 + flare * 0.17) * this.fxScale * skillFxScale(SAGE.wisdom), 3)
          .setTint(lit || flare > 0 ? 0x85e9ff : 0x6279a6).setAlpha(lit ? 1 : 0.25 + flare * 0.75);
      }
    }
    for (const z of enc.sanctifiedBastions ?? []) {
      if (now >= z.untilMs) continue;
      const at = project(enc.room.projection, z.center);
      const fx = FX.sanctifiedBastionZone;
      overlay(`bastion-zone-${z.id}`, fx, at.x, at.y, this.options.stormCircleDepth ?? -3980,
        this.fxScale * skillFxScale('crusader-sanctified-bastion'), Math.floor(now / fx.frameMs) % fx.frameCount);
    }
    for (const f of enc.lantern?.fields ?? []) {
      if (f.id !== 'necromancer-gravebind-field' || now >= f.last) continue;
      const at = project(enc.room.projection, f.at);
      const fx = FX.gravebindField;
      overlay(`gravebind-field-${f.attackId}`, fx, at.x, at.y, this.options.stormCircleDepth ?? -3970,
        this.fxScale * skillFxScale('necromancer-gravebind-field'), Math.floor(now / fx.frameMs) % fx.frameCount);
    }
    for (const z of enc.skyfallArrowstorms ?? []) {
      if (now >= z.untilMs) continue;
      const at = project(enc.room.projection, z.center);
      const fx = FX.skyfallTarget;
      overlay(`skyfall-target-${z.id}`, fx, at.x, at.y, this.options.stormCircleDepth ?? -3960,
        this.fxScale * skillFxScale('archer-skyfall-arrowstorm'), Math.floor(now / fx.frameMs) % fx.frameCount);
    }
    for (const [id, sprite] of this.sageOverlays) {
      if (marked.has(id)) continue;
      sprite.destroy();
      this.sageOverlays.delete(id);
    }
  }

  destroy(): void {
    this.soulBurstFx.destroy();
    this.clearDivineWards();
    this.clearSageOverlays();
    this.ultimateFx.clear();
    for (const a of this.anims) (a.container ?? a.sprite).destroy();
    for (const m of this.motes) m.sprite.destroy();
    for (const h of this.hail) h.sprite.destroy();
    this.anims = []; this.motes = []; this.hail = [];
    this.storms.clear(); this.shields.clear(); this.fencerMarks.clear();
    for (const sigil of this.serpentSigils.values()) sigil.graphics.destroy();
    this.serpentSigils.clear();
    this.voidVisual = undefined;
    this.warningTiles.clear();
  }
}
