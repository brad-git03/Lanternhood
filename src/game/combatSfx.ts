// Turns encounter events into sound cues (SOUND_EFFECTS.md sections 1–4 and 6). Each event plays
// once, however many fixed steps ran in one frame, exactly like the floating damage numbers.
// Used by the crypt, Emberstead Fields / Sunscar Steppe encounters and home raids.
import type { Combatant, Encounter, EncounterEvent } from '../sim/encounter';
import { SKILL_BY_ID } from '../sim/skills';
import { sound } from './audio';

type HeroKit = 'warden' | 'wizard' | 'priest' | 'bard' | 'merchant' | 'rogue' | 'ninja' | 'brawler' | 'crusader' | 'gunner' | 'archer' | 'alchemist' | 'sage' | 'fencer';

/** Fencer cues fall back to the borrowed placeholders until their generated takes exist. */
const fc = (cue: string, fallback: string) => (sound.has(cue) ? cue : fallback);

function heroKit(a: Combatant): HeroKit {
  if (a.caster) return a.caster;
  if (a.basicSkillId?.startsWith('aegis-sage')) return 'sage';
  if (a.bard) return 'bard';
  if (a.merchant) return 'merchant';
  if (a.rogue) return 'rogue';
  if (a.ninja) return 'ninja';
  if (a.brawler) return 'brawler';
  if (a.crusader) return 'crusader';
  if (a.gunner) return 'gunner';
  if (a.archer) return 'archer';
  if (a.alchemist) return 'alchemist';
  if (a.fencer) return 'fencer';
  return 'warden';
}

/** Played at the start of a basic swing (melee weapons whose whoosh comes before the hit). */
const BASIC_SWING: Partial<Record<HeroKit, string>> = {
  warden: 'hero_warden_sword-swing',
  archer: 'hero_archer_bow-draw',
  merchant: 'hero_merchant_axe-swing',
  fencer: fc('hero_fencer_rapier-swing', 'hero_warden_sword-swing'),
};

/** Played when a basic attack lands. */
const BASIC_HIT: Record<HeroKit, string> = {
  warden: 'hero_warden_sword-hit',
  wizard: 'hero_wizard_fireball-impact',
  priest: 'hero_priest_spark-impact',
  bard: 'hero_bard_sound-wave-impact',
  merchant: 'hero_merchant_axe-hit',
  rogue: 'hero_rogue_dagger-slash',
  ninja: 'hero_ninja_shuriken-hit',
  brawler: 'hero_brawler_punch',
  crusader: 'hero_crusader_mace-strike',
  gunner: 'hero_gunner_bullet-hit',
  archer: 'hero_archer_arrow-hit',
  alchemist: 'hero_alchemist_flask-shatter',
  sage: 'hero_priest_spark-impact',
  fencer: fc('hero_fencer_rapier-hit', 'hero_warden_sword-hit'),
};

