import { attributeEditorMarkup, mountAttributeEditor } from './attributeEditor';
import { isDevToolsEnabled, onAdminAccessChange } from './admin';
import { getSkillCombatConfig } from '../sim/combatSkills';
import { ultimateDetails } from '../sim/skillTree';
import { isUltimate, ultimateDurationMs } from '../sim/ultimateCombat';
import { ELEMENT_LABELS } from '../sim/elements';
import { baseTroopId, combatPartyMember, getPortraitStyle, mountPartyCards } from './partyCards';
import type { CryptScene } from '../game/CryptScene';
import { GRAVE_MARK_URL, HERO_SKINS, SKILL_ICONS, WEAPONS } from '../game/assets';
import { DUNGEON_LABEL, type Expedition } from '../game/expedition';
import { HOME_NAME } from '../sim/home';
import { CRYSTAL_FRAGMENT_URLS } from '../game/assets';
import { carried, MINING_RULES, remainingMs } from '../sim/mining';
import type { ProgressionStore } from '../game/save';
import { SETUPS, troopHealth, type EncounterEvent } from '../sim/encounter';
import {
  cryptCleared, DUNGEON_NAME, formatLabel, highestUnlocked, LEVELS, levelStatus, waveLabel,
} from '../sim/dungeon';
import {
  getTroopProgress, respecSkills, setHidePartyCards, SKILL_RESPEC_COST, skillLevel, skillPrereqMet, train, trainAll, TRAINING_OFFER, upgradeSkill, xpToNext, type Progression,
} from '../sim/progression';
import { combatPowerBreakdown } from '../sim/combatPower';
import { hpRegenPerTick, manaRegenPerTick } from '../sim/characters';
import { formatSkillCooldown, isEmergencyRetreatSkill, isInnateSkill, SKILL_BY_ID, skillPowerPct, skillsForTroop } from '../sim/skills';
import { ENCHANT_PROCS } from '../sim/enchanting';
import { deriveStats, LUCK_MULTIPLIER, ROSTER, troopCycleMs } from '../sim/troops';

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
    case 'battle-song': return `${t}s  ${nameOf(e.source)} rallies ${e.targets.length} allies with Battle Song`;
    case 'discord-debuff': return `${t}s  ${nameOf(e.target)} weakened by Discord`;
    case 'appraise-mark': return `${t}s  ${nameOf(e.source)} appraises ${nameOf(e.target)} (+${e.bonusPct}% dmg taken)`;
    case 'coin-burst': return `${t}s  ${nameOf(e.source)} stuns ${nameOf(e.target)} with Coin Burst`;
    case 'freeze': return `${t}s  ${nameOf(e.target)} is frozen`;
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
    case 'grim-momentum': return `${t}s  ${nameOf(e.actor)} triggers Grim Momentum`;
    case 'death-arrival-start':
    case 'death-arrival-slash':
    case 'blood-pact': return '';
    case 'blood-harvest': return `${t}s  ${nameOf(e.source)} sweeps Blood Harvest`;
    case 'crimson-eclipse': return `${t}s  ${nameOf(e.source)} unleashes Crimson Eclipse`;
    case 'moon-slice': return `${t}s  ${nameOf(e.source)} unleashes Moon Slice`;
    case 'shuriken-sparks-burst': return `${t}s  ${nameOf(e.source)} detonates Shuriken Sparks`;
    case 'bullet-rain': return `${t}s  ${nameOf(e.source)} fires Bullet Rain`;
    case 'charging-wave': return `${t}s  ${nameOf(e.source)} unleashes Charging Wave`;
    case 'sanctuary-field': return `${t}s  ${nameOf(e.source)} projects Sanctuary healing field`;
    case 'resonant-chord': return `${t}s  ${nameOf(e.source)} strums Resonant Chord`;
    case 'greataxe-cleave': return `${t}s  ${nameOf(e.source)} swings Greataxe Cleave`;
    case 'fan-of-knives': return `${t}s  ${nameOf(e.source)} throws Fan of Knives`;
    case 'shield-slam': return `${t}s  ${nameOf(e.source)} slams with Shield Slam`;
    case 'wave-cleared': return `${t}s  Wave ${e.wave + 1} cleared`;
    case 'wave-start': return `${t}s  Wave ${e.wave + 1} enters`;
    case 'archer-volley': return `${t}s  ${nameOf(e.source)} fires Volley`;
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
  onReturnHome: () => void;
  onZoom: (zoom: number | 'auto') => void;
  /** Current canvas zoom (world px to CSS px), for placing HTML over the room. */
  getZoom: () => number;
}

const clock = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const gem = (c: 'cyan' | 'purple') =>
  `<span class="gem" style="background-image:url('${CRYSTAL_FRAGMENT_URLS[c]}')" aria-hidden="true"></span>`;

const fireworks = `<div class="victory-fireworks" aria-hidden="true">${[0, 1, 2].map(() =>
  `<div class="firework">${Array.from({ length: 8 }, (_, i) =>
    `<i style="--angle:${i * 45}deg"></i>`).join('')}</div>`).join('')}</div>`;

