import type Phaser from 'phaser';

export interface XpPopupSpec {
  amount: number;
  isBoss: boolean;
  /** Formatted text without star, e.g. `+35 Exp` or `+1,250 Exp`. */
  text: string;
  /** Full accessible/debug label including star, e.g. `✦ +35 Exp`. */
  label: string;
  star: string;
  fontSize: number;
  starSize: number;
  bgColor: number;
  bgAlpha: number;
  borderColor: number;
  textColor: string;
  starColor: string;
  delayMs: number;
  holdMs: number;
  fadeMs: number;
  risePx: number;
}

export interface XpPopupFrame {
  visible: boolean;
  done: boolean;
  /** Negative pixels (upward) from spawn anchor. */
  offsetY: number;
  scale: number;
  alpha: number;
}

export const XP_POPUP_DELAY_MS = 150;
export const XP_POPUP_HOLD_MS = 450;
export const XP_POPUP_FADE_MS = 750;
export const XP_POPUP_RISE_PX = 28;

export const XP_BOSS_HOLD_MS = 600;
export const XP_BOSS_FADE_MS = 800;
export const XP_BOSS_RISE_PX = 34;

export function formatXpAmount(amount: number): string {
  const whole = Math.max(0, Math.round(amount));
  return whole.toLocaleString('en-US');
}

export function formatXpPopup(amount: number, isBoss = false, baseFontSize = 12): XpPopupSpec {
  const whole = Math.max(0, Math.round(amount));
  const text = `+${formatXpAmount(whole)} Exp`;
  const star = '✦';
  const fontSize = isBoss ? baseFontSize + 1 : baseFontSize;
  const starSize = Math.max(9, fontSize - 1);
  return {
    amount: whole,
    isBoss,
    text,
    label: `${star} ${text}`,
    star,
    fontSize,
    starSize,
    bgColor: isBoss ? 0x22180a : 0x0b2218,
    bgAlpha: isBoss ? 0.92 : 0.88,
    borderColor: isBoss ? 0xf5c25b : 0x34d399,
    textColor: isBoss ? '#86efac' : '#7ef9b4',
    starColor: isBoss ? '#fde047' : '#fde68a',
    delayMs: XP_POPUP_DELAY_MS,
    holdMs: isBoss ? XP_BOSS_HOLD_MS : XP_POPUP_HOLD_MS,
    fadeMs: isBoss ? XP_BOSS_FADE_MS : XP_POPUP_FADE_MS,
    risePx: isBoss ? XP_BOSS_RISE_PX : XP_POPUP_RISE_PX,
  };
}

export function xpPopupTotalMs(spec: XpPopupSpec): number {
  return spec.delayMs + spec.holdMs + spec.fadeMs;
}

/**
 * Sample the visual state of an XP popup at `ageMs` since monster death.
 * Delays briefly so the killing-blow damage number bounces clear first, then
 * smoothly eases upward and fades without any gravity bounce.
 */
export function sampleXpPopupFrame(ageMs: number, spec: XpPopupSpec): XpPopupFrame {
  if (ageMs < spec.delayMs) {
    return { visible: false, done: false, offsetY: 0, scale: 0.84, alpha: 0 };
  }
  const activeMs = ageMs - spec.delayMs;
  const activeTotal = spec.holdMs + spec.fadeMs;
  if (activeMs >= activeTotal) {
    return { visible: false, done: true, offsetY: -spec.risePx, scale: 1, alpha: 0 };
  }
  const t = activeMs / activeTotal;
  const easeOut = 1 - (1 - t) * (1 - t);
  const offsetY = -spec.risePx * easeOut;

  const popT = Math.min(1, activeMs / 160);
  const scale = 0.84 + 0.16 * (1 - Math.pow(1 - popT, 3));

  const fade = Math.max(0, activeMs - spec.holdMs) / spec.fadeMs;
  const alpha = Math.max(0, 1 - fade);

  return { visible: true, done: false, offsetY, scale, alpha };
}

/**
 * Build a Phaser container rendering the dark-emerald (or gold-trimmed boss) XP pill
 * with its local origin at bottom-center, starting hidden until its post-hit delay elapses.
 */
export function createXpPopupContainer(
  scene: Phaser.Scene,
  x: number,
  y: number,
  spec: XpPopupSpec,
  depth: number,
): Phaser.GameObjects.Container {
  const fontFamily = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
  const starObj = scene.add.text(0, 0, spec.star, {
    fontFamily,
    fontSize: `${spec.starSize}px`,
    fontStyle: 'bold',
    color: spec.starColor,
    stroke: '#07110c',
    strokeThickness: 2,
  }).setOrigin(0, 0.5);

  const textObj = scene.add.text(0, 0, spec.text, {
    fontFamily,
    fontSize: `${spec.fontSize}px`,
    fontStyle: 'bold',
    color: spec.textColor,
    stroke: '#07110c',
    strokeThickness: 2,
  }).setOrigin(0, 0.5);

  const gap = 3;
  const padX = spec.isBoss ? 8 : 7;
  const padY = spec.isBoss ? 4 : 3;
  const contentW = starObj.width + gap + textObj.width;
  const contentH = Math.max(starObj.height, textObj.height);
  const pillW = Math.ceil(contentW + padX * 2);
  const pillH = Math.ceil(contentH + padY * 2);
  const radius = Math.floor(pillH / 2);

  const cy = -Math.round(pillH / 2);
  const bg = scene.add.graphics();
  bg.fillStyle(spec.bgColor, spec.bgAlpha);
  bg.fillRoundedRect(-pillW / 2, -pillH, pillW, pillH, radius);
  bg.lineStyle(1.5, spec.borderColor, 1);
  bg.strokeRoundedRect(-pillW / 2, -pillH, pillW, pillH, radius);

  const startX = -contentW / 2;
  starObj.setPosition(Math.round(startX), cy);
  textObj.setPosition(Math.round(startX + starObj.width + gap), cy);

  return scene.add.container(Math.round(x), Math.round(y), [bg, starObj, textObj])
    .setDepth(depth)
    .setVisible(false)
    .setAlpha(0)
    .setScale(0.84);
}
