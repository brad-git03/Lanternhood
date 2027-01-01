import { lanternSheet } from '../game/assets';
import { isLanternClass } from '../sim/class/lanternhood';
import {
  ARCHER_BOW_IDLE_URL, aegisSageSheet,
  BARD_HAND_GEAR_SHEETS,
  BRAWLER_BRACER_SHEETS,
  COPPER_SWORD,
  CRUSADER_MACE_SHEETS,
  CRUSADER_SHIELD_SHEETS,
  GUNNER_CARBINE_SHEETS,
  MERCHANT_HAND_GEAR_SHEETS,
  NINJA_HAND_GEAR_SHEETS,
  REAPER_SCYTHE_SHEETS,
  DRAGOON_HALBERD_SHEETS, FENCER_HAND_GEAR_SHEETS, ALCHEMIST_FLASK_SHEETS, SAMURAI_MAIN_KATANA_SHEETS, SAMURAI_OFF_KATANA_SHEETS,
  ROGUE_HAND_GEAR_SHEETS,
  SWORD_URL,
  troopIdleSprite,
  wandSheet,
  WARDEN_GRIPS,
  type WeaponDef,
} from '../game/assets';
import { getWeaponVisual } from '../game/weaponAssets';
import { SAMURAI_CLIP_META } from '../sim/class';
import { frameAt } from '../sim/clips';
import type { Grip } from '../sim/animation';

export const EQUIPMENT_PREVIEW = { size: 288, maxScale: 4, groundY: 240 };

