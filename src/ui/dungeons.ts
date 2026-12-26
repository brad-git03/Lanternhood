import cyanIcon from '../../assets/ui/cyan-crystal-icon.png';
import purpleIcon from '../../assets/ui/purple-crystal-icon.png';
import { getItemIconUrl, GRAVE_MARK_URL } from '../game/assets';
import type { CryptScene } from '../game/CryptScene';
import type { Expedition, RunMode } from '../game/expedition';
import type { ProgressionStore } from '../game/save';
import {
  cryptFloorStatus, DIFFICULTIES, difficultyUnlocked, DUNGEON_NAME, floorLabel, highestCryptClear,
  highestUnlocked, LEVEL_COUNT, LEVELS, waveLabel, type Difficulty,
} from '../sim/dungeon';
import { cryptRewardTable } from '../sim/dungeonRewards';
import { getEquipmentDef } from '../sim/equipment';
import { getItemMeta } from '../sim/monsters';

interface Options {
  appRoot: HTMLElement;
  expedition: Expedition;
  scene: CryptScene;
  store: ProgressionStore;
  isInCrypt: () => boolean;
  enterCrypt: () => Promise<void>;
  returnHome: () => void;
}

function rewardTile(id: string, quantity: number, percent?: number): HTMLLIElement {
  const specials: Record<string, { name: string; icon?: string }> = {
    marks: { name: 'Grave Marks', icon: GRAVE_MARK_URL },
    cyanCrystal: { name: 'Cyan Crystal', icon: cyanIcon },
    purpleCrystal: { name: 'Purple Crystal', icon: purpleIcon },
    'equip-pool:rare': { name: 'Random Rare Gear', icon: getItemIconUrl('frostbite-gladius') },
    'equip-pool:legendary': { name: 'Random Legendary Gear', icon: getItemIconUrl('emberglass-blade') },
    'equip-pool:mythic': { name: 'Random Mythic Gear', icon: getItemIconUrl('sovereigns-beacon-blade') },
  };
  const name = specials[id]?.name ?? getEquipmentDef(id)?.name ?? getItemMeta(id).name;
  const icon = specials[id]?.icon ?? getItemIconUrl(id);
  const tile = document.createElement('li');
  if (icon) {
    const image = document.createElement('img');
    image.src = icon;
    image.alt = '';
    image.width = image.height = 30;
    tile.append(image);
  }
  const title = document.createElement('strong');
  title.textContent = name;
  const details = document.createElement('small');
  details.textContent = percent === undefined ? `×${quantity}` : `×${quantity} · ${percent}%`;
  tile.append(title, details);
  return tile;
}

