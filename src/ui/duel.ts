import {
  clearDuelInput, createDuelMatch, defaultDuelBuild, DUEL_ATTRIBUTE_CAP, DUEL_CLASSES, DUEL_KILLS, DUEL_LEVEL, DUEL_POINTS, DUEL_RECONNECT_MS,
  DUEL_THEMES, DUEL_TIMERS, duelFrame, duelInput, duelSkills, validateDuelBuild,
  type DuelBuild, type DuelEntrant, type DuelFrame, type DuelMatch, type DuelSettings, type DuelSide,
} from '../sim/duel';
import { createDuelBot, DUEL_BOT_DIFFICULTIES, duelBotEntrant, type DuelBotDifficulty } from '../sim/duelBot';
import { STEP_MS, type EncounterEvent } from '../sim/encounter';
import { TROOP_IDLE_SPRITES } from '../game/assets';
import { mountDuelEquipment } from './duelEquipment';
import { ATTRIBUTES } from '../sim/progression';
import { DUEL_API, DUEL_CODE, DUEL_SESSION_KEY, type DuelClientMessage, type DuelListing, type DuelLobby, type DuelServerMessage } from '../server/duelProtocol';
import { duelClock, mountDuelControls, type DuelView } from './duelControls';
import { resolvePingTarget } from './pingMeter';

interface DuelUiOptions {
  opener?: HTMLButtonElement;
  stage: HTMLElement;
  world: DuelView;
  prepare?: (onProgress: (progress: number) => void) => Promise<void>;
  returnLabel?: string;
  enter: (settings: DuelSettings, seed: number, entrants: [DuelEntrant, DuelEntrant], side: DuelSide) => Promise<void>;
  exit: () => void;
}

const ARENA_ART = import.meta.glob<string>('../../assets/ui/loading/maps/{fields,steppe,mirewood,frostveil,forest}.webp', {
  eager: true, import: 'default',
});
const BUILD_CARDS = ['class', 'gear', 'stats', 'skills'] as const;
type BuildCard = typeof BUILD_CARDS[number];

type View = 'entry' | 'join' | 'create' | 'lobby';
type Handshake = Extract<DuelClientMessage, { type: 'create' | 'join' | 'resume' }>;

function node<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, css?: string): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (css) el.className = css;
  return el;
}

function option(value: string | number, label: string): HTMLOptionElement {
  return new Option(label, String(value));
}

function label(text: string, field: HTMLElement): HTMLLabelElement {
  const wrapper = node('label');
  wrapper.append(node('span', text), field);
  return wrapper;
}

function settingsText(settings: DuelSettings) {
  return `${DUEL_THEMES[settings.theme]} · First to ${settings.target} · ${duelClock(settings.seconds * 1000)}`;
}