/** Skill hits with their own impact. `null` means another event already carries the sound. */
const SKILL_HIT: Record<string, string | null> = {
  'warden-tempered-strike': 'hero_warden_tempered-impact',
  'warden-oathblade-flurry': 'hero_warden_sweeping-cut',
  'warden-moon-slice': 'hero_warden_sweeping-cut',
  'wizard-firebolt': 'hero_wizard_firebolt-impact',
  'wizard-storm-rain': null,
  'wizard-meteor-storm': null,
  'bard-discord': null,
  'bard-resonant-chord': 'hero_bard_discord',
  'merchant-coin-burst': null,
  'merchant-greataxe-cleave': 'hero_warden_sweeping-cut',
  'rogue-backstab': 'hero_rogue_backstab-hit',
  'rogue-fan-of-knives': 'hero_rogue_twin-strike',
  'ninja-shuriken-fan': 'hero_ninja_shuriken-hit',
  'ninja-shadow-star': 'hero_ninja_shadow-star-impact',
  'ninja-thunder-seal': fc('hero_wizard_storm-rain-impact', 'hero_wizard_storm-volley'),
  'brawler-flurry-of-blows': 'hero_brawler_punch',
  'brawler-spinning-kick': null,
  'brawler-comet-drive': 'hero_brawler_punch',
  'brawler-meteor-knuckle': 'hero_brawler_punch',
  'brawler-counter-stance': null,
  'crusader-judgement-smite': 'hero_crusader_smite',
  'crusader-aegis-reprisal': 'hero_crusader_smite',
  'gunner-buckshot-blast': null,
  'gunner-trigger-rush': 'hero_gunner_carbine-shot',
  'gunner-deadeye-cannon': 'hero_gunner_ap-impact',
  'warden-lantern-bulwark': 'hero_warden_sweeping-cut',
  'warden-shielded-lunge': 'hero_warden_tempered-impact',
  'wizard-ignite': 'hero_wizard_firebolt-impact',
  'wizard-frost-nova': 'hero_wizard_firebolt-impact',
  'priest-consecrated-nova': 'hero_priest_radiant-impact',
  'bard-tempo-break': 'hero_bard_discord',
  'merchant-bribe-distract': 'hero_merchant_coin-burst',
  'merchant-heavy-overhead': 'hero_warden_tempered-impact',
  'rogue-venom-coating': 'hero_rogue_twin-strike',
  'rogue-shadow-step': 'hero_rogue_backstab-hit',
  'ninja-shadow-clone-technique': 'hero_ninja_shuriken-hit',
  'ninja-caltrops': 'hero_ninja_shuriken-hit',
  'brawler-concussive-blow': 'hero_brawler_punch',
  'crusader-sanctified-bastion': 'hero_crusader_smite',
  'crusader-guardians-covenant': 'hero_crusader_smite',
  'gunner-incendiary-round': 'hero_gunner_carbine-shot',
  'gunner-backstep-shot': 'hero_gunner_carbine-shot',
  'reaper-crimson-eclipse': 'hero_warden_sweeping-cut',
  'dragoon-skyward-leap': 'hero_warden_sword-swing',
  'dragoon-piercing-skewer': 'hero_warden_sword-swing',
  'dragoon-dragonrend-sweep': 'hero_warden_sweeping-cut',
  'samurai-triple-slash': 'hero_warden_sword-hit',
  'samurai-death-mark': 'hero_warden_tempered-impact',
  'samurai-crimson-iaido': 'hero_warden_sword-hit',
  'alchemist-miasma-pool': 'hero_wizard_fireball-impact',
  'alchemist-volatile-flask': 'hero_wizard_fireball-impact',
  'alchemist-volatile-brew': 'hero_wizard_fireball-impact',
  // Ultimates: the cast and `ultimate-fx` cues carry the signature sound, so each tick only
  // adds the class's ordinary impact. These multi-hit ones are fully covered by their fx cue.
  'wizard-thunderstorm': null,
  'merchant-runaway-fortune': null,
  'rogue-thousand-cuts': null,
  'brawler-heaven-shattering-fist': null,
  'reaper-last-reaping': null,
  'reaper-blood-harvest': 'hero_reaper_blood-harvest',
  'fencer-feinting-step': fc('hero_fencer_lunge-hit', 'hero_rogue_backstab-hit'),
  'fencer-piercing-lunge': fc('hero_fencer_lunge-hit', 'hero_rogue_backstab-hit'),
  'fencer-riposte': fc('hero_fencer_riposte-counter', 'hero_warden_tempered-impact'),
  'fencer-starpoint-constellation': fc('hero_fencer_thousandfold-needle', 'hero_rogue_dagger-slash'),
};

