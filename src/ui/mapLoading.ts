import barBg from '../../assets/ui/loading/bar/bar-bg.png?no-inline';
import barFill from '../../assets/ui/loading/bar/bar-fill.png?no-inline';
import barFrame from '../../assets/ui/loading/bar/bar-frame.png?no-inline';
import { getTipsForLocation } from './loadingTips';
import type { Location } from './overworld';

const artwork = import.meta.glob<string>('../../assets/ui/loading/maps/*.webp', {
  eager: true, query: '?url&no-inline', import: 'default',
});
const MIN_DURATION_MS = 1000;
const ART_DECODE_TIMEOUT_MS = 2500;
const FADE_MS = 240;
const TIP_ROTATE_MS = 4200;
const TIP_FADE_MS = 260;

const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));

export interface MapLoadingShowOptions {
  /** Drive the progress bar from real setProgress() calls instead of the 1s timer. */
  realProgress?: boolean;
  /** Initial status line shown beneath the percentage. */
  initialStatus?: string;
}

export interface MapLoadingHandle {
  readonly active: boolean;
  setStatus(label: string): void;
  setProgress(value: number, label?: string): void;
  showRetry(message: string, onRetry: () => void): void;
  show(where: Location, name: string, prepare: () => Promise<void>, opts?: MapLoadingShowOptions): Promise<void>;
}

