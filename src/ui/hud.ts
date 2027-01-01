import { mountFieldController } from './fieldController';
import { isDevToolsEnabled, onAdminAccessChange } from './admin';
import { getSkillCombatConfig } from '../sim/combatSkills';
import { formatSkillCastTime, ultimateDetails } from '../sim/skillTree';
import { isUltimate, ultimateDurationMs } from '../sim/ultimateCombat';
import { ELEMENT_LABELS } from '../sim/elements';
import { elementLabelHtml, syncElementIcon } from './elementPill';
import { baseTroopId, combatPartyMember, mountPartyCards } from './partyCards';
import { mountPartySkillHud } from './partySkillHud';
import type { CryptScene } from '../game/CryptScene';
import { GRAVE_MARK_URL, HERO_SKINS, SKILL_ICONS, WEAPONS } from '../game/assets';
import type { Expedition } from '../game/expedition';
import type { ProgressionStore } from '../game/save';
import { defenseElement, SETUPS, troopHealth, type EncounterEvent } from '../sim/encounter';
import { DUNGEON_NAME, floorLabel, waveLabel } from '../sim/dungeon';
import { monsterCombatName } from '../sim/levelDifference';
import {
  getTroopProgress, respecSkills, setHidePartyCards, SKILL_RESPEC_COST, skillLevel, skillPrereqMet, upgradeSkill, xpToNext, type Progression,
} from '../sim/progression';
import { combatPowerBreakdown } from '../sim/combatPower';
import { formatSkillCooldown, formatSkillCost, isEmergencyRetreatSkill, isInnateSkill, SKILL_BY_ID, skillPowerPct, skillsForTroop } from '../sim/skills';
import { ENCHANT_PROCS } from '../sim/enchanting';
import { deriveStats, ROSTER } from '../sim/troops';

const names: Record<string, string> = {
  warden: 'Warden', wizard: 'Wizard', priest: 'Priest', bard: 'Bard', merchant: 'Merchant', rogue: 'Rogue',
  ninja: 'Ninja', brawler: 'Brawler', crusader: 'Crusader', gunner: 'Gunner', reaper: 'Reaper', dragoon: 'Dragoon', samurai: 'Samurai', alchemist: 'Alchemist', 'aegis-sage': 'Aegis Sage', archer: 'Archer', fencer: 'Fencer', skeleton: 'Skeleton',
};
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const fmt = (v: number) => Number(v.toFixed(2)).toString();

