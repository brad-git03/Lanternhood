import { SummonRite } from '../game/summonRite';
import { isExclusiveClass } from '../sim/classBoxCatalog';
import { GACHA_TIERS, type GachaTierId } from '../sim/gacha';
import type { ExclusivePlaybackHandle } from '../vfx/gacha/exclusiveCatalog';
import './summon.css';

export interface ClassBoxRevealOptions {
  classId: string;
  className: string;
  tier: GachaTierId;
  outcome: 'recruited' | 'shards';
  shards: number;
}

export function mountClassBoxRitual() {
  const dialog = document.createElement('dialog');
  dialog.className = 'summon-dialog class-box-ritual';
  dialog.setAttribute('aria-label', 'Class Box Summoning Ritual');
  dialog.innerHTML = `
    <div class="summon-stage">
      <canvas role="img" aria-label="The summoning altar"></canvas>
      <div class="summon-nameplate" aria-live="polite">
        <span class="tier"></span>
        <span class="cls"></span>
        <span class="sub"></span>
      </div>
      <button class="summon-skip" type="button" hidden>Skip ▸</button>
      <button class="summon-back" type="button" hidden>Done</button>
    </div>`;
  document.body.append(dialog);

  const canvas = dialog.querySelector('canvas')!;
  const nameplate = dialog.querySelector<HTMLElement>('.summon-nameplate')!;
  const tierEl = nameplate.querySelector<HTMLElement>('.tier')!;
  const label = nameplate.querySelector<HTMLElement>('.cls')!;
  const subEl = nameplate.querySelector<HTMLElement>('.sub')!;
  const skip = dialog.querySelector<HTMLButtonElement>('.summon-skip')!;
  const done = dialog.querySelector<HTMLButtonElement>('.summon-back')!;

  let currentOpts: ClassBoxRevealOptions | null = null;
  let activeExclusive: ExclusivePlaybackHandle | null = null;
  let opener: HTMLElement | null = null;

  function reveal() {
    if (currentOpts) {
      const tierDef = GACHA_TIERS[currentOpts.tier];
      tierEl.textContent = isExclusiveClass(currentOpts.classId)
        ? 'Exclusive Class'
        : tierDef.label;
      tierEl.style.color = tierDef.ui;
      label.textContent = currentOpts.className;
      subEl.textContent =
        currentOpts.outcome === 'shards' && currentOpts.shards > 0
          ? `Already owned · +${currentOpts.shards} Soul Shards`
          : 'Joined your roster';
    }
    nameplate.classList.add('show');
    skip.hidden = true;
    done.hidden = false;
    done.focus();
  }

  const rite = new SummonRite(canvas, {
    calm: () => matchMedia('(prefers-reduced-motion: reduce)').matches,
    onFinish: reveal,
  });

  function doSkip() {
    if (activeExclusive) activeExclusive.skip();
    else rite.skip();
  }

  skip.addEventListener('click', doSkip);
  done.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', (event) => {
    if (!done.hidden) return;
    event.preventDefault();
    if (!skip.hidden) doSkip();
  });
  dialog.addEventListener('close', () => {
    if (activeExclusive) {
      activeExclusive.dispose();
      activeExclusive = null;
    }
    rite.pause();
    rite.reset();
    if (opener?.isConnected && !opener.hasAttribute('hidden')) opener.focus();
    else document.querySelector<HTMLButtonElement>('#bag-close')?.focus();
  });

  return {
    async show(opts: ClassBoxRevealOptions) {
      currentOpts = opts;
      opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      tierEl.textContent = '';
      label.textContent = '';
      subEl.textContent = '';
      nameplate.classList.remove('show');
      done.hidden = skip.hidden = true;
      if (activeExclusive) {
        activeExclusive.dispose();
        activeExclusive = null;
      }
      rite.pause();
      rite.reset();

      dialog.showModal();
      dialog.focus();

      try {
        if (isExclusiveClass(opts.classId)) {
          // Exclusive class rolled -> play its custom PixelFX fullscreen gacha transition!
          const { startExclusiveClassTransition } = await import('../vfx/gacha/exclusiveCatalog');
          const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
          const handle = await startExclusiveClassTransition(canvas, opts.classId, {
            reducedMotion,
            onComplete: reveal,
          });
          if (handle) {
            activeExclusive = handle;
            if (handle.running) {
              skip.hidden = false;
              skip.focus();
            }
            return;
          }
        }

        // Standard class rolled (or fallback) -> play the normal Lantern Rite revealing the character!
        await rite.load();
        rite.play();
        await rite.summon([{ kind: 'class', id: opts.classId, tier: opts.tier }]);
        if (rite.running) {
          skip.hidden = false;
          skip.focus();
        }
      } catch {
        rite.pause();
        reveal();
      }
    },
  };
}