export function mountDuel({ opener, stage, world, prepare, enter, exit, returnLabel = 'Return Home' }: DuelUiOptions) {
  const endpoint = new URL(DUEL_API, resolvePingTarget().url);
  const dialog = node('dialog', undefined, 'duel-dialog');
  dialog.id = 'duel-dialog';
  dialog.setAttribute('aria-labelledby', 'duel-title');
  dialog.innerHTML = `
    <header><h2 id="duel-title">Free for All Duel</h2><button type="button" data-close aria-label="Close duel menu">×</button></header>
    <div class="duel-dialog-body">
      <label data-name><span>Display name</span><input name="name" maxlength="24" autocomplete="off" required></label>
      <section data-view="entry"><div class="duel-menu-actions"><button data-go="join">Join Room</button><button data-go="create">Create Room</button><button type="button" data-bot-room>Bot Room</button></div></section>
      <section data-view="join" hidden>
        <div class="duel-inline"><h3>Public rooms</h3><button type="button" data-refresh>Refresh</button></div>
        <div data-list class="duel-room-list"></div>
        <form data-private class="duel-section">
          <h3>Join a private room</h3>
          <div class="duel-grid">
            <label><span>Room code</span><input name="code" autocapitalize="characters" autocomplete="off" maxlength="10" required></label>
            <label><span>Password</span><input name="password" type="password" autocomplete="off" maxlength="64" required></label>
          </div>
          <button type="submit">Join private room</button>
        </form>
        <button type="button" data-go="entry">Back</button>
      </section>
      <section data-view="create" aria-labelledby="duel-room-settings" hidden>
        <h3 id="duel-room-settings">Room Settings</h3>
        <form data-create class="duel-section">
          <div class="duel-room-settings">
            <figure class="duel-arena-preview">
              <img data-arena-art alt="">
              <figcaption><strong data-arena-name></strong><small data-arena-rules></small></figcaption>
            </figure>
            <div class="duel-grid duel-room-fields">
              <label data-room-visibility><span>Room visibility</span><select name="visibility"><option value="public">Public</option><option value="private">Private</option></select></label>
              <label data-password hidden><span>Room password</span><input name="password" type="password" autocomplete="new-password" maxlength="64"></label>
              <label data-bot-difficulty hidden><span>Bot difficulty</span><select name="difficulty"></select></label>
              <label><span>Arena theme</span><select name="theme"></select></label>
              <label><span>Kills to win</span><select name="target"></select></label>
              <label><span>Time limit</span><select name="seconds"></select></label>
            </div>
          </div>
          <div class="duel-menu-actions"><button type="submit" data-create-submit>Create Room</button><button type="button" data-go="entry">Back</button></div>
        </form>
      </section>
      <section data-view="lobby" hidden>
        <div class="duel-lobby-header">
          <div class="duel-inline"><h3 data-room-title></h3><button type="button" data-copy>Copy room code</button></div>
          <p data-room-settings class="duel-muted"></p>
          <ul data-seats class="duel-seats"></ul>
        </div>
        <form data-build class="duel-section" novalidate>
          <div class="duel-build-steps" aria-label="Build sections">
            <button type="button" data-build-step="class">Class</button>
            <button type="button" data-build-step="gear">Equipment</button>
            <button type="button" data-build-step="stats">Stats</button>
            <button type="button" data-build-step="skills">Skills</button>
          </div>
          <fieldset data-edit>
            <legend>Level ${DUEL_LEVEL} fighter</legend>
            <section class="duel-build-card" data-build-card="class" aria-label="Class">
              <label class="duel-class-select"><span>Class</span><select name="class"></select></label>
              <div class="duel-class-carousel">
                <button type="button" data-class-prev aria-label="Previous class">‹</button>
                <div class="duel-class-profile" aria-live="polite">
                  <span class="duel-class-sprite" data-class-sprite aria-hidden="true"></span>
                  <strong data-class-name></strong><small data-class-role></small>
                </div>
                <button type="button" data-class-next aria-label="Next class">›</button>
              </div>
            </section>
            <section class="duel-build-card" data-build-card="gear" aria-label="Equipment">
              <h3>PvP Equipment</h3><div class="duel-equipment" data-gear></div>
            </section>
            <section class="duel-build-card" data-build-card="stats" aria-label="Stats">
              <h3>Stats <output data-points></output></h3><div class="duel-attributes" data-stats></div>
            </section>
            <section class="duel-build-card" data-build-card="skills" aria-label="Skills">
              <h3>Skill Hotkeys</h3><p class="duel-muted">Class skills are available at max rank.</p><div class="duel-grid" data-skills></div>
            </section>
          </fieldset>
          <div class="duel-build-footer">
            <div class="duel-menu-actions"><button type="submit" data-ready>Ready</button><button type="button" data-start hidden>Start duel</button><button type="button" data-leave>Leave room</button></div>
            <p class="duel-muted" data-start-hint></p>
          </div>
        </form>
      </section>
      <p class="duel-message" data-message role="status" hidden></p>
    </div>`;
  document.body.append(dialog);
  const el = <T extends HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!;
  const name = el<HTMLInputElement>('input[name=name]');
  const createForm = el<HTMLFormElement>('[data-create]');
  const privateForm = el<HTMLFormElement>('[data-private]');
  const visibility = el<HTMLSelectElement>('select[name=visibility]');
  const difficulty = el<HTMLSelectElement>('select[name=difficulty]');
  difficulty.append(...Object.entries(DUEL_BOT_DIFFICULTIES).map(([id, { label }]) => option(id, label)));
  const roomPassword = createForm.querySelector<HTMLInputElement>('input[name=password]')!;
  el<HTMLSelectElement>('select[name=theme]').append(...Object.entries(DUEL_THEMES).map(([id, text]) => option(id, text)));
  el<HTMLSelectElement>('select[name=target]').append(...DUEL_KILLS.map((limit) => option(limit, String(limit))));
  el<HTMLSelectElement>('select[name=seconds]').append(...DUEL_TIMERS.map((limit) => option(limit, duelClock(limit * 1000))));
  const buildForm = el<HTMLFormElement>('[data-build]');
  const buildEditor = el<HTMLFieldSetElement>('[data-edit]');
  const classSelect = el<HTMLSelectElement>('select[name=class]');
  classSelect.append(...DUEL_CLASSES.map((troop) => option(troop.id, troop.name)));
  const readyButton = el<HTMLButtonElement>('[data-ready]');
  const startButton = el<HTMLButtonElement>('[data-start]');
  const controls = mountDuelControls(stage, world, (input) => {
    if (!practiceMatch) return send({ type: 'input', input });
    duelInput(practiceMatch, 0, input);
    return true;
  }, endMatch, returnLabel);

  let view: View = 'entry';
  let creatingBot = false;
  let practice: { settings: DuelSettings; difficulty: DuelBotDifficulty } | undefined;
  let practiceMatch: DuelMatch | undefined;
  let practiceFrame = 0;
  let socket: WebSocket | undefined;
  let lobby: DuelLobby | undefined;
  let side: DuelSide | undefined;
  let token: string | undefined;
  let build = defaultDuelBuild(DUEL_CLASSES[0].id);
  let lastFrame: DuelFrame | undefined;
  let duelOpen = false;
  let openingDuel = false;
  let reconnectAt = 0;
  let reconnectMessage = '';
  let retryTimer = 0;
  let heartbeat = 0;
  let handshakeTimer = 0;
  let pending = false;
  let preparing = false;

  function message(text = '') {
    const status = el('[data-message]');
    if (status.textContent !== text) status.textContent = text;
    status.hidden = !text;
  }

  function changeView(next: View) {
    view = next;
    dialog.dataset.duelView = next;
    for (const panel of dialog.querySelectorAll<HTMLElement>('[data-view]')) panel.hidden = panel.dataset.view !== next;
    el('[data-name]').hidden = next === 'lobby' || (next === 'create' && creatingBot);
    message();
    if (next === 'join') void listRooms();
    if (next === 'create') renderRoomSettings();
  }

  function show() {
    if (!dialog.open) dialog.showModal();
    if (view === 'entry') name.focus();
  }

  function nameValue(): string | undefined {
    const value = name.value.trim();
    if (!value) {
      message('Enter a display name.');
      name.focus();
      return;
    }
    return value;
  }

  function canStart() {
    return side === 0 && Boolean(lobby?.seats.every((seat) => seat?.ready && seat.online));
  }

  function setPending(value: boolean) {
    pending = value;
    for (const button of dialog.querySelectorAll<HTMLButtonElement>('[data-create] button[type=submit], [data-private] button, [data-list] button')) button.disabled = value;
    readyButton.disabled = value || preparing;
    startButton.disabled = value || !canStart();
  }

  async function listRooms() {
    const list = el('[data-list]');
    list.replaceChildren(node('p', 'Loading rooms…', 'duel-muted'));
    try {
      const res = await fetch(`${endpoint.href}/rooms`, { signal: AbortSignal.timeout(6000), cache: 'no-store' });
      if (!res.ok) throw new Error();
      const rooms = await res.json() as DuelListing[];
      if (!rooms.length) list.replaceChildren(node('p', 'No open public rooms.', 'duel-muted'));
      else list.replaceChildren(...rooms.map((room) => {
        const row = node('button', undefined, 'duel-room');
        row.type = 'button';
        row.disabled = pending;
        row.append(node('strong', room.host), node('span', settingsText(room.settings)), node('span', 'Join'));
        row.addEventListener('click', () => joinRoom(room.code, ''));
        return row;
      }));
    } catch {
      list.replaceChildren(node('p', 'Could not load public rooms. Use Refresh to try again.', 'duel-muted'));
    }
  }

  function renderLobby() {
    if (practice) {
      el('[data-room-title]').textContent = 'Bot Room';
      el('[data-room-settings]').textContent = `${DUEL_BOT_DIFFICULTIES[practice.difficulty].label} · ${settingsText(practice.settings)}`;
      el('[data-copy]').hidden = true;
      el('[data-seats]').replaceChildren();
      buildEditor.disabled = false;
      readyButton.textContent = 'Start practice';
      startButton.hidden = true;
      el('[data-start-hint]').textContent = '';
      setPending(false);
      return;
    }
    if (!lobby || side === undefined) return;
    el('[data-room-title]').textContent = `Room ${lobby.code}`;
    el('[data-room-settings]').textContent = settingsText(lobby.settings);
    el<HTMLButtonElement>('[data-copy]').hidden = lobby.settings.visibility !== 'private';
    el('[data-seats]').replaceChildren(...lobby.seats.map((seat, index) => {
      const row = node('li');
      row.append(node('strong', seat?.name ?? 'Waiting for opponent…'),
        node('span', seat ? [index === 0 ? 'Host' : '', index === side ? 'You' : '',
          !seat.online ? 'Reconnecting' : seat.ready ? 'Ready' : seat.loading ? 'Loading arena' : 'Building'].filter(Boolean).join(' · ') : ''));
      return row;
    }));
    const locked = Boolean(lobby.seats[side]?.ready);
    buildEditor.disabled = locked || preparing;
    readyButton.textContent = locked ? 'Edit build' : preparing ? 'Loading arena…' : 'Ready';
    startButton.hidden = side !== 0;
    const opponent = lobby.seats[side === 0 ? 1 : 0];
    el('[data-start-hint]').textContent = !opponent ? 'Waiting for an opponent to join.'
      : !opponent.online ? 'Waiting for your opponent to reconnect.'
      : opponent.loading && !opponent.ready ? 'Your opponent is loading the arena.'
      : !locked ? 'Select Ready when your build is complete.'
      : !opponent.ready ? 'Waiting for your opponent to select Ready.'
      : side === 1 ? 'Waiting for the host to start the duel.' : '';
    setPending(false);
  }

  function renderRoomSettings() {
    el('[data-room-visibility]').hidden = creatingBot;
    el('[data-bot-difficulty]').hidden = !creatingBot;
    const needsPassword = !creatingBot && visibility.value === 'private';
    roomPassword.required = needsPassword;
    el('[data-password]').hidden = !needsPassword;
    el('[data-create-submit]').textContent = creatingBot ? 'Set up fighter' : 'Create Room';
    el('#duel-room-settings').textContent = creatingBot ? 'Bot Room Settings' : 'Room Settings';
    const data = new FormData(createForm);
    const theme = data.get('theme') as DuelSettings['theme'];
    const art = el<HTMLImageElement>('[data-arena-art]');
    const source = ARENA_ART[`../../assets/ui/loading/maps/${theme}.webp`];
    if (source && art.getAttribute('src') !== source) art.src = source;
    el('[data-arena-name]').textContent = DUEL_THEMES[theme];
    el('[data-arena-rules]').textContent = `First to ${data.get('target')} · ${duelClock(Number(data.get('seconds')) * 1000)}`;
  }

  function showBuildCard(card: BuildCard) {
    buildForm.dataset.step = card;
    for (const button of buildForm.querySelectorAll<HTMLButtonElement>('[data-build-step]')) {
      button.setAttribute('aria-pressed', String(button.dataset.buildStep === card));
    }
    buildEditor.scrollTop = 0;
  }

  function cycleClass(direction: number) {
    const index = (classSelect.selectedIndex + direction + DUEL_CLASSES.length) % DUEL_CLASSES.length;
    build = defaultDuelBuild(DUEL_CLASSES[index].id);
    renderBuild();
  }

  function renderBuild() {
    classSelect.value = build.classId;
    const troop = DUEL_CLASSES.find(({ id }) => id === build.classId)!;
    el('[data-class-name]').textContent = troop.name;
    el('[data-class-role]').textContent = { melee: 'Melee', ranged: 'Ranged', mage: 'Mage' }[troop.role];
    const sprite = el('[data-class-sprite]');
    const art = TROOP_IDLE_SPRITES[troop.id];
    if (art) {
      sprite.style.backgroundImage = [art.cuffUrl, art.url].filter(Boolean).map((url) => `url("${url}")`).join(', ');
      sprite.style.backgroundSize = `${art.cols * 100}% 400%`;
    } else sprite.style.backgroundImage = '';

    equipment.render();
    function renderPoints() {
      const spent = Object.values(build.attributes).reduce((sum, points) => sum + points, 0);
      el('[data-points]').textContent = `· ${DUEL_POINTS - spent} left`;
      el('[data-points]').classList.toggle('invalid', spent > DUEL_POINTS);
    }
    el('[data-stats]').replaceChildren(...ATTRIBUTES.map((key) => {
      const input = node('input');
      input.type = 'number';
      input.name = key;
      input.min = '0';
      input.max = String(DUEL_ATTRIBUTE_CAP);
      input.step = '1';
      input.required = true;
      input.inputMode = 'numeric';
      input.value = String(build.attributes[key]);
      input.addEventListener('input', () => {
        build.attributes[key] = Number(input.value);
        renderPoints();
        equipment.renderTotals();
      });
      return label(key.toUpperCase(), input);
    }));
    renderPoints();
    const skills = duelSkills(build.classId);
    el('[data-skills]').replaceChildren(...[0, 1, 2].map((slot) => {
      const select = node('select');
      select.required = true;
      select.name = `skill-${slot + 1}`;
      select.append(option('', 'Choose skill'), ...skills.map((skill) => option(skill.id,
        skill.ultimate ? `${skill.name} · Ultimate` : skill.name)));
      select.value = build.skills[slot] ?? '';
      select.addEventListener('change', () => { build.skills[slot] = select.value; });
      return label(`Key ${slot + 1}`, select);
    }));
  }

  function send(packet: DuelClientMessage): boolean {
    if (socket?.readyState !== WebSocket.OPEN || socket.bufferedAmount > 48_000) return false;
    socket.send(JSON.stringify(packet));
    return true;
  }

  function saveSession(value?: { code: string; token: string }) {
    try {
      if (value) sessionStorage.setItem(DUEL_SESSION_KEY, JSON.stringify(value));
      else sessionStorage.removeItem(DUEL_SESSION_KEY);
    } catch { /* Reconnect remains available from memory. */ }
  }

  function startPractice() {
    if (!practice) return;
    const { settings, difficulty } = practice;
    const entrants: [DuelEntrant, DuelEntrant] = [
      { name: name.value.trim() || 'You', build: validateDuelBuild(build) },
      duelBotEntrant(difficulty),
    ];
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const match = createDuelMatch(settings, entrants, seed);
    const step = createDuelBot(difficulty);
    practiceMatch = match;
    openingDuel = true;
    dialog.close();
    void enter(settings, seed, entrants, 0).then(() => {
      if (practiceMatch !== match) return;
      openingDuel = false;
      duelOpen = true;
      controls.open(entrants, 0, settings.target, true);
      controls.update(duelFrame(match, null, []));
      let last = performance.now();
      let lag = 0;
      let nextFrame = last;
      const events: EncounterEvent[] = [];
      function tick(now: number) {
        if (practiceMatch !== match) return;
        const elapsed = Math.min(100, Math.max(0, now - last));
        last = now;
        if (document.hidden) {
          lag = 0;
        } else {
          lag += elapsed;
          while (lag >= STEP_MS && !match.result) {
            lag -= STEP_MS;
            const round = match.round;
            step(match);
            if (match.round !== round) events.length = 0;
            else events.push(...round.encounter.events.splice(0));
          }
          if (now >= nextFrame || match.result) {
            nextFrame = now + 50;
            controls.update(duelFrame(match, null, events.splice(0)));
          }
        }
        if (!match.result) practiceFrame = requestAnimationFrame(tick);
      }
      practiceFrame = requestAnimationFrame(tick);
    }).catch(() => {
      if (practiceMatch === match) endMatch('Could not open the practice arena.');
    });
  }

  function endMatch(text = '') {
    cancelAnimationFrame(practiceFrame);
    practiceMatch = undefined;
    practice = undefined;
    controls.close();
    send({ type: 'leave' });
    window.clearTimeout(retryTimer);
    window.clearInterval(heartbeat);
    window.clearTimeout(handshakeTimer);
    const previous = socket;
    socket = undefined;
    previous?.close();
    const wasOpen = duelOpen || openingDuel;
    duelOpen = false;
    openingDuel = false;
    lastFrame = undefined;
    reconnectAt = 0;
    reconnectMessage = '';
    token = undefined;
    side = undefined;
    lobby = undefined;
    saveSession();
    setPending(false);
    changeView('entry');
    if (wasOpen) exit();
    if (text) { show(); message(text); }
  }

  function reconnect(event: CloseEvent) {
    if (!lobby || !token || lastFrame?.result) return;
    if (!reconnectAt) {
      reconnectAt = Date.now() + DUEL_RECONNECT_MS + 2500;
      reconnectMessage = event.code === 4000 ? 'Connection timed out. Reconnecting…'
        : event.code === 1008 && event.reason === 'Input limit exceeded' ? 'Input limit reached. Reconnecting…'
        : 'Connection lost. Reconnecting…';
    }
    if (Date.now() >= reconnectAt) {
      endMatch('The reconnect window expired.');
      return;
    }
    retryTimer = window.setTimeout(() => {
      if (lobby && token) connect({ type: 'resume', token }, lobby.code);
    }, 800);
    setPending(true);
    if (duelOpen || openingDuel) controls.reconnecting(reconnectMessage);
    else message(reconnectMessage);
  }

  function connect(hello: Handshake, code?: string) {
    if (socket && socket.readyState <= WebSocket.OPEN) return;
    const url = new URL(code ? `${endpoint.href}/rooms/${code}` : `${endpoint.href}/new`);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    setPending(true);
    const conn = new WebSocket(url);
    socket = conn;
    let rejected = false;
    let welcomed = false;
    conn.addEventListener('open', () => {
      if (socket !== conn) return;
      send(hello);
    });
    handshakeTimer = window.setTimeout(() => { if (!welcomed) conn.close(); }, 6000);
    conn.addEventListener('message', ({ data }) => {
      if (socket !== conn || typeof data !== 'string') return;
      const packet = JSON.parse(data) as DuelServerMessage;
      switch (packet.type) {
        case 'welcome':
          welcomed = true;
          window.clearTimeout(handshakeTimer);
          reconnectAt = 0;
          reconnectMessage = '';
          window.clearInterval(heartbeat);
          heartbeat = window.setInterval(() => send({ type: 'ping' }), 2000);
          side = packet.side;
          token = packet.token;
          lobby = packet.lobby;
          saveSession({ code: lobby.code, token });
          controls.reconnecting();
          if (!duelOpen && !openingDuel) {
            if (view !== 'lobby') showBuildCard('class');
            changeView('lobby');
            renderBuild();
            show();
          }
          renderLobby();
          return;
        case 'lobby':
          lobby = packet.lobby;
          renderLobby();
          return;
        case 'match': {
          if (duelOpen) {
            if (prepare) send({ type: 'loaded' });
            return;
          }
          if (openingDuel || !lobby || side === undefined) return;
          openingDuel = true;
          dialog.close();
          const { settings } = lobby;
          const ownSide = side;
          void enter(settings, packet.seed, packet.entrants, ownSide).then(() => {
            if (!openingDuel) return;
            openingDuel = false;
            duelOpen = true;
            if (prepare) send({ type: 'loaded' });
            controls.open(packet.entrants, ownSide, settings.target);
            if (lastFrame) controls.update(lastFrame);
          }).catch(() => endMatch('Could not open the duel arena.'));
          return;
        }
        case 'frame':
          lastFrame = packet.frame;
          if (duelOpen) controls.update(packet.frame);
          return;
        case 'error':
          if (!welcomed) rejected = true;
          setPending(false);
          if (hello.type === 'resume' && !welcomed) endMatch(packet.message);
          else message(packet.message);
          return;
        case 'closed':
          rejected = true;
          if (!lastFrame?.result) endMatch(packet.message);
      }
    });
    conn.addEventListener('close', (event) => {
      if (socket !== conn) return;
      window.clearInterval(heartbeat);
      window.clearTimeout(handshakeTimer);
      socket = undefined;
      setPending(false);
      if (rejected || lastFrame?.result) return;
      if (event.code === 4001) endMatch('This room was opened in another window.');
      else if (token) reconnect(event);
      else message('Could not connect to the duel server.');
    });
  }

  function joinRoom(code: string, password: string) {
    const player = nameValue();
    if (!player || pending) return;
    if (!DUEL_CODE.test(code)) { message('Enter the 10-character room code.'); return; }
    message('Connecting…');
    connect({ type: 'join', name: player, password }, code);
  }

  function pausePracticeInput() {
    if (document.hidden && practiceMatch) clearDuelInput(practiceMatch, 0);
  }

  document.addEventListener('visibilitychange', pausePracticeInput);
  opener?.addEventListener('click', show);
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); closeMenu(); });
  function closeMenu() {
    if (lobby || pending || practice) endMatch();
    dialog.close();
  }
  el('[data-close]').addEventListener('click', closeMenu);
  el('[data-refresh]').addEventListener('click', () => void listRooms());
  for (const button of dialog.querySelectorAll<HTMLButtonElement>('[data-go]')) {
    button.addEventListener('click', () => {
      if (pending) return;
      creatingBot = false;
      changeView(button.dataset.go as View);
    });
  }
  el('[data-bot-room]').addEventListener('click', () => {
    if (pending) return;
    creatingBot = true;
    changeView('create');
  });
  const equipment = mountDuelEquipment(el('[data-gear]'), () => build);
  showBuildCard('class');
  for (const card of BUILD_CARDS) {
    el(`[data-build-step="${card}"]`).addEventListener('click', () => showBuildCard(card));
  }
  el('[data-class-prev]').addEventListener('click', () => cycleClass(-1));
  el('[data-class-next]').addEventListener('click', () => cycleClass(1));
  createForm.addEventListener('change', renderRoomSettings);
  createForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(createForm);
    const settings = {
      visibility: creatingBot ? 'private' : data.get('visibility'), theme: data.get('theme'),
      target: Number(data.get('target')), seconds: Number(data.get('seconds')),
    } as DuelSettings;
    if (creatingBot) {
      practice = { settings, difficulty: difficulty.value as DuelBotDifficulty };
      changeView('lobby');
      showBuildCard('class');
      renderBuild();
      renderLobby();
      return;
    }
    const player = nameValue();
    if (!player) return;
    message('Creating room…');
    connect({ type: 'create', name: player, settings, password: roomPassword.value });
    roomPassword.value = '';
  });
  privateForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = new FormData(privateForm);
    joinRoom(String(data.get('code')).trim().toUpperCase(), String(data.get('password')));
  });
  classSelect.addEventListener('change', () => {
    build = defaultDuelBuild(classSelect.value as DuelBuild['classId']);
    renderBuild();
  });
  buildForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (pending || preparing || openingDuel) return;
    try {
      if (practice) {
        startPractice();
        return;
      }
      if (!lobby || side === undefined) return;
      const edit = Boolean(lobby.seats[side]?.ready);
      if (!edit && prepare) {
        validateDuelBuild(build);
        const currentRoom = socket;
        preparing = true;
        buildEditor.disabled = true;
        readyButton.disabled = true;
        readyButton.textContent = 'Loading arena…';
        send({ type: 'loading', active: true });
        message('Loading arena assets…');
        try {
          await prepare((progress) => {
            if (socket === currentRoom) message(`Loading arena assets… ${Math.floor(progress * 100)}%`);
          });
        } catch (error) {
          if (socket !== currentRoom) return;
          send({ type: 'loading', active: false });
          throw error;
        } finally {
          preparing = false;
          renderLobby();
        }
        if (socket !== currentRoom) return;
      }
      const packet: DuelClientMessage = edit ? { type: 'unready' } : { type: 'ready', build: validateDuelBuild(build) };
      if (send(packet)) { message(); setPending(true); }
    } catch (error) {
      message(error instanceof Error ? error.message : 'Invalid build.');
    }
  });
  startButton.addEventListener('click', () => { if (canStart() && send({ type: 'start' })) setPending(true); });
  el('[data-copy]').addEventListener('click', () => {
    if (!lobby) return;
    if (navigator.clipboard) void navigator.clipboard.writeText(lobby.code)
      .then(() => message('Room code copied.')).catch(() => message(`Room code ${lobby?.code}`));
    else message(`Room code ${lobby.code}`);
  });
  el('[data-leave]').addEventListener('click', () => endMatch());

  return {
    open: show,
    destroy() {
      if (socket || lobby || practice || duelOpen || openingDuel) endMatch();
      document.removeEventListener('visibilitychange', pausePracticeInput);
      opener?.removeEventListener('click', show);
      dialog.remove();
      controls.destroy();
    },
    resume() {
      try {
        const saved = JSON.parse(sessionStorage.getItem(DUEL_SESSION_KEY) ?? 'null') as { code?: string; token?: string } | null;
        if (saved?.code && saved.token && DUEL_CODE.test(saved.code)) connect({ type: 'resume', token: saved.token }, saved.code);
      } catch { saveSession(); }
    },
  };
}