export function describeCombatEvent(e: EncounterEvent, nameOf: (id: string) => string = (id) => names[id] ?? id): string {
  const t = (e.t / 1000).toFixed(2).padStart(5, ' ');
  switch (e.type) {
    case 'arena-stun': return `${t}s  ${nameOf(e.target)} stunned for ${fmt(e.durationMs / 1000)} s`;
    case 'skill-activate': return `${t}s  ${nameOf(e.actor)} activates ${SKILL_BY_ID[e.skillId]?.name ?? e.skillId}`;
    case 'attack-start': return `${t}s  ${nameOf(e.attacker)} winds up (${e.facing.toUpperCase()}) #${e.attackId}`;
    case 'hit': {
      const lost = e.hpLost === e.damage ? `${e.damage}` : `${e.hpLost} (of ${e.damage})`;
      const crit = e.critical ? ' CRIT' : '';
      const el = e.element && e.elementPct !== undefined ? ` (${ELEMENT_LABELS[e.element]} ${e.elementPct}%)` : '';
      return `${t}s  ${nameOf(e.attacker)} hits ${nameOf(e.target)} for ${lost}${crit}${el} → ${e.hpAfter} HP #${e.attackId}`;
    }
    case 'dodge': return `${t}s  ${nameOf(e.target)} dodges ${nameOf(e.attacker)}`;
    case 'enchant-proc': return `${t}s  ${ENCHANT_PROCS[e.affix].name} · ${nameOf(e.target)}`;
    case 'death': return `${t}s  ${nameOf(e.actor)} falls`;
    case 'outcome': return `${t}s  ${e.winner === 'hero' ? 'Victory' : 'Troops defeated'}`;
    case 'left-room': return `${t}s  ${nameOf(e.actor)} leaves through the entrance`;
    case 'skill-cast': return `${t}s  ${nameOf(e.actor)} uses ${SKILL_BY_ID[e.skillId]?.name ?? e.skillId}`;
    case 'lantern-fx':
    case 'ultimate-fx': return '';
    case 'ultimate-end': return `${t}s  ${SKILL_BY_ID[e.skillId].name} ${e.cancelled ? 'ends early' : 'ends'}`;
    case 'ultimate-cost': return `${t}s  ${nameOf(e.actor)} takes ${e.amount} ${e.cost === 'drain' ? 'life drain' : 'redirected damage'}`;
    case 'mend-release': return `${t}s  ${nameOf(e.source)} sends Mend to ${nameOf(e.target)}`;
    case 'heal': return `${t}s  ${nameOf(e.target)} healed +${e.amount} → ${e.hpAfter} HP`;
    case 'shield': return `${t}s  ${nameOf(e.target)} shielded (${e.amount}) by ${SKILL_BY_ID[e.skillId]?.name ?? e.skillId}`;
    case 'void-singularity-windup': return `${t}s  ${nameOf(e.source)} prepares Void Singularity`;
    case 'void-singularity-open': return `${t}s  Void Singularity opens`;
    case 'void-singularity-collapse': return `${t}s  Void Singularity collapses`;
    case 'storm-windup': return `${t}s  Storm Rain sigil forms`;
    case 'storm-mark': return `${t}s  Storm Rain marks the ground`;
    case 'storm-volley': return `${t}s  Storm Rain volley ${e.volley + 1}`;
    case 'priest-blessing': return `${t}s  ${nameOf(e.source)} blesses the party`;
    case 'battle-song': return `${t}s  ${nameOf(e.source)} rallies ${e.targets.length} allies with Battle Song`;
    case 'discord-debuff': return `${t}s  ${nameOf(e.target)} weakened by Discord`;
    case 'appraise-mark': return `${t}s  ${nameOf(e.source)} appraises ${nameOf(e.target)} (+${e.bonusPct}% dmg taken)`;
    case 'coin-burst': return `${t}s  ${nameOf(e.source)} stuns ${nameOf(e.target)} with Coin Burst`;
    case 'freeze': return `${t}s  ${nameOf(e.target)} is frozen`;
    case 'youmuu-wake':
    case 'youmuu-spin':
    case 'youmuu-impact':
    case 'youmuu-contact':
    case 'new-skill-fx':
    case 'sword-slash-release':
    case 'sword-slash-contact': return '';
    case 'divine-ward-block': return `${t}s  Divine Retribution blocks ${e.prevented} ranged damage for ${nameOf(e.target)}`;
    case 'greed-combat-hit': return e.stunUntilMs === undefined ? '' : `${t}s  ${nameOf(e.source)} stuns ${nameOf(e.target)} with Greed is Good`;
    case 'greed-pop': return `${t}s  ${nameOf(e.source)} triggers Greed is Good (+${e.bonusMarks} Marks)`;
    case 'evasion': return `${t}s  ${nameOf(e.actor)} activates Evasion`;
    case 'smoke-veil': return `${t}s  ${nameOf(e.actor)} vanishes in Smoke Veil`;
    case 'bleed-tick': return `${t}s  ${nameOf(e.target)} bleeds for ${e.damage} → ${e.hpAfter} HP`;
    case 'spinning-kick': return `${t}s  ${nameOf(e.actor)} unleashes Spinning Kick`;
    case 'counter-stance': return `${t}s  ${nameOf(e.actor)} counters ${nameOf(e.target)}`;
    case 'enrage-call': return `${t}s  ${nameOf(e.source)} taunts ${e.targets.length} foes with Enrage Call`;
    case 'buckshot-blast': return `${t}s  ${nameOf(e.source)} fires Buckshot Blast`;
    case 'gunner-backstep-fire': return `${t}s  ${nameOf(e.source)} fires Backstep Shot`;
    case 'quick-reload': return `${t}s  ${nameOf(e.actor)} triggers Quick Reload`;
    case 'trigger-rush-cast': return `${t}s  ${nameOf(e.actor)} activates ${e.empowered ? 'Empowered ' : ''}Trigger Rush`;
    case 'trigger-rush-followup': return `${t}s  ${nameOf(e.source)} fires rapid Trigger Rush shot at ${nameOf(e.target)}`;
    case 'deadeye-aim': return `${t}s  ${nameOf(e.source)} locks Deadeye Cannon onto ${nameOf(e.target)}`;
    case 'deadeye-fire': return `${t}s  ${nameOf(e.source)} fires ${e.empowered ? 'Empowered ' : ''}Deadeye Cannon at ${nameOf(e.target)}`;
    case 'withering-brand-cast': return `${t}s  ${nameOf(e.source)} brands ${e.targets.length} foes with Withering Brand`;
    case 'gravebind-field-spawn': return `${t}s  ${nameOf(e.source)} summons Gravebind Field`;
    case 'soulbound-legion-cast': return `${t}s  ${nameOf(e.actor)} invokes ${e.empowered ? 'Empowered ' : ''}Soulbound Legion`;
    case 'necromancer-decay-tick': return '';
    case 'grim-momentum': return `${t}s  ${nameOf(e.actor)} triggers Grim Momentum`;
    case 'death-arrival-start':
    case 'death-arrival-slash':
    case 'blood-pact': return '';
    case 'blood-harvest': return `${t}s  ${nameOf(e.source)} sweeps Blood Harvest`;
    case 'crimson-eclipse': return `${t}s  ${nameOf(e.source)} unleashes Crimson Eclipse`;
    case 'frozen-harvest': return `${t}s  ${nameOf(e.source)} triggers Frozen Harvest`;
    case 'blood-dominion': return `${t}s  ${nameOf(e.source)} opens Blood Dominion (${fmt(e.durationMs / 1000)}s)`;
    case 'sanctuary-aegis': return `${t}s  ${nameOf(e.source)} reinforces ${nameOf(e.target)} with Sanctuary Aegis`;
    case 'eternal-sanctuary': return `${t}s  ${nameOf(e.source)} raises Eternal Sanctuary (${fmt(e.durationMs / 1000)}s)`;
    case 'alchemical-overreaction': return `${t}s  ${nameOf(e.source)} triggers Alchemical Overreaction`;
    case 'grand-reaction-mark': return `${t}s  ${nameOf(e.source)} primes ${nameOf(e.target)} for Grand Catalytic Reaction`;
    case 'grand-reaction-blast': return `${t}s  ${nameOf(e.source)} detonates Grand Catalytic Reaction`;
    case 'frostveil-ricochet': return `${t}s  ${nameOf(e.source)} ricochets Frostveil arrow to ${nameOf(e.target)}`;
    case 'celestial-arrowfall': return `${t}s  ${nameOf(e.source)} calls Celestial Arrowfall (${fmt(e.durationMs / 1000)}s)`;
    case 'harmonic-resonance': return `${t}s  ${nameOf(e.source)} resonates with Harmonic Resonance`;
    case 'eternal-symphony': return `${t}s  ${nameOf(e.source)} opens Eternal Symphony (${fmt(e.durationMs / 1000)}s)`;
    case 'relentless-combination': return `${t}s  ${nameOf(e.source)} lands Relentless Combination on ${nameOf(e.target)}`;
    case 'titans-final-impact': return `${t}s  ${nameOf(e.source)} unleashes Titan's Final Impact`;
    case 'dawnbreakers-protection': return `${t}s  ${nameOf(e.source)} shields ${nameOf(e.target)} with Dawnbreaker's Protection`;
    case 'divine-bastion': return `${t}s  ${nameOf(e.source)} raises Divine Bastion (${fmt(e.durationMs / 1000)}s)`;
    case 'permafrost-shatter': return `${t}s  ${nameOf(e.source)} triggers Permafrost Shatter`;
    case 'boreal-collapse': return `${t}s  ${nameOf(e.source)} triggers Boreal Collapse`;
    case 'dragons-piercing-fang': return `${t}s  ${nameOf(e.source)} thrusts Dragon's Piercing Fang`;
    case 'sovereign-dragonfall': return `${t}s  ${nameOf(e.source)} summons Sovereign Dragonfall`;
    case 'primordial-forest': return `${t}s  ${nameOf(e.source)} grows Primordial Forest (${fmt(e.durationMs / 1000)}s)`;
    case 'glacial-riposte': return `${t}s  ${nameOf(e.source)} strikes Glacial Riposte on ${nameOf(e.target)}`;
    case 'thousandfold-execution': return `${t}s  ${nameOf(e.source)} lands Thousandfold Execution on ${nameOf(e.target)}`;
    case 'overclocked-barrage': return `${t}s  ${nameOf(e.source)} fires Overclocked Barrage at ${nameOf(e.target)}`;
    case 'sovereign-artillery': return `${t}s  ${nameOf(e.source)} drops Sovereign Artillery`;
    case 'golden-crushing-blow': return `${t}s  ${nameOf(e.source)} triggers Golden Crushing Blow`;
    case 'bullion-cataclysm': return `${t}s  ${nameOf(e.source)} unleashes Bullion Cataclysm`;
    case 'contagion-of-the-fallen': return `${t}s  ${nameOf(e.source)} spreads Contagion of the Fallen`;
    case 'covenant-of-the-abyss': return `${t}s  ${nameOf(e.source)} opens Covenant of the Abyss (${fmt(e.durationMs / 1000)}s)`;
    case 'eclipse-shuriken-storm': return `${t}s  ${nameOf(e.source)} unleashes Eclipse Shuriken Storm`;
    case 'sunpetal-grace': return `${t}s  ${nameOf(e.source)}'s Sunpetal Grace heals ${nameOf(e.target)}`;
    case 'seraphic-sanctuary': return `${t}s  ${nameOf(e.source)} raises Seraphic Sanctuary (${fmt(e.durationMs / 1000)}s)`;
    case 'venomfang-rupture': return `${t}s  ${nameOf(e.source)} triggers Venomfang Rupture on ${nameOf(e.target)}`;
    case 'nightshade-massacre': return `${t}s  ${nameOf(e.source)} strikes Nightshade Massacre on ${nameOf(e.target)}`;
    case 'emberglass-retaliation': return `${t}s  ${nameOf(e.source)} triggers Emberglass Retaliation on ${nameOf(e.target)}`;
    case 'sovereigns-judgment': return `${t}s  ${nameOf(e.source)} unleashes Sovereign's Judgment`;
    case 'cinderheart-cataclysm': return `${t}s  ${nameOf(e.source)} triggers Cinderheart Cataclysm`;
    case 'astral-convergence': return `${t}s  ${nameOf(e.source)} triggers Astral Convergence (${e.element})`;
    case 'moon-slice': return `${t}s  ${nameOf(e.source)} unleashes Moon Slice`;
    case 'shuriken-sparks-burst': return `${t}s  ${nameOf(e.source)} detonates Shuriken Sparks`;
    case 'shadow-clone-summon': return `${t}s  ${nameOf(e.actor)} summons 2 Shadow Clones`;
    case 'shadow-clone-echo': return `${t}s  ${nameOf(e.source)}'s Shadow Clones echo strike on ${nameOf(e.target)}`;
    case 'thunder-seal-cast': return `${t}s  ${nameOf(e.source)} marks ${nameOf(e.target)} with Thunder Seal`;
    case 'thunder-seal-reaction': return `${t}s  ${nameOf(e.source)} triggers ${e.kind === 'overload' ? 'Overload' : 'Shadow Discharge'} on ${nameOf(e.target)}`;
    case 'meteor-knuckle': return `${t}s  ${nameOf(e.source)} unleashes Meteor Knuckle (${e.stacks} Momentum)`;
    case 'iron-reversal-stance': return `${t}s  ${nameOf(e.actor)} enters Iron Reversal stance`;
    case 'iron-reversal-counter': return `${t}s  ${nameOf(e.actor)} parries and counters ${nameOf(e.target)} with Iron Reversal`;
    case 'comet-drive': return `${t}s  ${nameOf(e.source)} lunges with ${e.empowered ? 'Empowered ' : ''}Comet Drive`;
    case 'covenant-cast': return `${t}s  ${nameOf(e.actor)} raises Guardian's Covenant`;
    case 'covenant-intercept': return `${t}s  ${nameOf(e.crusader)} intercepts ${e.amount} damage for ${nameOf(e.ally)}`;
    case 'aegis-reprisal': return `${t}s  ${nameOf(e.source)} slams down with Aegis Reprisal`;
    case 'sanctified-bastion-zone': return `${t}s  ${nameOf(e.source)} consecrates a Sanctified Bastion`;
    case 'sanctified-bastion-pulse': return `${t}s  ${nameOf(e.source)}'s Sanctified Bastion pulses (#${e.pulseIndex + 1})`;
    case 'bullet-rain': return `${t}s  ${nameOf(e.source)} fires Bullet Rain`;
    case 'charging-wave': return `${t}s  ${nameOf(e.source)} unleashes Charging Wave`;
    case 'sanctuary-field': return `${t}s  ${nameOf(e.source)} projects Sanctuary healing field`;
    case 'resonant-chord': return `${t}s  ${nameOf(e.source)} strums Resonant Chord`;
    case 'tempo-break-cast': return `${t}s  ${nameOf(e.source)} disrupts enemy tempo with Tempo Break`;
    case 'greataxe-cleave': return `${t}s  ${nameOf(e.source)} swings Greataxe Cleave`;
    case 'fan-of-knives': return `${t}s  ${nameOf(e.source)} throws Fan of Knives`;
    case 'shield-slam': return `${t}s  ${nameOf(e.source)} slams with Shield Slam`;
    case 'wave-cleared': return `${t}s  Wave ${e.wave + 1} cleared`;
    case 'wave-start': return `${t}s  Wave ${e.wave + 1} enters`;
    case 'archer-volley': return `${t}s  ${nameOf(e.source)} fires Volley`;
    case 'skyfall-arrowstorm-start': return `${t}s  ${nameOf(e.source)} calls down Skyfall Arrowstorm`;
    case 'skyfall-arrowstorm-wave': return '';
    case 'horizon-piercer-hit': return `${t}s  ${nameOf(e.source)}'s Horizon Piercer pierces ${nameOf(e.target)}${e.longshot ? ' (Longshot)' : ''}`;
    case 'predators-tether': return `${t}s  ${nameOf(e.source)} tethers ${nameOf(e.target)}${e.rooted ? ' (Rooted)' : ''}`;
    case 'lantern-bulwark-cast': return `${t}s  ${nameOf(e.source)} unleashes Lantern Bulwark${e.taunted.length ? ` (taunts ${e.taunted.length})` : ''}`;
    case 'oathblade-flurry': return `${t}s  ${nameOf(e.source)} slashes with Oathblade Flurry${e.refundMs ? ' (-2s Sword Slash CD)' : ''}`;
    case 'stillwater-draw-cast': return `${t}s  ${nameOf(e.actor)} enters Stillwater Draw stance`;
    case 'archer-quickstep': return `${t}s  ${nameOf(e.actor)} retreats with Quickstep`;
    case 'archer-pinned': return `${t}s  ${nameOf(e.target)} is slowed`;
    case 'archer-marked': return `${t}s  ${nameOf(e.target)} is marked`;
    case 'dragonrend-sweep': return `${t}s  ${nameOf(e.source)} unleashes Dragonrend Sweep`;
    case 'piercing-skewer': return `${t}s  ${nameOf(e.source)} thrusts Piercing Skewer`;
    case 'skyward-takeoff': return `${t}s  ${nameOf(e.source)} takes off for Skyward Leap`;
    case 'skyward-descent': return `${t}s  ${nameOf(e.source)} dives for Skyward Leap`;
    case 'skyward-leap': return `${t}s  ${nameOf(e.source)} lands Skyward Leap`;
    case 'dragon-fang-charge':
    case 'dragon-fang-thrust':
    case 'dragons-spirit': return '';
    case 'tailwind-stride': return `${t}s  ${nameOf(e.actor)} gains Tailwind Stride`;
    case 'triple-slash': return `${t}s  ${nameOf(e.source)} spins with Triple Slash`;
    case 'death-mark': return `${t}s  ${nameOf(e.source)} marks ${nameOf(e.target)}`;
    case 'iaido-charge': return `${t}s  ${nameOf(e.source)} charges Crimson Iaido`;
    case 'iaido-slashes': return `${t}s  Crimson Iaido cuts through its target`;
    case 'iaido-dash': return `${t}s  ${nameOf(e.source)} dashes`;
    case 'crimson-iaido': return `${t}s  ${nameOf(e.source)} releases Crimson Iaido`;
    case 'blade-rhythm': return `${t}s  ${nameOf(e.actor)} gains Blade Rhythm`;
    case 'heartseeker-cut': return `${t}s  ${nameOf(e.actor)} triggers Heartseeker on ${nameOf(e.target)}`;
    case 'impale-glint': return `${t}s  ${nameOf(e.actor)} triggers Impale on ${nameOf(e.target)}`;
    case 'miasma-pool': return `${t}s  ${nameOf(e.source)} spreads a Miasma Pool`;
    case 'emergency-retreat-fx':
    case 'guardian-angel':
    case 'killing-intent':
    case 'killing-intent-hit':
    case 'catalytic-impact':
    case 'experimental-elixir': return '';
    case 'tonic-burst': return `${t}s  ${nameOf(e.source)} splashes ${nameOf(e.target)} with a tonic`;
    case 'volatile-impact': return `${t}s  ${nameOf(e.source)}'s Volatile Flask bursts on ${nameOf(e.target)}`;
    case 'volatile-brew': return `${t}s  ${nameOf(e.source)}'s Volatile Brew erupts`;
    case 'alchemical-haste': return `${t}s  ${nameOf(e.actor)} gains Alchemical Haste`;
    case 'fencer-exposed': return `${t}s  ${nameOf(e.target)} is Exposed to ${nameOf(e.source)}`;
    case 'fencer-precision': return '';
    case 'fencer-parry': return `${t}s  ${nameOf(e.actor)} parries ${nameOf(e.attacker)}`;
    case 'blade-reversal-block': return `${t}s  ${nameOf(e.actor)} blocks with Blade Reversal`;
    case 'blade-reversal-slashes': return '';
    case 'fencer-riposte-guard': return `${t}s  ${nameOf(e.actor)} guards against ${nameOf(e.attacker)}`;
    case 'fencer-riposte-block': return `${t}s  ${nameOf(e.actor)} turns aside ${nameOf(e.attacker)}'s blow`;
    case 'fencer-riposte-counter': return `${t}s  ${nameOf(e.actor)} ${e.landed ? 'counters' : 'counters, out of reach of'} ${nameOf(e.target)}`;
    case 'fencer-lunge': return `${t}s  ${nameOf(e.source)} lunges`;
    case 'feint-afterimage':
    case 'feint-thrust': return '';
    case 'fencer-en-garde': return `${t}s  ${nameOf(e.actor)} takes En Garde`;
    case 'fencer-refund': return `${t}s  ${SKILL_BY_ID[e.skillId]?.name ?? e.skillId} cooldown −${fmt(e.ms / 1000)} s`;
    case 'sage-release': return e.empowered ? `${t}s  ${nameOf(e.source)} empowers ${SKILL_BY_ID[e.skillId]?.name}` : '';
    case 'mana-restore': return `${t}s  ${nameOf(e.actor)} regains ${Number(e.amount.toFixed(1))} MP from Aether Recovery`;
    case 'mystic-resistance': return '';
    case 'cast-release': return `${t}s  ${nameOf(e.caster)} ${e.gunnerShot || e.archerShot ? 'fires' : e.sageShot ? 'casts' : 'releases a fireball'} at ${nameOf(e.target)} #${e.attackId}`;
    case 'serpent-windup': return `${t}s  Basilisk prepares ${e.element === 'fire' ? 'Fire Breath' : 'Ice Cone'} #${e.attackId}`;
    case 'serpent-release': return `${t}s  Basilisk releases ${e.element === 'fire' ? 'Fire Breath' : 'Ice Cone'} #${e.attackId}`;
    case 'kharok-rupture-mark': return `${t}s  ${nameOf(e.source)} telegraphs Solar Rupture`;
    case 'kharok-rupture-erupt': return `${t}s  ${nameOf(e.source)} unleashes Solar Rupture`;
    case 'mycelion-bloom-mark': return `${t}s  ${nameOf(e.source)} telegraphs Sporefall Bloom`;
    case 'mycelion-bloom-erupt': return `${t}s  ${nameOf(e.source)} unleashes Sporefall Bloom`;
    case 'vaelthorn-pyre-mark': return `${t}s  ${nameOf(e.source)} telegraphs Amber-Pyre Rupture`;
    case 'vaelthorn-pyre-erupt': return `${t}s  ${nameOf(e.source)} unleashes Amber-Pyre Rupture`;
    case 'absolute-zero-windup': return `${t}s  ${nameOf(e.source)} channels Absolute Zero`;
    case 'absolute-zero-impact': return `${t}s  Absolute Zero erupts`;
    case 'absolute-zero-thaw': return `${t}s  ${nameOf(e.target)} breaks free of the ice`;
    case 'vharok-windup': return `${t}s  ${nameOf(e.source)} telegraphs ${e.skillId}`;
    case 'vharok-impact': return `${t}s  ${nameOf(e.source)} unleashes ${e.skillId}`;
    case 'vharok-phase-transition': return `${t}s  ${nameOf(e.source)} triggers Abyss Unbound`;
    case 'skarr-shatter-mark': return `${t}s  ${nameOf(e.source)} telegraphs Glacial Shatter`;
    case 'skarr-shatter-erupt': return `${t}s  ${nameOf(e.source)} unleashes Glacial Shatter`;
    case 'warning-tiles': return `${t}s  ${nameOf(e.source)} telegraphs AoE (${e.cells.length} tiles)`;
    case 'projectile-expire': return e.reason === 'contact'
      ? `${t}s  Projectile #${e.projectileId} lands`
      : `${t}s  Projectile #${e.projectileId} fizzles (${e.reason})`;
  }
}

