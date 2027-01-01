import type { ProgressionStore } from '../game/save';
import {
  advanceClassLegacy, CLASS_LEGACIES, legacyHasMaterials, legacyHuntComplete, newLegacyQuiz,
  type ClassLegacyDefinition, type LegacyAction,
} from '../sim/classLegacy';
import { EQUIPMENT_BY_ID, formatEquipStats } from '../sim/equipment';
import { getItemMeta, MONSTERS } from '../sim/monsters';
import { MAP_NAMES } from '../sim/overworld';
import type { Progression } from '../sim/progression';
import { resolveGearIcon } from './blacksmithModal';
import { hudToggleSwitchHtml } from './questTrackerPins';
import './lanternQuests.css';

function counts(rows: readonly { label: string; have: number; need: number }[]): string {
  return `<ul class="lq-objectives">${rows.map(({ label, have, need }) =>
    `<li><span>${label}</span><strong>${Math.min(have, need)}/${need}</strong></li>`).join('')}</ul>`;
}

function huntMaps(def: ClassLegacyDefinition) {
  return [...new Set(def.hunt.map((h) => h.map ?? def.map))];
}

function huntCounts(p: Progression, def: ClassLegacyDefinition): string {
  const entry = p.classLegacies[def.id];
  const multiMap = huntMaps(def).length > 1;
  return counts(def.hunt.map(({ monster, count, minStage, map }) => ({
    label: MONSTERS[monster].name
      + (multiMap ? ` · ${MAP_NAMES[map ?? def.map]}` : '')
      + (minStage ? ` · Stage ${minStage}+` : ''),
    have: entry?.kills[monster] ?? 0,
    need: count,
  })));
}

function deliveryCounts(p: Progression, def: ClassLegacyDefinition): string {
  const stage = p.classLegacies[def.id]?.stage;
  const delivered = stage === 'quiz' || stage === 'completed';
  return counts(Object.entries(def.delivery).map(([id, need]) => ({
    label: getItemMeta(id).name, need, have: delivered ? need : p.items[id] ?? 0,
  })));
}

export function classLegacyCards(p: Progression, isPinned?: (id: string) => boolean): string {
  return CLASS_LEGACIES.map((def) => {
    const entry = p.classLegacies[def.id];
    if (!entry) return '';
    const { stage } = entry;
    const weapon = EQUIPMENT_BY_ID[def.recipe.itemId];
    const objective = stage === 'completed' ? 'Forge the unlocked recipe at Blacksmith Forgery.'
      : stage === 'quiz' ? `Return to ${def.npc.name} and answer all five questions correctly.`
        : stage === 'gathering' ? `Bring the required materials to ${def.npc.name}.`
          : legacyHuntComplete(def, entry) ? `Return to ${def.npc.name}.`
            : `Hunt in ${huntMaps(def).map((m) => MAP_NAMES[m]).join(' and ')} with ${def.className} deployed.`;
    const completed = [def.stages.recognition];
    if (stage !== 'hunting') completed.push(def.stages.hunting);
    if (stage === 'quiz' || stage === 'completed') completed.push(def.stages.gathering);
    if (stage === 'completed') completed.push(def.stages.quiz, 'Legendary Legacy Unlocked');
    const hudToggle = isPinned && stage !== 'completed'
      ? hudToggleSwitchHtml(def.id, def.title, isPinned(def.id))
      : '';
    return `<article class="rj-task-card lq-card" data-journal-task="${def.id}" tabindex="-1">
      <div class="rj-task-main">
        <div class="rj-task-top"><strong>${def.title}</strong><span>${stage === 'completed' ? 'Completed' : 'In progress'}</span></div>
        <p class="lq-giver">${def.npc.name} · ${MAP_NAMES[def.npc.map]}, ${def.npc.landmark}</p>
        <p>${objective}</p>
        ${stage !== 'completed' && !p.activeParty.includes(def.classId) ? `<p>Progress paused · Deploy ${def.className}.</p>` : ''}
        <h4>${def.stages.hunting}</h4>${huntCounts(p, def)}
        <h4>${def.stages.gathering}</h4>${deliveryCounts(p, def)}
        <p>Completed stages · ${completed.join(' · ')}</p>
        <div class="rj-task-rewards">
          <span class="qt-reward-chip lq-legendary">
            <img src="${resolveGearIcon(weapon.id)}" width="24" height="24" alt=""> Legendary recipe · ${weapon.name}
          </span>
        </div>
        <p>${formatEquipStats(weapon.stats)}</p>
      </div>
      <div class="rj-task-cta">${hudToggle}<button type="button" class="rj-task-btn" data-legacy-npc="${def.id}">Find ${def.npc.name.split(',')[0]}</button></div>
    </article>`;
  }).join('');
}

