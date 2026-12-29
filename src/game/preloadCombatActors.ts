import type Phaser from 'phaser';
import type { Action } from '../sim/clips';
import {
  CASTER_KITS, type CasterId, type BardSkillClip, type RogueSkillClip, type BrawlerSkillClip,
  type CrusaderSkillClip, type DragoonSkillClip, type GunnerSkillClip, type NinjaSkillClip, type ReaperSkillClip,
} from '../sim/class';
import { preloadLevelUpFx } from './levelUpFx';
import { preloadSkillFx } from './SkillFxView';
import {
  BARD_HAND_GEAR_SHEETS, BARD_SKILL_CUFF_SHEETS, bardHandGearKey, bardSkillCuffKey,
  MERCHANT_APPRAISAL_TAG_KEY, MERCHANT_APPRAISAL_TAG_URL, MERCHANT_AXE_GOLD_GLOW_KEY, MERCHANT_AXE_GOLD_GLOW_URL,
  MERCHANT_CUFF_SHEETS, MERCHANT_HAND_GEAR_SHEETS, merchantCuffKey, merchantHandGearKey,
  ROGUE_HAND_GEAR_SHEETS, ROGUE_SKILL_CUFF_SHEETS, rogueHandGearKey, rogueSkillCuffKey,
  NINJA_CUFF_SHEETS, NINJA_HAND_GEAR_SHEETS, ninjaCuffKey, ninjaHandGearKey,
  BRAWLER_BODY_SHEETS, BRAWLER_BRACER_SHEETS, brawlerBodyKey, brawlerBracerKey,
  CRUSADER_BODY_SHEETS, CRUSADER_MACE_SHEETS, CRUSADER_SHIELD_SHEETS, crusaderBodyKey, crusaderMaceKey, crusaderShieldKey,
  GUNNER_BODY_SHEETS, GUNNER_CARBINE_SHEETS, gunnerBodyKey, gunnerCarbineKey,
  REAPER_CUFF_SHEETS, REAPER_SCYTHE_SHEETS, reaperCuffBaseKey, reaperScytheKey, preloadClassSkins,
  DRAGOON_BODY_SHEETS, DRAGOON_HALBERD_SHEETS, dragoonBodyKey, dragoonHalberdKey,
  preloadSamurai, preloadAlchemist, preloadAegisSage, preloadFencer, preloadLanternClasses,
  COPPER_SWORD, SWORD_URL, CRIMSON_SWORD, CRIMSON_SWORD_URL,
  WANDS, WAND_URLS, FIREBALL_URLS, fireballKey, preloadActorSheets,
} from './assets';

