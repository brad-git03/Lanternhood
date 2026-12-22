import type { ProgressionStore } from '../game/save';
import {
  ATTRIBUTES,
  MAX_BASE_ATTRIBUTE,
  attributeAllocationCost,
  attributePointCost,
  getTroopProgress,
  spendAttributes,
  type Attribute,
  type AttributeAllocation,
  type TroopProgress,
} from '../sim/progression';
import type { Role } from '../sim/characters';
import type { EquipSlot, EquipStats } from '../sim/equipment';
import type { EquipInstance } from '../sim/randomOptions';
import { ATTRIBUTE_INFO, attributeMilestone, effectiveAttributes } from '../sim/troops';

type Build = readonly [name: string, ...attributes: Attribute[]];

const BUILDS: Record<string, readonly Build[]> = {
  warden: [['STR / VIT', 'str', 'vit']],
  rogue: [['DPS Critical', 'agi', 'luk'], ['DPS Burst', 'str', 'luk']],
  alchemist: [['INT / DEX', 'int', 'dex']],
  brawler: [['STR / AGI', 'str', 'agi']],
  dragoon: [['STR / VIT', 'str', 'vit']],
  fencer: [['LUK / STR', 'luk', 'str'], ['AGI / LUK', 'agi', 'luk']],
  gunner: [['DEX / LUK', 'dex', 'luk']],
  reaper: [['VIT / LUK', 'vit', 'luk']],
  samurai: [['LUK / STR', 'luk', 'str']],
  archer: [['DEX / LUK', 'dex', 'luk']],
  bard: [['INT / DEX', 'int', 'dex']],
  crusader: [['VIT', 'vit']],
  priest: [['INT / DEX', 'int', 'dex']],
  ninja: [['DEX / LUK', 'dex', 'luk']],
  merchant: [['STR / DEX', 'str', 'dex']],
  wizard: [['INT / DEX', 'int', 'dex']],
  'aegis-sage': [['INT / VIT', 'int', 'vit']],
  druid: [['INT / VIT', 'int', 'vit']],
  necromancer: [['INT / DEX', 'int', 'dex']],
  cryomancer: [['INT / DEX', 'int', 'dex']],
};

export interface AttributeBonusContext {
  equipped?: Partial<Record<EquipSlot, string>>;
  customEquipStats?: Readonly<Record<string, EquipStats>>;
  itemTemper?: Readonly<Record<string, number>>;
  equipInstances?: Readonly<Record<string, EquipInstance>>;
}

export const attributeEditorMarkup = `
  <div class="attribute-editor">
    <ul class="attribute-list attribute-editor-list">${ATTRIBUTES.map((attr) => {
      const { short, name, effect } = ATTRIBUTE_INFO[attr];
      return `<li data-attribute="${attr}">
        <div class="attr-meta">
          <strong>${short} <span>${name}</span><span class="attr-breakdown" data-breakdown></span></strong>
          <small>${effect}</small>
          <small data-milestone hidden></small>
        </div>
        <output class="attr-val"><span data-saved></span> <span class="attribute-delta" data-delta></span></output>
        <div class="attr-btns">
          <button type="button" data-adjust="-1" aria-label="Remove staged ${name}">−</button>
          <button type="button" data-adjust="1" aria-label="Add ${name}">+</button>
        </div>
        <span class="attr-req" data-req></span>
      </li>`;
    }).join('')}</ul>
    <div class="attribute-builds"><strong>Recommended Builds</strong><div data-builds></div></div>
    <div class="attribute-save">
      <button type="button" class="attr-save-btn" data-attribute-save>Save Attributes</button>
      <button type="button" class="attr-reset-btn" data-attribute-reset>Reset</button>
      <span data-attribute-notice role="status"></span>
    </div>
  </div>`;

interface Draft {
  allocation: AttributeAllocation;
  saving: boolean;
  notice: string;
}

interface EditorState {
  drafts: Map<string, Draft>;
  listeners: (() => void)[];
}

const states = new WeakMap<ProgressionStore, EditorState>();

function stagedLevels(draft: Draft): number {
  return Object.values(draft.allocation).reduce((sum, value) => sum + (value ?? 0), 0);
}

function stagedPointCost(saved: Record<Attribute, number>, draft: Draft): number {
  let cost = 0;
  for (const attr of ATTRIBUTES) {
    const amount = draft.allocation[attr] ?? 0;
    if (amount > 0) cost += attributeAllocationCost(saved[attr], amount);
  }
  return cost;
}