export function mountMapLoading(onAssetError?: () => void): MapLoadingHandle {
  const dialog = document.createElement('dialog');
  dialog.className = 'map-loading';
  dialog.setAttribute('aria-labelledby', 'map-loading-title');
  dialog.innerHTML = `
    <img class="map-loading-art" alt="">
    <div class="map-loading-content">
      <h1 id="map-loading-title"></h1>
      <div class="map-loading-bar" role="progressbar" aria-label="Loading map" aria-valuenow="0">
        <img src="${barBg}" alt="">
        <img class="map-loading-fill" src="${barFill}" alt="">
        <img src="${barFrame}" alt="">
      </div>
      <span class="map-loading-percent" aria-hidden="true">0%</span>
      <p class="map-loading-status" role="status" aria-live="polite"></p>
      <p class="map-loading-error" hidden></p>
      <button class="map-loading-retry" type="button" hidden>Reload &amp; Clear Cache</button>
    </div>
    <button class="map-loading-tip" type="button" aria-label="Game tip. Tap for next tip.">
      <span class="map-loading-tip-label">TIP</span>
      <span class="map-loading-tip-text"></span>
    </button>`;
  document.body.append(dialog);
  dialog.addEventListener('cancel', (event) => event.preventDefault());

  const art = dialog.querySelector<HTMLImageElement>('.map-loading-art')!;
  const title = dialog.querySelector('h1')!;
  const bar = dialog.querySelector<HTMLElement>('.map-loading-bar')!;
  const percent = dialog.querySelector<HTMLElement>('.map-loading-percent')!;
  const statusEl = dialog.querySelector<HTMLElement>('.map-loading-status')!;
  const errorMsg = dialog.querySelector<HTMLElement>('.map-loading-error')!;
  const retryBtn = dialog.querySelector<HTMLButtonElement>('.map-loading-retry')!;
  const tipBtn = dialog.querySelector<HTMLButtonElement>('.map-loading-tip')!;
  const tipText = dialog.querySelector<HTMLElement>('.map-loading-tip-text')!;

  let notifiedBarError = false;
  const barImages = Array.from(bar.querySelectorAll('img'));
  for (const image of barImages) {
    image.addEventListener('error', () => {
      if (notifiedBarError) return;
      notifiedBarError = true;
      onAssetError?.();
    });
  }
  const barReady = Promise.all(barImages.map((image) => image.decode().catch(() => {})));

  let currentProgress = 0;
  let tips: string[] = [];
  let tipIndex = 0;
  let tipTimer: number | undefined;
  let tipSwapTimer: number | undefined;

  function clearTipTimers(): void {
    if (tipTimer !== undefined) {
      window.clearTimeout(tipTimer);
      tipTimer = undefined;
    }
    if (tipSwapTimer !== undefined) {
      window.clearTimeout(tipSwapTimer);
      tipSwapTimer = undefined;
    }
  }

  function scheduleNextTip(): void {
    clearTipTimers();
    if (!dialog.open || tips.length <= 1) return;
    tipTimer = window.setTimeout(() => cycleTip(), TIP_ROTATE_MS);
  }

  function cycleTip(): void {
    if (!dialog.open || tips.length <= 1) return;
    clearTipTimers();
    tipBtn.classList.add('is-fading');
    tipSwapTimer = window.setTimeout(() => {
      tipIndex = (tipIndex + 1) % tips.length;
      tipText.textContent = tips[tipIndex];
      tipBtn.classList.remove('is-fading');
      scheduleNextTip();
    }, TIP_FADE_MS);
  }

  tipBtn.addEventListener('click', () => cycleTip());

  function updateProgress(value: number, force = false): void {
    const clamped = Math.max(0, Math.min(100, Math.round(value)));
    if (!force && clamped <= currentProgress) return;
    currentProgress = clamped;
    bar.style.setProperty('--progress', `${clamped}%`);
    bar.setAttribute('aria-valuenow', String(clamped));
    percent.textContent = `${clamped}%`;
  }

  function setStatus(label: string): void {
    statusEl.textContent = label;
  }

  return {
    get active() { return dialog.open; },
    setStatus,
    setProgress(value: number, label?: string): void {
      updateProgress(value);
      if (label !== undefined) setStatus(label);
    },
    showRetry(message: string, onRetry: () => void): void {
      errorMsg.textContent = message;
      errorMsg.hidden = false;
      retryBtn.hidden = false;
      retryBtn.disabled = false;
      retryBtn.textContent = 'Reload & Clear Cache';
      retryBtn.onclick = () => {
        retryBtn.disabled = true;
        retryBtn.textContent = 'Clearing cache…';
        onRetry();
      };
    },
    async show(
      where: Location,
      name: string,
      prepare: () => Promise<void>,
      opts?: MapLoadingShowOptions,
    ): Promise<void> {
      const realProgress = Boolean(opts?.realProgress);
      title.textContent = name;
      errorMsg.hidden = true;
      retryBtn.hidden = true;
      updateProgress(0, true);
      setStatus(opts?.initialStatus ?? `Entering ${name}…`);

      tips = getTipsForLocation(where);
      tipIndex = 0;
      tipText.textContent = tips[0] ?? '';
      tipBtn.classList.remove('is-fading');

      art.hidden = true;
      art.src = artwork[`../../assets/ui/loading/maps/${where === 'dummytest' || where === 'tutorial' ? 'fields' : where === 'battlearena' || where === 'duel' ? 'guildwar' : where}.webp`];
      const artReady = Promise.race([
        art.decode().then(() => { art.hidden = false; }, () => {}),
        new Promise<void>((resolve) => window.setTimeout(resolve, ART_DECODE_TIMEOUT_MS)),
      ]);
      dialog.showModal();
      scheduleNextTip();

      try {
        // A frame between the callbacks paints the overlay before synchronous map construction.
        const destination = nextFrame().then(nextFrame).then(prepare);
        if (realProgress) {
          await Promise.all([destination, artReady, barReady]);
        } else {
          const minimum = async () => {
            const started = await nextFrame();
            let elapsed = 0;
            while (elapsed < MIN_DURATION_MS && dialog.open) {
              elapsed = (await nextFrame()) - started;
              updateProgress(Math.min(99, Math.floor(elapsed / MIN_DURATION_MS * 100)));
            }
          };
          await Promise.all([destination, artReady, barReady, minimum()]);
        }
        updateProgress(100, true);
        setStatus('Ready');
        await nextFrame();
        const fade = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : FADE_MS;
        await dialog.animate([{ opacity: 1 }, { opacity: 0 }], { duration: fade, fill: 'forwards' }).finished;
      } finally {
        clearTipTimers();
        dialog.close();
        for (const animation of dialog.getAnimations()) animation.cancel();
      }
    },
  };
}