export function mountHud(root: HTMLElement, { scene, expedition, store, onReturnHome, onZoom, getZoom }: HudOptions): void {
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
        <span id="run-state"></span>
        <div id="boss" class="boss" hidden>
          <div class="boss-label"><strong id="boss-name"></strong><span id="boss-hp"></span></div>
          <div class="bar boss" id="boss-bar" role="meter" aria-valuemin="0"><i></i></div>
        </div>
        <span id="announce" class="sr-only" role="status" aria-live="polite"></span>
      </div>
      <div class="hud-tools">
        <div class="wallet" id="wallet">
          <img src="${GRAVE_MARK_URL}" width="29" height="29" alt="">
          <div><strong id="marks">0</strong><small>Grave Marks</small></div>
        </div>
        <button id="choose-dungeon" type="button" aria-haspopup="dialog">Choose dungeon</button>
        <button id="pause" type="button" aria-pressed="false">Pause</button>
        <button id="skill-mode-toggle" class="skill-mode-btn is-auto" type="button" aria-pressed="false" title="Switch all party skills between Automode and Manual">
          <span class="mode-dot" aria-hidden="true"></span>
          <span class="mode-label">AUTOMODE</span>
        </button>
        <button id="skills-toggle" class="highlight" type="button" aria-haspopup="dialog">Skill Troops</button>
        <button id="status-toggle" class="highlight" type="button" aria-controls="status-panel" aria-expanded="false">Status</button>
      </div>
    </div>
    <div class="xp-line">
      <strong id="level">Level 1</strong>
      <div class="bar xp" id="xp-bar" role="meter" aria-label="Experience toward next level" aria-valuemin="0"><i></i></div>
      <span id="xp-copy"></span>
    </div>
    <section id="mining" class="mining" aria-label="Mining" hidden>
      <div class="mining-block">
        <span class="mining-label" id="timer-label">Mining time remaining</span>
        <div class="bar timer" id="timer-bar" role="progressbar" aria-labelledby="timer-label" aria-valuemin="0"><i></i></div>
        <strong id="timer-text" class="timer-text" aria-hidden="true"></strong>
        <span id="miner-status" class="miner-status"></span>
        <span class="tally" aria-label="Delivered crystals">${gem('cyan')}<b id="del-cyan">0</b>${gem('purple')}<b id="del-purple">0</b><small>delivered</small></span>
      </div>
    </section>
    <dialog id="dungeon-victory" class="dungeon-dialog" aria-labelledby="victory-title" aria-describedby="victory-note">
      <div class="scroll-sheet">
      ${fireworks}
      <h2 id="victory-title">Level cleared</h2>
      <p id="victory-note">Deploy a miner for ${clock(MINING_RULES.durationMs)}, choose another level, or return to ${HOME_NAME}.</p>
      <p id="victory-marks" class="victory-marks" hidden></p>
      <p id="clear-save" class="save-state" role="status"></p>
      <div class="dungeon-actions">
        <button id="clear-retry" type="button" hidden>Retry save</button>
        <button id="exit-dungeon" type="button">Return to ${HOME_NAME}</button>
        <button id="victory-choose" type="button" aria-haspopup="dialog">Choose dungeon</button>
        <button id="deploy" class="highlight" type="button" autofocus>Deploy miner</button>
      </div>
      </div>
    </dialog>
    <dialog id="dungeon-defeat" class="dungeon-dialog" aria-labelledby="defeat-title" aria-describedby="defeat-note">
      <div class="scroll-sheet">
      <h2 id="defeat-title">Troops defeated</h2>
      <p id="defeat-note"></p>
      <div class="dungeon-actions">
        <button id="defeat-choose" type="button" aria-haspopup="dialog">Choose dungeon</button>
        <button id="retry-level" class="highlight" type="button" autofocus>Retry level</button>
      </div>
      </div>
    </dialog>
    <dialog id="dungeon-select" class="dungeon-dialog select-dialog" aria-labelledby="select-title">
      <div class="scroll-sheet">
      <h2 id="select-title">Choose dungeon</h2>
      <p class="select-sub"><strong>${DUNGEON_NAME}</strong> <span id="crypt-status"></span></p>
      <ul id="level-list" class="level-list" aria-label="${DUNGEON_NAME} levels"></ul>
      <div class="dungeon-actions">
        <button id="select-close" type="button">Close</button>
        <button id="select-start" class="highlight" type="button">Start expedition</button>
      </div>
      </div>
    </dialog>
    <dialog id="mining-results" class="dungeon-dialog" aria-labelledby="conquest-title">
      <div class="scroll-sheet">
      <h2 id="conquest-title">You've completely conquered this dungeon</h2>
      <h3>Rewards obtained</h3>
      <ul class="dungeon-rewards">
        <li>${gem('cyan')}<strong id="res-cyan"></strong><small>Cyan crystals</small></li>
        <li>${gem('purple')}<strong id="res-purple"></strong><small>Purple crystals</small></li>
        <li><img src="${GRAVE_MARK_URL}" width="24" height="24" alt=""><strong id="res-marks"></strong><small>Grave Marks</small></li>
      </ul>
      <p id="res-save" class="save-state" role="status"></p>
      <div class="dungeon-actions">
        <button id="retry-save" type="button" hidden>Retry save</button>
        <button id="results-home" type="button">Return to ${HOME_NAME}</button>
        <button id="next-expedition" class="highlight" type="button" autofocus>Start next expedition</button>
      </div>
      </div>
    </dialog>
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
        <button id="skills-respec" type="button" class="highlight">Reset Skills (${SKILL_RESPEC_COST} Marks)</button>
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
    <dialog id="status-panel" class="dungeon-dialog status-dialog" aria-labelledby="status-modal-title">
      <div class="scroll-sheet">
      <div class="skills-header">
        <div>
          <h2 id="status-modal-title">Status &amp; Training</h2>
          <p class="skills-subtitle">Train with Grave Marks and allocate individual character attributes.</p>
        </div>
        <button id="status-close" class="skills-close" type="button" aria-label="Close Status">×</button>
      </div>
      <div class="training">
        <img src="${GRAVE_MARK_URL}" width="24" height="24" alt="">
        <div class="training-copy"><strong>Training <span id="troop-level-badge" class="points">Lv 1 · 0 / 100 XP</span></strong>
          <span>${TRAINING_OFFER.price} Grave Marks for ${TRAINING_OFFER.xp} XP</span></div>
        <div class="training-actions">
          <button id="train" class="highlight" type="button">Train</button>
          <button id="train-all" class="highlight" type="button">Train All</button>
        </div>
        <span id="train-notice" class="notice" role="status" aria-live="polite"></span>
      </div>
      <div class="status-layout">
        <section class="attributes" aria-labelledby="attr-title">
          <div class="section-heading">
            <h2 id="attr-title">Character attributes</h2>
            <span id="points" class="points" aria-live="polite"></span>
          </div>
          ${attributeEditorMarkup}
        </section>
        <section class="troop" aria-labelledby="troop-title">
          <div class="section-heading"><h2 id="troop-title">Character stats</h2></div>
          <label class="stack">Character
            <select id="troop">${ROSTER.map((t) =>
              `<option value="${t.id}">${t.name} · ${t.role[0].toUpperCase()}${t.role.slice(1)}${t.previewOnly ? ' · Example' : ''}</option>`).join('')}
            </select>
          </label>
          <p id="troop-scaling" class="muted"></p>
          <dl id="troop-stats" class="combat-stats" aria-live="polite"></dl>
          <p class="muted small">Point spends apply from the next encounter.</p>
        </section>
      </div>
      <div class="skills-footer">
        <p class="muted small">Each character levels up and keeps their own attribute build.</p>
        <button id="status-done" type="button">Close</button>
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
  const statusBtn = $<HTMLButtonElement>('status-toggle');
  const skillsBtn = $<HTMLButtonElement>('skills-toggle');
  const skillsModal = $<HTMLDialogElement>('skills-modal');
  const panel = $<HTMLDialogElement>('status-panel');
  document.getElementById('app')?.append(panel);
  const trainBtn = $<HTMLButtonElement>('train');
  const trainAllBtn = $<HTMLButtonElement>('train-all');
  const notice = $('train-notice');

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
  statusBtn.addEventListener('click', () => {
    if (panel.open) panel.close();
    else panel.showModal();
    statusBtn.setAttribute('aria-expanded', String(panel.open));
  });
  $('status-close').addEventListener('click', () => panel.close());
  $('status-done').addEventListener('click', () => panel.close());
  panel.addEventListener('click', (e) => { if (e.target === panel) panel.close(); });
  panel.addEventListener('close', () => {
    statusBtn.setAttribute('aria-expanded', 'false');
    document.getElementById('floating-status-btn')?.classList.remove('active');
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
        setText($('skills-notice'), r.reason === 'insufficient-marks'
          ? `Need ${SKILL_RESPEC_COST} Grave Marks to reset.`
          : 'No allocated skills to reset.');
      } else {
        setText($('skills-notice'), `Skills reset! ${r.skillPoints} Skill Points restored.`);
      }
    } finally {
      skillUpgradePending = false;
      renderProgress();
    }
  });
  const selectedTroopId = () => $<HTMLSelectElement>('troop').value || 'warden';
  trainBtn.addEventListener('click', async () => {
    trainBtn.disabled = true;
    trainAllBtn.disabled = true;
    const troopId = selectedTroopId();
    const r = await store.commit((p) => train(p, troopId));
    const tp = r.ok ? getTroopProgress(r.state, troopId) : null;
    notice.textContent = !r.ok
      ? 'Not enough Grave Marks.'
      : r.levelsGained > 0 && tp
        ? `Level ${tp.level} reached. ${plural(tp.unspentPoints, 'stat point')} available.`
        : `${r.xp} XP gained.`;
    renderProgress();
  });
  trainAllBtn.addEventListener('click', async () => {
    trainBtn.disabled = true;
    trainAllBtn.disabled = true;
    const troopId = selectedTroopId();
    const r = await store.commit((p) => trainAll(p, troopId));
    const tp = r.ok ? getTroopProgress(r.state, troopId) : null;
    notice.textContent = !r.ok
      ? 'Not enough Grave Marks.'
      : r.levelsGained > 0 && tp
        ? `Level ${tp.level} reached. +${r.xp} XP (${r.marksSpent} Marks). ${plural(tp.unspentPoints, 'stat point')} available.`
        : `+${r.xp} XP gained (${r.trainings}× · ${r.marksSpent} Marks).`;
    renderProgress();
  });
  const renderAttributes = mountAttributeEditor(panel.querySelector('.attribute-editor')!, store, () => renderProgress());
  $('troop').addEventListener('change', () => renderProgress(store.state));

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
  const victoryDialog = $<HTMLDialogElement>('dungeon-victory');
  const resultsDialog = $<HTMLDialogElement>('mining-results');
  for (const dialog of [victoryDialog, resultsDialog]) {
    dialog.addEventListener('cancel', (event) => event.preventDefault());
  }
  $('deploy').addEventListener('click', () => expedition.deploy());

  // ---- dungeon selector (a native modal dialog: it traps focus while open and returns
  // it to the opener when closed) ----
  const selectDialog = $<HTMLDialogElement>('dungeon-select');
  const defeatDialog = $<HTMLDialogElement>('dungeon-defeat');
  defeatDialog.addEventListener('cancel', (event) => event.preventDefault());
  const startBtn = $<HTMLButtonElement>('select-start');
  let selectedLevel = 1;
  /** The control that opened the selector gets focus back when it closes. */
  let selectorOpener: HTMLElement | null = null;
  selectDialog.addEventListener('close', () => {
    const target = selectorOpener;
    selectorOpener = null;
    if (target?.isConnected && !(target as HTMLButtonElement).disabled && target.offsetParent !== null) target.focus();
  });
  function renderSelector(): void {
    const h = store.state.cryptHighestCleared;
    setText($('crypt-status'), cryptCleared(h) ? '· Cleared' : `· ${Math.min(h, LEVELS.length)} of ${LEVELS.length} levels cleared`);
    $('level-list').innerHTML = LEVELS.map((l) => {
      const status = levelStatus(l.level, h);
      const label = status === 'cleared' ? 'Cleared' : status === 'available' ? 'Available' : 'Locked';
      const note = status === 'locked' ? `Clear Level ${l.level - 1} to unlock` : formatLabel(l);
      return `<li><button type="button" class="level-row ${status}" data-level="${l.level}"
        aria-pressed="${l.level === selectedLevel}" ${status === 'locked' ? 'disabled' : ''}
        aria-label="Level ${l.level}, ${label}, ${note}">
        <span class="level-num">Level ${l.level}</span>
        <span class="level-format">${note}</span>
        <span class="level-status">${label}</span></button></li>`;
    }).join('');
    setText(startBtn, `Start expedition · Level ${selectedLevel}`);
  }
  function openSelector(event?: Event): void {
    if (!expedition.canChooseDungeon) return;
    selectorOpener = (event?.currentTarget as HTMLElement | undefined) ?? (document.activeElement as HTMLElement | null);
    selectedLevel = highestUnlocked(store.state.cryptHighestCleared);
    startBtn.disabled = false;
    renderSelector();
    if (!selectDialog.open) selectDialog.showModal();
    selectDialog.querySelector<HTMLButtonElement>(`[data-level="${selectedLevel}"]`)?.focus();
  }
  $('level-list').addEventListener('click', (e) => {
    const row = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-level]');
    if (!row || row.disabled) return;
    selectedLevel = Number(row.dataset.level);
    for (const b of $('level-list').querySelectorAll<HTMLButtonElement>('[data-level]')) {
      b.setAttribute('aria-pressed', String(Number(b.dataset.level) === selectedLevel));
    }
    setText(startBtn, `Start expedition · Level ${selectedLevel}`);
  });
  startBtn.addEventListener('click', () => {
    if (startBtn.disabled) return;
    startBtn.disabled = true; // double-click guard; the expedition re-validates the unlock
    if (expedition.startLevel(selectedLevel)) {
      selectorOpener = null; // the run starts: focus goes to the room, not back to the opener
      selectDialog.close();
      document.getElementById('stage')?.focus();
    } else {
      startBtn.disabled = false;
      renderSelector();
    }
  });
  $('select-close').addEventListener('click', () => selectDialog.close());
  for (const id of ['choose-dungeon', 'victory-choose', 'defeat-choose']) $(id).addEventListener('click', openSelector);
  $('retry-level').addEventListener('click', () => expedition.retryLevel());
  $('clear-retry').addEventListener('click', () => expedition.retrySave());
  expedition.onSelectorRequest = openSelector;
  $('exit-dungeon').addEventListener('click', () => { if (expedition.exitDungeon()) onReturnHome(); });
  $('results-home').addEventListener('click', () => { if (expedition.startNextExpedition()) onReturnHome(); });
  $('retry-save').addEventListener('click', () => {
    $('next-expedition').focus();
    expedition.retrySave();
  });
  $('next-expedition').addEventListener('click', () => { if (expedition.startNextExpedition()) openSelector(); });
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

  // ---- miner bubble: HTML over the canvas so hover, tap and keyboard focus all work ----
  const gameEl = document.getElementById('game')!;
  const stageEl = document.getElementById('stage')!;
  const hit = document.createElement('button');
  hit.type = 'button';
  hit.id = 'miner-hit';
  hit.className = 'miner-hit';
  hit.setAttribute('aria-describedby', 'miner-bubble');
  hit.hidden = true;
  const bubble = document.createElement('div');
  bubble.id = 'miner-bubble';
  bubble.className = 'miner-bubble';
  bubble.setAttribute('role', 'tooltip');
  bubble.hidden = true;
  bubble.innerHTML = `<span id="bubble-gem">${gem('cyan')}</span><b id="bubble-count"></b>`;
  let bubbleColour = 'cyan';
  gameEl.append(hit, bubble);
  const bubbleState = { hover: false, focus: false, pinned: false };
  hit.addEventListener('mouseenter', () => { bubbleState.hover = true; renderBubble(); });
  hit.addEventListener('mouseleave', () => { bubbleState.hover = false; renderBubble(); });
  hit.addEventListener('focus', () => { bubbleState.focus = true; renderBubble(); });
  hit.addEventListener('blur', () => { bubbleState.focus = false; bubbleState.pinned = false; renderBubble(); });
  hit.addEventListener('click', () => { bubbleState.pinned = !bubbleState.pinned; renderBubble(); });
  stageEl.addEventListener('scroll', () => renderBubble());

  function renderBubble(): void {
    const w = scene.mining?.workers[0];
    const pos = w ? scene.workerWorldPos(w.id) : null;
    if (!w || !pos || !scene.mining || scene.mining.finished) {
      hit.hidden = true;
      bubble.hidden = true;
      return;
    }
    const z = getZoom();
    const count = `${carried(w)} / ${MINING_RULES.capacity}`;
    hit.hidden = false;
    hit.setAttribute('aria-label', `Miner, carrying ${carried(w)} of ${MINING_RULES.capacity} crystals`);
    hit.style.left = `${Math.round((pos.x - 16) * z)}px`;
    hit.style.top = `${Math.round((pos.y - 80) * z)}px`;
    hit.style.width = `${Math.round(32 * z)}px`;
    hit.style.height = `${Math.round(84 * z)}px`;
    setText(bubble.querySelector<HTMLElement>('#bubble-count')!, count);
    // Show the colour the miner carries most of (cyan when empty or tied).
    const colour = w.carry.purple > w.carry.cyan ? 'purple' : 'cyan';
    if (colour !== bubbleColour) {
      bubbleColour = colour;
      bubble.querySelector('#bubble-gem')!.innerHTML = gem(colour);
    }
    bubble.hidden = !(bubbleState.hover || bubbleState.focus || bubbleState.pinned);
    if (bubble.hidden) return;
    // Above the head, kept inside the visible part of the play area.
    const g = gameEl.getBoundingClientRect();
    const st = stageEl.getBoundingClientRect();
    const bw = bubble.offsetWidth;
    const bh = bubble.offsetHeight;
    const minX = Math.max(g.left, st.left) + 4;
    const maxX = Math.min(g.right, st.right) - bw - 4;
    const minY = Math.max(g.top, st.top) + 4;
    const maxY = Math.min(g.bottom, st.bottom) - bh - 4;
    const cx = Math.min(Math.max(g.left + pos.x * z - bw / 2, minX), Math.max(minX, maxX));
    const cy = Math.min(Math.max(g.top + (pos.y - 92) * z - bh, minY), Math.max(minY, maxY));
    bubble.style.left = `${Math.round(cx - g.left)}px`;
    bubble.style.top = `${Math.round(cy - g.top)}px`;
  }

  const TASK_TEXT: Record<string, string> = {
    entering: 'Entering', 'to-node': 'Walking to a crystal', mining: 'Mining', returning: 'Returning to unload',
    unloading: 'Unloading', waiting: 'Waiting for a crystal',
  };
  function renderMining(): void {
    const phase = expedition.phase;
    const run = scene.mining;
    $('mining').hidden = phase !== 'mining';
    const showVictory = expedition.canDeploy;
    if (showVictory) {
      const marks = expedition.marks;
      const reward = $('victory-marks');
      reward.hidden = marks?.state !== 'credited' || marks.marks === 0;
      if (marks?.state === 'credited') setText(reward, `+${marks.marks} Grave Marks`);
      const def = expedition.levelDef;
      const clear = expedition.clear;
      setText($('victory-title'), def?.format === 'mvp' ? `${DUNGEON_NAME} cleared` : `Level ${def?.level ?? ''} cleared`);
      setText($('clear-save'), !clear ? '' : {
        saving: 'Saving your clear…',
        saved: clear.unlocked ? `Saved. Level ${clear.unlocked} unlocked.` : 'Saved.',
        'already-credited': 'This run was already credited.',
        failed: 'Save failed. Your clear is kept; retry to save it.',
      }[clear.state]);
      $('clear-save').className = `save-state ${clear?.state === 'saved' ? 'credited' : clear?.state ?? ''}`;
      $('clear-retry').hidden = clear?.state !== 'failed';
      $<HTMLButtonElement>('victory-choose').disabled = !expedition.canChooseDungeon;
      $<HTMLButtonElement>('exit-dungeon').disabled = !expedition.canChooseDungeon;
      if (!victoryDialog.open) victoryDialog.showModal();
    } else if (victoryDialog.open) {
      victoryDialog.close();
    }
    if (phase === 'defeated') {
      const def = expedition.levelDef;
      const enc = scene.encounter;
      setText($('defeat-note'), def
        ? `${DUNGEON_NAME} · Level ${def.level} · fell during ${waveLabel(def, enc.waveIndex)}. No reward.`
        : 'No reward.');
      if (!defeatDialog.open && !selectDialog.open) defeatDialog.showModal();
    } else if (defeatDialog.open) {
      defeatDialog.close();
    }
    if (phase === 'mining' && run) {
      const left = remainingMs(run);
      const bar = $('timer-bar');
      bar.setAttribute('aria-valuemax', String(Math.round(run.durationMs / 1000)));
      bar.setAttribute('aria-valuenow', String(Math.ceil(left / 1000)));
      bar.setAttribute('aria-valuetext', `${clock(left)} remaining`);
      (bar.firstElementChild as HTMLElement).style.width = `${(left / run.durationMs) * 100}%`;
      setText($('timer-text'), clock(left));
      const w = run.workers[0];
      let status = w ? TASK_TEXT[w.task] : '';
      if (w?.task === 'unloading') {
        status += ` · ${Math.max(0, (MINING_RULES.unloadMs - w.unloadMs) / 1000).toFixed(1)} s`;
      }
      if (w) status += ` · ${carried(w)} / ${MINING_RULES.capacity}`;
      setText($('miner-status'), status);
      setText($('del-cyan'), String(run.delivered.cyan));
      setText($('del-purple'), String(run.delivered.purple));
    }
    const res = expedition.result;
    if (phase === 'results' && res) {
      setText($('res-cyan'), `× ${res.crystals.cyan}`);
      setText($('res-purple'), `× ${res.crystals.purple}`);
      setText($('res-marks'), `× ${res.marks}`);
      const saveText = {
        saving: 'Saving crystals…',
        credited: 'Crystals added to your materials.',
        'already-credited': 'Crystals were already credited for this run.',
        failed: 'Save failed. Your result is kept; retry to credit it.',
      }[res.save];
      setText($('res-save'), saveText);
      $('res-save').className = `save-state ${res.save}`;
      $('retry-save').hidden = res.save !== 'failed';
      $<HTMLButtonElement>('results-home').disabled = res.save === 'saving' || res.save === 'failed';
      if (!resultsDialog.open) resultsDialog.showModal();
    } else if (resultsDialog.open) {
      resultsDialog.close();
    }
    // QA actions that would replace the room wait until the next expedition starts.
    const locked = expedition.roomLocked;
    for (const id of ['replay', 'setup', 'expedition']) $<HTMLButtonElement>(id).disabled = locked || !expedition.canChooseDungeon;
    $<HTMLButtonElement>('choose-dungeon').disabled = !expedition.canChooseDungeon;
    if (selectDialog.open && !expedition.canChooseDungeon) selectDialog.close();
    renderBubble();
  }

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
    setText(cpEl, `CP: ${cp.total}`);
    cpEl.title = `Stats: ${cp.stats} · Skills: ${cp.skills}`;
    setText($('marks'), String(p.marks));
    $('wallet').setAttribute('aria-label', plural(p.marks, 'Grave Mark'));
    const troopId = selectedTroopId();
    const tp = getTroopProgress(p, troopId);
    const need = xpToNext(tp.level);
    setText($('level'), `Level ${tp.level}`);
    setText($('xp-copy'), `${tp.xp} / ${need} XP`);
    setBar($('xp-bar'), tp.xp, need, `Experience toward level ${tp.level + 1}`);
    setText($('troop-level-badge'), `Lv ${tp.level} · ${tp.xp} / ${need} XP`);
    const batches = Math.floor(p.marks / TRAINING_OFFER.price);
    trainBtn.disabled = batches < 1;
    trainAllBtn.disabled = batches < 1;
    trainAllBtn.textContent = batches > 0 ? `Train All (${batches}×)` : 'Train All';
    const draft = renderAttributes(troopId, tp);
    setText($('points'), `${plural(draft.remaining, 'point')} available`);
    renderTroop(p, draft.attributes);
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
    respecBtn.disabled = !hasAllocated || p.marks < SKILL_RESPEC_COST || skillUpgradePending;
    setText($('skills-troop-heading'), troopTitle);
    setText($('skills-troop-summary'), `${troopSkills.length} skills · Lv ${totalLv} / ${maxLv} · ${tp.unspentSkillPoints} SP`);

    $('skills-list').innerHTML = troopSkills.map((s) => {
      const lvl = skillLevel(p, s.id);
      const combat = getSkillCombatConfig(s.id);
      const range = combat?.range ?? derived.range;
      const spread = combat?.spread;
      const targeting = s.kind === 'passive' ? '' : [
        range === 0 ? 'Self' : `${range} tile range`,
        spread && s.id !== 'alchemist-acid-juggling' ? `${Number(spread.width.toFixed(2))} × ${Number(spread.length.toFixed(2))} tile spread` : '',
        combat?.critical ? 'Can crit' : '',
        s.ultimate && combat?.element ? ELEMENT_LABELS[combat.element] : '',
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
          ${targeting ? `<small class="skill-targeting">${targeting}</small>` : ''}
          ${ultimate ? `<ul class="ultimate-details"><li><b>Mana</b> ${s.manaCost} MP${duration ? ` · ${fmt(duration/1000)} s` : ''}</li>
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

  function renderTroop(p: Progression, draft?: ReturnType<typeof renderAttributes>['attributes']): void {
    const troop = ROSTER.find((t) => t.id === $<HTMLSelectElement>('troop').value) ?? ROSTER[0];
    const prog = getTroopProgress(p, troop.id);
    const s = deriveStats(troop, draft ?? prog.attributes, p.equipped[troop.id], p.customEquipStats, p.itemTemper, p, prog.level);
    const role = `${troop.role[0].toUpperCase()}${troop.role.slice(1)}`;
    setText($('troop-scaling'), `${role} · ${LUCK_MULTIPLIER[troop.role]}× Luck`);
    const rows: [string, string][] = [
      ['Max HP', `${s.maxHp}`],
      ['Max MP', `${s.maxMp ?? 0}`],
      ['Mana Regen / 10s', `${fmt(manaRegenPerTick(s))} MP`],
      ['HP Regen / 10s', `${fmt(hpRegenPerTick(s))} HP`],
      ['Damage', `${s.damage}`],
      ['Magic attack (MATK)', `${s.magicAttack}`],
      ['DEF', `${s.def ?? 0}`],
      ['MDEF', `${s.mdef ?? 0}`],
      ['Hit (accuracy)', `${s.hit ?? 0}`],
      ['Flee (dodge)', `${s.flee ?? 0}`],
      ['Attack speed', `${s.attackSpeedPct >= 0 ? '+' : ''}${fmt(s.attackSpeedPct)}%`],
      ['Cast speed', `+${fmt(s.castSpeedPct)}%`],
      ['Critical chance', `${fmt(Math.min(100, s.critChancePct))}%`],
      ['Critical damage', `${fmt(s.critDamagePct)}%`],
      ['Attack range', `${fmt(s.range)} tiles`],
      ['Move speed', `${fmt(s.moveSpeed)} tiles/s`],
      ['Attack cycle', `${(troopCycleMs(troop, s) / 1000).toFixed(2)} s`],
    ];
    $('troop-stats').innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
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
    setText($('dungeon'), qa ? 'QA replay · no rewards'
      : phase === 'idle' || !def ? `${DUNGEON_LABEL} · choose a level` : `${DUNGEON_LABEL} · Level ${def.level}`);
    const wave = def && phase !== 'qa' && phase !== 'idle' ? waveLabel(def, enc.waveIndex) : '';
    // Level 10's MVP gets a named health bar.
    const mvp = foes.find((a) => a.boss === 'mvp');
    $('boss').hidden = !mvp || phase === 'idle';
    if (mvp) {
      setText($('boss-name'), mvp.name);
      setText($('boss-hp'), `${mvp.hp} / ${mvp.stats.maxHp}`);
      setBar($('boss-bar'), mvp.hp, mvp.stats.maxHp, `${mvp.name} health`);
    }
    const marks = expedition.marks;
    const marksText = marks?.state === 'credited' ? (marks.marks > 0 ? ` · +${marks.marks} Grave Marks` : ' · already credited') : '';
    let state: string;
    let announce = '';
    if (phase === 'mining' && scene.mining) {
      state = `Mining · ${clock(remainingMs(scene.mining))}`;
      announce = 'Miner deployed.';
    } else if (phase === 'results' && expedition.result) {
      const r = expedition.result;
      state = 'Dungeon completely conquered';
      announce = `Dungeon completely conquered. ${r.crystals.cyan} cyan and ${r.crystals.purple} purple crystals.`
        + (r.save === 'credited' ? ' Saved.' : r.save === 'failed' ? ' Save failed.' : '');
    } else if (enc.winner) {
      state = enc.winner === 'hero' ? 'Victory' : 'Troops defeated';
      if (phase === 'cleared') state += marksText;
      if (phase === 'defeated') state += ` · ${wave} · no reward`;
      announce = enc.winner === 'hero'
        ? `Victory${phase === 'cleared' && marks?.state === 'credited' && marks.marks > 0 ? `. ${marks.marks} Grave Marks earned` : ''}`
        : 'Troops defeated';
    } else if (phase === 'idle') {
      state = 'Choose a level to begin';
    } else if (enc.waveClearedAt !== null) {
      state = `${wave} · cleared · next wave entering`;
    } else if (living.length > 0 && enc.events.length > 0) {
      const boss = living.find((a) => a.boss);
      state = wave ? `${wave}` : 'Fighting';
      if (boss && boss.boss === 'mini') state += ` · ${boss.name} ${boss.hp} / ${boss.stats.maxHp}`;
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
    runState.className = phase === 'results' ? 'hero' : enc.winner ?? '';
    renderMining();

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
  skillBarEl.className = 'skill-bar';
  skillBarEl.setAttribute('aria-label', 'Party skills');
  skillBarEl.hidden = true;

  stageEl.append(skillBarEl);
  let lastSkillBarSignature = '';

  skillBarEl.addEventListener('click', (e) => {
    const modeBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-crypt-mode-toggle]');
    if (modeBtn) {
      skillModeBtn.click();
      return;
    }
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-cast-skill]');
    if (!btn || btn.disabled) return;
    if (scene.skillMode !== 'manual') return;
    scene.queueSkill(btn.dataset.actorId!, btn.dataset.castSkill!);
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
    if (scene.skillMode !== 'manual') return;
    const idx = Number(e.key);
    if (!Number.isInteger(idx) || idx < 1 || idx > 9) return;
    const btn = skillBarEl.querySelectorAll<HTMLButtonElement>('[data-cast-skill]')[idx - 1];
    if (btn && !btn.disabled) {
      e.preventDefault();
      scene.queueSkill(btn.dataset.actorId!, btn.dataset.castSkill!);
    }
  });

  const hudVisibilityObserver = new MutationObserver(() => {
    if (root.hidden) {
      partyCards.hide();
      skillBarEl.hidden = true;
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
    const showInStage = !root.hidden && (phase === 'fighting' || phase === 'qa' || phase === 'idle');
    const deployedHeroes = enc.actors.filter((a) => !a.summon && a.team === 'hero' && a.state !== 'gone');

    if (!showInStage || deployedHeroes.length === 0) {
      partyCards.hide();
      skillBarEl.hidden = true;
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

    // 2) Bottom Skill Bar
    const barSig = `${scene.skillMode}|${enc.requireUnlockedSkills ? 1 : 0}|` + deployedHeroes.map((a) => `${a.id}:${a.hp > 0 ? 1 : 0}:${(a.skillStates ?? []).map((s) => s.skillId).join('+')}`).join(',');
    if (barSig !== lastSkillBarSignature) {
      lastSkillBarSignature = barSig;
      let hotkey = 1;
      const groups = deployedHeroes.map((a) => {
        const baseId = baseTroopId(a.id) as Parameters<typeof skillsForTroop>[0];
        const slots = enc.equippedActiveSkills?.[baseId];
        const troopSkills = skillsForTroop(baseId);
        const actives = troopSkills
          .filter(
            (s) => s.kind === 'active'
              && !isEmergencyRetreatSkill(s.id)
              && (!enc.requireUnlockedSkills || (enc.skillLevels[s.id] ?? 0) >= 1)
              && (!slots || slots.includes(s.id)),
          )
          .sort((x, y) => (slots ? slots.indexOf(x.id) - slots.indexOf(y.id) : 0));
        const retreatSkill = troopSkills.find(
          (s) => s.enabled && isEmergencyRetreatSkill(s.id) && (a.skillStates ?? []).some((st) => st.skillId === s.id),
        );
        if (actives.length === 0 && !retreatSkill) return '';
        const portraitStyle = getPortraitStyle(baseId);
        const badgeStyle = portraitStyle
          ? ` style="background-image:${portraitStyle.backgroundImage.replace(/"/g, '&quot;')};background-position:${portraitStyle.backgroundPosition}"`
          : '';
        const actorBadge = `<span class="sb-actor-badge"${badgeStyle} aria-hidden="true">${portraitStyle ? '' : a.name.slice(0, 1)}</span>`;
        const btns = actives.map((s) => {
          const keyLabel = hotkey <= 9 ? `<span class="sb-hotkey">${hotkey++}</span>` : '';
          const icon = SKILL_ICONS[s.id] ?? '';
          const tip = isManual
            ? `${s.name}: ${s.description} (Click or press key to cast)`
            : `${s.name}: ${s.description} (Auto-cast active)`;
          return `
            <button type="button" class="sb-btn${a.hp <= 0 ? ' is-dead' : ''}" data-actor-id="${a.id}" data-cast-skill="${s.id}" title="${tip}" aria-label="${s.name}">
              ${actorBadge}
              ${keyLabel}
              ${icon ? `<img src="${icon}" width="24" height="24" alt="">` : ''}
              <span class="sb-cd-sweep" aria-hidden="true"></span>
              <span class="sb-cd-text" aria-hidden="true"></span>
            </button>`;
        }).join('') + (retreatSkill ? (() => {
          const icon = SKILL_ICONS[retreatSkill.id] ?? '';
          const tip = isManual
            ? `${retreatSkill.name}: ${retreatSkill.description} (Emergency Retreat · Click to dash)`
            : `${retreatSkill.name}: ${retreatSkill.description} (Emergency Retreat · Auto-dodges enemy telegraphs and retreats at low HP)`;
          return `
            <button type="button" class="sb-btn sb-btn-retreat${a.hp <= 0 ? ' is-dead' : ''}" data-actor-id="${a.id}" data-cast-skill="${retreatSkill.id}" title="${tip}" aria-label="${retreatSkill.name} (Retreat)">
              ${actorBadge}
              <span class="sb-hotkey sb-retreat-tag">Dash</span>
              ${icon ? `<img src="${icon}" width="24" height="24" alt="">` : ''}
              <span class="sb-cd-sweep" aria-hidden="true"></span>
              <span class="sb-cd-text" aria-hidden="true"></span>
            </button>`;
        })() : '');
        return `
          <div class="sb-group">
            <span class="sb-owner">${a.name}</span>
            <div class="sb-btns">${btns}</div>
          </div>`;
      }).filter(Boolean).join('');

      skillBarEl.classList.toggle('is-manual', isManual);
      skillBarEl.classList.toggle('is-auto', !isManual);
      skillBarEl.innerHTML = `
        <div class="sb-header">
          <button type="button" class="sb-mode-pill" data-crypt-mode-toggle aria-pressed="${isManual}" title="Switch between Automode and Manual">
            <span class="sb-mode-dot" aria-hidden="true"></span>
            <span class="sb-mode-text">${isManual ? 'MANUAL CAST' : 'AUTOMODE'}</span>
          </button>
          <span class="sb-hint">${isManual ? 'Click a skill or press 1–9 to cast' : 'Skills fire automatically · toggle MANUAL to control'}</span>
        </div>
        <div class="sb-groups">${groups}</div>
      `;
    }

    // Update skill button cooldowns and queued states in-place
    for (const btn of skillBarEl.querySelectorAll<HTMLButtonElement>('[data-cast-skill]')) {
      const actorId = btn.dataset.actorId!;
      const skillId = btn.dataset.castSkill!;
      const actor = deployedHeroes.find((a) => a.id === actorId);
      const st = actor?.skillStates?.find((s) => s.skillId === skillId);
      const remaining = st?.remainingMs ?? 0;
      const total = st?.cooldownMs ?? 0;
      const queued = enc.queuedSkills.some((q) => q.actorId === actorId && q.skillId === skillId);
      const dead = !actor || actor.hp <= 0 || enc.winner !== null;
      btn.disabled = dead || !isManual || remaining > 0;
      btn.classList.toggle('is-ready', isManual && !dead && remaining <= 0 && !queued);
      btn.classList.toggle('is-queued', queued);
      btn.classList.toggle('is-cooling', remaining > 0);

      const sweep = btn.querySelector<HTMLElement>('.sb-cd-sweep');
      const cdText = btn.querySelector<HTMLElement>('.sb-cd-text');
      if (sweep) {
        const pct = total > 0 && remaining > 0 ? Math.round((remaining / total) * 100) : 0;
        sweep.style.setProperty('--cd', `${pct}%`);
      }
      if (cdText) setText(cdText, remaining > 0 ? `${(remaining / 1000).toFixed(1)}s` : '');
    }
  }

  scene.onChange(renderFight);
  expedition.onChange(renderFight);
  store.onChange((p) => { renderProgress(p); renderPortrait(); });
  renderPortrait();
  renderProgress();
  renderFight();
}
