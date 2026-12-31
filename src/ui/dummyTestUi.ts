import type { OverworldScene } from '../game/OverworldScene';
import type { ProgressionStore } from '../game/save';
import {
  defaultDummyLineup, dummyRoster, DUMMY_DURATIONS, DUMMY_TEST_LIMIT, type DummyTest,
} from '../sim/dummyTest';
import type { Progression } from '../sim/progression';
import { SKILL_BY_ID } from '../sim/skills';

const durationLabels = ['Infinite', '30s', '1m', '2m'];
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });

function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function skillName(id: string): string {
  return SKILL_BY_ID[id]?.name ?? ({
    basic: 'Basic attack',
    'enchant-blazing': 'Blazing',
    'enchant-tempest': 'Tempest',
  } as Record<string, string>)[id] ?? id;
}

export function mountDummyTest(root: HTMLElement, world: OverworldScene, store: ProgressionStore) {
  const panel = document.createElement('aside');
  panel.className = 'dummy-test-panel';
  panel.tabIndex = -1;
  panel.hidden = true;
  panel.setAttribute('aria-labelledby', 'dummy-test-title');
  panel.innerHTML = `
    <header><h2 id="dummy-test-title">Dummy Test</h2><span data-test-status role="status"></span></header>
    <form>
      <label class="dummy-duration">Duration
        <select>${durationLabels.map((label, index) => `<option value="${index}">${label}</option>`).join('')}</select>
      </label>
      <fieldset><legend>Lineup <span data-lineup-count></span></legend><div class="dummy-roster"></div></fieldset>
      <p class="dummy-skill-hint">Equipped skills auto-cast. The dummy counts for group and boss triggers.</p>
      <button type="submit">Start Test</button><span data-lineup-error role="status"></span>
    </form>
    <section class="dummy-results" aria-label="Damage logs" hidden>
      <dl class="dummy-totals">
        <div><dt>Elapsed</dt><dd data-elapsed></dd></div>
        <div data-remaining-block><dt>Remaining</dt><dd data-remaining></dd></div>
        <div><dt>Total Party Damage</dt><dd data-damage></dd></div>
        <div><dt>Party DPS</dt><dd data-dps></dd></div>
      </dl>
      <div class="dummy-rows"></div>
      <div class="dummy-actions">
        <button type="button" data-stop>Stop Test</button>
        <button type="button" data-reset hidden>Reset</button>
        <button type="button" data-new hidden>New Setup</button>
      </div>
    </section>`;
  root.append(panel);
  const form = panel.querySelector('form')!;
  const roster = panel.querySelector<HTMLElement>('.dummy-roster')!;
  const count = panel.querySelector<HTMLElement>('[data-lineup-count]')!;
  const error = panel.querySelector<HTMLElement>('[data-lineup-error]')!;
  const duration = panel.querySelector('select')!;
  const start = form.querySelector('button')!;
  const status = panel.querySelector<HTMLElement>('[data-test-status]')!;
  const results = panel.querySelector<HTMLElement>('.dummy-results')!;
  const elapsed = panel.querySelector<HTMLElement>('[data-elapsed]')!;
  const remaining = panel.querySelector<HTMLElement>('[data-remaining]')!;
  const remainingBlock = panel.querySelector<HTMLElement>('[data-remaining-block]')!;
  const total = panel.querySelector<HTMLElement>('[data-damage]')!;
  const dps = panel.querySelector<HTMLElement>('[data-dps]')!;
  const rows = panel.querySelector<HTMLElement>('.dummy-rows')!;
  const stop = panel.querySelector<HTMLButtonElement>('[data-stop]')!;
  const reset = panel.querySelector<HTMLButtonElement>('[data-reset]')!;
  const newSetup = panel.querySelector<HTMLButtonElement>('[data-new]')!;
  let lineup: string[] = [];
  let snapshot: Progression | undefined;
  let current: DummyTest | undefined;
  let lastPaint = -Infinity;
  let wasRunning = false;
  const byId = new Map<string, ReturnType<typeof createRow>>();

  function syncCount(): void {
    count.textContent = `${lineup.length} / ${DUMMY_TEST_LIMIT}`;
    start.disabled = !lineup.length;
    for (const checkbox of roster.querySelectorAll('input')) {
      checkbox.disabled = !checkbox.checked && lineup.length === DUMMY_TEST_LIMIT;
    }
  }

  function renderRoster(): void {
    const members = dummyRoster(store.state);
    const owned = new Set(members.map(({ key }) => key));
    lineup = lineup.filter((key) => owned.has(key));
    roster.replaceChildren(...members.map(({ key, name }) => {
      const label = document.createElement('label');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.value = key;
      checkbox.checked = lineup.includes(key);
      label.append(checkbox, name);
      return label;
    }));
    syncCount();
  }

  function createRow(name: string) {
    const element = document.createElement('details');
    element.innerHTML = `
      <summary>
        <strong></strong><span data-row-damage></span>
        <div class="dummy-row-share"><progress max="100" value="0" aria-label="Party damage share"></progress><span></span></div>
        <small></small>
      </summary>
      <ul aria-label="Damage by skill"></ul>`;
    element.querySelector('strong')!.textContent = name;
    return {
      element,
      damage: element.querySelector<HTMLElement>('[data-row-damage]')!,
      share: element.querySelector('progress')!,
      percentage: element.querySelector<HTMLElement>('.dummy-row-share span')!,
      stats: element.querySelector('small')!,
      skills: element.querySelector('ul')!,
    };
  }

  function render(test: DummyTest | undefined): void {
    if (panel.hidden) return;
    const changed = test !== current;
    if (changed) {
      current = test;
      lastPaint = -Infinity;
      byId.clear();
      rows.replaceChildren();
    }
    panel.classList.toggle('is-running', Boolean(test?.running));
    form.hidden = !!test;
    results.hidden = !test;
    if (!test) {
      status.textContent = '';
      return;
    }
    if (!changed && test.running && test.elapsedMs < lastPaint + 200) return;
    lastPaint = test.elapsedMs;
    if (changed || wasRunning !== test.running) {
      const moveFocus = !changed && !test.running && (document.activeElement === stop || document.activeElement === panel);
      wasRunning = test.running;
      status.textContent = test.running ? 'Running' : 'Finished';
      stop.hidden = !test.running;
      reset.hidden = newSetup.hidden = test.running;
      if (moveFocus) reset.focus();
    }

    const seconds = test.elapsedMs / 1000;
    elapsed.textContent = clock(Math.floor(seconds));
    remainingBlock.hidden = test.durationMs === null;
    if (test.durationMs !== null) remaining.textContent = clock(Math.ceil((test.durationMs - test.elapsedMs) / 1000));
    total.textContent = number.format(test.damage);
    dps.textContent = number.format(seconds ? test.damage / seconds : 0);

    const sorted = [...test.characters].sort(([, a], [, b]) => b.damage - a.damage);
    for (const [index, [id, data]] of sorted.entries()) {
      let row = byId.get(id);
      if (!row) {
        row = createRow(data.name);
        byId.set(id, row);
      }
      if (rows.children[index] !== row.element) rows.insertBefore(row.element, rows.children[index] ?? null);
      const share = test.damage ? data.damage / test.damage * 100 : 0;
      row.share.value = share;
      row.percentage.textContent = `${number.format(share)}%`;
      row.damage.textContent = number.format(data.damage);
      row.stats.textContent = `${number.format(seconds ? data.damage / seconds : 0)} DPS \u00b7 ${data.hits} ${data.hits === 1 ? 'hit' : 'hits'} \u00b7 ${number.format(data.hits ? data.crits / data.hits * 100 : 0)}% crit`;
      if (!row.element.open) continue;
      const skills = [...data.skills].sort(([, a], [, b]) => b.damage - a.damage);
      row.skills.replaceChildren(...skills.map(([skill, stats]) => {
        const item = document.createElement('li');
        const name = document.createElement('span');
        name.textContent = skillName(skill);
        const damage = document.createElement('strong');
        damage.textContent = number.format(stats.damage);
        item.append(name, damage);
        return item;
      }));
      if (!skills.length) row.skills.textContent = 'No damage recorded.';
    }
  }

  roster.addEventListener('change', (event) => {
    if (!(event.target instanceof HTMLInputElement)) return;
    const { checked, value } = event.target;
    if (checked) lineup.push(value);
    else lineup = lineup.filter((key) => key !== value);
    error.textContent = '';
    syncCount();
  });
  rows.addEventListener('toggle', () => {
    if (current) {
      lastPaint = -Infinity;
      render(current);
    }
  }, true);
  const begin = () => {
    if (snapshot && world.startDummyTest(snapshot, lineup, DUMMY_DURATIONS[duration.selectedIndex])) {
      // Leave Space available for the controller attack shortcut.
      panel.focus({ preventScroll: true });
    } else {
      snapshot = undefined;
      error.textContent = 'Choose 1 to 6 available characters.';
      renderRoster();
    }
  };
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    snapshot = store.state;
    begin();
  });
  stop.addEventListener('click', () => world.stopDummyTest());
  reset.addEventListener('click', () => {
    // Restart with the current save, so hotkey or skill changes made since the last run apply.
    snapshot = store.state;
    begin();
  });
  newSetup.addEventListener('click', () => {
    snapshot = undefined;
    world.prepareDummyTest();
    renderRoster();
    duration.focus();
  });
  store.onChange(() => {
    if (!panel.hidden && !current) renderRoster();
  });
  world.onDummyTestTick(render);

  return {
    setActive(active: boolean): void {
      panel.hidden = !active;
      snapshot = undefined;
      if (active) {
        lineup = defaultDummyLineup(store.state);
        duration.selectedIndex = 0;
        error.textContent = '';
        render(undefined);
        renderRoster();
      } else {
        current = undefined;
      }
    },
  };
}
