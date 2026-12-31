// Unified showcase controller for all 11 Lanternhood exclusive gacha transitions.

interface ShowcaseScene {
  id: string;
  name: string;
  title: string;
  duration: number;
  file: string;
  color: string;
  hi: string;
}

const SCENES: readonly ShowcaseScene[] = [
  { id: 'cryomancer', name: 'Cryomancer', title: 'Frozen Eternity', duration: 6.0, file: './cryomancer-gacha.html', color: '#287EB5', hi: '#A4E9FF' },
  { id: 'reaper', name: 'Reaper', title: 'Eclipse of Oblivion', duration: 6.0, file: './reaper-gacha.html', color: '#763BB3', hi: '#DAB2FF' },
  { id: 'necromancer', name: 'Necromancer', title: 'Dominion of the Dead', duration: 6.0, file: './necromancer-gacha.html', color: '#369C6B', hi: '#B2FFDB' },
  { id: 'samurai', name: 'Samurai', title: 'Severed Moon', duration: 5.5, file: './samurai-gacha.html', color: '#8C1D32', hi: '#FFD1D6' },
  { id: 'dragoon', name: 'Dragoon', title: 'Wrath of the Dragon', duration: 6.0, file: './dragoon-gacha.html', color: '#AE3512', hi: '#FFE19A' },
  { id: 'gunner', name: 'Gunner', title: 'Final Bullet', duration: 4.5, file: './gunner-gacha.html', color: '#C98C40', hi: '#FFF1C9' },
  { id: 'ninja', name: 'Ninja', title: 'Phantom Veil', duration: 4.5, file: './ninja-gacha.html', color: '#344873', hi: '#B4C8E5' },
  { id: 'crusader', name: 'Crusader', title: 'Oath of the Dawn', duration: 5.0, file: './crusader-gacha.html', color: '#C39A41', hi: '#FFEBC1' },
  { id: 'aegis-sage', name: 'Aegis Sage', title: 'Celestial Sanctuary', duration: 5.0, file: './aegis-sage-gacha.html', color: '#3874B7', hi: '#9DDCFF' },
  { id: 'fencer', name: 'Fencer', title: 'Piercing Elegance', duration: 4.5, file: './fencer-gacha.html', color: '#7790A7', hi: '#FFF0D4' },
  { id: 'druid', name: 'Druid', title: 'Heart of the Wilds', duration: 5.0, file: './druid-gacha.html', color: '#72A64D', hi: '#F5E6B2' },
];

const rosterEl = document.getElementById('roster') as HTMLDivElement;
const frameEl = document.getElementById('preview-frame') as HTMLIFrameElement;
const counterEl = document.getElementById('counter') as HTMLSpanElement;
const activeLabelEl = document.getElementById('active-label') as HTMLElement;
const openStandaloneEl = document.getElementById('open-standalone') as HTMLAnchorElement;
const btnPrev = document.getElementById('btn-prev') as HTMLButtonElement;
const btnNext = document.getElementById('btn-next') as HTMLButtonElement;
const btnCycle = document.getElementById('btn-cycle') as HTMLButtonElement;

let activeIndex = 0;
let autoCycle = false;
let cycleTimer: number | null = null;

const hashId = window.location.hash.replace(/^#/, '');
const initialIdx = SCENES.findIndex((s) => s.id === hashId);
if (initialIdx >= 0) activeIndex = initialIdx;

const cards: HTMLButtonElement[] = SCENES.map((scene, idx) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'card';
  btn.style.setProperty('--swatch', scene.color);
  btn.style.setProperty('--swatch-hi', scene.hi);
  btn.innerHTML = `
    <span class="swatch"></span>
    <span class="card-meta">
      <span class="card-class">
        <span>${idx + 1}. ${scene.name}</span>
        <span class="card-dur">${scene.duration.toFixed(1)}s</span>
      </span>
      <span class="card-title">${scene.title}</span>
    </span>
  `;
  btn.addEventListener('click', () => selectScene(idx));
  rosterEl.appendChild(btn);
  return btn;
});

function scheduleNextCycle(): void {
  if (cycleTimer !== null) {
    window.clearTimeout(cycleTimer);
    cycleTimer = null;
  }
  if (!autoCycle) return;
  const waitMs = Math.round((SCENES[activeIndex].duration + 1.6) * 1000);
  cycleTimer = window.setTimeout(() => {
    selectScene((activeIndex + 1) % SCENES.length);
  }, waitMs);
}

function selectScene(index: number): void {
  activeIndex = (index + SCENES.length) % SCENES.length;
  const scene = SCENES[activeIndex];
  const url = `${scene.file}?v=1`;
  frameEl.src = url;
  openStandaloneEl.href = url;
  counterEl.textContent = `${activeIndex + 1} / ${SCENES.length}`;
  activeLabelEl.textContent = `${scene.name} — ${scene.title} (${scene.duration.toFixed(1)}s)`;
  window.history.replaceState(null, '', `#${scene.id}`);

  cards.forEach((c, i) => c.classList.toggle('active', i === activeIndex));
  cards[activeIndex]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  scheduleNextCycle();
}

btnPrev.addEventListener('click', () => selectScene(activeIndex - 1));
btnNext.addEventListener('click', () => selectScene(activeIndex + 1));
btnCycle.addEventListener('click', () => {
  autoCycle = !autoCycle;
  btnCycle.classList.toggle('active', autoCycle);
  btnCycle.textContent = autoCycle ? 'Stop Cycle' : 'Auto-Cycle';
  scheduleNextCycle();
});

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  if (e.key === 'ArrowLeft') selectScene(activeIndex - 1);
  else if (e.key === 'ArrowRight') selectScene(activeIndex + 1);
});

selectScene(activeIndex);