/** Windups and instant reactions, on the `skill-cast` event. */
const SKILL_CAST: Record<string, string> = {
  'warden-tempered-strike': 'hero_warden_tempered-windup',
  'warden-lantern-guard': 'hero_warden_lantern-guard',
  'wizard-firebolt': 'hero_wizard_channel',
  'rogue-backstab': 'hero_rogue_backstab-blink',
  'ninja-shuriken-fan': 'hero_ninja_shuriken-fan',
  'samurai-crimson-iaido': 'hero_warden_tempered-windup',
  'priest-purifying-light': 'hero_priest_purifying-light',
  'bard-hymn-of-focus': 'hero_bard_hymn-of-focus',
  'bard-grand-symphony': 'hero_bard_battle-song',
  'reaper-executioners-mark': 'hero_reaper_executioners-mark',
  'brawler-iron-reversal': 'hero_brawler_iron-guard',
  'aegis-sage-arcane-enlightenment': 'hero_sage_enlightenment',
  'aegis-sage-runic-convergence': 'hero_sage_arcane-barrier',
  'necromancer-abyssal-damnation': fc('hero_necromancer_corpse-explosion', 'hero_wizard_fireball-impact'),
  'cryomancer-glacial-cataclysm': fc('hero_cryomancer_glacial-burst', 'hero_wizard_storm-volley'),
  // Ultimates (every ultimate emits `skill-cast` when it starts).
  'rogue-thousand-cuts': 'hero_rogue_sonic-slash',
  'brawler-heaven-shattering-fist': 'hero_brawler_final-fist-charge',
  'wizard-heavens-wrath': 'hero_wizard_channel',
  'ninja-phantom-clone-ambush': 'hero_ninja_shuriken-overthrow',
  'dragoon-twin-breath-cataclysm': 'hero_dragoon_dragon-dash',
  'fencer-en-garde': fc('hero_fencer_en-garde', 'hero_samurai_blade-rhythm'),
  'fencer-starpoint-constellation': fc('hero_fencer_thousandfold', 'hero_rogue_sonic-slash'),
};

/** Ultimate visuals that carry a sound, keyed `skillId:effect`. Played once per cast and moment. */
const ULTIMATE_FX: Record<string, string> = {
  'rogue-thousand-cuts:cuts-finisher': 'hero_rogue_sonic-finisher',
  'alchemist-catastrophic-reaction:reaction-rupture': 'hero_alchemist_acid-splash',
  'brawler-heaven-shattering-fist:fist-wave-1': 'hero_brawler_final-fist',
  'brawler-heaven-shattering-fist:fist-wave-2': 'hero_brawler_final-fist',
  'brawler-heaven-shattering-fist:fist-wave-3': 'hero_brawler_final-fist',
  'merchant-runaway-fortune:fortune-explosion': 'hero_merchant_power-swing',
  'wizard-heavens-wrath:wrath-bolt': 'hero_wizard_thunderstorm',
  'wizard-heavens-wrath:wrath-divine-strike': 'hero_wizard_thunderstorm',
  'wizard-heavens-wrath:wrath-retribution': 'hero_wizard_thunderstorm',
  'ninja-phantom-clone-ambush:ambush-shuriken-wave': 'hero_ninja_overthrow-grind',
  'ninja-phantom-clone-ambush:ambush-seal-burst': 'hero_ninja_shuriken-overthrow',
  'priest-seraphim-sanctuary:sanctuary-wings': 'hero_priest_renovatio',
  'priest-seraphim-sanctuary:sanctuary-pulse': 'hero_priest_renovatio',
  'druid-briar-thorn-maelstrom:maelstrom-thorns': fc('hero_druid_entangling-roots', 'combat_buff-apply'),
  'druid-briar-thorn-maelstrom:maelstrom-shatter': fc('hero_druid_entangling-roots', 'combat_buff-apply'),
  'samurai-thousand-petal-tempest:tempest-finisher': 'hero_samurai_samurai-will',
  'crusader-grand-cross-cathedral:grand-cross-pillars': 'hero_crusader_devotion',
  'aegis-sage-runic-convergence:runic-supernova': 'hero_sage_arcane-barrier',
  'necromancer-abyssal-damnation:abyssal-implosion': fc('hero_necromancer_corpse-explosion', 'hero_wizard_fireball-impact'),
  'necromancer-abyssal-damnation:eternal-torment-slam': fc('hero_necromancer_corpse-explosion', 'hero_wizard_fireball-impact'),
  'cryomancer-glacial-cataclysm:cataclysm-shatter': fc('hero_cryomancer_glacial-burst', 'hero_wizard_storm-volley'),
  'dragoon-twin-breath-cataclysm:cataclysm-breath': 'hero_dragoon_dragon-dash',
  'dragoon-twin-breath-cataclysm:cataclysm-hit': 'hero_dragoon_dragon-dash-hit',
  'reaper-last-reaping:reaping-slash': 'hero_reaper_grims-reaper',
  'reaper-last-reaping:reaping-shockwave': 'hero_reaper_grims-reaper',
  'gunner-death-carousel:carousel-burst': 'hero_gunner_buckshot',
  'gunner-death-carousel:carousel-shockwave': 'hero_gunner_buckshot',
  'warden-trinity-severance:trinity-slash-1': 'hero_warden_sword-spin',
  'warden-trinity-severance:trinity-slash-2': 'hero_warden_sword-spin',
  'warden-trinity-severance:trinity-final-slash': fc('hero_warden_tempered-strike', 'hero_warden_tempered-impact'),
  'archer-gale-prism-barrage:gale-charge': 'hero_archer_sharpshoot-charge',
  'archer-gale-prism-barrage:gale-wave': 'hero_archer_arrow-release',
  'fencer-starpoint-constellation:star-detonation': fc('hero_fencer_thousandfold-finisher', 'hero_rogue_sonic-finisher'),
};

