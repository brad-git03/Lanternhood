import type { OverworldScene } from '../game/OverworldScene';
import { MENU_ICON_URLS } from '../game/assets';
import { sound } from '../game/audio';
import { dayNightClock, formatNextPhaseCountdown, isOutdoorMap, type DayNightState, type TimeOfDayPhase } from '../game/dayNight';
import { HOME_NAME } from '../sim/home';
import type { ScreenPoint } from '../sim/iso';
import { MAP_NAMES } from '../sim/overworld';
import { cellCenter, type RoomDef } from '../sim/room';
import type { Location } from './overworld';
import { gridToMinimap, minimapCell, minimapProjection, type MinimapMode } from './minimapProjection';
import { createMinimapTerrain, type MinimapPoi } from './minimapTerrain';
import { UI_ICONS } from './icons';

const icons: Record<MinimapPoi['icon'], string> = {
  hammer: 'M2 2h5v2H5v4H3V4H2z',
  flask: 'M3 1h3v1H5v2l2 3v1H2V7l2-3V2H3z',
  tools: 'M2 1h2v2l4 4-1 1-4-4H1V2l1 1h1z',
  leaf: 'M8 1v3L5 7H3L2 8 1 7l2-2V3l2-2z',
  fort: 'M1 2h2v2h1V2h1v2h1V2h2v6H1z',
  door: 'M2 2h5v6H6V3H3v5H2z',
};

const names = { ...MAP_NAMES, home: HOME_NAME, bossraid: 'Boss Raid', guildwar: 'Guild War', dummytest: 'Dummy Test', battlearena: 'Battle Arena', duel: 'Free for All Duel' };
const fitIcon = UI_ICONS.minimapFit;
const radarIcon = UI_ICONS.minimapRadar;
const minusIcon = UI_ICONS.minimapMinus;
const plusIcon = UI_ICONS.minimapPlus;

const TOD_LOGOS: Record<TimeOfDayPhase, string> = {
  day: '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><circle cx="10" cy="10" r="4.2" fill="#ffd86b"/><g stroke="#ffd86b" stroke-width="1.6" stroke-linecap="round"><line x1="10" y1="2" x2="10" y2="4.2"/><line x1="10" y1="15.8" x2="10" y2="18"/><line x1="2" y1="10" x2="4.2" y2="10"/><line x1="15.8" y1="10" x2="18" y2="10"/><line x1="4.3" y1="4.3" x2="5.9" y2="5.9"/><line x1="14.1" y1="14.1" x2="15.7" y2="15.7"/><line x1="15.7" y1="4.3" x2="14.1" y2="5.9"/><line x1="5.9" y1="14.1" x2="4.3" y2="15.7"/></g></svg>',
  dawn: '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M5.5 13a4.5 4.5 0 0 1 9 0z" fill="#ffad66"/><g stroke="#ffd27d" stroke-width="1.5" stroke-linecap="round"><line x1="10" y1="4" x2="10" y2="6.2"/><line x1="5.2" y1="6.4" x2="6.6" y2="7.8"/><line x1="14.8" y1="6.4" x2="13.4" y2="7.8"/><line x1="2.5" y1="14.2" x2="17.5" y2="14.2"/></g></svg>',
  dusk: '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M5.5 13a4.5 4.5 0 0 1 9 0z" fill="#f08354"/><g stroke="#f6b272" stroke-width="1.5" stroke-linecap="round"><line x1="10" y1="4" x2="10" y2="6.2"/><line x1="5.2" y1="6.4" x2="6.6" y2="7.8"/><line x1="14.8" y1="6.4" x2="13.4" y2="7.8"/><line x1="2.5" y1="14.2" x2="17.5" y2="14.2"/></g></svg>',
  night: '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M13.6 13.8A5.8 5.8 0 0 1 7.2 4.3a5.8 5.8 0 1 0 8.5 8.5 5.7 5.7 0 0 1-2.1 1z" fill="#b7d4ff"/><circle cx="14.2" cy="5.6" r="1.1" fill="#ffe699"/><circle cx="16.2" cy="8.4" r="0.7" fill="#dcebff"/></svg>',
};

