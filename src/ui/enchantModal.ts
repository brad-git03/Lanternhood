import { CRYSTAL_FRAGMENT_URLS, ENCHANT_VFX, getItemIconUrl, type EnchantVfxKind } from '../game/assets';
import type { ProgressionStore } from '../game/save';
import {
  AFFIX_NAMES, affixBonuses, affixProc, canEnchant, EMPTY_AFFIXES, ENCHANT_CYAN_COST,
  ENCHANT_LOCK_COST, ENCHANT_PROCS, ENCHANT_RARITIES, ENCHANT_STONES, enchantRarityIndex,
  resolveWeaponEnchant, rollWeaponEnchant, type Affix, type AffixPair, type AffixSlot, type EnchantDraft,
} from '../sim/enchanting';
import { sound } from '../game/audio';
import { EQUIPMENT } from '../sim/equipment';
import { equippedCountOf } from '../sim/progression';
import arcaneIcon from '../../assets/ui/skills/wizard/arcane-conduit.png';
import radianceIcon from '../../assets/ui/skills/priest/radiant-bolt.png';
import ruptureIcon from '../../assets/ui/items/dusk-purple-shard.png';
import momentumIcon from '../../assets/ui/skills/dragoon/tailwind-stride.png';
import './toolShopModal.css';
import './craftModals.css';
import './enchantModal.css';

const crystal = (color: 'cyan' | 'purple') =>
  `<img src="${CRYSTAL_FRAGMENT_URLS[color]}" width="22" height="22" alt="">`;
const gearIcon = (id: string) => getItemIconUrl(id) ?? getItemIconUrl('watchmans-shortsword');
const vfxDuration = (kind: EnchantVfxKind) =>
  ENCHANT_VFX[kind].frames.reduce((sum, frame) => sum + frame.durationMs, 0);
/** Full channeling cycles played before the reveal (one cycle is ~665 ms). */
const CHANNEL_CYCLES = 2;

const RUNE_ICONS: Partial<Record<Affix['id'], string>> = {
  arcane: arcaneIcon, radiance: radianceIcon, rupture: ruptureIcon, momentum: momentumIcon,
};

function affixBadge(affix: Affix) {
  const tier = ENCHANT_RARITIES[enchantRarityIndex(affix.rarity)];
  const icon = RUNE_ICONS[affix.id];
  return `<span class="enchant-badge" data-tier="${tier.id}" data-affix="${affix.id}"
    title="${describePassive(affix)} · ${describeProc(affix)}">
    ${icon ? `<img src="${icon}" width="16" height="16" alt="">` : ''}${tier.name} · ${AFFIX_NAMES[affix.id]}
  </span>`;
}

function describeProc(affix: Affix) {
  const proc = affixProc(affix);
  if (!proc) return 'Procs unlock at Rare.';
  const { chance, power, cooldownMs } = proc;
  const cooldown = cooldownMs ? ` · ${cooldownMs / 1000}s cooldown` : '';
  switch (affix.id) {
    case 'blazing': return `${chance}% chance for Burn · ${power}% of HP lost per second for ${ENCHANT_PROCS.blazing.ticks}s${cooldown}`;
    case 'frostbite': return `${chance}% chance to slow attacks and movement by ${power}% for ${ENCHANT_PROCS.frostbite.durationMs / 1000}s${cooldown}`;
    case 'vampiric': return `Heal for ${power}% of HP lost on hit`;
    case 'tempest': return `${chance}% chance to deal ${power}% of HP lost to another foe within ${ENCHANT_PROCS.tempest.range} tiles or strike again${cooldown}`;
    case 'executioner': return `+${power}% damage against foes at ${ENCHANT_PROCS.executioner.thresholdPct}% HP or lower`;
    case 'aegis': return `${chance}% chance after taking HP damage to shield ${power}% of max HP for ${ENCHANT_PROCS.aegis.durationMs / 1000}s${cooldown}`;
    case 'arcane': return `Arcane Flow · ${chance}% chance on an active non-ultimate cast to reduce the longest remaining non-ultimate skill cooldown by ${power / 1000}s${cooldown}`;
    case 'radiance': return `Divine Protection · Healing or shielding an ally grants them ${power}% damage reduction for ${ENCHANT_PROCS.radiance.durationMs / 1000}s${cooldown}`;
    case 'rupture': return `Fractured Defense · ${chance}% chance to reduce armor on physical hits or magic defense on magic hits by ${power}% for ${ENCHANT_PROCS.rupture.durationMs / 1000}s${cooldown}`;
    case 'momentum': return `Battle Momentum · ${ENCHANT_PROCS.momentum.stacks} landed basic attacks grant +${power}% basic damage for ${ENCHANT_PROCS.momentum.durationMs / 1000}s${cooldown}`;
  }
}

