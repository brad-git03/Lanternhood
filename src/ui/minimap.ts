import type { OverworldScene } from '../game/OverworldScene';
import { MENU_ICON_URLS } from '../game/assets';
import { HOME_NAME } from '../sim/home';
import type { ScreenPoint } from '../sim/iso';
import { MAP_NAMES } from '../sim/overworld';
import { cellCenter, type RoomDef } from '../sim/room';
import type { Location } from './overworld';
import { gridToMinimap, minimapCell, minimapProjection, type MinimapMode } from './minimapProjection';
import { createMinimapTerrain, type MinimapPoi } from './minimapTerrain';

const icons: Record<MinimapPoi['icon'], string> = {
  hammer: 'M2 2h5v2H5v4H3V4H2z',
  flask: 'M3 1h3v1H5v2l2 3v1H2V7l2-3V2H3z',
  tools: 'M2 1h2v2l4 4-1 1-4-4H1V2l1 1h1z',
  leaf: 'M8 1v3L5 7H3L2 8 1 7l2-2V3l2-2z',
  fort: 'M1 2h2v2h1V2h1v2h1V2h2v6H1z',
  door: 'M2 2h5v6H6V3H3v5H2z',
};

const names = { ...MAP_NAMES, home: HOME_NAME, bossraid: 'Boss Raid', guildwar: 'Guild War', dummytest: 'Dummy Test', battlearena: 'Battle Arena' };
const fitIcon = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6V2h4m4 0h4v4m0 4v4h-4m-4 0H2v-4"/><circle cx="8" cy="8" r="1.4"/></svg>';
const radarIcon = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5"/><path d="M8 1v4m0 6v4M1 8h4m6 0h4"/></svg>';
const minusIcon = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 8h8"/></svg>';
const plusIcon = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 8h8M8 4v8"/></svg>';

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
    </div>
    <div class="minimap-footer">
      <span class="minimap-location"></span>
      <button type="button" class="minimap-control minimap-collapse" aria-label="Collapse minimap" aria-controls="minimap-ring" aria-expanded="true" title="Collapse minimap">${minusIcon}</button>
    </div>`;
  root.append(hud);
  const ring = hud.querySelector<HTMLElement>('.minimap-ring')!;
  const surface = hud.querySelector<HTMLButtonElement>('.minimap-surface')!;
  const canvas = hud.querySelector('canvas')!;
  const ctx = canvas.getContext('2d')!;
  const label = hud.querySelector<HTMLElement>('.minimap-location')!;
  const zoom = hud.querySelector<HTMLButtonElement>('.minimap-mode')!;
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
  const forcedPortraitLandscape = window.matchMedia(
    '(orientation: portrait) and (max-width: 600px) and (pointer: coarse)',
  );
  forcedPortraitLandscape.addEventListener('change', invalidateLayout);

  function localBox(el: HTMLElement, appRect: DOMRect) {
    const r = el.getBoundingClientRect();
    if (!forcedPortraitLandscape.matches) return r;
    return {
      left: r.top - appRect.top,
      right: r.bottom - appRect.top,
      top: appRect.right - r.right,
      bottom: appRect.right - r.left,
      width: r.height,
      height: r.width,
    };
  }

  function syncDockOffset() {
    if (hud.hidden) {
      root.style.setProperty('--minimap-dock-top', '12px');
      return;
    }
    const appRect = root.getBoundingClientRect();
    const box = localBox(hud, appRect);
    const dockTop = box.height > 0 ? Math.ceil(box.bottom + 8) : 12;
    root.style.setProperty('--minimap-dock-top', `${dockTop}px`);
    if (!ring.hidden && box.width > 0) {
      root.style.setProperty('--minimap-dock-width', `${Math.ceil(box.width)}px`);
    }
  }

  function position() {
    for (const element of root.querySelectorAll<HTMLElement>(
      '.player-hud-card, .quest-tracker, .boss-raid-hud, .guild-war-hud',
    )) {
      if (obstacles.has(element)) continue;
      obstacles.add(element);
      observer.observe(element);
    }
    const appRect = root.getBoundingClientRect();
    const rect = localBox(hud, appRect);
    let top = 10;
    for (const obstacle of obstacles) {
      if (obstacle.hidden || obstacle.offsetParent === null) continue;
      const box = localBox(obstacle, appRect);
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
    if (forcedPortraitLandscape.matches && rect.width > 0 && rect.height > 0) {
      return {
        x: ((event.clientY - rect.top) / rect.height) * surface.clientWidth,
        y: ((rect.right - event.clientX) / rect.width) * surface.clientHeight,
      };
    }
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

  return {
    refresh() {
      const next = getLocation();
      if (next !== location) {
        location = next;
        currentLocationChanged(next);
      }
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