function buildAllocationForPoints(
  saved: Record<Attribute, number>,
  available: number,
  targets: readonly Attribute[],
): AttributeAllocation {
  const alloc: AttributeAllocation = {};
  if (targets.length === 0 || available <= 0) return alloc;
  let rem = available;
  let progressed = true;
  while (progressed && rem > 0) {
    progressed = false;
    for (const attr of targets) {
      const cur = saved[attr] + (alloc[attr] ?? 0);
      if (cur >= MAX_BASE_ATTRIBUTE) continue;
      const cost = attributePointCost(cur);
      if (cost <= rem) {
        alloc[attr] = (alloc[attr] ?? 0) + 1;
        rem -= cost;
        progressed = true;
      }
    }
  }
  return alloc;
}

export function mountAttributeEditor(root: HTMLElement, store: ProgressionStore, rerender: () => void) {
  let state = states.get(store);
  if (!state) {
    state = { drafts: new Map(), listeners: [] };
    states.set(store, state);
  }
  const { drafts, listeners } = state;
  listeners.push(rerender);
  const refresh = () => listeners.forEach((listener) => listener());
  const get = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const buildsEl = get('[data-builds]');
  const saveBtn = get<HTMLButtonElement>('[data-attribute-save]');
  const resetBtn = get<HTMLButtonElement>('[data-attribute-reset]');
  const rows = [...root.querySelectorAll<HTMLElement>('[data-attribute]')];
  let troopId = 'warden';
  let renderedBuilds = '';
  const draftFor = (id: string) => {
    const existing = drafts.get(id);
    if (existing) return existing;
    const draft: Draft = { allocation: {}, saving: false, notice: '' };
    drafts.set(id, draft);
    return draft;
  };

  root.addEventListener('click', async (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!button || button.disabled) return;
    const id = troopId;
    const draft = draftFor(id);
    if (draft.saving) return;
    const prog = getTroopProgress(store.state, id);
    const available = prog.unspentPoints;
    const row = button.closest<HTMLElement>('[data-attribute]');
    if (row && button.dataset.adjust) {
      const attr = row.dataset.attribute as Attribute;
      const change = Number(button.dataset.adjust);
      const staged = draft.allocation[attr] ?? 0;
      const next = staged + change;
      if (next < 0) return;
      if (change > 0) {
        const curBase = prog.attributes[attr] + staged;
        if (curBase >= MAX_BASE_ATTRIBUTE) return;
        const cost = attributePointCost(curBase);
        const spent = stagedPointCost(prog.attributes, draft);
        if (cost > available - spent) return;
      }
      draft.allocation[attr] = next;
      draft.notice = '';
    } else if (button.dataset.build !== undefined) {
      const build = BUILDS[id]?.[Number(button.dataset.build)];
      if (!build || available <= 0) return;
      const attributes = build.slice(1) as Attribute[];
      draft.allocation = buildAllocationForPoints(prog.attributes, available, attributes);
      draft.notice = '';
    } else if (button === resetBtn) {
      if (stagedLevels(draft) === 0) return;
      draft.allocation = {};
      draft.notice = '';
    } else if (button === saveBtn) {
      const levels = stagedLevels(draft);
      const cost = stagedPointCost(prog.attributes, draft);
      if (levels < 1 || cost > available) return;
      draft.saving = true;
      draft.notice = 'Saving…';
      const allocation = { ...draft.allocation };
      refresh();
      try {
        const result = await store.commit((p) => spendAttributes(p, allocation, id));
        if (result.ok) {
          draft.allocation = {};
          draft.notice = 'Attributes saved.';
        } else {
          draft.notice = 'Available points changed. Adjust your allocation and save again.';
        }
      } catch {
        draft.notice = 'Save failed. Your allocation is ready to retry.';
      } finally {
        draft.saving = false;
      }
    } else {
      return;
    }
    refresh();
  });

  return (id: string, progress: TroopProgress, role: Role, bonusCtx?: AttributeBonusContext) => {
    troopId = id;
    const draft = draftFor(id);
    const showDraft = !draft.saving;
    const totalLevels = showDraft ? stagedLevels(draft) : 0;
    const totalCost = showDraft ? stagedPointCost(progress.attributes, draft) : 0;
    const remaining = Math.max(0, progress.unspentPoints - totalCost);
    const savedAttributes = { ...progress.attributes };
    const attributes = { ...progress.attributes };
    const savedEff = effectiveAttributes(
      id,
      progress.attributes,
      progress.level,
      bonusCtx?.equipped,
      bonusCtx?.customEquipStats,
      bonusCtx?.itemTemper,
      bonusCtx?.equipInstances,
    );

    for (const row of rows) {
      const attr = row.dataset.attribute as Attribute;
      const delta = showDraft ? draft.allocation[attr] ?? 0 : 0;
      const currentBase = progress.attributes[attr] + delta;
      attributes[attr] = currentBase;
      const itemBonus = savedEff.item[attr];
      const levelBonus = savedEff.levelBonus[attr];
      const savedTotal = savedEff.total[attr];
      const currentTotal = currentBase + itemBonus + levelBonus;

      const breakdownEl = row.querySelector<HTMLElement>('[data-breakdown]')!;
      const parts = [`<span class="attr-b-base">${currentBase}</span>`];
      if (itemBonus > 0) parts.push(`<span class="attr-b-item">+${itemBonus}</span>`);
      if (levelBonus > 0) parts.push(`<span class="attr-b-level">+${levelBonus}</span>`);
      breakdownEl.innerHTML = `(${parts.join('')})`;
      breakdownEl.title = `Base ${currentBase} + Items ${itemBonus} + Level Bonus ${levelBonus} = ${currentTotal}`;

      row.querySelector('[data-saved]')!.textContent = String(progress.attributes[attr]);
      row.querySelector('[data-delta]')!.textContent = delta ? `(+${delta})` : '';

      const milestone = attributeMilestone(attr, role);
      const hint = row.querySelector<HTMLElement>('[data-milestone]')!;
      hint.hidden = !milestone;
      if (milestone) {
        const next = (Math.floor(currentTotal / milestone.every) + 1) * milestone.every;
        const unlocked = Math.floor(currentTotal / milestone.every) - Math.floor(savedTotal / milestone.every);
        const unit = milestone.unit.startsWith('%') ? milestone.unit : ` ${milestone.unit}`;
        hint.textContent = unlocked > 0
          ? `+${unlocked * milestone.gain}${unit} from milestones · next at ${next}`
          : `+${milestone.gain}${unit} milestone at ${next} ${ATTRIBUTE_INFO[attr].short}`;
      } else {
        hint.textContent = '';
      }

      const isMax = currentBase >= MAX_BASE_ATTRIBUTE;
      const nextCost = attributePointCost(currentBase);
      const canAfford = !isMax && nextCost <= remaining;
      const reqEl = row.querySelector<HTMLElement>('[data-req]')!;
      reqEl.textContent = isMax ? 'MAX' : `Req ${nextCost}`;
      reqEl.classList.toggle('is-max', isMax);
      reqEl.classList.toggle('is-unaffordable', !isMax && !canAfford);
      reqEl.title = isMax
        ? `Reached maximum base ${ATTRIBUTE_INFO[attr].name} (${MAX_BASE_ATTRIBUTE})`
        : `Requires ${nextCost} stat points to raise ${ATTRIBUTE_INFO[attr].short} to ${currentBase + 1}`;

      const minus = row.querySelector<HTMLButtonElement>('[data-adjust="-1"]')!;
      const plus = row.querySelector<HTMLButtonElement>('[data-adjust="1"]')!;
      minus.disabled = draft.saving || (draft.allocation[attr] ?? 0) === 0;
      plus.disabled = draft.saving || !canAfford;
    }

    if (renderedBuilds !== id) {
      renderedBuilds = id;
      buildsEl.innerHTML = (BUILDS[id] ?? []).map(([name, ...buildAttrs], i) => `
        <button type="button" data-build="${i}">${name}${
          id === 'rogue' ? ` <small>${buildAttrs.map((attr) => ATTRIBUTE_INFO[attr].short).join(' / ')}</small>` : ''
        }</button>`).join('');
    }
    const builds = BUILDS[id] ?? [];
    buildsEl.querySelectorAll<HTMLButtonElement>('button').forEach((button, idx) => {
      const buildAttrs = (builds[idx]?.slice(1) ?? []) as Attribute[];
      const canUse = buildAttrs.some(
        (attr) => progress.attributes[attr] < MAX_BASE_ATTRIBUTE
          && attributePointCost(progress.attributes[attr]) <= progress.unspentPoints,
      );
      button.disabled = draft.saving || !canUse;
    });

    saveBtn.textContent = totalLevels > 0 ? `Save Attributes (${totalCost} pts)` : 'Save Attributes';
    saveBtn.disabled = draft.saving || totalLevels === 0 || totalCost > progress.unspentPoints;
    resetBtn.disabled = draft.saving || totalLevels === 0;
    get('[data-attribute-notice]').textContent = draft.notice;
    return { attributes, savedAttributes, totalStaged: totalLevels, stagedCost: totalCost, remaining };
  };
}