export interface HudOptions {
  scene: CryptScene;
  expedition: Expedition;
  store: ProgressionStore;
  onZoom: (zoom: number | 'auto') => void;
}

export function mountHud(root: HTMLElement, { scene, expedition, store, onZoom }: HudOptions): void {
  const qaSetups = SETUPS.map((s) => `<option value="${s.id}">${s.label}</option>`).join('');
  root.innerHTML = `
    <div class="game-hud">
      <div class="fighter">
        <div class="portrait player" id="portrait" aria-hidden="true"></div>
        <div class="fighter-data">
          <div class="health-label"><strong id="hero-name"></strong><span id="hero-hp"></span></div>
          <div class="combat-power" id="combat-power">CP: 0</div>
          <div class="bar hero" id="hero-bar" role="meter" aria-valuemin="0"><i></i></div>
          <span id="troop-count" class="troop-count"></span>
        </div>
      </div>
      <div class="location">
        <strong id="dungeon"></strong>
        <div id="crypt-wave-bar" class="crypt-wave-bar" role="progressbar" aria-label="Waves cleared" aria-valuemin="0" aria-valuemax="3" hidden>
          <i></i><i></i><i></i>
        </div>
        <span id="run-state"></span>
        <div id="boss" class="boss" hidden>
          <div class="boss-label"><strong class="element-label"><img class="element-icon" id="boss-element" width="16" height="16" alt="" hidden><span id="boss-name"></span></strong><span id="boss-hp"></span></div>
          <div class="bar boss" id="boss-bar" role="meter" aria-valuemin="0"><i></i></div>
        </div>
        <span id="announce" class="sr-only" role="status" aria-live="polite"></span>
      </div>
      <div class="hud-tools">
        <div class="wallet" id="wallet">
          <img src="${GRAVE_MARK_URL}" width="29" height="29" alt="">
          <div><strong id="marks">0</strong><small>Grave Marks</small></div>
        </div>
        <button id="pause" type="button" aria-pressed="false">Pause</button>
        <button id="skill-mode-toggle" class="skill-mode-btn is-auto" type="button" aria-pressed="false" title="Switch all party skills between Automode and Manual">
          <span class="mode-dot" aria-hidden="true"></span>
          <span class="mode-label">AUTOMODE</span>
        </button>
        <button id="skills-toggle" class="highlight" type="button" aria-haspopup="dialog">Skill Troops</button>
      </div>
    </div>
    <div class="xp-line">
      <strong id="level">Level 1</strong>
      <div class="bar xp" id="xp-bar" role="meter" aria-label="Experience toward next level" aria-valuemin="0"><i></i></div>
      <span id="xp-copy"></span>
    </div>
    <dialog id="skills-modal" class="dungeon-dialog skills-dialog" aria-labelledby="skills-title">
      <div class="scroll-sheet">
      <div class="skills-header">
        <div>
          <h2 id="skills-title">Skill Troops</h2>
          <p class="skills-subtitle">Unlock and upgrade troop abilities using Skill Points earned on level-up.</p>
        </div>
        <button id="skills-close" class="skills-close" type="button" aria-label="Close Skill Troops">×</button>
      </div>
      <div class="skills-wallet" aria-label="Skill points">
        <div class="crystal-pill" title="Available Skill Points for selected character"><strong id="skills-sp">0</strong><span>Skill Points</span></div>
        <button id="skills-respec" type="button" class="highlight">Reset Skills (${SKILL_RESPEC_COST} Gold)</button>
        <span id="skills-notice" class="notice" role="status" aria-live="polite"></span>
      </div>
      <div class="skills-tabs" id="skills-tabs" role="tablist" aria-label="Troops"></div>
      <div class="skills-panel-body">
        <div class="section-heading">
          <h3 id="skills-troop-heading">Lantern Warden</h3>
          <span id="skills-troop-summary" class="points"></span>
        </div>
        <ul id="skills-list" class="skills-list"></ul>
      </div>
      <div class="skills-footer">
        <p class="muted small">Basic attacks are fixed at Lv 1. Each level grants +1 Skill Point.</p>
        <button id="skills-done" type="button">Close</button>
      </div>
      </div>
    </dialog>
    <details id="qa"${isDevToolsEnabled() ? '' : ' hidden'}>
      <summary>Animation QA</summary>
      <div class="hud-row">
        <button id="replay" type="button">Replay</button>
        <label>Encounter <select id="setup">${qaSetups}</select></label>
        <button id="expedition" type="button">Back to expedition</button>
        <label>Hero skin
          <select id="skin">${HERO_SKINS.map((s) => `<option value="${s.id}">${s.label}</option>`).join('')}</select>
        </label>
      </div>
      <div class="hud-row">
        <label>Speed
          <select id="speed">
            <option value="0.1">0.1×</option><option value="0.25">0.25×</option><option value="0.5">0.5×</option>
            <option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option>
          </select>
        </label>
        <button id="step" type="button" disabled>Step</button>
        <label>Weapon
          <select id="weapon">${WEAPONS.map((w) => `<option value="${w.id}">${w.label}</option>`).join('')}</select>
        </label>
        <label>Zoom
          <select id="zoom"><option value="auto">Auto</option><option value="1">1×</option><option value="2">2×</option><option value="3">3×</option></select>
        </label>
        <label class="check"><input type="checkbox" id="debug" /> Grid &amp; anchors</label>
      </div>
      <p class="muted small">Replay and QA encounters never award Grave Marks.</p>
      <pre id="log" aria-label="Combat log"></pre>
    </details>`;

  const $ = <T extends HTMLElement>(id: string) => (root.querySelector<T>(`#${id}`) ?? document.getElementById(id)) as T;
  const pauseBtn = $<HTMLButtonElement>('pause');
  const skillModeBtn = $<HTMLButtonElement>('skill-mode-toggle');
  const stepBtn = $<HTMLButtonElement>('step');
  const skillsBtn = $<HTMLButtonElement>('skills-toggle');
  const skillsModal = $<HTMLDialogElement>('skills-modal');

  // ---- controls ----
  pauseBtn.addEventListener('click', () => {
    scene.paused = !scene.paused;
    pauseBtn.textContent = scene.paused ? 'Resume' : 'Pause';
    pauseBtn.setAttribute('aria-pressed', String(scene.paused));
    stepBtn.disabled = !scene.paused;
    renderFight();
  });
  skillModeBtn.addEventListener('click', () => {
    const next = scene.skillMode === 'auto' ? 'manual' : 'auto';
    scene.setSkillMode(next);
  });
  // ---- Skill Troops modal ----
  let selectedSkillTroop = ROSTER[0].id;
  let skillsOpener: HTMLElement | null = null;
  let skillUpgradePending = false;

  skillsModal.addEventListener('close', () => {
    const target = skillsOpener;
    skillsOpener = null;
    if (target?.isConnected && !(target as HTMLButtonElement).disabled && target.offsetParent !== null) target.focus();
  });
  skillsModal.addEventListener('click', (e) => {
    if (e.target === skillsModal) skillsModal.close();
  });
  function openSkillsModal(event?: Event): void {
    if (document.getElementById('troops-modal')) {
      window.dispatchEvent(new CustomEvent('open-troops-panel', { detail: { tab: 'skills' } }));
      return;
    }
    skillsOpener = (event?.currentTarget as HTMLElement | undefined) ?? (document.activeElement as HTMLElement | null);
    setText($('skills-notice'), '');
    renderSkillsModal(store.state);
    if (!skillsModal.open) skillsModal.showModal();
  }
  skillsBtn.addEventListener('click', openSkillsModal);
  $('skills-close').addEventListener('click', () => skillsModal.close());
  $('skills-done').addEventListener('click', () => skillsModal.close());

  $('skills-tabs').addEventListener('click', (e) => {
    const tab = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-skill-troop]');
    if (!tab) return;
    selectedSkillTroop = tab.dataset.skillTroop!;
    setText($('skills-notice'), '');
    renderSkillsModal(store.state);
  });

  $('skills-list').addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-skill-upgrade]');
    if (!btn || btn.disabled || skillUpgradePending) return;
    const skillId = btn.dataset.skillUpgrade!;
    skillUpgradePending = true;
    btn.disabled = true;
    try {
      const r = await store.commit((p) => upgradeSkill(p, skillId));
      if (!r.ok) {
        setText($('skills-notice'), r.reason === 'max-level'
          ? 'Skill is already at maximum level.'
          : r.reason === 'prerequisite-not-met'
            ? 'Prerequisite skill level not met.'
            : 'Not enough Skill Points.');
      } else {
        setText($('skills-notice'), r.newLevel === 1 ? 'Skill unlocked!' : `Upgraded to Lv ${r.newLevel}!`);
      }
    } finally {
      skillUpgradePending = false;
      renderProgress();
    }
  });
  $('skills-respec').addEventListener('click', async () => {
    if (skillUpgradePending) return;
    skillUpgradePending = true;
    try {
      const r = await store.commit((p) => respecSkills(p, selectedSkillTroop));
      if (!r.ok) {
        setText($('skills-notice'), r.reason === 'insufficient-gold'
          ? `Need ${SKILL_RESPEC_COST} Gold to reset.`
          : 'No allocated skills to reset.');
      } else {
        setText($('skills-notice'), `Skills reset! ${r.skillPoints} Skill Points restored.`);
      }
    } finally {
      skillUpgradePending = false;
      renderProgress();
    }
  });

  onAdminAccessChange((isAdmin) => {
    $('qa').hidden = !isAdmin;
  });
  $('replay').addEventListener('click', () => {
    if (!isDevToolsEnabled()) return;
    expedition.startQa($<HTMLSelectElement>('setup').value);
  });
  $('setup').addEventListener('change', (e) => {
    if (!isDevToolsEnabled()) return;
    if (!expedition.startQa((e.target as HTMLSelectElement).value)) (e.target as HTMLSelectElement).value = scene.setupId;
  });
  $('expedition').addEventListener('click', () => expedition.startRun());
  $('skin').addEventListener('change', (e) => {
    scene.setSkin((e.target as HTMLSelectElement).value);
    $<HTMLSelectElement>('weapon').value = scene.weapon.id;
    renderPortrait();
  });
  $('speed').addEventListener('change', (e) => { scene.speed = Number((e.target as HTMLSelectElement).value); });
  stepBtn.addEventListener('click', () => scene.stepOnce());
  $('weapon').addEventListener('change', (e) => scene.setWeapon((e.target as HTMLSelectElement).value));
  $('debug').addEventListener('change', (e) => scene.setDebug((e.target as HTMLInputElement).checked));
  $('zoom').addEventListener('change', (e) => {
    const v = (e.target as HTMLSelectElement).value;
    onZoom(v === 'auto' ? 'auto' : Number(v));
  });

  const stageEl = document.getElementById('stage')!;

  // ---- rendering ----
  const setText = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };
  const setBar = (el: HTMLElement, value: number, max: number, label: string) => {
    el.setAttribute('aria-valuemax', String(max));
    el.setAttribute('aria-valuenow', String(value));
    el.setAttribute('aria-label', label);
    (el.firstElementChild as HTMLElement).style.width = `${max > 0 ? Math.round((value / max) * 100) : 0}%`;
  };

  function renderPortrait(): void {
    // The player, not a single hero: name and initial from the saved profile.
    const name = store.state.playerName;
    setText($('hero-name'), name);
    setText($('portrait'), name.slice(0, 1).toUpperCase());
  }

  function renderProgress(p: Progression = store.state): void {
    const cp = combatPowerBreakdown(p);
    const cpEl = $('combat-power');
    const buffSuffix = cp.buffDelta > 0 ? ` (+${cp.buffDelta.toLocaleString()})` : '';
    setText(cpEl, `CP: ${cp.total.toLocaleString()}${buffSuffix}`);
    cpEl.title = `Stats: ${cp.stats.toLocaleString()} · Gear/Cards: ${cp.gearEffects.toLocaleString()} · Skills: ${cp.skills.toLocaleString()} · Rank: ${cp.adventurerRank.toLocaleString()}${cp.buffDelta > 0 ? ` · Alchemy Buff: +${cp.buffDelta.toLocaleString()}` : ''}`;
    setText($('marks'), String(p.marks));
    $('wallet').setAttribute('aria-label', plural(p.marks, 'Grave Mark'));
    const tp = getTroopProgress(p, p.activeParty[0]);
    const need = xpToNext(tp.level);
    setText($('level'), `Level ${tp.level}`);
    setText($('xp-copy'), `${tp.xp} / ${need} XP`);
    setBar($('xp-bar'), tp.xp, need, `Experience toward level ${tp.level + 1}`);
    renderSkillsModal(p);
  }

  function renderSkillsModal(p: Progression): void {
    const skillTroops = ROSTER.filter((t) => skillsForTroop(t.id).length > 0);
    if (!skillTroops.some((t) => t.id === selectedSkillTroop) && skillTroops[0]) {
      selectedSkillTroop = skillTroops[0].id;
    }

    $('skills-tabs').innerHTML = skillTroops.map((t) => {
      const list = skillsForTroop(t.id).filter((s) => s.enabled);
      const totalLv = list.reduce((sum, s) => sum + skillLevel(p, s.id), 0);
      const maxLv = list.reduce((sum, s) => sum + s.maxLevel, 0);
      const sp = getTroopProgress(p, t.id).unspentSkillPoints;
      const active = t.id === selectedSkillTroop;
      const label = t.id === 'archer' ? 'Archer' : t.name;
      return `<button type="button" role="tab" class="skills-tab${active ? ' highlight' : ''}" data-skill-troop="${t.id}" aria-selected="${active}">
        <span class="skills-tab-name">${label}${sp > 0 ? ` (${sp} SP)` : ''}</span>
        <span class="skills-tab-meta">${t.role[0].toUpperCase()}${t.role.slice(1)} · Lv ${totalLv}/${maxLv}</span>
      </button>`;
    }).join('');

    const currentTroop = skillTroops.find((t) => t.id === selectedSkillTroop) ?? skillTroops[0];
    if (!currentTroop) return;
    const tp = getTroopProgress(p, currentTroop.id);
    setText($('skills-sp'), String(tp.unspentSkillPoints));
    const troopTitle = currentTroop.name;
    const derived = deriveStats(currentTroop, tp.attributes, p.equipped[currentTroop.id],
      p.customEquipStats, p.itemTemper, p, tp.level);
    const troopSkills = skillsForTroop(currentTroop.id).filter((s) => s.enabled);
    const totalLv = troopSkills.reduce((sum, s) => sum + skillLevel(p, s.id), 0);
    const maxLv = troopSkills.reduce((sum, s) => sum + s.maxLevel, 0);
    const hasAllocated = troopSkills.some((s) => !isInnateSkill(s) && skillLevel(p, s.id) > 0);
    const respecBtn = $<HTMLButtonElement>('skills-respec');
    respecBtn.disabled = !hasAllocated || p.gold < SKILL_RESPEC_COST || skillUpgradePending;
    setText($('skills-troop-heading'), troopTitle);
    setText($('skills-troop-summary'), `${troopSkills.length} skills · Lv ${totalLv} / ${maxLv} · ${tp.unspentSkillPoints} SP`);

    $('skills-list').innerHTML = troopSkills.map((s) => {
      const lvl = skillLevel(p, s.id);
      const combat = getSkillCombatConfig(s.id);
      const range = combat?.range ?? derived.range;
      const spread = combat?.spread;
      const targeting = s.kind === 'passive' ? '' : [
        range === 0 ? 'Self' : `${range} tile range`,
        s.id === 'gunner-death-carousel' ? '4-tile moving radius' : s.id === 'reaper-last-reaping' ? '4-tile radius' : (s.id === 'rogue-thousand-cuts' || s.id === 'fencer-starpoint-constellation') ? '3.5-tile radius' : s.id === 'archer-gale-prism-barrage' ? '8 × 3 tile piercing fan' : s.id === 'ninja-phantom-clone-ambush' ? '4-tile clone ambush' : s.id === 'dragoon-twin-breath-cataclysm' ? '7 × 4 tile twin breath' : s.id === 'priest-seraphim-sanctuary' ? '4.5-tile sanctuary' : s.id === 'druid-briar-thorn-maelstrom' ? '4.5-tile thorn maelstrom' : s.id === 'crusader-grand-cross-cathedral' ? '4.5-tile Grand Cross' : s.id === 'aegis-sage-runic-convergence' ? '4.5-tile tri-elemental astrolabe' : s.id === 'necromancer-abyssal-damnation' ? '4-tile shadow pool · 1.5-tile pull' : s.id === 'cryomancer-glacial-cataclysm' ? '5-tile snowflake formation' : s.id === 'warden-trinity-severance' ? '3t / 3.5t sweeps · 5t 120° crescent' : s.id === 'wizard-heavens-wrath' ? '4.5-tile thunderstorm' : s.id === 'merchant-runaway-fortune' ? '2.5-tile cart · 3-tile blast' : s.id === 'brawler-heaven-shattering-fist' ? '1.5, 2.5, 4 tile shockwaves' : s.id === 'alchemist-catastrophic-reaction' ? 'Up to 3.5 tile radius' : spread ? `${Number(spread.width.toFixed(2))} × ${Number(spread.length.toFixed(2))} tile spread` : '',
        combat?.critical ? 'Can crit' : '',
        s.ultimate && combat?.element ? elementLabelHtml(combat.element) : '',
      ].filter(Boolean).join(' · ');
      const isInnate = isInnateSkill(s);
      const isRetreat = isEmergencyRetreatSkill(s.id);
      const isMax = isInnate || lvl >= s.maxLevel;
      const isLocked = !isInnate && lvl === 0;
      const iconUrl = SKILL_ICONS[s.id] ?? '';
      const curPct = skillPowerPct(Math.max(1, lvl));
      const nextPct = !isMax ? skillPowerPct(lvl + 1) : null;
      const prereqMet = skillPrereqMet(p, s.id);
      const canAfford = !isMax && prereqMet && tp.unspentSkillPoints >= 1;
      const kindLabel = s.ultimate ? 'Ultimate' : isRetreat ? 'Retreat' : s.kind === 'basic' ? 'Basic' : s.kind === 'active' ? 'Active' : 'Passive';
      const ultimate = ultimateDetails(s.id,Math.max(1,lvl),derived);
      const duration = isUltimate(s.id) ? ultimateDurationMs(s.id,Math.max(1,lvl)) : 0;

      const prereqTag = !prereqMet && s.prereq
        ? `<span class="skill-max-tag">Req: ${SKILL_BY_ID[s.prereq.skillId]?.name ?? s.prereq.skillId} Lv ${s.prereq.level}</span>`
        : '';
      const costHtml = isInnate
        ? '<span class="skill-max-tag">Fixed Lv 1</span>'
        : isMax
          ? '<span class="skill-max-tag">Maxed</span>'
          : `${prereqTag}<span class="cost-chip ${canAfford ? 'afford' : 'short'}"><b>1 SP</b></span>`;

      const actionLabel = isInnate ? 'Fixed Lv 1' : isMax ? 'Max Level' : isLocked ? 'Unlock' : 'Upgrade';

      return `<li class="skill-card${isLocked ? ' is-locked' : ''}">
        <div class="skill-icon-wrap">
          ${iconUrl ? `<img src="${iconUrl}" width="24" height="24" alt="" />` : ''}
        </div>
        <div class="skill-info">
          <div class="skill-title-row">
            <strong class="skill-name">${s.name}</strong>
            <span class="skill-kind ${s.kind}">${kindLabel}</span>
            <span class="skill-cd">${formatSkillCooldown(s)}</span>
            <span class="points skill-lv">${isLocked ? 'Locked' : `Lv ${lvl} / ${s.maxLevel}`}</span>
          </div>
          <p class="skill-desc">${s.description}</p>
          ${s.kind === 'active' ? `<small class="skill-targeting">Cast Time ${formatSkillCastTime(s.id, Math.max(1, lvl), derived.castSpeedPct)}</small>` : ''}
          ${targeting ? `<small class="skill-targeting">${targeting}</small>` : ''}
          ${ultimate ? `<ul class="ultimate-details"><li><b>${s.hpCostPct ? 'Cost' : 'Mana'}</b> ${formatSkillCost(s)}${duration ? ` · ${fmt(duration/1000)} s` : ''}</li>
            ${ultimate.map(([label,value])=>`<li><b>${label}</b> ${value}</li>`).join('')}</ul>` : ''}
          <div class="skill-scaling">
            ${s.ultimate ? '' : `<span>Power <strong>${isLocked ? '0%' : `${curPct}%`}</strong>${nextPct ? ` → <b class="skill-next">${nextPct}%</b>` : ''}</span>`}
            <small>${s.effectPerLevel}</small>
          </div>
        </div>
        <div class="skill-action">
          <button type="button" class="skill-upgrade highlight" data-skill-upgrade="${s.id}" ${!canAfford || skillUpgradePending ? 'disabled' : ''}>
            <span>${actionLabel}</span>
          </button>
          <div class="skill-cost">${costHtml}</div>
        </div>
      </li>`;
    }).join('');
  }

  let lastEventCount = -1;
  let lastEncounter: unknown = null;
  function renderFight(): void {
    const enc = scene.encounter;
    const foes = enc.actors.filter((a) => a.team === 'crypt');
    const living = foes.filter((a) => a.state !== 'dead');
    if (enc !== lastEncounter) {
      lastEncounter = enc;
      lastEventCount = -1;
      $<HTMLSelectElement>('setup').value = scene.setupId;
    }
    // Global health bar: every deployed troop together (the miner isn't a troop).
    const troops = troopHealth(enc);
    setText($('hero-hp'), troops.deployed > 0 ? `${troops.hp} / ${troops.maxHp} HP` : '—');
    setText($('troop-count'), troops.deployed > 0
      ? `${troops.deployed} ${troops.deployed === 1 ? 'troop' : 'troops'} deployed`
      : 'No troops deployed');
    setBar($('hero-bar'), troops.hp, troops.maxHp, 'Troop health');

    const phase = expedition.phase;
    const qa = phase === 'qa';
    const def = expedition.levelDef;
    root.classList.toggle('crypt-gameplay-hud', !qa);
    setText($('dungeon'), qa ? 'QA replay · no rewards'
      : phase === 'idle' || !def ? DUNGEON_NAME : `${expedition.difficulty} · ${floorLabel(expedition.difficulty, def.level)}`);
    const wave = def && phase !== 'qa' && phase !== 'idle' ? waveLabel(def, enc.waveIndex) : '';
    // Level 10's MVP gets a named health bar.
    const mvp = foes.find((a) => a.boss === 'mvp');
    $('boss').hidden = !mvp || phase === 'idle';
    if (mvp) {
      syncElementIcon($<HTMLImageElement>('boss-element'), defenseElement(mvp));
      setText($('boss-name'), monsterCombatName(mvp));
      setText($('boss-hp'), `${mvp.hp} / ${mvp.stats.maxHp}`);
      setBar($('boss-bar'), mvp.hp, mvp.stats.maxHp, `${mvp.name} health`);
    }
    const marks = expedition.marks;
    const marksText = marks?.state === 'credited' ? (marks.marks > 0 ? ` · +${marks.marks} Grave Marks` : ' · already credited') : '';
    let state: string;
    let announce = '';
    if (enc.winner) {
      state = enc.winner === 'hero' ? 'Victory' : 'Troops defeated';
      if (phase === 'cleared') state += marksText;
      if (phase === 'defeated') state += ` · ${wave}`;
      announce = enc.winner === 'hero'
        ? `Victory${phase === 'cleared' && marks?.state === 'credited' && marks.marks > 0 ? `. ${marks.marks} Grave Marks earned` : ''}`
        : 'Troops defeated';
    } else if (phase === 'idle') {
      state = 'Choose a floor to begin';
    } else if (enc.waveClearedAt !== null) {
      state = `${wave} · cleared · next wave entering`;
    } else if (living.length > 0 && enc.events.length > 0) {
      const boss = living.find((a) => a.boss);
      state = wave ? `${wave}` : 'Fighting';
      if (boss && boss.boss === 'mini') state += ` · ${monsterCombatName(boss)} ${boss.hp} / ${boss.stats.maxHp}`;
      else if (!boss) state += ` · ${living.length} ${living.length === 1 ? 'enemy' : 'enemies'} left`;
      if (qa && living[0]) state = `Fighting · ${living[0].name} ${living[0].hp} / ${living[0].stats.maxHp}`;
    } else {
      state = wave ? `${wave} · Exploring` : 'Exploring';
    }
    if (scene.paused) state = state === 'Exploring' ? 'Paused' : `Paused · ${state}`;
    // Announce outcomes and phase changes, not every HP tick or countdown second.
    setText($('announce'), announce);
    const runState = $('run-state');
    setText(runState, state);
    runState.className = enc.winner ?? '';
    const waveBar = $('crypt-wave-bar');
    waveBar.hidden = !wave;
    if (wave) {
      const cleared = enc.winner === 'hero' ? 3 : enc.waveIndex + Number(enc.waveClearedAt !== null);
      waveBar.setAttribute('aria-valuenow', String(cleared));
      waveBar.setAttribute('aria-valuetext', `${cleared} of 3 waves cleared`);
      [...waveBar.children].forEach((segment, index) => {
        segment.classList.toggle('cleared', index < cleared);
        segment.classList.toggle('current', index === cleared && !enc.winner);
      });
    }
    for (const id of ['replay', 'setup', 'expedition']) $<HTMLButtonElement>(id).disabled = !expedition.canChooseDungeon;
    if (!scene.paused && pauseBtn.getAttribute('aria-pressed') === 'true') {
      pauseBtn.textContent = 'Pause';
      pauseBtn.setAttribute('aria-pressed', 'false');
      stepBtn.disabled = true;
    }

    if (enc.events.length !== lastEventCount) {
      lastEventCount = enc.events.length;
      $('log').textContent = enc.events.slice(-25).filter((e)=>e.type!=='ultimate-fx').slice(-7).map((e) => describeCombatEvent(e, (id) => enc.actors.find((a) => a.id === id)?.name ?? names[id] ?? id)).join('\n');
    }
    renderPartyAndSkills();
  }

  const partyCards = mountPartyCards(
    stageEl,
    'party-cards',
    (id) => scene.focusHero(id),
    (collapsed) => {
      void store.commit((p) => setHidePartyCards(p, collapsed));
    },
  );

  const skillBarEl = document.createElement('section');
  skillBarEl.id = 'skill-bar';
  stageEl.append(skillBarEl);
  const controller = mountFieldController(scene.partyInput, store);
  const controls = document.createElement('div');
  controls.className = 'ow-combat-hud';
  controls.hidden = true;
  controls.append(controller.element);
  stageEl.append(controls);
  const skillHud = mountPartySkillHud(skillBarEl, {
    selectLeader: controller.selectLeader,
    toggleMode: () => skillModeBtn.click(),
    cast: (actorId, skillId) => scene.skillMode === 'manual' && scene.queueSkill(actorId, skillId),
    portrait: (actor) => actor.id === 'warden' ? scene.skin.sheetId : baseTroopId(actor.id),
  });

  document.addEventListener('keydown', (e) => {
    if (root.hidden) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (document.activeElement as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (document.querySelector('dialog[open]')) return;
    if (e.key === 'p' || e.key === 'P') {
      e.preventDefault();
      void store.commit((p) => setHidePartyCards(p, !p.hidePartyCards));
      return;
    }
    if (scene.partyInput.session || scene.skillMode !== 'manual') return;
    if (skillHud.castHotkey(e.key)) e.preventDefault();
  });

  const hudVisibilityObserver = new MutationObserver(() => {
    if (root.hidden) {
      controller.render(undefined);
      controls.hidden = true;
      partyCards.hide();
      skillHud.hide();
    } else {
      renderPartyAndSkills();
    }
  });
  hudVisibilityObserver.observe(root, { attributes: true, attributeFilter: ['hidden'] });

  function renderPartyAndSkills(): void {
    const enc = scene.encounter;
    const isManual = scene.skillMode === 'manual';
    skillModeBtn.classList.toggle('is-manual', isManual);
    skillModeBtn.classList.toggle('is-auto', !isManual);
    skillModeBtn.setAttribute('aria-pressed', String(isManual));
    setText(skillModeBtn.querySelector('.mode-label')!, isManual ? 'MANUAL' : 'AUTOMODE');
    skillModeBtn.title = isManual
      ? 'MANUAL active: click skills or press 1–9 to cast. Click to switch all to AUTOMODE.'
      : 'AUTOMODE active: party casts skills automatically. Click to switch all to MANUAL.';

    const phase = expedition.phase;
    const session = !root.hidden && phase === 'fighting' && !enc.winner ? scene.partyInput.session : undefined;
    controller.render(session && !scene.paused && enc.waveClearedAt === null ? session : undefined);
    controls.hidden = controller.element.hidden;
    skillModeBtn.hidden = Boolean(session);
    const showInStage = !root.hidden && (phase === 'fighting' || phase === 'qa' || phase === 'idle');
    const deployedHeroes = enc.actors.filter((a) => !a.summon && a.team === 'hero' && a.state !== 'gone');

    if (!showInStage || deployedHeroes.length === 0) {
      partyCards.hide();
      skillHud.hide();
      return;
    }

    if (session) {
      partyCards.hide();
      skillBarEl.hidden = false;
      skillHud.render(enc, deployedHeroes, {
        control: enc.fieldControl,
        targetMonster: scene.partyInput.selectedMonster,
      });
      return;
    }
    partyCards.setCollapsed(store.state.hidePartyCards);
    partyCards.render(deployedHeroes.map((actor) => {
      const baseId = baseTroopId(actor.id);
      const prog = getTroopProgress(store.state, baseId);
      return combatPartyMember(actor, enc.timeMs, {
        portrait: actor.id === 'warden' ? scene.skin.sheetId : undefined,
        focused: actor.id === scene.focusedHeroId,
        level: prog.level,
        xp: prog.xp,
        xpNext: xpToNext(prog.level),
      });
    }));
    skillBarEl.hidden = false;

    skillHud.render(enc, deployedHeroes);
  }

  scene.onChange(renderFight);
  expedition.onChange(renderFight);
  store.onChange((p) => {
    renderProgress(p);
    renderPortrait();
    renderPartyAndSkills();
  });
  renderPortrait();
  renderProgress();
  renderFight();
}
