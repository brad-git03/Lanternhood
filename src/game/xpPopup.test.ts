import { describe, expect, it, vi } from 'vitest';
import { createEncounter, resolveEnemyAreaHit, type EncounterOptions, type EncounterSetup } from '../sim/encounter';
import { cryptKillXpReward, LOBBY_SETUP } from '../sim/dungeon';
import type { CryptScene } from './CryptScene';
import { Expedition } from './expedition';
import { ProgressionStore } from './save';
import {
  formatXpPopup,
  sampleXpPopupFrame,
  XP_BOSS_HOLD_MS,
  XP_POPUP_DELAY_MS,
  XP_POPUP_HOLD_MS,
  xpPopupTotalMs,
} from './xpPopup';

describe('formatXpPopup', () => {
  it('formats normal kill XP as +N Exp with emerald styling', () => {
    const spec = formatXpPopup(35, false);
    expect(spec.text).toBe('+35 Exp');
    expect(spec.label).toBe('✦ +35 Exp');
    expect(spec.isBoss).toBe(false);
    expect(spec.bgColor).toBe(0x0b2218);
    expect(spec.borderColor).toBe(0x34d399);
    expect(spec.holdMs).toBe(XP_POPUP_HOLD_MS);
  });

  it('formats large XP amounts with thousands separators and gold trim for bosses', () => {
    const spec = formatXpPopup(1250, true, 12);
    expect(spec.text).toBe('+1,250 Exp');
    expect(spec.label).toBe('✦ +1,250 Exp');
    expect(spec.isBoss).toBe(true);
    expect(spec.fontSize).toBe(13);
    expect(spec.borderColor).toBe(0xf5c25b);
    expect(spec.holdMs).toBe(XP_BOSS_HOLD_MS);
  });
});

describe('sampleXpPopupFrame', () => {
  it('stays hidden during the post-kill delay, then rises smoothly and fades out', () => {
    const spec = formatXpPopup(40, false);

    const beforeDelay = sampleXpPopupFrame(XP_POPUP_DELAY_MS - 1, spec);
    expect(beforeDelay.visible).toBe(false);
    expect(beforeDelay.done).toBe(false);
    expect(beforeDelay.alpha).toBe(0);

    const atStart = sampleXpPopupFrame(XP_POPUP_DELAY_MS, spec);
    expect(atStart.visible).toBe(true);
    expect(atStart.done).toBe(false);
    expect(atStart.alpha).toBe(1);
    expect(atStart.offsetY).toBeCloseTo(0, 5);

    const midHold = sampleXpPopupFrame(XP_POPUP_DELAY_MS + 250, spec);
    expect(midHold.visible).toBe(true);
    expect(midHold.alpha).toBe(1);
    expect(midHold.offsetY).toBeLessThan(0);
    expect(midHold.scale).toBeCloseTo(1, 3);

    const midFade = sampleXpPopupFrame(XP_POPUP_DELAY_MS + spec.holdMs + spec.fadeMs / 2, spec);
    expect(midFade.visible).toBe(true);
    expect(midFade.alpha).toBeCloseTo(0.5, 2);
    expect(midFade.offsetY).toBeLessThan(midHold.offsetY);

    const end = sampleXpPopupFrame(xpPopupTotalMs(spec), spec);
    expect(end.done).toBe(true);
    expect(end.visible).toBe(false);
    expect(end.alpha).toBe(0);
  });
});

describe('Crypt kill XP popup integration', () => {
  it('spawns a kill XP popup at the slain monster position during gameplay runs', async () => {
    vi.useFakeTimers();
    try {
      const store = new ProgressionStore();
      await store.load();
      const listeners: Array<() => void> = [];
      const xpPopups: Array<{ pos: { gx: number; gy: number }; xp: number; isBoss: boolean }> = [];
      const scene = {
        paused: false,
        encounter: createEncounter(LOBBY_SETUP),
        onChange(listener: () => void) { listeners.push(listener); },
        start(def: EncounterSetup, options: EncounterOptions) {
          this.encounter = createEncounter(def, options);
        },
        spawnXpPopup(pos: { gx: number; gy: number }, xp: number, isBoss = false) {
          xpPopups.push({ pos: { ...pos }, xp, isBoss });
        },
      };
      const expedition = new Expedition(scene as unknown as CryptScene, store, () => true);
      expect(expedition.startLevel(1)).toBe(true);

      const enc = scene.encounter;
      const hero = enc.actors.find((actor) => actor.team === 'hero')!;
      const monster = enc.actors.find((actor) => actor.team === 'crypt')!;
      const expectedXp = cryptKillXpReward(monster.monster ?? 'skeleton', 1, monster.boss, 'Normal');

      resolveEnemyAreaHit(enc, hero, monster, 'xp-popup-test', enc.nextAttackId++, 1000);
      expect(monster.state).toBe('dead');
      listeners.forEach((listener) => listener());
      await vi.advanceTimersByTimeAsync(0);

      expect(xpPopups).toEqual([{ pos: monster.pos, xp: expectedXp, isBoss: Boolean(monster.boss) }]);
    } finally {
      vi.useRealTimers();
    }
  });
});
