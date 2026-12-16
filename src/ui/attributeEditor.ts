import type { ProgressionStore } from '../game/save';
import {
  ATTRIBUTES, getTroopProgress, spendAttributes, type Attribute, type AttributeAllocation, type TroopProgress,
} from '../sim/progression';
import type { Role } from '../sim/characters';
import { ATTRIBUTE_INFO, attributeMilestone } from '../sim/troops';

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
};

export const attributeEditorMarkup = `
  <div class="attribute-editor">
    <ul class="attribute-list attribute-editor-list">${ATTRIBUTES.map((attr) => {
      const { short, name, effect } = ATTRIBUTE_INFO[attr];
      return `<li data-attribute="${attr}">
        <div class="attr-meta">
          <strong>${short} <span>${name}</span></strong>
          <small>${effect}</small>
          <small data-milestone hidden></small>
        </div>
        <output class="attr-val"><span data-saved></span> <span class="attribute-delta" data-delta></span></output>
        <div class="attr-btns">
          <button type="button" data-adjust="-1" aria-label="Remove staged ${name}">−</button>
          <button type="button" data-adjust="1" aria-label="Add ${name}">+</button>
        </div>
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
  const count = (draft: Draft) => Object.values(draft.allocation).reduce((sum, value) => sum + value, 0);

  root.addEventListener('click', async (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!button || button.disabled) return;
    const id = troopId;
    const draft = draftFor(id);
    if (draft.saving) return;
    const available = getTroopProgress(store.state, id).unspentPoints;
    const row = button.closest<HTMLElement>('[data-attribute]');
    if (row && button.dataset.adjust) {
      const attr = row.dataset.attribute as Attribute;
      const change = Number(button.dataset.adjust);
      const next = (draft.allocation[attr] ?? 0) + change;
      if (next < 0 || (change > 0 && count(draft) >= available)) return;
      draft.allocation[attr] = next;
      draft.notice = '';
    } else if (button.dataset.build !== undefined) {
      const build = BUILDS[id]?.[Number(button.dataset.build)];
      if (!build || available <= 0) return;
      const attributes = build.slice(1) as Attribute[];
      const share = Math.floor(available / attributes.length);
      const remainder = available % attributes.length;
      draft.allocation = Object.fromEntries(attributes.map((attr, i) => [attr, share + Number(i < remainder)]));
      draft.notice = '';
    } else if (button === resetBtn) {
      if (count(draft) === 0) return;
      draft.allocation = {};
      draft.notice = '';
    } else if (button === saveBtn) {
      if (count(draft) < 1 || count(draft) > available) return;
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

  return (id: string, progress: TroopProgress, role: Role) => {
    troopId = id;
    const draft = draftFor(id);
    const total = count(draft);
    const remaining = Math.max(0, progress.unspentPoints - total);
    const savedAttributes = { ...progress.attributes };
    const attributes = { ...progress.attributes };
    // A successful commit emits a store update before its promise returns.
    const showDraft = !draft.saving;
    for (const row of rows) {
      const attr = row.dataset.attribute as Attribute;
      const delta = showDraft ? draft.allocation[attr] ?? 0 : 0;
      row.querySelector('[data-saved]')!.textContent = String(progress.attributes[attr]);
      row.querySelector('[data-delta]')!.textContent = delta ? `(+${delta})` : '';
      attributes[attr] += delta;
      const milestone = attributeMilestone(attr, role);
      const hint = row.querySelector<HTMLElement>('[data-milestone]')!;
      hint.hidden = !milestone;
      if (milestone) {
        const saved = progress.attributes[attr];
        const current = attributes[attr];
        const next = (Math.floor(current / milestone.every) + 1) * milestone.every;
        const unlocked = Math.floor(current / milestone.every) - Math.floor(saved / milestone.every);
        const unit = milestone.unit.startsWith('%') ? milestone.unit : ` ${milestone.unit}`;
        hint.textContent = unlocked > 0
          ? `+${unlocked * milestone.gain}${unit} from milestones · next at ${next}`
          : `+${milestone.gain}${unit} milestone at ${next} ${ATTRIBUTE_INFO[attr].short}`;
      } else {
        hint.textContent = '';
      }
      const minus = row.querySelector<HTMLButtonElement>('[data-adjust="-1"]')!;
      const plus = row.querySelector<HTMLButtonElement>('[data-adjust="1"]')!;
      minus.disabled = draft.saving || (draft.allocation[attr] ?? 0) === 0;
      plus.disabled = draft.saving || remaining === 0;
    }
    if (renderedBuilds !== id) {
      renderedBuilds = id;
      buildsEl.innerHTML = (BUILDS[id] ?? []).map(([name, ...attributes], i) => `
        <button type="button" data-build="${i}">${name}${
          id === 'rogue' ? ` <small>${attributes.map((attr) => ATTRIBUTE_INFO[attr].short).join(' / ')}</small>` : ''
        }</button>`).join('');
    }
    buildsEl.querySelectorAll<HTMLButtonElement>('button').forEach((button) => {
      button.disabled = draft.saving || progress.unspentPoints === 0;
    });
    saveBtn.textContent = total > 0 ? `Save Attributes (${total})` : 'Save Attributes';
    saveBtn.disabled = draft.saving || total === 0 || total > progress.unspentPoints;
    resetBtn.disabled = draft.saving || total === 0;
    get('[data-attribute-notice]').textContent = draft.notice;
    return { attributes, savedAttributes, totalStaged: total, remaining };
  };
}