/** Aegis Sage area spells, on `sage-release`. */
const SAGE_RELEASE: Record<string, string> = {
  'aegis-sage-arcane-downpour': 'hero_sage_downpour',
  'aegis-sage-runic-imprisonment': 'hero_sage_imprisonment',
};

/** Weapon enchant procs, by affix. */
const ENCHANT_PROC: Record<string, string> = {
  blazing: 'combat_enchant-blazing',
  frostbite: 'combat_enchant-frostbite',
  vampiric: 'combat_enchant-vampiric',
  tempest: 'combat_enchant-tempest',
  executioner: 'combat_enchant-executioner',
  aegis: 'combat_enchant-aegis',
};

/** Projectile launches, on `cast-release`, keyed by the projectile's visual. */
const RELEASE: Record<string, string | null> = {
  'archer-arrow': 'hero_archer_arrow-release',
  'archer-pinning-arrow': 'hero_archer_pinning-shot',
  'archer-piercing-arrow': 'hero_archer_piercing-shot',
  wizard: 'hero_wizard_fireball-cast',
  priest: 'hero_priest_spark-cast',
  firebolt: 'hero_wizard_firebolt-cast',
  radiant: null,
  'sound-wave': 'hero_bard_sound-wave',
  discord: 'hero_bard_discord',
  shuriken: 'hero_ninja_shuriken-throw',
  'shadow-star': 'hero_ninja_shadow-star-throw',
  'shuriken-sparks': 'hero_ninja_shuriken-throw',
  bullet: 'hero_gunner_carbine-shot',
  'armor-piercing-bullet': 'hero_gunner_ap-round',
  'gold-dart': 'hero_sage_gold-dart',
  'ward-ring': null,
};

const SHIELD: Record<string, string> = {
  'wizard-arcane-ward': 'hero_wizard_arcane-ward',
  'priest-sanctuary': 'hero_priest_sanctuary',
  'bard-inspiring-aura': 'hero_bard_inspiring-aura',
  'crusader-bastion-of-faith': 'hero_crusader_bastion',
  'crusader-divine-intervention': 'hero_crusader_divine-intervention',
  'aegis-sage-aegis-ward': 'hero_sage_aegis-ward',
};

