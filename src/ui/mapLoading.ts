import barBg from '../../assets/ui/loading/bar/bar-bg.png?no-inline';
import barFill from '../../assets/ui/loading/bar/bar-fill.png?no-inline';
import barFrame from '../../assets/ui/loading/bar/bar-frame.png?no-inline';
import type { Location } from './overworld';

const artwork = import.meta.glob<string>('../../assets/ui/loading/maps/*.webp', {
  eager: true, query: '?url&no-inline', import: 'default',
});
const MIN_DURATION_MS = 1000;
const ART_DECODE_TIMEOUT_MS = 2500;
const FADE_MS = 240;

const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));

export function mountMapLoading(onAssetError?: () => void) {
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
      <p class="map-loading-error" hidden></p>
      <button class="map-loading-retry" type="button" hidden>Reload &amp; Clear Cache</button>
    </div>`;
  document.body.append(dialog);
  dialog.addEventListener('cancel', (event) => event.preventDefault());

  const art = dialog.querySelector<HTMLImageElement>('.map-loading-art')!;
  const title = dialog.querySelector('h1')!;
  const bar = dialog.querySelector<HTMLElement>('.map-loading-bar')!;
  const percent = dialog.querySelector('.map-loading-percent')!;
  const errorMsg = dialog.querySelector<HTMLElement>('.map-loading-error')!;
  const retryBtn = dialog.querySelector<HTMLButtonElement>('.map-loading-retry')!;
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

  function updateProgress(value: number): void {
    if (bar.getAttribute('aria-valuenow') === String(value)) return;
    bar.style.setProperty('--progress', `${value}%`);
    bar.setAttribute('aria-valuenow', String(value));
    percent.textContent = `${value}%`;
  }

  return {
    get active() { return dialog.open; },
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
    async show(where: Location, name: string, prepare: () => Promise<void>): Promise<void> {
      title.textContent = name;
      errorMsg.hidden = true;
      retryBtn.hidden = true;
      updateProgress(0);
      art.hidden = true;
      art.src = artwork[`../../assets/ui/loading/maps/${where === 'dummytest' || where === 'tutorial' ? 'fields' : where === 'battlearena' ? 'guildwar' : where}.webp`];
      const artReady = Promise.race([
        art.decode().then(() => { art.hidden = false; }, () => {}),
        new Promise<void>((resolve) => window.setTimeout(resolve, ART_DECODE_TIMEOUT_MS)),
      ]);
      dialog.showModal();
      try {
        // A frame between the callbacks paints the overlay before synchronous map construction.
        const destination = nextFrame().then(nextFrame).then(prepare);
        const minimum = async () => {
          const started = await nextFrame();
          let elapsed = 0;
          while (elapsed < MIN_DURATION_MS && dialog.open) {
            elapsed = (await nextFrame()) - started;
            updateProgress(Math.min(99, Math.floor(elapsed / MIN_DURATION_MS * 100)));
          }
        };
        await Promise.all([destination, artReady, barReady, minimum()]);
        updateProgress(100);
        await nextFrame();
        const fade = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : FADE_MS;
        await dialog.animate([{ opacity: 1 }, { opacity: 0 }], { duration: fade, fill: 'forwards' }).finished;
      } finally {
        dialog.close();
        for (const animation of dialog.getAnimations()) animation.cancel();
      }
    },
  };
}