function describePassive(affix: Affix) {
  const b = affixBonuses(affix);
  return [
    b.damagePct && `+${b.damagePct}% damage`,
    b.speedPct && `+${b.speedPct}% attack and cast speed`,
    b.critChancePct && `+${b.critChancePct} pp crit chance`,
    b.critDamagePct && `+${b.critDamagePct} pp crit damage`,
    b.armorPct && `+${b.armorPct}% armor`,
    b.maxHpPct && `+${b.maxHpPct}% max HP`,
    b.activeDamagePct && `+${b.activeDamagePct}% active-skill damage`,
    b.supportPct && `+${b.supportPct}% outgoing healing and ally shield strength`,
    b.basicDamagePct && `+${b.basicDamagePct}% basic attack damage`,
  ].filter(Boolean).join(' · ');
}

function describeAffix(affix: Affix | null) {
  if (!affix) return '<span class="enchant-empty">Empty rune</span>';
  return `${affixBadge(affix)}<strong>${describePassive(affix)}</strong><small>${describeProc(affix)}</small>`;
}

function revealedTierIndex(draft: EnchantDraft) {
  return Math.max(...draft.next.map((affix, slot) =>
    affix && slot !== draft.lock ? enchantRarityIndex(affix.rarity) : -1));
}

function revealedTier(draft: EnchantDraft) {
  return ENCHANT_RARITIES[revealedTierIndex(draft)];
}

/**
 * A roll reads as a failure when its best rerolled rune is Common, or is a lower
 * tier than the best rune it would replace. Locked runes don't count either way.
 */
function rollFailed(draft: EnchantDraft, current: AffixPair) {
  const rolled = revealedTierIndex(draft);
  const replaced = Math.max(-1, ...current.map((affix, slot) =>
    affix && slot !== draft.lock ? enchantRarityIndex(affix.rarity) : -1));
  return rolled <= 0 || rolled < replaced;
}

const reasons: Record<string, string> = {
  'pending-roll': 'Decide the pending roll first.',
  'weapon-required': 'Choose an owned weapon.',
  'invalid-lock': 'Only a filled rune can be locked.',
  'missing-cyan': `Need ${ENCHANT_CYAN_COST} Cyan Crystals.`,
  'missing-purple': `Need ${ENCHANT_LOCK_COST} Purple Crystals to lock a rune.`,
  'missing-stone': 'Choose a zone stone from your bag.',
  'stale-roll': 'That offer has already been resolved.',
};

