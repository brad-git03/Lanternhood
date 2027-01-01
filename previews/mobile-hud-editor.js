const elements = [
  ['profile', 'Player status', '.player-hud-card'],
  ['minimap', 'Minimap', '.minimap'],
  ['party', 'Party portraits', '.party-cards'],
  ['roster', 'Combat roster', '.is-field-control .psh-roster'],
  ['dock', 'Navigation dock', '.mobile-quick-dock'],
  ['joystick', 'Joystick', '.field-controller .fc-joystick', true],
  ['skill-1', 'Skill 1', '.field-controller .fc-skill[data-slot="1"]', true],
  ['skill-2', 'Skill 2', '.field-controller .fc-skill[data-slot="2"]', true],
  ['skill-3', 'Skill 3', '.field-controller .fc-skill[data-slot="3"]', true],
  ['retreat', 'Retreat skill', '.field-controller .fc-skill[data-slot="E"]', true],
  ['switch', 'Switch troop', '.field-controller .fc-switch', true],
  ['mode', 'Combat mode', '.field-controller .fc-mode', true],
  ['attack', 'Attack', '.field-controller .fc-attack', true],
  ['toggle', 'HUD visibility', '.ow-hud-toggle:not(.ow-loot-toggle)'],
  ['loot', 'Loot Log', '.ow-loot-toggle'],
];

const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export function mountHudEditor(game) {
  const editor = document.querySelector('#hud-editor');
  const editButton = document.querySelector('#edit-hud');
  const resetButton = document.querySelector('#reset-hud');
  const status = document.querySelector('#hud-status');
  let orientation = 'portrait';
  let positions = {};
  const layouts = new Map();
  let stylesheet;
  let editing = false;
  let frame;
  let drag;

  const storageKey = () => `lantern.mobile-preview.hud.${orientation}`;
  const handles = elements.map(([key, label, selector, round]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'hud-handle';
    button.title = label;
    button.setAttribute('aria-label', `Move ${label}`);
    if (round) button.dataset.round = '';
    editor.append(button);
    return { key, selector, button };
  });

  function applyPositions() {
    if (!stylesheet) return;
    stylesheet.textContent = handles.flatMap(({ key, selector }) => {
      const point = positions[key];
      return point ? [`${selector} { translate: ${point.x}px ${point.y}px; }`] : [];
    }).join('\n');
  }

  function loadPositions() {
    if (!layouts.has(orientation)) {
      const layout = {};
      try {
        const saved = JSON.parse(localStorage.getItem(storageKey()));
        for (const { key } of handles) {
          const point = saved?.[key];
          if (Number.isFinite(point?.x) && Number.isFinite(point?.y)) layout[key] = point;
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
      status.textContent = 'HUD positions could only be saved for this preview session.';
    }
  }

  function findVisible(selector) {
    return Array.from(stylesheet?.ownerDocument.querySelectorAll(selector) ?? []).find((element) =>
      element.checkVisibility({ visibilityProperty: true }) && element.getBoundingClientRect().width > 0);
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
        left: `${rect.left * scale}px`,
        top: `${rect.top * scale}px`,
        width: `${rect.width * scale}px`,
        height: `${rect.height * scale}px`,
      });
    }
    frame = requestAnimationFrame(displayHandles);
  }

  function setEditing(on) {
    editing = on;
    game.inert = on;
    editor.hidden = !on;
    resetButton.hidden = !on;
    editButton.textContent = on ? 'Done' : 'Edit HUD';
    editButton.setAttribute('aria-pressed', String(on));
    if (on) displayHandles();
    else {
      cancelAnimationFrame(frame);
      finishDrag();
    }
  }

  function moveStart({ key, target }) {
    return {
      key,
      rect: target.getBoundingClientRect(),
      zoom: target.currentCSSZoom ?? 1,
      point: positions[key] ?? { x: 0, y: 0 },
    };
  }

  function move({ key, rect, zoom, point }, dx, dy) {
    const x = Math.max(-rect.left, Math.min(dx, game.clientWidth - rect.right));
    const y = Math.max(-rect.top, Math.min(dy, game.clientHeight - rect.bottom));
    positions[key] = { x: point.x + x / zoom, y: point.y + y / zoom };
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
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || drag || !handle.target) return;
      button.setPointerCapture(event.pointerId);
      drag = { ...moveStart(handle), button, pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    });
    button.addEventListener('pointermove', (event) => {
      if (event.pointerId !== drag?.pointerId) return;
      const scale = game.getBoundingClientRect().width / game.clientWidth;
      move(drag, (event.clientX - drag.x) / scale, (event.clientY - drag.y) / scale);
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
      move(moveStart(handle), delta[0] * step, delta[1] * step);
      savePositions();
    });
  }

  editButton.addEventListener('click', () => setEditing(!editing));
  resetButton.addEventListener('click', () => {
    finishDrag();
    positions = {};
    applyPositions();
    savePositions();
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
    stylesheet = doc?.createElement('style');
    if (stylesheet) doc.head.append(stylesheet);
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