export function drawEquipmentPreview(canvas: HTMLCanvasElement, troopId: string, equippedWeaponId?: string, skinId?: string, animate = true): () => void {
  let frame = 0;
  let stopped = false;
  const spec = troopIdleSprite(troopId, skinId ?? null);
  const ctx = canvas.getContext('2d');
  if (!spec || !ctx) return () => {};

  const customVisual = getWeaponVisual(equippedWeaponId);
  let mainOvUrl: string | undefined;
  let offOvUrl: string | undefined;
  let gripWeapon: { url: string; def: WeaponDef; grips: readonly Grip[] } | null = null;

  if (customVisual && customVisual.troopId === troopId && customVisual.overlays.idle) {
    mainOvUrl = customVisual.overlays.idle.mainUrl;
    offOvUrl = customVisual.overlays.idle.offhandUrl;
  } else if (troopId === 'bard') mainOvUrl = BARD_HAND_GEAR_SHEETS.idle;
  else if (troopId === 'merchant') mainOvUrl = MERCHANT_HAND_GEAR_SHEETS.idle;
  else if (troopId === 'rogue') mainOvUrl = ROGUE_HAND_GEAR_SHEETS.idle;
  else if (troopId === 'ninja') mainOvUrl = NINJA_HAND_GEAR_SHEETS.idle;
  else if (troopId === 'brawler') mainOvUrl = BRAWLER_BRACER_SHEETS.idle;
  else if (troopId === 'crusader') {
    mainOvUrl = CRUSADER_MACE_SHEETS.idle;
    offOvUrl = CRUSADER_SHIELD_SHEETS.idle;
  } else if (troopId === 'gunner') mainOvUrl = GUNNER_CARBINE_SHEETS.idle;
  else if (troopId === 'reaper') mainOvUrl = REAPER_SCYTHE_SHEETS.idle;
  else if (troopId === 'dragoon') mainOvUrl = DRAGOON_HALBERD_SHEETS.idle;
  else if (isLanternClass(troopId)) mainOvUrl = lanternSheet(troopId, 'equipment', 'idle');
  else if (troopId === 'fencer') mainOvUrl = FENCER_HAND_GEAR_SHEETS.idle;
  else if (troopId === 'aegis-sage') mainOvUrl = aegisSageSheet('grimoire', 'idle');
  else if (troopId === 'alchemist') mainOvUrl = ALCHEMIST_FLASK_SHEETS.idle;
  else if (troopId === 'samurai') {
    mainOvUrl = SAMURAI_MAIN_KATANA_SHEETS.idle;
    offOvUrl = SAMURAI_OFF_KATANA_SHEETS.idle;
  }
  else if (troopId === 'archer') mainOvUrl = ARCHER_BOW_IDLE_URL;
  else if (troopId === 'warden') {
    gripWeapon = { url: SWORD_URL, def: COPPER_SWORD, grips: WARDEN_GRIPS.se.idle };
  } else if (troopId === 'wizard' || troopId === 'priest') {
    mainOvUrl = wandSheet(troopId, 'idle');
  }

  const loadImg = (url?: string): Promise<HTMLImageElement | null> =>
    url
      ? new Promise((resolve) => {
          const im = new Image();
          im.onload = () => resolve(im);
          im.onerror = () => resolve(null);
          im.src = url;
        })
      : Promise.resolve(null);

  void Promise.all([
    loadImg(spec.url),
    loadImg(spec.cuffUrl),
    loadImg(mainOvUrl),
    loadImg(offOvUrl),
    loadImg(gripWeapon?.url),
  ]).then(([bodyImg, cuffImg, mainOvImg, offOvImg, gripImg]) => {
    if (!bodyImg || stopped || !canvas.isConnected) return;
    const idleBody = (mainOvImg || offOvImg || gripImg) && cuffImg ? cuffImg : bodyImg;
    const { maxScale, groundY } = EQUIPMENT_PREVIEW;
    const frameWidth = troopId === 'reaper' ? 88 : Math.floor(idleBody.width / spec.cols);
    const halfFrame = Math.max(spec.groundAnchor.x, frameWidth - spec.groundAnchor.x);
    const scale = Math.min(maxScale, (canvas.width / 2 - 4) / halfFrame, (groundY - 8) / spec.groundAnchor.y);
    const dx = canvas.width / 2 - spec.groundAnchor.x * scale;
    const dy = groundY - spec.groundAnchor.y * scale;
    const startTime = performance.now();

    const drawSheetFrame = (img: HTMLImageElement, frameIdx: number, bobY: number) => {
      const imgFw = troopId === 'reaper' ? 88 : Math.floor(img.width / spec.cols);
      if (troopId === 'reaper') frameIdx = Math.floor(frameIdx * (img.width / imgFw) / spec.cols);
      const imgFh = Math.floor(img.height / 4);
      ctx.drawImage(img, frameIdx * imgFw, 0, imgFw, imgFh, dx, dy + bobY, imgFw * scale, imgFh * scale);
    };

    const tick = (now: number) => {
      if (!canvas.isConnected) return;
      const elapsed = now - startTime;
      const frameIdx = frameAt(spec.clip, elapsed);
      const bobY = spec.cols === 1 ? Math.round(Math.sin(elapsed / 380)) : 0;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      drawSheetFrame(idleBody, frameIdx, bobY);
      const overlays = troopId === 'samurai' && SAMURAI_CLIP_META.idle.sockets.se[frameIdx].drawOrder[0] === 'off'
        ? [offOvImg, mainOvImg] : [mainOvImg, offOvImg];
      for (const overlay of overlays) {
        if (overlay) drawSheetFrame(overlay, frameIdx, bobY);
      }
      const grip = gripWeapon?.grips[frameIdx];
      if (gripImg && gripWeapon && grip && grip.visible !== false) {
        const { def } = gripWeapon;
        const flip = grip.flipX === true;
        const px = flip ? def.width - def.pivot.x : def.pivot.x;
        ctx.save();
        ctx.translate(dx + grip.x * scale, dy + bobY + grip.y * scale);
        ctx.rotate((grip.angleDegrees * Math.PI) / 180);
        if (flip) ctx.scale(-1, 1);
        ctx.drawImage(
          gripImg,
          -px * scale,
          -def.pivot.y * scale,
          def.width * scale,
          def.height * scale,
        );
        ctx.restore();
      }
      if (animate) frame = requestAnimationFrame(tick);
    };

    tick(startTime);
  });
  return () => {
    stopped = true;
    cancelAnimationFrame(frame);
  };
}