export function mountMinimap(
  root: HTMLElement,
  world: OverworldScene,
  getLocation: () => Location,
  isWorldReady: () => boolean,
  worldMap: { open: () => void; dialogId: string },
) {
  const hud = document.createElement('section');
  hud.className = 'minimap';
  hud.hidden = true;
  hud.setAttribute('aria-label', 'Minimap');
  hud.innerHTML = `
    <div class="minimap-ring" id="minimap-ring">
      <button type="button" class="minimap-surface" aria-label="Pan camera using the minimap">
        <canvas aria-hidden="true"></canvas>
      </button>
      <button type="button" class="minimap-control minimap-mode" aria-pressed="false" aria-label="Full-map fit" title="Fit entire location">${fitIcon}</button>
      <button type="button" class="minimap-control minimap-world" aria-label="World Map" aria-haspopup="dialog" aria-controls="${worldMap.dialogId}" title="World Map">
        <img src="${MENU_ICON_URLS.map}" alt="">
      </button>
      <button type="button" class="minimap-control minimap-tod" aria-label="Time of day" title="Day / Night — click to cycle" hidden>${TOD_LOGOS.day}</button>
    </div>
    <div class="minimap-footer">
      <span class="minimap-location"></span>
      <span class="minimap-tod-timer" hidden></span>
      <button type="button" class="minimap-control minimap-collapse" aria-label="Collapse minimap" aria-controls="minimap-ring" aria-expanded="true" title="Collapse minimap">${minusIcon}</button>
    </div>
    <div class="minimap-metrics"></div>`;
  root.append(hud);
  const ring = hud.querySelector<HTMLElement>('.minimap-ring')!;
  const metrics = hud.querySelector<HTMLElement>('.minimap-metrics')!;
  const surface = hud.querySelector<HTMLButtonElement>('.minimap-surface')!;
  const canvas = hud.querySelector('canvas')!;
  const ctx = canvas.getContext('2d')!;
  const label = hud.querySelector<HTMLElement>('.minimap-location')!;
  const zoom = hud.querySelector<HTMLButtonElement>('.minimap-mode')!;
  const todBtn = hud.querySelector<HTMLButtonElement>('.minimap-tod')!;
  const todTimer = hud.querySelector<HTMLElement>('.minimap-tod-timer')!;
  const collapse = hud.querySelector<HTMLButtonElement>('.minimap-collapse')!;
  const paths = Object.fromEntries(Object.entries(icons).map(([id, path]) => [id, new Path2D(path)]));
  const cache = new Map<string, ReturnType<typeof createMinimapTerrain>>();

  let mode: MinimapMode = 'radar';
  let panned = false;
  let frame = 0;
  let lastDraw = -Infinity;
  let location: Location | undefined;
  let terrainKey: string | undefined;
  let projection: ReturnType<typeof minimapProjection> | undefined;
  let bounds: RoomDef['bounds'] | undefined;
  let hoverMarkers: { point: ScreenPoint; name: string; radius: number }[] = [];
  let layoutDirty = true;

  const obstacles = new Set<HTMLElement>();
  const invalidateLayout = () => { layoutDirty = true; };
  const observer = new ResizeObserver(invalidateLayout);
  observer.observe(hud);
  window.addEventListener('resize', invalidateLayout);

  function syncDockOffset() {
    if (hud.hidden) {
      root.style.removeProperty('--minimap-dock-top');
      root.style.removeProperty('--minimap-dock-right');
      return;
    }
    const box = hud.getBoundingClientRect();
    root.style.setProperty('--minimap-dock-top', `${Math.ceil(box.top)}px`);
    const right = document.documentElement.clientWidth - box.left + 8;
    root.style.setProperty('--minimap-dock-right', `${Math.ceil(right)}px`);
  }

  function position() {
    for (const element of root.querySelectorAll<HTMLElement>(
      '.player-hud-card, .party-quest-hud, .boss-raid-hud, .guild-war-hud',
    )) {
      if (obstacles.has(element)) continue;
      obstacles.add(element);
      observer.observe(element);
    }
    const rect = hud.getBoundingClientRect();
    let top = 10;
    for (const obstacle of obstacles) {
      if (obstacle.hidden || obstacle.offsetParent === null) continue;
      const box = obstacle.getBoundingClientRect();
      if (box.height && box.right > rect.left - 5 && box.left < rect.right + 5) {
        top = Math.max(top, box.bottom + 8);
      }
    }
    hud.style.top = `${Math.ceil(top)}px`;
    syncDockOffset();
    layoutDirty = false;
  }

  function draw() {
    const state = world.getMinimapState();
    if (!state) return;
    const diameter = surface.clientWidth;
    if (!diameter) return;
    if (terrainKey !== state.key) {
      panned = false;
      terrainKey = state.key;
    }
    let terrain = cache.get(state.key);
    if (!terrain) {
      terrain = createMinimapTerrain(state.map, state.home, state.guildWar);
      if (cache.size >= 24) cache.delete(cache.keys().next().value!);
      cache.set(state.key, terrain);
    }
    const focus = state.followed ?? (panned ? state.cameraCenter : state.leader) ?? state.cameraCenter;
    const view = minimapProjection(mode, diameter, state.map.size, focus);
    projection = view;
    bounds = state.map.grid.bounds;
    const pixels = Math.round(diameter * (window.devicePixelRatio || 1));
    if (canvas.width !== pixels || canvas.height !== pixels) canvas.width = canvas.height = pixels;
    ctx.setTransform(pixels / diameter, 0, 0, pixels / diameter, 0, 0);
    ctx.fillStyle = '#151c1a';
    ctx.fillRect(0, 0, diameter, diameter);
    ctx.imageSmoothingEnabled = false;
    const span = state.map.size * view.pixelsPerTile;
    ctx.drawImage(terrain.canvas, view.origin.x, view.origin.y, span, span);

    if (mode === 'fit') {
      ctx.beginPath();
      state.cameraCorners.forEach((corner, index) => {
        const { x, y } = gridToMinimap(view, corner);
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.fillStyle = '#fff4d514';
      ctx.fill();
      ctx.strokeStyle = '#fff4d5b3';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    hoverMarkers = [];
    const drawPoi = (poi: MinimapPoi) => {
      const point = gridToMinimap(view, poi.at);
      const size = diameter < 120 || mode === 'fit' ? 9 : 12;
      if (poi.icon !== 'door') {
        dot(point, size / 2 + 1, '#211d21', poi.color);
      }
      ctx.save();
      ctx.translate(point.x - size / 2, point.y - size / 2);
      ctx.scale(size / 9, size / 9);
      ctx.fillStyle = poi.color;
      if (poi.icon === 'door') {
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = '#242222';
        ctx.stroke(paths[poi.icon]);
      }
      ctx.fill(paths[poi.icon]);
      ctx.restore();
      hoverMarkers.push({ point, name: poi.name, radius: size / 2 });
    };
    drawPoi({ at: cellCenter(state.entrance.gx, state.entrance.gy), name: 'Entrance / spawn', icon: 'door', color: '#dccdb2' });
    for (const poi of terrain.pois) drawPoi(poi);
    if (state.crystal) {
      const point = gridToMinimap(view, state.crystal.pos);
      diamond(point, 5, state.crystal.owner === 'player' ? '#7dd8ff' :
        state.crystal.owner === 'enemy' ? '#ff9086' : '#dab4fe');
      hoverMarkers.push({ point, name: 'Crystal Citadel', radius: 5 });
    }
    for (const actor of state.actors ?? []) {
      if (actor.team === 'hero' || actor.boss) continue;
      dot(gridToMinimap(view, actor.pos), diameter < 120 ? 1.6 : 2.2, '#fd665c');
    }
    for (const actor of state.actors ?? []) {
      if (actor.team === 'hero' || !actor.boss) continue;
      const point = gridToMinimap(view, actor.pos);
      diamond(point, diameter < 120 ? 4 : 5, '#ff725b');
      dot(point, 1, '#fff0b4');
      hoverMarkers.push({ point, name: actor.name, radius: 5 });
    }
    if (state.leader) {
      const point = gridToMinimap(view, state.leader);
      dot(point, diameter < 120 ? 3 : 4, '#fff7c8', '#292015');
      hoverMarkers.push({ point, name: 'Party leader', radius: 4 });
    }
  }

  function dot({ x, y }: ScreenPoint, radius: number, color: string, outline = '#242222') {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function diamond({ x, y }: ScreenPoint, radius: number, color: string) {
    ctx.beginPath();
    ctx.moveTo(x, y - radius);
    ctx.lineTo(x + radius, y);
    ctx.lineTo(x, y + radius);
    ctx.lineTo(x - radius, y);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#242222';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  function tick(now: number) {
    if (layoutDirty) position();
    if (!ring.hidden && now - lastDraw >= 1000 / 30) {
      draw();
      lastDraw = now;
    }
    frame = requestAnimationFrame(tick);
  }

  function localPoint(event: MouseEvent): ScreenPoint {
    const rect = surface.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  surface.addEventListener('click', (event) => {
    if (!projection || !bounds) return;
    const midpoint = projection.diameter / 2;
    const point = event.detail === 0 ? { x: midpoint, y: midpoint } : localPoint(event);
    const cell = minimapCell(projection, point, bounds);
    if (cell) {
      world.panFromMinimap(cell);
      panned = true;
      draw();
    }
  });
  surface.addEventListener('pointermove', (event) => {
    const { x, y } = localPoint(event);
    let nearest: string | undefined;
    let closest = Infinity;
    for (const marker of hoverMarkers) {
      const distance = Math.hypot(x - marker.point.x, y - marker.point.y);
      if (distance <= marker.radius + 3 && distance < closest) {
        closest = distance;
        nearest = marker.name;
      }
    }
    surface.title = nearest ?? label.textContent ?? '';
  });

  zoom.addEventListener('click', () => {
    mode = mode === 'radar' ? 'fit' : 'radar';
    if (mode === 'radar') panned = false;
    zoom.setAttribute('aria-pressed', String(mode === 'fit'));
    zoom.title = mode === 'fit' ? 'Return to radar' : 'Fit entire location';
    zoom.innerHTML = mode === 'fit' ? radarIcon : fitIcon;
    draw();
  });
  collapse.addEventListener('click', () => {
    ring.hidden = !ring.hidden;
    hud.classList.toggle('is-collapsed', ring.hidden);
    collapse.setAttribute('aria-expanded', String(!ring.hidden));
    collapse.title = ring.hidden ? 'Expand minimap' : 'Collapse minimap';
    collapse.setAttribute('aria-label', collapse.title);
    collapse.innerHTML = ring.hidden ? plusIcon : minusIcon;
    invalidateLayout();
    syncDockOffset();
    if (!ring.hidden) draw();
  });
  hud.querySelector('.minimap-world')!.addEventListener('click', worldMap.open);

  let lastTodPhase: TimeOfDayPhase | null = null;
  function syncMinimapTod(st: DayNightState = dayNightClock.getState()): void {
    const outdoor = !!location && isOutdoorMap(location);
    todBtn.hidden = !outdoor;
    todTimer.hidden = !outdoor;
    if (!outdoor) return;
    if (lastTodPhase !== st.phase) {
      lastTodPhase = st.phase;
      todBtn.innerHTML = TOD_LOGOS[st.phase];
    }
    todBtn.dataset.phase = st.phase;
    const countdown = formatNextPhaseCountdown(st);
    todTimer.textContent = countdown.label;
    todTimer.dataset.phase = st.phase;
    const tip = `${st.phaseLabel} · ${countdown.label} (click to cycle Auto / Day / Dusk / Night)`;
    todBtn.title = tip;
    todBtn.setAttribute('aria-label', tip);
    todTimer.title = tip;
  }
  todBtn.addEventListener('click', () => {
    sound.play('ui_click');
    syncMinimapTod(dayNightClock.cycleMode());
  });
  dayNightClock.subscribe(syncMinimapTod);
  window.setInterval(() => {
    if (!hud.hidden && !todBtn.hidden) syncMinimapTod();
  }, 1000);

  return {
    get metricsHost() { return hud.hidden ? undefined : metrics; },
    refresh() {
      const next = getLocation();
      if (next !== location) {
        location = next;
        currentLocationChanged(next);
      }
      syncMinimapTod();
      const visible = next !== 'crypt' && next !== 'dummytest' && isWorldReady();
      if (hud.hidden === !visible) return;
      hud.hidden = !visible;
      if (visible) {
        invalidateLayout();
        frame = requestAnimationFrame(tick);
      } else {
        cancelAnimationFrame(frame);
        frame = 0;
        syncDockOffset();
      }
    },
  };

  function currentLocationChanged(next: Location) {
    invalidateLayout();
    panned = false;
    projection = undefined;
    hoverMarkers = [];
    if (next !== 'crypt') {
      label.textContent = names[next];
      label.title = names[next];
      surface.title = names[next];
    }
  }
}
