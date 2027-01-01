const elements = [
  ['profile', 'Player status', '.player-hud-card'],
  ['minimap', 'Minimap', '.minimap'],
  ['party', 'Party portraits', '.party-cards'],
  ['roster', 'Combat roster', '.is-field-control .psh-roster'],
  ['dock', 'Navigation dock', '.mobile-quick-dock'],
  ['joystick', 'Joystick', ':is(.field-controller:not(.is-desktop), .duel-hud[data-touch="true"]) .fc-joystick', true],
  ['skill-1', 'Skill 1', ':is(.field-controller:not(.is-desktop), .duel-hud[data-touch="true"]) .fc-skill[data-slot="1"]', true],
  ['skill-2', 'Skill 2', ':is(.field-controller:not(.is-desktop), .duel-hud[data-touch="true"]) .fc-skill[data-slot="2"]', true],
  ['skill-3', 'Skill 3', ':is(.field-controller:not(.is-desktop), .duel-hud[data-touch="true"]) .fc-skill[data-slot="3"]', true],
  ['retreat', 'Dash', ':is(.field-controller:not(.is-desktop), .duel-hud[data-touch="true"]) .fc-skill[data-slot="E"]', true],
  ['switch', 'Switch troop', '.field-controller .fc-switch', true],
  ['mode', 'Combat mode', '.field-controller .fc-mode', true],
  ['attack', 'Attack', ':is(.field-controller:not(.is-desktop), .duel-hud[data-touch="true"]) .fc-attack', true],
  ['toggle', 'HUD visibility', '.ow-hud-toggle:not(.ow-loot-toggle)'],
  ['loot', 'Loot Log', '.ow-loot-toggle'],
  ['duel-left', 'Left duel fighter', '.duel-hud [data-card="0"]'],
  ['duel-right', 'Right duel fighter', '.duel-hud [data-card="1"]'],
  ['duel-score', 'Duel score and timer', '.duel-hud .duel-score'],
  ['duel-performance', 'Duel FPS and ping', '.duel-hud .duel-perf'],
  ['duel-options', 'Duel movement and leave controls', '.duel-hud[data-touch="true"] .duel-match-options'],
];

const duelFallback = 'data-preview-duel-fallback';
const fallbackRule = `[${duelFallback}] { translate: none !important; scale: none !important; transform-origin: revert !important; }`;

function circlesOverlap(a, b) {
  const dx = (a.left + a.right - b.left - b.right) / 2;
  const dy = (a.top + a.bottom - b.top - b.bottom) / 2;
  return Math.hypot(dx, dy) < (Math.min(a.width, a.height) + Math.min(b.width, b.height)) / 2 - 1;
}