/** Actor, equipment and skill textures shared by the crypt and the standalone skill preview. */
export function preloadCombatActors(scene: Phaser.Scene, campSkills?: readonly string[]): void {
  scene.load.image(COPPER_SWORD.textureKey, SWORD_URL);
  scene.load.image(CRIMSON_SWORD.textureKey, CRIMSON_SWORD_URL);
  preloadSkillFx(scene, campSkills);
  for (const [clip, url] of Object.entries(ROGUE_SKILL_CUFF_SHEETS) as [RogueSkillClip, string][]) {
    scene.load.spritesheet(rogueSkillCuffKey(clip), url, { frameWidth: 96, frameHeight: 96 });
  }
  for (const [action, url] of Object.entries(ROGUE_HAND_GEAR_SHEETS) as [Action | RogueSkillClip, string][]) {
    scene.load.spritesheet(rogueHandGearKey(action), url, { frameWidth: 96, frameHeight: 96 });
  }
  if (campSkills) {
    // Camp actors use their default gear and a skeleton target. Skip the
    // equipment catalog, class skins and the rest of the world's actors.
    preloadActorSheets(scene, new Set(['crypt-skeleton', 'lantern-warden', 'wizard-cuff',
      'wizard-wand', 'rogue-cuff', 'archer-cuff', 'archer-bow', 'archer-ironwood']));
    scene.load.image(WANDS.wizard.textureKey, WAND_URLS.wizard);
    const { frameWidth, frameHeight } = CASTER_KITS.wizard.projectile;
    scene.load.spritesheet(fireballKey('wizard'), FIREBALL_URLS.wizard, { frameWidth, frameHeight });
    return;
  }
  preloadLevelUpFx(scene);
  preloadSamurai(scene);
  preloadAlchemist(scene);
  preloadFencer(scene);
  preloadLanternClasses(scene);
  preloadAegisSage(scene);
  for (const id of Object.keys(CASTER_KITS) as CasterId[]) {
    scene.load.image(WANDS[id].textureKey, WAND_URLS[id]);
    const p = CASTER_KITS[id].projectile;
    scene.load.spritesheet(fireballKey(id), FIREBALL_URLS[id], { frameWidth: p.frameWidth, frameHeight: p.frameHeight });
  }
  preloadActorSheets(scene);
  for (const [clip, url] of Object.entries(BARD_SKILL_CUFF_SHEETS) as [BardSkillClip, string][]) {
    scene.load.spritesheet(bardSkillCuffKey(clip), url, { frameWidth: 48, frameHeight: 48 });
  }
  for (const [action, url] of Object.entries(BARD_HAND_GEAR_SHEETS) as [Action | BardSkillClip, string][]) {
    scene.load.spritesheet(bardHandGearKey(action), url, { frameWidth: 48, frameHeight: 48 });
  }
  for (const [action, url] of Object.entries(MERCHANT_CUFF_SHEETS) as [Action | 'appraise-weakness', string][]) {
    scene.load.spritesheet(merchantCuffKey(action), url, { frameWidth: 64, frameHeight: 64 });
  }
  for (const [action, url] of Object.entries(MERCHANT_HAND_GEAR_SHEETS) as [Action | 'appraise-weakness', string][]) {
    scene.load.spritesheet(merchantHandGearKey(action), url, { frameWidth: 64, frameHeight: 64 });
  }
  scene.load.spritesheet(MERCHANT_APPRAISAL_TAG_KEY, MERCHANT_APPRAISAL_TAG_URL, { frameWidth: 64, frameHeight: 64 });
  scene.load.spritesheet(MERCHANT_AXE_GOLD_GLOW_KEY, MERCHANT_AXE_GOLD_GLOW_URL, { frameWidth: 64, frameHeight: 64 });
  for (const [action, url] of Object.entries(NINJA_CUFF_SHEETS) as [Action | NinjaSkillClip, string][]) {
    scene.load.spritesheet(ninjaCuffKey(action), url, { frameWidth: 48, frameHeight: 48 });
  }
  for (const [action, url] of Object.entries(NINJA_HAND_GEAR_SHEETS) as [Action | NinjaSkillClip, string][]) {
    scene.load.spritesheet(ninjaHandGearKey(action), url, { frameWidth: 48, frameHeight: 48 });
  }
  for (const [action, url] of Object.entries(BRAWLER_BODY_SHEETS) as [Action | BrawlerSkillClip, string][]) {
    scene.load.spritesheet(brawlerBodyKey(action), url, { frameWidth: 48, frameHeight: 48 });
  }
  for (const [action, url] of Object.entries(BRAWLER_BRACER_SHEETS) as [Action | BrawlerSkillClip, string][]) {
    scene.load.spritesheet(brawlerBracerKey(action), url, { frameWidth: 48, frameHeight: 48 });
  }
  for (const [action, url] of Object.entries(CRUSADER_BODY_SHEETS) as [Action | CrusaderSkillClip, string][]) {
    scene.load.spritesheet(crusaderBodyKey(action), url, { frameWidth: 64, frameHeight: 56 });
  }
  for (const [action, url] of Object.entries(CRUSADER_MACE_SHEETS) as [Action | CrusaderSkillClip, string][]) {
    scene.load.spritesheet(crusaderMaceKey(action), url, { frameWidth: 64, frameHeight: 56 });
  }
  for (const [action, url] of Object.entries(CRUSADER_SHIELD_SHEETS) as [Action | CrusaderSkillClip, string][]) {
    scene.load.spritesheet(crusaderShieldKey(action), url, { frameWidth: 64, frameHeight: 56 });
  }
  for (const [action, url] of Object.entries(GUNNER_BODY_SHEETS) as [Action | GunnerSkillClip, string][]) {
    scene.load.spritesheet(gunnerBodyKey(action), url, { frameWidth: 64, frameHeight: 56 });
  }
  for (const [action, url] of Object.entries(GUNNER_CARBINE_SHEETS) as [Action | GunnerSkillClip, string][]) {
    scene.load.spritesheet(gunnerCarbineKey(action), url, { frameWidth: 64, frameHeight: 56 });
  }
  for (const [action, url] of Object.entries(REAPER_CUFF_SHEETS) as [Action | ReaperSkillClip | 'cast', string][]) {
    scene.load.spritesheet(reaperCuffBaseKey(action), url, { frameWidth: 88, frameHeight: 88 });
  }
  preloadClassSkins(scene, 'reaper', 88, 88);
  for (const [action, url] of Object.entries(REAPER_SCYTHE_SHEETS) as [Action | ReaperSkillClip | 'cast', string][]) {
    scene.load.spritesheet(reaperScytheKey(action), url, { frameWidth: 88, frameHeight: 88 });
  }
  for (const [action, url] of Object.entries(DRAGOON_BODY_SHEETS) as [Action | DragoonSkillClip, string][]) {
    scene.load.spritesheet(dragoonBodyKey(action), url, { frameWidth: 112, frameHeight: 96 });
  }
  for (const [action, url] of Object.entries(DRAGOON_HALBERD_SHEETS) as [Action | DragoonSkillClip, string][]) {
    scene.load.spritesheet(dragoonHalberdKey(action), url, { frameWidth: 112, frameHeight: 96 });
  }
}
