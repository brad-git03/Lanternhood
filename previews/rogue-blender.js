const CELL = 96;
const ANCHOR_X = 48;
const ANCHOR_Y = 70;
const DIRS = ['se', 'sw', 'nw', 'ne'];

const actionButtons = [...document.querySelectorAll('button[data-action]')];
const zoomEl = document.querySelector('#zoom');
const speedEl = document.querySelector('#speed');
const layerEl = document.querySelector('#layer');
const playBtn = document.querySelector('#play');
const stepBtn = document.querySelector('#step');
const statusEl = document.querySelector('#status');
const arenaCanvas = document.querySelector('#arena');
const arenaCtx = arenaCanvas.getContext('2d');
const gridEl = document.querySelector('#grid');

function assetUrl(relPath) {
  return new URL(relPath, import.meta.url).href;
}

async function loadJson(relPath) {
  const res = await fetch(assetUrl(relPath));
  if (!res.ok) throw new Error(`Failed to load ${relPath} (${res.status})`);
  return res.json();
}

function loadImg(relPath) {
  const url = assetUrl(relPath);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${relPath}`));
    img.src = url;
  });
}

// Build 4-direction side-by-side cards
const dirCards = DIRS.map((dir, row) => {
  const card = document.createElement('div');
  card.className = 'dir-card';
  card.innerHTML = `<div class="dir-header"><span>${dir.toUpperCase()}</span><span class="dir-meta" data-meta></span></div>`;
  const pair = document.createElement('div');
  pair.className = 'pair';

  const makeFig = (label, cls) => {
    const fig = document.createElement('figure');
    if (cls) fig.className = cls;
    const canvas = document.createElement('canvas');
    canvas.className = 'sprite';
    canvas.width = CELL;
    canvas.height = CELL;
    const cap = document.createElement('figcaption');
    cap.innerHTML = `<strong>${label}</strong><span data-frame></span>`;
    fig.append(canvas, cap);
    pair.append(fig);
    return { canvas, ctx: canvas.getContext('2d'), frameEl: cap.querySelector('[data-frame]') };
  };

  const current = makeFig('Current', 'current');
  const blender = makeFig('Blender', 'blender');
  card.append(pair);
  gridEl.append(card);
  return { dir, row, current, blender };
});

// 2:1 isometric projection helpers for the live tile arena
const TILE_W = 48;
const TILE_H = 24;
function isoProject(gx, gy, originX, originY) {
  return {
    x: originX + (gx - gy) * (TILE_W / 2),
    y: originY + (gx + gy) * (TILE_H / 2),
  };
}

function drawIsoFloor(ctx, originX, originY, cols, rows, accentColor) {
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const p = isoProject(gx, gy, originX, originY);
      const checker = (gx + gy) % 2 === 0;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - TILE_H / 2);
      ctx.lineTo(p.x + TILE_W / 2, p.y);
      ctx.lineTo(p.x, p.y + TILE_H / 2);
      ctx.lineTo(p.x - TILE_W / 2, p.y);
      ctx.closePath();
      ctx.fillStyle = checker ? '#232a36' : '#1d232e';
      ctx.fill();
      ctx.strokeStyle = '#313c4e';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  const top = isoProject(0, 0, originX, originY);
  const right = isoProject(cols - 1, 0, originX, originY);
  const bottom = isoProject(cols - 1, rows - 1, originX, originY);
  const left = isoProject(0, rows - 1, originX, originY);
  ctx.beginPath();
  ctx.moveTo(top.x, top.y - TILE_H / 2);
  ctx.lineTo(right.x + TILE_W / 2, right.y);
  ctx.lineTo(bottom.x, bottom.y + TILE_H / 2);
  ctx.lineTo(left.x - TILE_W / 2, left.y);
  ctx.closePath();
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 1.25;
  ctx.stroke();
}

// Patrol path on a 4x4 tile pad: SE (+gx) -> SW (+gy) -> NW (-gx) -> NE (-gy)
const PATROL_SEGMENTS = [
  { dir: 'se', row: 0, from: [0.8, 0.8], to: [2.4, 0.8] },
  { dir: 'sw', row: 1, from: [2.4, 0.8], to: [2.4, 2.4] },
  { dir: 'nw', row: 2, from: [2.4, 2.4], to: [0.8, 2.4] },
  { dir: 'ne', row: 3, from: [0.8, 2.4], to: [0.8, 0.8] },
];

function frameAtTime(durations, elapsedMs) {
  const total = durations.reduce((a, b) => a + b, 0) || 1;
  let t = ((elapsedMs % total) + total) % total;
  for (let i = 0; i < durations.length; i++) {
    if (t < durations[i]) return i;
    t -= durations[i];
  }
  return durations.length - 1;
}

async function init() {
  const [
    currentKit, blenderIdleMeta, blenderWalkMeta, blenderAttackMeta,
    cIdleCuff, cIdleGear, cWalkCuff, cWalkGear, cAtkCuff, cAtkGear,
    bIdlePrev, bIdleB, bWalkPrev, bWalkB, bAtkPrev, bAtkB,
  ] = await Promise.all([
    loadJson('../assets/characters/rogue/modular/animation-and-equipment.json'),
    loadJson('../assets/characters/rogue/source/blender/out/idle-poses.json'),
    loadJson('../assets/characters/rogue/source/blender/out/walk-poses.json'),
    loadJson('../assets/characters/rogue/source/blender/out/cross-thrust-poses.json'),
    loadImg('../assets/characters/rogue/modular/rogue-cuff-idle-4dir.png'),
    loadImg('../assets/characters/rogue/modular/rogue-hand-gear-idle-4dir.png'),
    loadImg('../assets/characters/rogue/modular/rogue-cuff-walk-4dir.png'),
    loadImg('../assets/characters/rogue/modular/rogue-hand-gear-walk-4dir.png'),
    loadImg('../assets/characters/rogue/modular/rogue-cuff-twin-strike-4dir.png'),
    loadImg('../assets/characters/rogue/modular/rogue-hand-gear-twin-strike-4dir.png'),
    loadImg('../assets/characters/rogue/source/blender/out/rogue-preview-idle-4dir.png'),
    loadImg('../assets/characters/rogue/source/blender/out/rogue-body-idle-4dir.png'),
    loadImg('../assets/characters/rogue/source/blender/out/rogue-preview-walk-4dir.png'),
    loadImg('../assets/characters/rogue/source/blender/out/rogue-body-walk-4dir.png'),
    loadImg('../assets/characters/rogue/source/blender/out/rogue-preview-cross-thrust-4dir.png'),
    loadImg('../assets/characters/rogue/source/blender/out/rogue-body-cross-thrust-4dir.png'),
  ]);

  const actions = {
    idle: {
      label: 'Idle',
      current: {
        name: 'idle',
        durations: currentKit.clips.idle.durationMs,
        draw(ctx, frame, row, dx, dy) {
          ctx.drawImage(cIdleCuff, frame * CELL, row * CELL, CELL, CELL, dx, dy, CELL, CELL);
          ctx.drawImage(cIdleGear, frame * CELL, row * CELL, CELL, CELL, dx, dy, CELL, CELL);
        },
      },
      blender: {
        name: 'idle',
        durations: blenderIdleMeta.clip.durationMs,
        preview: bIdlePrev,
        body: bIdleB,
      },
    },
    walk: {
      label: 'Walk',
      current: {
        name: 'walk',
        durations: currentKit.clips.walk.durationMs,
        draw(ctx, frame, row, dx, dy) {
          ctx.drawImage(cWalkCuff, frame * CELL, row * CELL, CELL, CELL, dx, dy, CELL, CELL);
          ctx.drawImage(cWalkGear, frame * CELL, row * CELL, CELL, CELL, dx, dy, CELL, CELL);
        },
      },
      blender: {
        name: 'walk',
        durations: blenderWalkMeta.clip.durationMs,
        preview: bWalkPrev,
        body: bWalkB,
      },
    },
    attack: {
      label: 'Attack',
      current: {
        name: 'twin-strike',
        durations: currentKit.clips['twin-strike'].durationMs,
        draw(ctx, frame, row, dx, dy) {
          ctx.drawImage(cAtkCuff, frame * CELL, row * CELL, CELL, CELL, dx, dy, CELL, CELL);
          ctx.drawImage(cAtkGear, frame * CELL, row * CELL, CELL, CELL, dx, dy, CELL, CELL);
        },
      },
      blender: {
        name: 'cross-thrust',
        durations: blenderAttackMeta.clip.durationMs,
        preview: bAtkPrev,
        body: bAtkB,
      },
    },
  };

  let currentAction = 'walk';
  let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let simMs = 0;
  let walkDist = 0;
  let lastNow = performance.now();
  let stepMode = false;
  let stepIndex = 0;
  let forcedSeg = 0;

  function updateZoom() {
    const z = Number(zoomEl.value);
    for (const card of dirCards) {
      for (const side of [card.current, card.blender]) {
        side.canvas.style.width = `${CELL * z}px`;
        side.canvas.style.height = `${CELL * z}px`;
      }
    }
    const arenaScale = z === 1 ? 1 : z === 2 ? 1.5 : 2;
    arenaCanvas.style.width = `${Math.round(arenaCanvas.width * arenaScale)}px`;
    arenaCanvas.style.height = `${Math.round(arenaCanvas.height * arenaScale)}px`;
  }

  function drawBlender(ctx, spec, frame, row, dx, dy) {
    const img = layerEl.value === 'body' ? spec.body : spec.preview;
    ctx.drawImage(img, frame * CELL, row * CELL, CELL, CELL, dx, dy, CELL, CELL);
  }

  function drawGroundShadow(ctx, x, y) {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.ellipse(x, y + 1, 13, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function render() {
    const spec = actions[currentAction];
    const cFrame = stepMode
      ? stepIndex % spec.current.durations.length
      : frameAtTime(spec.current.durations, simMs);
    const bFrame = stepMode
      ? stepIndex % spec.blender.durations.length
      : frameAtTime(spec.blender.durations, simMs);

    // 1. Render 4-direction side-by-side grid
    for (const card of dirCards) {
      const { row, current, blender } = card;
      current.ctx.clearRect(0, 0, CELL, CELL);
      current.ctx.imageSmoothingEnabled = false;
      drawGroundShadow(current.ctx, ANCHOR_X, ANCHOR_Y);
      spec.current.draw(current.ctx, cFrame, row, 0, 0);
      current.frameEl.textContent = `${spec.current.name} · ${cFrame + 1}/${spec.current.durations.length}`;

      blender.ctx.clearRect(0, 0, CELL, CELL);
      blender.ctx.imageSmoothingEnabled = false;
      drawGroundShadow(blender.ctx, ANCHOR_X, ANCHOR_Y);
      drawBlender(blender.ctx, spec.blender, bFrame, row, 0, 0);
      blender.frameEl.textContent = `${spec.blender.name} · ${bFrame + 1}/${spec.blender.durations.length}`;
    }

    // 2. Render live isometric tile arena
    const w = arenaCanvas.width;
    const h = arenaCanvas.height;
    arenaCtx.clearRect(0, 0, w, h);
    arenaCtx.imageSmoothingEnabled = false;

    const leftOrigin = { x: 135, y: 78 };
    const rightOrigin = { x: 385, y: 78 };
    drawIsoFloor(arenaCtx, leftOrigin.x, leftOrigin.y, 4, 4, 'rgba(110, 168, 254, 0.45)');
    drawIsoFloor(arenaCtx, rightOrigin.x, rightOrigin.y, 4, 4, 'rgba(243, 88, 107, 0.5)');

    let gx = 1.6, gy = 1.6;
    let patrolRow = PATROL_SEGMENTS[forcedSeg].row;
    let patrolDir = PATROL_SEGMENTS[forcedSeg].dir;
    if (currentAction === 'walk') {
      const segLen = 1.6;
      const totalLoop = segLen * 4;
      const d = ((walkDist % totalLoop) + totalLoop) % totalLoop;
      const idx = Math.floor(d / segLen);
      const t = (d - idx * segLen) / segLen;
      const seg = PATROL_SEGMENTS[(idx + forcedSeg) % 4];
      gx = seg.from[0] + (seg.to[0] - seg.from[0]) * t;
      gy = seg.from[1] + (seg.to[1] - seg.from[1]) * t;
      patrolRow = seg.row;
      patrolDir = seg.dir;
    }

    const lp = isoProject(gx, gy, leftOrigin.x, leftOrigin.y);
    const rp = isoProject(gx, gy, rightOrigin.x, rightOrigin.y);

    drawGroundShadow(arenaCtx, Math.round(lp.x), Math.round(lp.y));
    spec.current.draw(arenaCtx, cFrame, patrolRow, Math.round(lp.x - ANCHOR_X), Math.round(lp.y - ANCHOR_Y));

    drawGroundShadow(arenaCtx, Math.round(rp.x), Math.round(rp.y));
    drawBlender(arenaCtx, spec.blender, bFrame, patrolRow, Math.round(rp.x - ANCHOR_X), Math.round(rp.y - ANCHOR_Y));

    arenaCtx.font = '600 12px system-ui, sans-serif';
    arenaCtx.textAlign = 'center';
    arenaCtx.fillStyle = '#9ec5fe';
    arenaCtx.fillText(`CURRENT ROGUE (${spec.current.name})`, leftOrigin.x, 22);
    arenaCtx.fillStyle = '#ff8a98';
    arenaCtx.fillText(`BLENDER ROGUE (${spec.blender.name})`, rightOrigin.x, 22);
    arenaCtx.fillStyle = '#8b99ad';
    arenaCtx.font = '11px system-ui, sans-serif';
    arenaCtx.fillText(`Facing: ${patrolDir.toUpperCase()}`, w / 2, h - 10);

    statusEl.textContent =
      `${spec.label} · Current frame ${cFrame + 1}/${spec.current.durations.length} · ` +
      `Blender frame ${bFrame + 1}/${spec.blender.durations.length} · ` +
      `${playing ? 'Playing' : 'Paused'} (${speedEl.value}×)`;
  }

  function setPlaying(val) {
    playing = val;
    if (playing) stepMode = false;
    playBtn.textContent = playing ? 'Pause' : 'Play';
  }

  actionButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      currentAction = btn.dataset.action;
      actionButtons.forEach(b => b.classList.toggle('active', b === btn));
      simMs = 0;
      stepIndex = 0;
      render();
    });
  });

  zoomEl.addEventListener('change', updateZoom);
  layerEl.addEventListener('change', render);
  playBtn.addEventListener('click', () => setPlaying(!playing));
  stepBtn.addEventListener('click', () => {
    setPlaying(false);
    stepMode = true;
    stepIndex += 1;
    render();
  });
  arenaCanvas.addEventListener('click', () => {
    forcedSeg = (forcedSeg + 1) % 4;
    render();
  });

  updateZoom();
  setPlaying(playing);
  render();

  function tick(now) {
    const dt = Math.min(100, now - lastNow);
    lastNow = now;
    if (playing) {
      const mult = Number(speedEl.value);
      simMs += dt * mult;
      if (currentAction === 'walk') walkDist += (dt / 1000) * 1.45 * mult;
      render();
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

init().catch(err => {
  statusEl.textContent = String(err);
});