const MONSTER_ATTACK: Record<string, string> = {
  skeleton: 'monster_skeleton_swipe',
  zombie: 'monster_zombie_attack',
  slime: 'monster_slime_attack',
  bat: 'monster_bat_attack',
  earthlime: 'monster_earthlime_attack',
  'tutorial-earthlime': 'monster_earthlime_attack',
  earthliar: 'monster_earthliar_attack',
  'tutorial-earthliar': 'monster_earthliar_attack',
  treant: 'monster_treant_attack',
  'two-headed-serpent': 'monster_serpent_bite',
  'field-boar': 'monster_zombie_attack',
  'bramble-hare': 'monster_earthliar_attack',
  'moss-beetle': 'monster_treant_attack',
  'cinder-crow': 'monster_bat_attack',
  'spore-moth': 'monster_bat_attack',
  'hollow-hound': 'monster_zombie_attack',
  'root-creeper': 'monster_treant_attack',
  'wisp-owl': 'monster_bat_attack',
  'sand-viper': 'monster_serpent_bite',
  'mirage-jackal': 'monster_zombie_attack',
  'cactus-golem': 'monster_treant_attack',
  'sun-scarab': 'monster_skeleton_swipe',
  'bog-toad': 'monster_slime_attack',
  'leech-crawler': 'monster_slime_attack',
  'fen-wraith': 'monster_bat_attack',
  'mire-snapper': 'monster_treant_attack',
  'icicle-bat': 'monster_bat_attack',
  'frost-fox': 'monster_zombie_attack',
  'glacier-beetle': 'monster_skeleton_swipe',
  'frost-yeti': 'monster_treant_attack',
};

const MONSTER_DEATH: Record<string, string> = {
  skeleton: 'monster_skeleton_death',
  zombie: 'monster_zombie_death',
  slime: 'monster_slime_death',
  bat: 'monster_bat_death',
  earthlime: 'monster_slime_death',
  'tutorial-earthlime': 'monster_slime_death',
  earthliar: 'monster_bat_death',
  'tutorial-earthliar': 'monster_bat_death',
  treant: 'monster_treant_death',
  'two-headed-serpent': 'monster_serpent_death',
  'field-boar': 'monster_zombie_death',
  'bramble-hare': 'monster_bat_death',
  'moss-beetle': 'monster_treant_death',
  'cinder-crow': 'monster_bat_death',
  'spore-moth': 'monster_bat_death',
  'hollow-hound': 'monster_zombie_death',
  'root-creeper': 'monster_treant_death',
  'wisp-owl': 'monster_bat_death',
  'sand-viper': 'monster_serpent_death',
  'mirage-jackal': 'monster_zombie_death',
  'cactus-golem': 'monster_treant_death',
  'sun-scarab': 'monster_skeleton_death',
  'bog-toad': 'monster_slime_death',
  'leech-crawler': 'monster_slime_death',
  'fen-wraith': 'monster_bat_death',
  'mire-snapper': 'monster_treant_death',
  'icicle-bat': 'monster_bat_death',
  'frost-fox': 'monster_zombie_death',
  'glacier-beetle': 'monster_skeleton_death',
  'frost-yeti': 'monster_treant_death',
};

/** Surface the hit lands on, layered quietly under the weapon. */
function material(target: Combatant): string {
  if (target.monster === 'skeleton') return 'combat_hit-bone';
  if (target.monster === 'slime' || target.monster === 'earthlime' || target.monster === 'tutorial-earthlime') return 'combat_hit-slime';
  if (target.team === 'hero') {
    const kit = heroKit(target);
    return kit === 'warden' || kit === 'crusader' || target.dragoon ? 'combat_hit-armor' : 'combat_hit-flesh';
  }
  return 'combat_hit-flesh';
}

/** Bosses reuse their kit's sounds, a little deeper. */
const BOSS_RATE = 0.86;

type RaidEvent = { t: number; type: 'hall-hit' | 'hall-regen' };

export class CombatSfx {
  private consumed = 0;

  /** `audible` lets the overworld silence fights on a map the player isn't looking at. */
  constructor(private readonly audible: () => boolean = () => true) {}

  reset(): void {
    this.consumed = 0;
  }