export function mountDungeons({ appRoot, expedition, scene, store, isInCrypt, enterCrypt, returnHome }: Options) {
  const root = document.createElement('div');
  root.innerHTML = `
    <dialog id="dungeon-select" class="dungeon-dialog select-dialog crypt-selector" aria-labelledby="dungeon-select-title">
      <div class="scroll-sheet">
        <h2 id="dungeon-select-title">Dungeons</h2>
        <h3>${DUNGEON_NAME}</h3>
        <div class="crypt-difficulties" role="group" aria-label="Difficulty">
          ${DIFFICULTIES.map((name) => `<button type="button" data-difficulty="${name}" aria-pressed="false">${name}</button>`).join('')}
        </div>
        <p id="crypt-difficulty-status"></p>
        <ul id="level-list" class="level-list crypt-floors" aria-label="Crypt floors"></ul>
        <section aria-labelledby="crypt-loot-title">
          <h3 id="crypt-loot-title">Possible rewards</h3>
          <ul id="crypt-loot-preview" class="dungeon-rewards crypt-reward-grid"></ul>
        </section>
        <label class="crypt-run-mode">After clearing a floor
          <select id="crypt-run-mode">
            <option value="manual">Manual</option>
            <option value="replay">Auto Replay</option>
            <option value="next">Auto Next Stage</option>
          </select>
        </label>
        <p id="crypt-start-status" class="save-state" role="status"></p>
        <div class="dungeon-actions">
          <button id="select-close" type="button">Close</button>
          <button id="select-start" class="highlight" type="button">Start expedition</button>
        </div>
      </div>
    </dialog>
    <dialog id="dungeon-victory" class="dungeon-dialog" aria-labelledby="victory-title">
      <div class="scroll-sheet">
        <h2 id="victory-title"></h2>
        <ul id="crypt-clear-loot" class="dungeon-rewards crypt-reward-grid" aria-label="Rewards obtained"></ul>
        <p id="clear-save" class="save-state" role="status"></p>
        <p id="crypt-countdown" hidden></p>
        <div class="dungeon-actions">
          <button id="clear-retry" type="button" hidden>Retry save</button>
          <button id="crypt-cancel-auto" type="button" hidden>Cancel auto run</button>
          <button id="crypt-victory-home" type="button">Return home</button>
          <button id="victory-choose" class="highlight" type="button">Choose floor</button>
        </div>
      </div>
    </dialog>
    <dialog id="dungeon-defeat" class="dungeon-dialog" aria-labelledby="defeat-title">
      <div class="scroll-sheet">
        <h2 id="defeat-title">Troops defeated</h2>
        <p id="defeat-note"></p>
        <div class="dungeon-actions">
          <button id="crypt-defeat-home" type="button">Return home</button>
          <button id="defeat-choose" type="button">Choose floor</button>
          <button id="retry-level" class="highlight" type="button">Retry floor</button>
        </div>
      </div>
    </dialog>`;
  appRoot.append(root);
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  const selector = $<HTMLDialogElement>('dungeon-select');
  const victory = $<HTMLDialogElement>('dungeon-victory');
  const defeat = $<HTMLDialogElement>('dungeon-defeat');
  const start = $<HTMLButtonElement>('select-start');
  const runMode = $<HTMLSelectElement>('crypt-run-mode');
  let difficulty: Difficulty = 'Normal';
  let floor = 1;
  let opener: HTMLElement | null = null;
  let starting = false;
  let renderedClear = '';
  let leaving = false;

  function renderSelector(): void {
    const p = store.state;
    for (const button of selector.querySelectorAll<HTMLButtonElement>('[data-difficulty]')) {
      button.setAttribute('aria-pressed', String(button.dataset.difficulty === difficulty));
    }
    const highest = highestCryptClear(p, difficulty);
    const previous = DIFFICULTIES[DIFFICULTIES.indexOf(difficulty) - 1];
    $('crypt-difficulty-status').textContent = difficultyUnlocked(p, difficulty)
      ? `${highest} of ${LEVEL_COUNT} floors cleared`
      : `Clear ${previous} ${floorLabel(previous, LEVEL_COUNT)} to unlock ${difficulty}.`;
    $('level-list').innerHTML = LEVELS.map(({ level }) => {
      const status = cryptFloorStatus(p, difficulty, level);
      const label = status[0].toUpperCase() + status.slice(1);
      return `<li><button type="button" class="level-row ${status}" data-floor="${level}" aria-pressed="${level === floor}">
        <strong>${floorLabel(difficulty, level)}</strong><span class="level-status">${label}</span>
      </button></li>`;
    }).join('');
    const loot = cryptRewardTable(difficulty, floor);
    const tiles = loot.drops.map((drop) => rewardTile(drop.id, drop.quantity, drop.percent));
    if (loot.marks > 0) tiles.unshift(rewardTile('marks', loot.marks, 100));
    $('crypt-loot-preview').replaceChildren(...tiles);
    $('crypt-loot-title').textContent = `Possible rewards · ${floorLabel(difficulty, floor)}`;
    start.disabled = starting || cryptFloorStatus(p, difficulty, floor) === 'locked';
    start.textContent = `Start floor ${floorLabel(difficulty, floor)}`;
  }

  function renderOutcome(): void {
    const visible = isInCrypt() && (expedition.canChooseDungeon || expedition.rewardPending)
      && !leaving && !starting && !selector.open;
    const cleared = visible && expedition.phase === 'cleared' && expedition.clear;
    if (cleared) {
      const label = floorLabel(expedition.difficulty, expedition.level ?? 1);
      $('victory-title').textContent = `Floor ${label} cleared`;
      const unlock = cleared.unlockedDifficulty
        ? `${cleared.unlockedDifficulty} ${floorLabel(cleared.unlockedDifficulty, 1)} unlocked.`
        : cleared.unlocked ? `Floor ${floorLabel(expedition.difficulty, cleared.unlocked)} unlocked.` : '';
      $('clear-save').textContent = {
        saving: 'Saving rewards…',
        saved: unlock || 'Rewards added to your bag.',
        'already-credited': 'Rewards were already saved for this run.',
        failed: 'Rewards could not be saved. Retry to keep this clear.',
      }[cleared.state];
      $('clear-save').className = `save-state ${cleared.state === 'saved' ? 'credited' : cleared.state}`;
      const rewardKey = `${expedition.runId}:${cleared.state}`;
      if (rewardKey !== renderedClear) {
        renderedClear = rewardKey;
        const tiles = cleared.state === 'saved'
          ? Object.entries(cleared.items).map(([id, qty]) => rewardTile(id, qty)) : [];
        if (cleared.state === 'saved' && cleared.marks > 0) tiles.unshift(rewardTile('marks', cleared.marks));
        $('crypt-clear-loot').replaceChildren(...tiles);
        if (cleared.state === 'saved' && tiles.length === 0) {
          const empty = document.createElement('li');
          empty.textContent = 'No items dropped.';
          $('crypt-clear-loot').append(empty);
        }
      }
      $('clear-retry').hidden = cleared.state !== 'failed';
      $('crypt-countdown').hidden = $('crypt-cancel-auto').hidden = expedition.autoSeconds === 0;
      $('crypt-countdown').textContent = expedition.autoSeconds > 0
        ? `${expedition.runMode === 'next' ? 'Next floor' : 'Replay'} in ${expedition.autoSeconds} s` : '';
      $<HTMLButtonElement>('victory-choose').disabled = !expedition.canChooseDungeon;
      $<HTMLButtonElement>('crypt-victory-home').disabled = expedition.rewardPending;
      if (!victory.open) victory.showModal();
    } else if (victory.open) victory.close();

    if (visible && expedition.phase === 'defeated') {
      const def = expedition.levelDef;
      $('defeat-note').textContent = def
        ? `Floor ${floorLabel(expedition.difficulty, def.level)} · ${waveLabel(def, scene.encounter.waveIndex)}`
        : '';
      if (!defeat.open) defeat.showModal();
    } else if (defeat.open) defeat.close();
  }

  function open(trigger?: HTMLElement): void {
    if (!expedition.canChooseDungeon || starting || selector.open) return;
    opener = trigger ?? null;
    difficulty = isInCrypt() ? expedition.difficulty : 'Normal';
    floor = isInCrypt() && expedition.level !== null
      ? expedition.clear?.unlocked ?? expedition.level
      : highestUnlocked(highestCryptClear(store.state, difficulty));
    runMode.value = 'manual';
    $('crypt-start-status').textContent = '';
    renderSelector();
    victory.close();
    defeat.close();
    selector.showModal();
    expedition.stopAuto();
    selector.querySelector<HTMLButtonElement>(`[data-floor="${floor}"]`)?.focus();
  }

  selector.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const tab = event.target.closest<HTMLButtonElement>('[data-difficulty]');
    if (tab) {
      difficulty = tab.dataset.difficulty as Difficulty;
      floor = highestUnlocked(highestCryptClear(store.state, difficulty));
      renderSelector();
    }
    const row = event.target.closest<HTMLButtonElement>('[data-floor]');
    if (row) {
      floor = Number(row.dataset.floor);
      renderSelector();
      selector.querySelector<HTMLButtonElement>(`[data-floor="${floor}"]`)?.focus();
    }
  });
  selector.addEventListener('close', () => {
    if (!starting && opener?.isConnected) opener.focus();
    opener = null;
    renderOutcome();
  });
  $('select-close').addEventListener('click', () => selector.close());
  start.addEventListener('click', async () => {
    if (starting) return;
    const mode = runMode.value as RunMode;
    starting = true;
    selector.close();
    let started = false;
    try {
      if (!isInCrypt()) await enterCrypt();
      started = isInCrypt() && expedition.startLevel(floor, difficulty, mode);
    } catch (error) {
      console.error('Could not start the Crypt expedition', error);
    } finally {
      starting = false;
      if (started) document.getElementById('stage')?.focus();
      else if (expedition.canChooseDungeon) {
        renderSelector();
        $('crypt-start-status').textContent = 'Could not start this floor. Try again.';
        selector.showModal();
      }
      renderOutcome();
    }
  });
  victory.addEventListener('cancel', (event) => {
    event.preventDefault();
    expedition.stopAuto();
  });
  defeat.addEventListener('cancel', (event) => event.preventDefault());
  $('crypt-cancel-auto').addEventListener('click', () => {
    expedition.stopAuto();
    $('victory-choose').focus();
  });
  $('clear-retry').addEventListener('click', () => expedition.retrySave());
  $('retry-level').addEventListener('click', () => expedition.retryLevel());
  for (const id of ['victory-choose', 'defeat-choose']) $(id).addEventListener('click', () => open());
  for (const id of ['crypt-victory-home', 'crypt-defeat-home']) $(id).addEventListener('click', () => {
    if (expedition.rewardPending) return;
    leaving = true;
    expedition.enterLobby();
    returnHome();
  });
  expedition.onChange(renderOutcome);
  expedition.onSelectorRequest = open;
  return {
    open,
    refresh: () => {
      if (!isInCrypt()) leaving = false;
      if (!expedition.canChooseDungeon && selector.open) selector.close();
      renderOutcome();
    },
  };
}