export function mountClassLegacyNpc(
  app: HTMLElement, store: ProgressionStore, openForge: () => void,
) {
  const dialog = document.createElement('dialog');
  dialog.className = 'rank-journal-dialog lq-dialog';
  dialog.setAttribute('aria-labelledby', 'legacy-npc-name');
  dialog.innerHTML = `<div class="scroll-sheet rank-journal-sheet">
    <header class="rj-header">
      <h2 id="legacy-npc-name" tabindex="-1"></h2>
      <button type="button" class="rj-close-btn" aria-label="Close conversation">×</button>
    </header>
    <div class="lq-legacy-body"></div>
    <p class="lq-feedback" role="status"></p>
  </div>`;
  app.append(dialog);
  const title = dialog.querySelector('h2')!;
  const body = dialog.querySelector<HTMLElement>('.lq-legacy-body')!;
  const feedback = dialog.querySelector<HTMLElement>('.lq-feedback')!;
  let def: ClassLegacyDefinition;
  let quiz: ReturnType<typeof newLegacyQuiz> | undefined;
  let confirmDelivery = false;
  let outcome: 'failed' | 'passed' | undefined;
  let busy = false;
  let rendered = '';

  const button = (action: string, label: string, disabled = false) =>
    `<button type="button" class="rj-task-btn highlight" data-legacy-action="${action}" ${disabled ? 'disabled' : ''}>${label}</button>`;

  function render(): void {
    const p = store.state;
    const entry = p.classLegacies[def.id];
    let html: string;
    if (!p.activeParty.includes(def.classId)) {
      quiz = undefined;
      confirmDelivery = false;
      outcome = undefined;
      html = `<p>${def.dialogue.unavailable}</p>`;
    } else if (outcome === 'failed') {
      html = `<p>${def.dialogue.failure}</p>${button('close', 'Close')}`;
    } else if (quiz && entry?.stage === 'quiz') {
      if (rendered.startsWith('<form')) return;
      html = `<form class="lq-quiz">
        ${quiz.map(({ id, prompt, choices }, i) => `<fieldset>
          <legend>${i + 1}. ${prompt}</legend>
          ${choices.map(({ label }, index) => `<label><input type="radio" name="q${id}" value="${index}" required> ${label}</label>`).join('')}
        </fieldset>`).join('')}
        <button type="submit" class="rj-task-btn highlight">Submit answers</button>
      </form>`;
    } else if (!entry) {
      html = `<p>${def.dialogue.offer}</p><h3>${def.title}</h3>${button('accept', 'Accept quest', busy)}`;
    } else if (entry.stage === 'hunting') {
      const ready = legacyHuntComplete(def, entry);
      html = `<h3>${def.stages.hunting}</h3>${huntCounts(p, def)}
        ${ready && def.dialogue.huntComplete ? `<p>${def.dialogue.huntComplete}</p>` : ''}
        ${ready ? button('report', 'Report the hunt', busy) : `<p>Return when the hunt is complete.</p>`}`;
    } else if (entry.stage === 'gathering') {
      const ready = legacyHasMaterials(p, def);
      html = `<h3>${def.stages.gathering}</h3>
        ${def.dialogue.gathering ? `<p>${def.dialogue.gathering}</p>` : ''}${deliveryCounts(p, def)}
        ${confirmDelivery ? `<p>Hand over these materials?</p><div class="lq-footer">
          ${button('deliver', 'Confirm handover', busy || !ready)}${button('cancel-delivery', 'Cancel', busy)}</div>`
          : button('confirm-delivery', 'Offer materials', busy || !ready)}`;
    } else if (entry.stage === 'quiz') {
      html = `<h3>${def.stages.quiz}</h3><p>Answer all five questions correctly.</p>${button('begin-quiz', 'Begin quiz', busy)}`;
    } else {
      const weapon = EQUIPMENT_BY_ID[def.recipe.itemId];
      html = `<p>${outcome === 'passed' ? def.dialogue.success : def.dialogue.completed}</p>
        <p class="qt-reward-chip lq-legendary" role="status">Legendary recipe unlocked · ${weapon.name}</p>
        <p>Craft it in the Forge tab at Blacksmith Forgery.</p>${button('forge', 'Open Forge')}`;
    }
    if (html === rendered) return;
    rendered = html;
    const focused = body.contains(document.activeElement);
    body.innerHTML = html;
    if (focused) (body.querySelector<HTMLElement>('input, button:not(:disabled)') ?? title).focus({ preventScroll: true });
  }

  async function commit(action: LegacyAction, answers?: Record<number, number>): Promise<void> {
    if (busy) return;
    busy = true;
    feedback.textContent = '';
    render();
    const submit = body.querySelector<HTMLButtonElement>('[type="submit"]');
    if (submit) submit.disabled = true;
    try {
      const result = await store.commit((p) => advanceClassLegacy(p, def, action, answers));
      if (action === 'pass-quiz' && (result.ok || result.reason === 'quiz-failed')) {
        quiz = undefined;
        outcome = result.ok ? 'passed' : 'failed';
      } else if (result.ok) {
        confirmDelivery = false;
      } else {
        feedback.textContent = 'Check your party and the current objective, then try again.';
      }
    } catch {
      feedback.textContent = 'Could not save. Try the quest action again.';
    } finally {
      busy = false;
      if (submit?.isConnected) submit.disabled = false;
      render();
    }
  }

  dialog.querySelector('button')!.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  body.addEventListener('click', (event) => {
    if (busy || !(event.target instanceof Element)) return;
    const action = event.target.closest<HTMLButtonElement>('[data-legacy-action]')?.dataset.legacyAction;
    if (action === 'accept' || action === 'report' || action === 'deliver') {
      void commit(action);
    } else if (action === 'confirm-delivery' || action === 'cancel-delivery') {
      confirmDelivery = action === 'confirm-delivery';
      render();
    } else if (action === 'begin-quiz') {
      quiz = newLegacyQuiz(def);
      render();
    } else if (action === 'forge' || action === 'close') {
      dialog.close();
      if (action === 'forge') openForge();
    }
  });
  body.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!quiz || !(event.target instanceof HTMLFormElement)) return;
    const data = new FormData(event.target);
    const answers = Object.fromEntries(quiz.map(({ id, choices }) => {
      const selected = data.get(`q${id}`);
      return [id, selected === null ? -1 : choices[Number(selected)]?.index ?? -1];
    }));
    void commit('pass-quiz', answers);
  });
  store.onChange(() => { if (dialog.open && !busy) render(); });
  return {
    open(npc: ClassLegacyDefinition) {
      if (busy) return;
      def = npc;
      quiz = undefined;
      confirmDelivery = false;
      outcome = undefined;
      feedback.textContent = '';
      title.textContent = def.npc.name;
      render();
      if (!dialog.open) dialog.showModal();
      title.focus({ preventScroll: true });
    },
  };
}