  sync(enc: Encounter): void {
    const events = enc.events as readonly (EncounterEvent | RaidEvent)[];
    if (this.consumed > events.length) this.consumed = 0;
    // After a long catch-up only the newest moments are worth hearing.
    const fresh = events.slice(Math.max(this.consumed, events.length - 60));
    this.consumed = events.length;
    if (!fresh.length || !this.audible()) return;

    const byId = new Map(enc.actors.map((a) => [a.id, a]));
    const skillStarts = new Set<string>();
    for (const e of fresh) if (e.type === 'skill-cast') skillStarts.add(`${e.actor}@${e.t}`);
    const once = new Set<string>();
    const play = (cue: string, key: string, opts: Parameters<typeof sound.play>[1] = {}) => {
      if (once.has(key)) return;
      once.add(key);
      sound.play(cue, opts);
    };

    for (const e of fresh) {
      switch (e.type) {
        case 'attack-start': {
          const a = byId.get(e.attacker);
          if (!a || skillStarts.has(`${a.id}@${e.t}`)) break;
          if (a.team === 'hero') {
            const cue = BASIC_SWING[heroKit(a)];
            if (cue) sound.play(cue);
          } else if (a.monster && MONSTER_ATTACK[a.monster]) {
            sound.play(MONSTER_ATTACK[a.monster], { rate: a.boss ? BOSS_RATE : 1 });
          }
          break;
        }
        case 'hit': {
          const attacker = byId.get(e.attacker);
          const target = byId.get(e.target);
          if (attacker?.team === 'hero') {
            const skill = e.skillId && SKILL_BY_ID[e.skillId]?.kind !== 'basic' ? e.skillId : null;
            const cue = skill && skill in SKILL_HIT ? SKILL_HIT[skill] : BASIC_HIT[heroKit(attacker)];
            // Area skills hit several enemies on one tick: one sound for the swing.
            if (cue) play(cue, `${cue}#${e.attackId}@${e.t}`);
          }
          if (target && e.hpLost > 0 && e.skillId !== 'void-singularity-tick' && e.skillId !== 'void-singularity') play(material(target), `mat:${target.id}@${e.t}`);
          if (e.critical) play('combat_crit', `crit@${e.t}`);
          if (e.blocked) {
            const wardenGuard = target && target.team === 'hero' && heroKit(target) === 'warden' && target.guard;
            play(wardenGuard ? 'hero_warden_lantern-guard-block' : 'combat_block', `block:${e.target}@${e.t}`);
          }
          if (e.appraised) play('hero_merchant_appraise-spark', `appraised@${e.t}`);
          break;
        }
        case 'cast-release': {
          const visual = enc.projectiles.find((p) => p.id === e.projectileId)?.visual
            ?? byId.get(e.caster)?.caster ?? 'wizard';
          const cue = RELEASE[visual];
          if (cue) play(cue, `release:${e.caster}:${visual}@${e.t}`);
          break;
        }
        case 'projectile-expire':
          if (e.reason === 'target-lost') sound.play('combat_projectile-fizzle');
          break;
        case 'skill-cast': {
          const cue = SKILL_CAST[e.skillId];
          if (cue) play(cue, `cast:${e.actor}:${e.skillId}`);
          break;
        }
        case 'void-singularity-windup': sound.play('monster_hollow-regent_void-windup'); break;
        case 'void-singularity-open': sound.play('monster_hollow-regent_void-vortex'); break;
        case 'void-singularity-collapse': sound.play('monster_hollow-regent_void-collapse'); break;
        case 'vharok-windup': sound.play('monster_hollow-regent_void-windup'); break;
        case 'vharok-impact': sound.play('monster_hollow-regent_void-collapse'); break;
        case 'vharok-phase-transition': sound.play('battle_boss-wave'); break;
        case 'storm-windup': play('hero_wizard_channel', `storm-windup:${e.stormId}`); break;
        case 'storm-mark': sound.play('hero_wizard_storm-mark'); break;
        case 'storm-volley': sound.play('hero_wizard_storm-volley'); break;
        case 'mend-release': sound.play('hero_priest_mend-release'); break;
        case 'heal': play(e.skillId === 'priest-mend' ? 'hero_priest_mend-land' : 'combat_heal', `heal:${e.target}@${e.t}`); break;
        case 'shield': play(SHIELD[e.skillId] ?? 'combat_buff-apply', `shield:${e.skillId}@${e.t}`); break;
        case 'battle-song': sound.play('hero_bard_battle-song'); break;
        case 'discord-debuff': sound.play('hero_bard_discord-impact'); break;
        case 'archer-quickstep': sound.play('hero_archer_quickstep'); break;
        case 'ultimate-fx': {
          if (e.skillId === 'archer-gale-prism-barrage' && e.effect === 'gale-wave') sound.play('hero_archer_arrow-release');
          const cue = ULTIMATE_FX[`${e.skillId}:${e.effect}`];
          // Some cues are scheduled a little ahead of the moment they show.
          if (cue) play(cue, `ult:${e.castId}:${e.effect}@${e.t}`, { delay: Math.max(0, (e.t - enc.timeMs) / 1000) });
          break;
        }
        case 'sage-release': {
          const cue = SAGE_RELEASE[e.skillId];
          if (cue) play(cue, `sage:${e.source}:${e.skillId}@${e.t}`);
          break;
        }
        case 'mana-restore': play('hero_sage_mana-restore', `mana:${e.target}@${e.t}`); break;
        case 'mystic-resistance': play('hero_sage_mystic-resistance', `resist:${e.target}@${e.t}`); break;
        case 'enchant-proc': {
          const cue = ENCHANT_PROC[e.affix];
          if (cue) play(cue, `enchant:${e.affix}:${e.target}@${e.t}`);
          break;
        }
        case 'archer-marked': sound.play('hero_archer_marked-prey'); break;
        case 'death-arrival-slash': sound.play('hero_reaper_blood-harvest'); break;
        case 'blood-pact': sound.play('hero_reaper_grim-momentum'); break;
        case 'grim-momentum': sound.play('hero_reaper_grim-momentum'); break;
        case 'dragon-fang-thrust': sound.play(e.landed ? 'hero_dragoon_dragon-dash-hit' : 'hero_warden_sword-swing'); break;
        case 'dragons-spirit': sound.play('hero_dragoon_tailwind-stride'); break;
        case 'tailwind-stride': sound.play('hero_dragoon_tailwind-stride'); break;
        case 'impale-glint': sound.play('hero_dragoon_impale'); break;
        case 'fencer-lunge': sound.play(fc('hero_fencer_lunge', 'hero_rogue_backstab-blink')); break;
        case 'fencer-riposte-guard': sound.play(fc('hero_fencer_riposte-guard', 'hero_warden_lantern-guard')); break;
        case 'blade-reversal-block': sound.play('hero_warden_sword-swing'); break;
        case 'blade-reversal-slashes': sound.play('hero_rogue_dagger-slash'); break;
        case 'fencer-riposte-block':
        case 'fencer-parry': play(fc('hero_fencer_parry', 'hero_brawler_counter'), `parry:${e.actor}@${e.t}`); break;
        case 'fencer-exposed': sound.play(fc('hero_fencer_exposed', 'hero_reaper_executioners-mark')); break;
        case 'fencer-precision': {
          const cue = fc('hero_fencer_precision', '');
          if (cue) play(cue, `precision:${e.actor}@${e.t}`);
          break;
        }
        case 'blade-rhythm': sound.play('hero_samurai_blade-rhythm'); break;
        case 'heartseeker-cut': sound.play('hero_samurai_heartseeker'); break;
        case 'alchemical-haste': sound.play('hero_alchemist_haste'); break;
        case 'emergency-retreat-fx':
          if (e.phase === 'depart') {
            if (e.skillId === 'gunner-recoil-vault') sound.play('hero_gunner_carbine-shot');
            else if (e.skillId === 'alchemist-vapor-burst') sound.play('hero_alchemist_flask-shatter');
            else if (e.skillId === 'priest-divine-passage') sound.play('hero_priest_sanctuary');
            else if (e.skillId === 'rogue-phantom-backstep' || e.skillId === 'reaper-wraith-drift') sound.play('hero_rogue_backstab-blink');
          }
          break;
        case 'priest-blessing': sound.play('hero_priest_sanctuary'); break;
        case 'guardian-angel': sound.play('hero_priest_sanctuary'); break;
        case 'killing-intent': sound.play('hero_rogue_backstab-blink'); break;
        case 'catalytic-impact': sound.play('hero_alchemist_flask-shatter'); break;
        case 'experimental-elixir': sound.play('hero_alchemist_tonic-burst'); break;
        case 'tonic-burst': sound.play('hero_alchemist_tonic-burst'); break;
        case 'archer-volley':
        case 'skyfall-arrowstorm-wave':
          sound.play('hero_archer_arrow-release'); break;
        case 'horizon-piercer-hit': sound.play('hero_archer_arrow-release', { rate: 1.2 }); break;
        case 'appraise-mark': sound.play('hero_merchant_appraise'); break;
        case 'coin-burst':
          sound.play('hero_merchant_coin-burst');
          sound.play('combat_stun', { delay: 0.12 });
          break;
        case 'greed-pop': sound.play('hero_merchant_greed-pop'); break;
        case 'evasion': sound.play('hero_rogue_evasion'); break;
        case 'smoke-veil': sound.play('hero_ninja_smoke-veil'); break;
        case 'bleed-tick':
          if (e.skillId !== 'alchemist-catastrophic-reaction') sound.play('hero_ninja_bleed-tick');
          break;
        case 'spinning-kick': sound.play('hero_brawler_spinning-kick'); break;
        case 'counter-stance': sound.play('hero_brawler_counter'); break;
        case 'enrage-call': sound.play('hero_crusader_enrage-call'); break;
        case 'buckshot-blast': sound.play('hero_gunner_buckshot'); break;
        case 'quick-reload': sound.play('hero_gunner_reload'); break;
        case 'trigger-rush-cast': sound.play('hero_gunner_reload', { rate: 1.15 }); break;
        case 'trigger-rush-followup': sound.play('hero_gunner_carbine-shot', { rate: 1.25 }); break;
        case 'deadeye-fire': sound.play('hero_gunner_ap-impact', { rate: e.empowered ? 0.9 : 1.0 }); break;
        case 'withering-brand-cast': sound.play(fc('hero_necromancer_soul-curse', 'hero_wizard_fireball-cast')); break;
        case 'gravebind-field-spawn': sound.play(fc('hero_necromancer_bone-prison', 'hero_wizard_arcane-ward')); break;
        case 'soulbound-legion-cast': sound.play(fc('hero_necromancer_undead-empowerment', 'combat_buff-apply')); break;
        case 'stillwater-draw-cast': sound.play('hero_warden_tempered-windup', { rate: 1.2 }); break;
        case 'tempo-break-cast': sound.play('hero_bard_discord'); break;
        case 'serpent-windup': sound.play('monster_serpent_windup'); break;
        case 'serpent-release': sound.play(e.element === 'fire' ? 'monster_serpent_fire-breath' : 'monster_serpent_ice-cone'); break;
        case 'kharok-rupture-mark': sound.play('monster_regent_sigil', { rate: 0.9 }); break;
        case 'death': {
          const a = byId.get(e.actor);
          if (!a) break;
          if (a.team === 'hero') sound.play('combat_hero-down');
          else if (a.boss) sound.play('monster_boss_death');
          else if (a.monster && MONSTER_DEATH[a.monster]) play(MONSTER_DEATH[a.monster], `death:${a.monster}@${e.t}`);
          break;
        }
        case 'wave-start': {
          const boss = enc.waves[e.wave]?.some((s) => s.boss);
          if (boss) {
            sound.play('battle_boss-wave');
            sound.play('monster_boss_roar', { delay: 0.35 });
          } else {
            sound.play('battle_wave-start');
          }
          break;
        }
        case 'wave-cleared': sound.play('battle_wave-cleared'); break;
        case 'outcome': sound.play(e.winner === 'hero' ? 'battle_victory' : 'battle_defeat'); break;
        case 'left-room': play('battle_troops-leave', 'left-room'); break;
        case 'hall-hit': sound.play('raid_hall-hit'); break;
        case 'hall-regen': sound.play('raid_hall-regen'); break;
        default: break;
      }
    }
  }
}