const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export function mountHudEditor(game) {
  const editor = document.querySelector('#hud-editor');
  const editButton = document.querySelector('#edit-hud');
  const resizeButton = document.querySelector('#resize-hud');
  const resetButton = document.querySelector('#reset-hud');
  const status = document.querySelector('#hud-status');
  const sizeForm = document.querySelector('#hud-size');
  const sizeTarget = document.querySelector('#hud-size-target');
  const scaleInput = document.querySelector('#hud-scale-value');
  const widthInput = document.querySelector('#hud-width-value');
  const dimensions = document.querySelector('#hud-size-dimensions');
  let orientation = 'portrait';
  let positions = {};
  let resizing = false;
  let selected;
  const layouts = new Map();
  let stylesheet;
  let hudObserver;
  let editing = false;
  let frame;
  let drag;

  const minScale = 0.6;
  const maxScale = 2;
  const storageKey = () => `lantern.mobile-preview.hud.${orientation}`;
  const handles = elements.map(([key, label, selector, round]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'hud-handle';
    button.title = label;
    button.setAttribute('aria-label', `Move ${label}`);
    if (round) button.dataset.round = '';
    editor.append(button);
    return { key, label, selector, button };
  });

  function applyPositions() {
    if (!stylesheet) return;
    const rules = handles.flatMap(({ key, selector }) => {
      const point = positions[key];
      if (!point) return [];
      const size = point.scale === 1 ? '' : `scale: ${point.scale}; transform-origin: top left;`;
      return [`${selector} { translate: ${point.x}px ${point.y}px; ${size} }`];
    });
    stylesheet.textContent = [fallbackRule, ...rules].join('\n');
    fitDuelPositions();
  }

  function fitDuelPositions() {
    const doc = stylesheet?.ownerDocument;
    if (!doc) return;
    for (const target of doc.querySelectorAll(`[${duelFallback}]`)) target.removeAttribute(duelFallback);
    const duel = doc.querySelector('.duel-hud:not([hidden])');
    if (!duel || !game.clientWidth || !game.clientHeight) return;

    const entries = handles.flatMap(({ key, selector, button }) => {
      const target = duel.querySelector(selector);
      if (!target?.checkVisibility({ visibilityProperty: true })) return [];
      const rect = target.getBoundingClientRect();
      return [{ target, rect, customized: Boolean(positions[key]), round: button.hasAttribute('data-round') }];
    });
    const fits = ({ rect }) => rect.left >= -0.5 && rect.top >= -0.5
      && rect.right <= game.clientWidth + 0.5 && rect.bottom <= game.clientHeight + 0.5;
    const overlaps = (entry, other) => entry !== other && entry.round && other.round && circlesOverlap(entry.rect, other.rect);

    if (entries.every((entry) => fits(entry) && !entries.some((other) => overlaps(entry, other)))) return;

    // Keep the saved layout for its original scene. Try each edit against the duel's safe defaults.
    const customized = entries.filter((entry) => entry.customized);
    for (const { target } of customized) target.setAttribute(duelFallback, '');
    for (const entry of entries) entry.rect = entry.target.getBoundingClientRect();
    for (const entry of customized) {
      const defaultRect = entry.rect;
      entry.target.removeAttribute(duelFallback);
      entry.rect = entry.target.getBoundingClientRect();
      if (!fits(entry) || entries.some((other) => overlaps(entry, other))) {
        entry.target.setAttribute(duelFallback, '');
        entry.rect = defaultRect;
      }
    }
  }

  function loadPositions() {
    if (!layouts.has(orientation)) {
      const layout = {};
      try {
        const saved = JSON.parse(localStorage.getItem(storageKey()));
        for (const { key } of handles) {
          const point = saved?.[key];
          if (Number.isFinite(point?.x) && Number.isFinite(point?.y)) {
            const scale = Number.isFinite(point.scale) ? Math.max(minScale, Math.min(maxScale, point.scale)) : 1;
            layout[key] = { x: point.x, y: point.y, scale };
          }
        }
      } catch {
        // Use the defaults if storage is unavailable.
      }
      layouts.set(orientation, layout);
    }
    positions = layouts.get(orientation);
    applyPositions();
  }

  function savePositions() {
    layouts.set(orientation, positions);
    try {
      if (Object.keys(positions).length) localStorage.setItem(storageKey(), JSON.stringify(positions));
      else localStorage.removeItem(storageKey());
    } catch {
      status.textContent = 'The HUD layout could only be saved for this preview session.';
    }
  }

  function findVisible(selector) {
    const visible = Array.from(stylesheet?.ownerDocument.querySelectorAll(selector) ?? []).filter((element) =>
      element.checkVisibility({ visibilityProperty: true }) && element.getBoundingClientRect().width > 0);
    return visible.find((element) => element.closest('.duel-hud')) ?? visible[0];
  }

  function updateSize(rect, force = false) {
    const target = selected?.target;
    sizeForm.hidden = !editing || !resizing;
    if (sizeForm.hidden) return;

    const label = target ? selected.label : 'Select an outlined HUD element';
    if (sizeTarget.textContent !== label) sizeTarget.textContent = label;
    scaleInput.closest('label').hidden = !target;
    widthInput.closest('label').hidden = !target;
    if (!target) {
      dimensions.textContent = '';
      return;
    }
    const scale = target.hasAttribute(duelFallback) ? 1 : positions[selected.key]?.scale ?? 1;
    const bounds = rect ?? target.getBoundingClientRect();
    const percent = String(Number((scale * 100).toFixed(2)));
    const width = String(Number(bounds.width.toFixed(2)));
    const height = Number(bounds.height.toFixed(2));
    if ((force || document.activeElement !== scaleInput) && scaleInput.value !== percent) scaleInput.value = percent;
    if ((force || document.activeElement !== widthInput) && widthInput.value !== width) widthInput.value = width;
    const text = `${width} × ${height} px`;
    if (dimensions.textContent !== text) dimensions.textContent = text;
  }

  function selectSize(handle) {
    if (!resizing || !handle.target || selected === handle) return;
    selected?.button.removeAttribute('data-selected');
    selected = handle;
    selected.button.setAttribute('data-selected', '');
    updateSize(undefined, true);
  }

  function displayHandles() {
    const scale = game.getBoundingClientRect().width / game.clientWidth;
    // The game mounts HUDs on demand and can replace skill buttons when the leader changes.
    for (const handle of handles) {
      handle.target = findVisible(handle.selector);
      handle.button.hidden = !handle.target;
      if (!handle.target) continue;
      const rect = handle.target.getBoundingClientRect();
      Object.assign(handle.button.style, {
        left: `${Math.max(0, Math.min(rect.left, game.clientWidth - rect.width)) * scale}px`,
        top: `${Math.max(0, Math.min(rect.top, game.clientHeight - rect.height)) * scale}px`,
        width: `${rect.width * scale}px`,
        height: `${rect.height * scale}px`,
      });
    }
    updateSize();
    frame = requestAnimationFrame(displayHandles);
  }

  function setEditing(on) {
    editing = on;
    game.inert = on;
    editor.hidden = !on;
    resizeButton.hidden = !on;
    resetButton.hidden = !on;
    editButton.textContent = on ? 'Done' : 'Edit HUD';
    editButton.setAttribute('aria-pressed', String(on));
    if (on) displayHandles();
    else {
      cancelAnimationFrame(frame);
      finishDrag();
      updateSize();
    }
  }

  function setResizing(on) {
    finishDrag();
    resizing = on;
    editor.toggleAttribute('data-resizing', on);
    resizeButton.setAttribute('aria-pressed', String(on));
    for (const { label, button } of handles) button.setAttribute('aria-label', `${on ? 'Resize' : 'Move'} ${label}`);
    updateSize(undefined, true);
    status.textContent = on ? 'Resize mode. Drag out to enlarge or in to shrink.' : 'Move mode. Drag to reposition.';
  }

  function moveStart({ key, target }) {
    return {
      key,
      rect: target.getBoundingClientRect(),
      zoom: target.currentCSSZoom ?? 1,
      point: (!target.hasAttribute(duelFallback) && positions[key]) || { x: 0, y: 0, scale: 1 },
    };
  }

  function move({ key, rect, zoom, point }, dx, dy) {
    const x = Math.max(-rect.left, Math.min(dx, game.clientWidth - rect.right));
    const y = Math.max(-rect.top, Math.min(dy, game.clientHeight - rect.bottom));
    positions[key] = { ...point, x: point.x + x / zoom, y: point.y + y / zoom };
    applyPositions();
  }

  function resize({ key, rect, zoom, point }, change) {
    const width = rect.width / point.scale;
    const height = rect.height / point.scale;
    const limit = Math.min(maxScale, game.clientWidth / width, game.clientHeight / height);
    const scale = Number(Math.min(limit, Math.max(minScale, point.scale + change)).toFixed(6));
    const left = Math.max(0, Math.min(rect.left, game.clientWidth - width * scale));
    const top = Math.max(0, Math.min(rect.top, game.clientHeight - height * scale));
    positions[key] = { x: point.x + (left - rect.left) / zoom, y: point.y + (top - rect.top) / zoom, scale };
    applyPositions();
  }

  function finishDrag() {
    if (!drag) return;
    const { button, pointerId, moved } = drag;
    drag = undefined;
    if (button.hasPointerCapture(pointerId)) button.releasePointerCapture(pointerId);
    if (moved) savePositions();
  }

  for (const handle of handles) {
    const { button } = handle;
    button.addEventListener('focus', () => selectSize(handle));
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || drag || !handle.target) return;
      selectSize(handle);
      button.setPointerCapture(event.pointerId);
      drag = { ...moveStart(handle), button, pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    });
    button.addEventListener('pointermove', (event) => {
      if (event.pointerId !== drag?.pointerId) return;
      const scale = game.getBoundingClientRect().width / game.clientWidth;
      const dx = (event.clientX - drag.x) / scale;
      const dy = (event.clientY - drag.y) / scale;
      if (resizing) {
        const { width, height } = drag.rect;
        resize(drag, drag.point.scale * (dx * width + dy * height) / (width ** 2 + height ** 2));
      } else {
        move(drag, dx, dy);
      }
      drag.moved = true;
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, (event) => {
        if (event.pointerId === drag?.pointerId) finishDrag();
      });
    }
    button.addEventListener('keydown', (event) => {
      const delta = Object.hasOwn(arrows, event.key) && arrows[event.key];
      if (!delta || !handle.target || drag) return;
      event.preventDefault();
      const step = event.shiftKey ? 1 : 8;
      if (resizing) {
        selectSize(handle);
        const direction = event.key === 'ArrowUp' || event.key === 'ArrowRight' ? 1 : -1;
        resize(moveStart(handle), direction * (event.shiftKey ? 0.01 : 0.1));
        updateSize(undefined, true);
        status.textContent = `${handle.label} size ${scaleInput.value} percent.`;
      } else {
        move(moveStart(handle), delta[0] * step, delta[1] * step);
      }
      savePositions();
    });
  }

  sizeForm.addEventListener('submit', (event) => {
    event.preventDefault();
    document.activeElement?.blur();
  });
  sizeForm.addEventListener('change', ({ target: input }) => {
    if (!selected?.target || (input !== scaleInput && input !== widthInput)) return;
    const value = input.valueAsNumber;
    if (!Number.isFinite(value) || value <= 0) {
      updateSize(undefined, true);
      return;
    }
    const start = moveStart(selected);
    const nextScale = input === scaleInput ? value / 100 : start.point.scale * value / start.rect.width;
    const previous = positions[start.key];
    resize(start, nextScale - start.point.scale);
    if (selected.target.hasAttribute(duelFallback)) {
      if (previous) positions[start.key] = previous;
      else delete positions[start.key];
      applyPositions();
      status.textContent = 'That size would overlap another duel control. Move the control or choose a smaller size.';
    } else {
      savePositions();
    }
    updateSize(undefined, true);
  });

  editButton.addEventListener('click', () => setEditing(!editing));
  resizeButton.addEventListener('click', () => setResizing(!resizing));
  resetButton.addEventListener('click', () => {
    finishDrag();
    positions = {};
    applyPositions();
    savePositions();
    updateSize(undefined, true);
  });
  document.addEventListener('keydown', (event) => {
    if (!editing || event.key !== 'Escape') return;
    setEditing(false);
    editButton.focus();
  });
  function connectGame() {
    const doc = game.contentDocument;
    if (doc?.URL === 'about:blank' || doc === stylesheet?.ownerDocument) return;
    finishDrag();
    hudObserver?.disconnect();
    stylesheet = doc?.createElement('style');
    if (stylesheet) {
      doc.head.append(stylesheet);
      doc.defaultView.addEventListener('resize', fitDuelPositions);
      hudObserver = new MutationObserver((changes) => {
        if (changes.some(({ target, addedNodes }) => target.matches?.('.duel-hud, .duel-hotkeys')
          || Array.from(addedNodes).some((node) => node.matches?.('.duel-hud') || node.querySelector?.('.duel-hud')))) {
          fitDuelPositions();
        }
      });
      hudObserver.observe(doc.body, {
        subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'data-touch'],
      });
    }
    editButton.disabled = !stylesheet;
    if (!stylesheet && editing) setEditing(false);
    applyPositions();
  }
  game.addEventListener('load', connectGame);
  if (game.contentDocument?.readyState === 'complete') connectGame();

  return (landscape) => {
    finishDrag();
    orientation = landscape ? 'landscape' : 'portrait';
    loadPositions();
  };
}