export function mountEnchantModal(appRoot: HTMLElement, store: ProgressionStore, opener: HTMLButtonElement) {
  const dialog = document.createElement('dialog');
  dialog.id = 'enchant-modal';
  dialog.className = 'tool-shop-dialog craft-dialog enchant-dialog';
  dialog.setAttribute('aria-labelledby', 'enchant-title');
  dialog.innerHTML = `
    <div class="ts-frame">
      <header class="ts-header enchant-header">
        <h2 id="enchant-title">Arcane Enchanting Altar</h2>
        <div class="enchant-balances">
          <span class="ts-wallet-pill">${crystal('cyan')}<strong data-cyan></strong> Cyan</span>
          <span class="ts-wallet-pill">${crystal('purple')}<strong data-purple></strong> Purple</span>
        </div>
        <button class="ts-menu-btn is-exit" data-exit type="button" autofocus>Exit</button>
      </header>
      <div class="enchant-weapons" role="group" aria-label="Owned weapons"></div>
      <div class="enchant-stage">
        <div class="enchant-rune" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
        <div class="enchant-energy enchant-energy-cyan" aria-hidden="true"><img src="${CRYSTAL_FRAGMENT_URLS.cyan}" alt=""></div>
        <div class="enchant-energy enchant-energy-stone" aria-hidden="true"><img alt=""></div>
        <div class="enchant-pedestal" aria-hidden="true"><img class="enchant-weapon-art" alt=""><i></i></div>
        <div class="enchant-vfx" aria-hidden="true"></div>
        <div class="enchant-banner" aria-hidden="true">MYTHIC</div>
        <button class="ts-menu-btn enchant-skip" type="button" data-skip hidden>Skip ▸▸</button>
      </div>
      <section class="enchant-ready" aria-label="Enchanting materials">
        <div class="enchant-pair" data-current role="group" aria-label="Current affixes"></div>
        <div class="enchant-materials">
          <div class="enchant-material-heading">
            <strong>Zone stone</strong>
            <span class="craft-ing-chip">${crystal('cyan')} ${ENCHANT_CYAN_COST} Cyan per roll</span>
          </div>
          <div class="enchant-stones" role="group" aria-label="Select zone stone"></div>
          <small class="enchant-focus"></small>
        </div>
        <details class="enchant-odds">
          <summary>Rarity odds per rolled rune</summary>
          <ul>${ENCHANT_RARITIES.map((tier) =>
            `<li class="enchant-badge" data-tier="${tier.id}">${tier.name} ${tier.weight}%</li>`).join('')}</ul>
        </details>
        <button class="ts-menu-btn enchant-action" type="button" data-roll>Enchant</button>
      </section>
      <section class="enchant-comparison" aria-label="Compare enchantment rolls" hidden>
        <div class="enchant-compare-grid">
          <article class="craft-card"><h3>Current</h3><div class="enchant-list" data-old></div></article>
          <article class="craft-card" data-new-card><h3 tabindex="-1" data-new-title>New</h3><div class="enchant-list" data-new></div></article>
        </div>
        <div class="enchant-choices">
          <button class="ts-menu-btn" type="button" data-choice="keep">Keep Old</button>
          <button class="ts-menu-btn enchant-action" type="button" data-choice="equip">Equip New</button>
        </div>
      </section>
      <p class="enchant-notice" role="status" aria-live="polite"></p>
    </div>`;
  appRoot.appendChild(dialog);
  const $ = <T extends HTMLElement = HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!;
  const stage = $('.enchant-stage');
  const vfxEl = $('.enchant-vfx');
  const exit = $<HTMLButtonElement>('[data-exit]');
  const weapons = $('.enchant-weapons');
  const comparison = $('.enchant-comparison');
  const newTitle = $('[data-new-title]');
  const notice = $('.enchant-notice');
  const skipButton = $<HTMLButtonElement>('[data-skip]');
  let weaponId = '';
  let stoneId: string = ENCHANT_STONES[0].id;
  let lock: AffixSlot | null = null;
  let busy = false;
  let channeling = false;
  let message = '';
  let lastRender = '';
  let vfxTimer: number | undefined;
  let skipped = false;
  let wakeSkipped: (() => void) | null = null;

  for (const spec of Object.values(ENCHANT_VFX)) {
    const img = new Image();
    img.src = spec.url;
  }

  /** Waits `ms`, or less if the player presses Skip. */
  function wait(ms: number) {
    if (skipped || ms <= 0) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const timer = window.setTimeout(done, ms);
      const previous = wakeSkipped;
      wakeSkipped = () => { previous?.(); done(); };
      function done() {
        window.clearTimeout(timer);
        resolve();
      }
    });
  }

  function showSkip(visible: boolean) {
    if (skipButton.hidden === !visible) return;
    const hadFocus = document.activeElement === skipButton;
    skipButton.hidden = !visible;
    if (visible) skipButton.focus({ preventScroll: true });
    else if (hadFocus) newTitle.focus();
  }

  function skipAnimation() {
    if (skipped) return;
    skipped = true;
    stage.dataset.skipped = '';
    stopEnchantVfx();
    const wake = wakeSkipped;
    wakeSkipped = null;
    wake?.();
  }

  function stopEnchantVfx() {
    if (vfxTimer !== undefined) {
      window.clearTimeout(vfxTimer);
      vfxTimer = undefined;
    }
    vfxEl.classList.remove('is-playing');
    delete vfxEl.dataset.vfx;
    vfxEl.style.backgroundImage = '';
    vfxEl.style.backgroundPosition = '';
    if (!busy) showSkip(false);
  }

  /** Plays a sheet `cycles` times (Infinity loops until stopped) and hides it after the last frame. */
  function playEnchantVfx(kind: EnchantVfxKind, cycles = 1) {
    stopEnchantVfx();
    // Plays even with prefers-reduced-motion: the roll's feedback lives here, and Skip cuts it short.
    if (skipped) return;
    const spec = ENCHANT_VFX[kind];
    if (!spec.frames.length) return;
    vfxEl.dataset.vfx = kind;
    vfxEl.style.backgroundImage = `url("${spec.url}")`;
    vfxEl.style.backgroundSize = `${spec.frameWidth * spec.frames.length}px ${spec.frameHeight}px`;
    vfxEl.classList.add('is-playing');
    showSkip(true);

    let index = 0;
    let cycle = 0;
    const step = () => {
      const frame = spec.frames[index];
      vfxEl.style.backgroundPosition = `-${frame.x}px -${frame.y}px`;
      vfxTimer = window.setTimeout(() => {
        index += 1;
        if (index >= spec.frames.length) {
          cycle += 1;
          if (cycle >= cycles) {
            stopEnchantVfx();
            return;
          }
          index = 0;
        }
        step();
      }, frame.durationMs);
    };
    step();
  }

  function resetStage() {
    stopEnchantVfx();
    skipped = false;
    wakeSkipped = null;
    showSkip(false);
    delete stage.dataset.phase;
    delete stage.dataset.tier;
    delete stage.dataset.result;
    delete stage.dataset.skipped;
  }

  function render(force = false) {
    const p = store.state;
    const draft = p.enchantDraft;
    const owned = EQUIPMENT.filter((item) => item.kind === 'weapon' && p.items[item.id] > 0);
    const previousWeapon = weaponId;
    if (draft) weaponId = draft.weaponId;
    else if (!owned.some((item) => item.id === weaponId)) {
      weaponId = owned.find((item) => equippedCountOf(p, item.id))?.id ?? owned[0]?.id ?? '';
    }
    if (weaponId !== previousWeapon) lock = null;
    const slots = p.weaponEnchants[weaponId] ?? EMPTY_AFFIXES;
    if (lock !== null && !slots[lock]) lock = null;
    const stones = ENCHANT_STONES.map((stone) => p.items[stone.id] ?? 0);
    const showDraft = channeling ? null : draft;
    const signature = JSON.stringify([
      p.materials, stones, owned.map((item) => [item.id, p.items[item.id], equippedCountOf(p, item.id), p.weaponEnchants[item.id]]),
      weaponId, stoneId, lock, draft?.token, busy, channeling, message,
    ]);
    if (!force && signature === lastRender) return;
    lastRender = signature;
    const active = document.activeElement as HTMLElement | null;
    const focus = active?.dataset.enchantFocus;
    const scrollLeft = weapons.scrollLeft;
    const disabled = busy || !!draft;

    $('[data-cyan]').textContent = String(p.materials.cyanCrystal);
    $('[data-purple]').textContent = String(p.materials.purpleCrystal);
    exit.disabled = busy;
    weapons.innerHTML = owned.map((item) => {
      const assigned = equippedCountOf(p, item.id);
      const affixes = p.weaponEnchants[item.id] ?? EMPTY_AFFIXES;
      return `<button type="button" class="enchant-weapon" data-weapon="${item.id}" data-enchant-focus="weapon-${item.id}"
        aria-pressed="${item.id === weaponId}" ${disabled ? 'disabled' : ''}>
        <img src="${gearIcon(item.id)}" width="30" height="30" alt="">
        <span><strong>${item.name}</strong><small>${p.items[item.id]} owned${assigned ? ` · ${assigned} equipped` : ''}</small></span>
        <span class="enchant-weapon-badges">${affixes.map((affix) => affix ? affixBadge(affix) : '').join('') || '<small>Unenchanted</small>'}</span>
      </button>`;
    }).join('') || '<p class="ts-empty-state">No owned weapons. Find one in the wild or forge one at the Blacksmith.</p>';
    weapons.scrollLeft = scrollLeft;
    const art = $<HTMLImageElement>('.enchant-weapon-art');
    art.hidden = !weaponId;
    if (weaponId) art.src = gearIcon(weaponId) ?? '';
    $<HTMLImageElement>('.enchant-energy-stone img').src = getItemIconUrl(stoneId) ?? '';
    $('[data-current]').innerHTML = slots.map((affix, slot) => `
      <article class="craft-card enchant-slot">
        <div class="enchant-affix">${describeAffix(affix)}</div>
        <button class="ts-menu-btn enchant-lock" type="button" data-lock="${slot}" data-enchant-focus="lock-${slot}"
          aria-label="Lock rune ${slot + 1} for ${ENCHANT_LOCK_COST} Purple Crystals" aria-pressed="${lock === slot}"
          ${!affix || disabled || (lock !== slot && p.materials.purpleCrystal < ENCHANT_LOCK_COST) ? 'disabled' : ''}>
          ${lock === slot ? 'Locked' : 'Lock'} · ${ENCHANT_LOCK_COST} Purple
        </button>
      </article>`).join('');
    $('.enchant-stones').innerHTML = ENCHANT_STONES.map((stone, i) => `
      <button class="enchant-stone" type="button" data-stone="${stone.id}" data-enchant-focus="stone-${stone.id}"
        aria-pressed="${stoneId === stone.id}" ${disabled ? 'disabled' : ''}>
        <img src="${getItemIconUrl(stone.id)}" width="32" height="32" alt="">
        <span><strong>${stone.name}</strong><small>${stone.zone} · ${stones[i]} in bag</small></span>
      </button>`).join('');
    const selectedStone = ENCHANT_STONES.find((stone) => stone.id === stoneId)!;
    $('.enchant-focus').textContent = `Costs one stone. The first rolled rune draws from ${selectedStone.focus.map((id) => AFFIX_NAMES[id]).join(', ')}.`;

    const reason = canEnchant(p, weaponId, stoneId, lock);
    $<HTMLButtonElement>('[data-roll]').disabled = busy || !!reason;
    $('.enchant-ready').hidden = !!showDraft;
    comparison.hidden = !showDraft;
    if (showDraft) {
      const tier = revealedTier(showDraft);
      $('[data-new-card]').dataset.tier = tier.id;
      newTitle.textContent = `New · ${tier.name}`;
      const compareSlots = (pair: AffixPair) => pair.map((affix, slot) =>
        `<div class="enchant-affix">${describeAffix(affix)}${slot === showDraft.lock ? '<small>Locked rune</small>' : ''}</div>`).join('');
      $('[data-old]').innerHTML = compareSlots(slots);
      $('[data-new]').innerHTML = compareSlots(showDraft.next);
    }
    for (const button of dialog.querySelectorAll<HTMLButtonElement>('[data-choice]')) button.disabled = busy;
    const label = message || (!disabled && reason ? reasons[reason] : '');
    if (notice.textContent !== label) notice.textContent = label;
    if (focus) dialog.querySelector<HTMLButtonElement>(`[data-enchant-focus="${CSS.escape(focus)}"]:not(:disabled)`)?.focus({ preventScroll: true });
  }

  async function roll() {
    if (busy || canEnchant(store.state, weaponId, stoneId, lock)) return;
    const current = store.state.weaponEnchants[weaponId] ?? EMPTY_AFFIXES;
    resetStage();
    busy = channeling = true;
    message = 'Channeling…';
    stage.dataset.phase = 'channel';
    playEnchantVfx('channeling', CHANNEL_CYCLES);
    sound.ui('ui_enchant-channel');
    render();
    const delay = wait(vfxDuration('channeling') * CHANNEL_CYCLES);
    try {
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      const token = Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => n.toString(16).padStart(8, '0')).join('');
      const result = await store.commit((p) => rollWeaponEnchant(p, weaponId, stoneId, lock, seed, token));
      if (!result.ok) {
        resetStage();
        message = reasons[result.reason] ?? 'The altar could not start the roll.';
        return;
      }
      await delay;
      const tier = revealedTier(result.draft);
      const failed = rollFailed(result.draft, current);
      stage.dataset.tier = tier.id;
      stage.dataset.result = failed ? 'failed' : 'success';
      if (tier.id === 'mythic') {
        stage.dataset.phase = 'anticipation';
        sound.ui('ui_enchant-mythic');
        await wait(260);
      }
      stage.dataset.phase = 'reveal';
      playEnchantVfx(failed ? 'failed' : 'success');
      sound.ui(failed ? 'ui_enchant-failed' : 'ui_enchant-success');
      message = 'Choose which runes to keep. Materials were spent when you rolled.';
    } catch {
      resetStage();
      message = 'The roll could not be saved. Try again.';
    } finally {
      busy = channeling = false;
      if (!vfxEl.classList.contains('is-playing')) showSkip(false);
      render();
      if (store.state.enchantDraft && skipButton.hidden) newTitle.focus();
    }
  }

  async function choose(choice: 'keep' | 'equip') {
    const draft = store.state.enchantDraft;
    if (busy || !draft) return;
    busy = true;
    message = '';
    render();
    try {
      const result = await store.commit((p) => resolveWeaponEnchant(p, draft.token, choice));
      if (result.ok) {
        lock = null;
        resetStage();
        if (choice === 'equip') sound.ui('ui_enchant-equip');
        message = choice === 'keep' ? 'Original runes kept.' : 'New runes equipped.';
      } else message = reasons[result.reason] ?? 'The choice could not be applied.';
    } catch {
      message = 'The choice could not be saved. Try again.';
    } finally {
      busy = false;
      render();
      if (store.state.enchantDraft) newTitle.focus();
      else ($<HTMLButtonElement>('[data-roll]').disabled ? exit : $('[data-roll]')).focus();
    }
  }

  dialog.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!button || button.disabled) return;
    if (button === exit) dialog.close();
    else if (button === skipButton) skipAnimation();
    else if (button.hasAttribute('data-roll')) void roll();
    else if (button.dataset.choice === 'keep' || button.dataset.choice === 'equip') void choose(button.dataset.choice);
    else {
      if (button.dataset.weapon) { weaponId = button.dataset.weapon; lock = null; }
      if (button.dataset.stone) stoneId = button.dataset.stone;
      if (button.dataset.lock !== undefined) {
        const slot = Number(button.dataset.lock) as AffixSlot;
        lock = lock === slot ? null : slot;
      }
      message = '';
      render();
    }
  });
  dialog.addEventListener('cancel', (event) => {
    // Escape skips the animation first; it only closes the altar once nothing is playing.
    if (!skipButton.hidden) {
      event.preventDefault();
      skipAnimation();
    } else if (busy) event.preventDefault();
  });
  dialog.addEventListener('close', () => {
    stopEnchantVfx();
    opener.focus();
  });
  opener.addEventListener('click', () => {
    if (dialog.open) return;
    resetStage();
    const p = store.state;
    if (!p.items[stoneId]) stoneId = ENCHANT_STONES.find((stone) => p.items[stone.id] > 0)?.id ?? stoneId;
    message = '';
    render(true);
    dialog.showModal();
    if (p.enchantDraft) newTitle.focus();
    weapons.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  store.onChange(() => { if (dialog.open) render(); });
}
