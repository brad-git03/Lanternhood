import { SKILL_ICONS } from '../game/assets';
import type { OverworldScene } from '../game/OverworldScene';
import { DUEL_CLASSES, duelDashSkill, type DuelBuild, type DuelEntrant, type DuelFrame, type DuelInput, type DuelSide } from '../sim/duel';
import type { GridPoint, ScreenPoint } from '../sim/iso';
import { SKILL_BY_ID, skillsForTroop } from '../sim/skills';
import { createDuelMovementSender, DUEL_MOVE_INTERVAL_MS } from './duelMovement';
import './fieldController.css';
import { formatPingShort, fpsTier, measurePing, PING_POLL_MS, pingTier, resolvePingTarget, worstTier, type PingSample } from './pingMeter';
import './duel.css';

const KEYS: Readonly<Record<string, ScreenPoint>> = {
  KeyW: { x: 0, y: -1 }, ArrowUp: { x: 0, y: -1 },
  KeyS: { x: 0, y: 1 }, ArrowDown: { x: 0, y: 1 },
  KeyA: { x: -1, y: 0 }, ArrowLeft: { x: -1, y: 0 },
  KeyD: { x: 1, y: 0 }, ArrowRight: { x: 1, y: 0 },
};

export function duelClock(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function bounded(point?: GridPoint): GridPoint | undefined {
  if (!point) return;
  return { gx: Math.max(0, Math.min(29.999, point.gx)), gy: Math.max(0, Math.min(29.999, point.gy)) };
}

export type DuelView = Pick<OverworldScene, 'duelPoint' | 'duelAimOffset' | 'duelFps' | 'syncDuelArena'>;

export function mountDuelControls(stage: HTMLElement, world: DuelView, send: (input: DuelInput) => boolean, exit: () => void, returnLabel: string) {
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const hud = document.createElement('div');
  hud.className = 'duel-hud';
  hud.hidden = true;
  hud.innerHTML = `
    <div class="duel-input-plane" data-input aria-hidden="true"></div>
    <div class="duel-hud-top">
      <div data-card="0" class="duel-card"><strong></strong><small></small><div class="duel-meter hp"><i></i><span></span></div><div class="duel-meter mp"><i></i><span></span></div></div>
      <div class="duel-score"><strong data-score></strong><span data-time></span><small data-goal></small></div>
      <div data-card="1" class="duel-card"><strong></strong><small></small><div class="duel-meter hp"><i></i><span></span></div><div class="duel-meter mp"><i></i><span></span></div></div>
    </div>
    <div class="duel-perf" data-perf aria-label="Performance"><span data-fps>-- FPS</span><span data-ping>Ping -- ms</span></div>
    <div class="duel-match-message" data-notice role="status" hidden></div>
    <div class="duel-match-footer">
      <div class="duel-stick fc-joystick" data-stick aria-label="Movement joystick"><span></span></div>
      <div data-hotkeys class="duel-hotkeys fc-actions"></div>
      <div class="duel-match-options">
        <label data-movement><span>Movement</span><select aria-label="Movement style"><option value="direct">WASD</option><option value="click">Click to move</option><option value="touch">Controller mode</option></select></label>
        <button type="button" data-exit>Leave</button>
      </div>
    </div>
    <div class="duel-aim" data-aim hidden aria-hidden="true"></div>
    <p class="duel-input-feedback" data-feedback></p>`;
  stage.append(hud);
  const el = <T extends HTMLElement>(selector: string) => hud.querySelector<T>(selector)!;
  const plane = el('[data-input]');
  const moveStyle = el<HTMLSelectElement>('[data-movement] select');
  const stick = el('[data-stick]');
  const knob = stick.querySelector('span')!;
  const aimMarker = el('[data-aim]');
  const hotkeys = el('[data-hotkeys]');
  const exitButton = el<HTMLButtonElement>('[data-exit]');
  const cards = [el('[data-card="0"]'), el('[data-card="1"]')];
  const metrics = cards.map((card) => [...card.querySelectorAll<HTMLElement>('.duel-meter')].map((meter) => ({
    bar: meter.querySelector('i')!, value: meter.querySelector('span')!,
  })));
  const score = el('[data-score]');
  const time = el('[data-time]');
  const notice = el('[data-notice]');
  const feedback = el('[data-feedback]');
  const perf = el('[data-perf]');
  const fpsText = el('[data-fps]');
  const pingText = el('[data-ping]');
  const pingTarget = resolvePingTarget();
  let ping: PingSample = { status: 'pending', ms: null, target: pingTarget };
  let pingProbe: AbortController | undefined;
  let perfTimer: number | undefined;
  let nextPingAt = 0;
  let frame: DuelFrame | undefined;
  let localSide: DuelSide = 0;
  let reconnecting: string | undefined;
  let movementTimer: number | undefined;
  let aimPointer: number | undefined;
  const movement = createDuelMovementSender((vector) => input({ type: 'move', vector }));
  let pointer: ScreenPoint | undefined;
  let stickPointer: number | undefined;
  const keys = new Set<string>();
  let exitConfirm = 0;

  function updatePerformance() {
    if (document.hidden) return;
    const fps = world.duelFps();
    fpsText.textContent = fps === null ? '-- FPS' : `${fps} FPS`;
    pingText.textContent = `Ping ${formatPingShort(ping)}`;
    perf.dataset.tier = worstTier(fps === null ? null : fpsTier(fps), pingText.hidden ? null : pingTier(ping));
    if (pingText.hidden || pingProbe || performance.now() < nextPingAt) return;
    nextPingAt = performance.now() + PING_POLL_MS;
    const probe = new AbortController();
    pingProbe = probe;
    void measurePing(pingTarget, { signal: probe.signal }).then((sample) => {
      if (pingProbe !== probe) return;
      pingProbe = undefined;
      if (sample) ping = sample;
    });
  }

  function stopPerformance() {
    window.clearInterval(perfTimer);
    perfTimer = undefined;
    pingProbe?.abort();
    pingProbe = undefined;
  }

  function renderNotice() {
    let text = '';
    if (frame?.result) {
      const { winner, reason } = frame.result;
      text = winner === null ? 'Match ended' : winner === localSide ? 'Victory' : 'Defeat';
      if (reason === 'forfeit') text += ' by forfeit';
    } else if (reconnecting) text = reconnecting;
    else if (frame?.waitingForArena) text = 'Waiting for both arenas to load…';
    else if (frame?.pauseUntil) text = `Opponent reconnecting · ${Math.ceil(Math.max(0, frame.pauseUntil - Date.now()) / 1000)}s`;
    else if (frame && frame.countdownMs > 0) text = `Get ready · ${Math.ceil(frame.countdownMs / 1000)}`;
    if (notice.textContent !== text) notice.textContent = text;
    notice.hidden = !text;
    exitButton.textContent = frame?.result ? returnLabel : exitConfirm > Date.now() ? 'Confirm leave' : 'Leave';
  }

  function input(packet: DuelInput) {
    return Boolean(!hud.hidden && frame && !reconnecting && !frame.result && !frame.waitingForArena
      && !frame.pauseUntil && frame.countdownMs === 0 && send(packet));
  }

  function useAction(slot?: number | 'dash', point?: GridPoint) {
    if (slot === 'dash') input({ type: 'dash', point });
    else input(slot === undefined ? { type: 'attack', point } : { type: 'skill', slot, point });
  }

  function renderHotkeys(own: DuelBuild) {
    const basicId = skillsForTroop(own.classId).find((skill) => skill.kind === 'basic')?.id;
    const dash = duelDashSkill(own.classId);
    const slots: (number | 'dash' | undefined)[] = [undefined, 0, 1, 2];
    if (dash) slots.push('dash');
    hotkeys.replaceChildren(...slots.map((slot) => {
      const id = slot === 'dash' ? dash?.id : slot === undefined ? undefined : own.skills[slot];
      const name = slot === undefined ? 'Basic attack'
        : slot === 'dash' ? `Dash · ${dash?.name}` : id ? SKILL_BY_ID[id]?.name ?? id : `Skill ${slot + 1}`;
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label', name);
      button.title = name;
      button.dataset.skill = id ?? '';
      button.className = slot === undefined ? 'fc-attack' : 'fc-skill';
      if (slot !== undefined) button.dataset.slot = slot === 'dash' ? 'E' : String(slot + 1);
      button.classList.toggle('is-reposition', slot === 'dash');
      button.classList.toggle('is-ultimate', Boolean(id && SKILL_BY_ID[id]?.ultimate));
      const iconId = id ?? basicId;
      const icon = iconId && SKILL_ICONS[iconId];
      if (icon) {
        const image = document.createElement('img');
        image.src = icon;
        image.alt = '';
        image.addEventListener('error', () => image.remove(), { once: true });
        button.append(image);
      }
      const key = document.createElement('kbd');
      key.textContent = slot === undefined ? 'Space' : slot === 'dash' ? 'E' : String(slot + 1);
      const text = document.createElement('span');
      text.textContent = slot === undefined ? 'Attack' : slot === 'dash' ? 'Dash' : name;
      button.append(key, text, document.createElement('output'));
      let start: { x: number; y: number; id: number } | undefined;
      button.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || aimPointer !== undefined) return;
        aimPointer = event.pointerId;
        start = { x: event.clientX, y: event.clientY, id: event.pointerId };
        button.setPointerCapture(event.pointerId);
      });
      button.addEventListener('pointermove', (event) => {
        if (start?.id !== event.pointerId || Math.hypot(event.clientX - start.x, event.clientY - start.y) < 12) return;
        const rect = stage.getBoundingClientRect();
        aimMarker.style.left = `${event.clientX - rect.left}px`;
        aimMarker.style.top = `${event.clientY - rect.top}px`;
        button.classList.add('is-aiming');
        aimMarker.hidden = false;
      });
      const clearAim = () => {
        start = undefined;
        aimPointer = undefined;
        aimMarker.hidden = true;
        button.classList.remove('is-aiming');
      };
      button.addEventListener('pointerup', (event) => {
        if (start?.id !== event.pointerId) return;
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        clearAim();
        useAction(slot, Math.hypot(dx, dy) >= 12 ? bounded(world.duelAimOffset(dx, dy)) : undefined);
        if (event.pointerType === 'mouse') stage.focus();
      });
      for (const event of ['pointercancel', 'lostpointercapture'] as const) {
        button.addEventListener(event, ({ pointerId }) => { if (start?.id === pointerId) clearAim(); });
      }
      button.addEventListener('click', (event) => { if (event.detail === 0) useAction(slot); });
      return button;
    }));
  }

  function stopMovement() {
    keys.clear();
    movement.set({ x: 0, y: 0 }, performance.now());
    const captured = stickPointer;
    stickPointer = undefined;
    if (captured !== undefined && stick.hasPointerCapture(captured)) stick.releasePointerCapture(captured);
    stick.classList.remove('is-held');
    knob.style.transform = '';
  }

  function updateKeys() {
    const vector = [...keys].reduce((total, key) => ({ x: total.x + KEYS[key].x, y: total.y + KEYS[key].y }), { x: 0, y: 0 });
    movement.set({ x: Math.sign(vector.x), y: Math.sign(vector.y) }, performance.now());
  }

  plane.addEventListener('pointermove', (event) => { pointer = { x: event.clientX, y: event.clientY }; });
  plane.addEventListener('pointerleave', () => { pointer = undefined; });
  plane.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'touch' || moveStyle.value === 'touch') return;
    stage.focus();
    const point = bounded(world.duelPoint(event.clientX, event.clientY));
    if (!point) return;
    if (event.button === 2 || (event.button === 0 && moveStyle.value === 'direct')) useAction(undefined, point);
    else if (event.button === 0 && moveStyle.value === 'click') input({ type: 'walk', point });
  });
  plane.addEventListener('contextmenu', (event) => event.preventDefault());

  function steer(event: PointerEvent) {
    const rect = stick.getBoundingClientRect();
    const x = (event.clientX - rect.left - rect.width / 2) / (rect.width * .33);
    const y = (event.clientY - rect.top - rect.height / 2) / (rect.height * .33);
    const length = Math.max(1, Math.hypot(x, y));
    const vector = { x: x / length, y: y / length };
    const travel = rect.width * .29;
    knob.style.transform = `translate(${vector.x * travel}px, ${vector.y * travel}px)`;
    movement.set(Math.hypot(vector.x, vector.y) < .15 ? { x: 0, y: 0 } : vector, performance.now());
  }
  stick.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || stickPointer !== undefined) return;
    stickPointer = event.pointerId;
    stick.setPointerCapture(event.pointerId);
    stick.classList.add('is-held');
    steer(event);
  });
  stick.addEventListener('pointermove', (event) => { if (stickPointer === event.pointerId) steer(event); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    stick.addEventListener(type, (event) => {
      if (stickPointer !== event.pointerId) return;
      stopMovement();
    });
  }
  const coarse = window.matchMedia('(pointer: coarse)');
  const updateMode = () => { hud.dataset.touch = String(moveStyle.value === 'touch'); };
  const setCoarse = () => {
    moveStyle.value = coarse.matches ? 'touch' : 'direct';
    stopMovement();
    updateMode();
  };
  coarse.addEventListener('change', setCoarse, options);
  setCoarse();
  moveStyle.addEventListener('change', () => { stopMovement(); updateMode(); stage.focus(); });
  window.addEventListener('keydown', (event) => {
    if (hud.hidden || event.target instanceof HTMLSelectElement || event.target instanceof HTMLButtonElement) return;
    if (KEYS[event.code] && moveStyle.value === 'direct') {
      event.preventDefault();
      if (!keys.has(event.code)) { keys.add(event.code); updateKeys(); }
      return;
    }
    if (event.code === 'KeyE') {
      if (!hotkeys.querySelector('[data-slot="E"]')) return;
      event.preventDefault();
      if (!event.repeat) useAction('dash');
      return;
    }
    const slot = ['Digit1', 'Digit2', 'Digit3'].indexOf(event.code);
    if (slot < 0 && event.code !== 'Space') return;
    event.preventDefault();
    if (!event.repeat) useAction(slot < 0 ? undefined : slot, bounded(pointer && world.duelPoint(pointer.x, pointer.y)));
  }, options);
  window.addEventListener('keyup', (event) => { if (keys.delete(event.code)) updateKeys(); }, options);
  window.addEventListener('blur', stopMovement, options);
  const updateTimer = window.setInterval(() => {
    if (!hud.hidden && (frame?.pauseUntil || exitConfirm)) renderNotice();
  }, 140);
  exitButton.addEventListener('click', () => {
    if (frame?.result || Date.now() < exitConfirm) exit();
    else exitConfirm = Date.now() + 2500;
    renderNotice();
  });

  return {
    destroy() {
      listeners.abort();
      stopPerformance();
      window.clearInterval(updateTimer);
      window.clearInterval(movementTimer);
      hud.remove();
    },
    open(entrants: [DuelEntrant, DuelEntrant], side: DuelSide, target: number, localPractice = false) {
      pingText.hidden = localPractice;
      localSide = side;
      exitConfirm = 0;
      for (const [index, { name, build }] of entrants.entries()) {
        cards[index].querySelector('strong')!.textContent = name;
        cards[index].querySelector('small')!.textContent = DUEL_CLASSES.find(({ id }) => id === build.classId)?.name ?? '';
        cards[index].classList.toggle('own', index === side);
      }
      renderHotkeys(entrants[side].build);
      el('[data-goal]').textContent = `First to ${target}`;
      hud.hidden = false;
      window.clearInterval(movementTimer);
      movementTimer = window.setInterval(() => movement.flush(performance.now()), DUEL_MOVE_INTERVAL_MS);
      stopPerformance();
      ping = { status: 'pending', ms: null, target: pingTarget };
      nextPingAt = 0;
      updatePerformance();
      perfTimer = window.setInterval(updatePerformance, 500);
      stage.focus();
    },
    close() {
      stopPerformance();
      stopMovement();
      window.clearInterval(movementTimer);
      movement.reset();
      hud.hidden = true;
      frame = undefined;
      reconnecting = undefined;
      aimPointer = undefined;
      pointer = undefined;
      aimMarker.hidden = true;
    },
    reconnecting(message?: string) {
      reconnecting = message;
      if (message) {
        stopMovement();
        movement.reset();
      }
      renderNotice();
    },
    update(next: DuelFrame) {
      frame = next;
      world.syncDuelArena(frame);
      score.textContent = `${frame.score[0]} – ${frame.score[1]}`;
      time.textContent = frame.suddenDeath ? 'Sudden death' : duelClock(frame.remainingMs);
      for (const index of [0, 1] as const) {
        const actor = frame.actors[index];
        if (!actor) continue;
        const values = [[actor.hp, actor.stats.maxHp], [actor.mp, actor.stats.maxMp ?? 0]];
        for (const [meter, [current, max]] of values.entries()) {
          const item = metrics[index][meter];
          item.bar.style.width = `${max ? Math.max(0, current / max * 100) : 0}%`;
          item.value.textContent = `${meter === 0 ? 'HP' : 'MP'} ${Math.ceil(current)} / ${max}`;
        }
      }
      for (const button of hotkeys.querySelectorAll<HTMLButtonElement>('button')) {
        const state = frame.actors[localSide]?.skillStates?.find((item) => item.skillId === button.dataset.skill);
        const ms = state?.remainingMs ?? 0;
        button.querySelector('output')!.textContent = ms > 0 ? String(Math.ceil(ms / 1000)) : '';
        button.classList.toggle('cooling', ms > 0);
      }
      feedback.textContent = frame.feedback[localSide];
      renderNotice();
    },
  };
}
