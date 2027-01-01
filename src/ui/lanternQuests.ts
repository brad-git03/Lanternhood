import type { ProgressionStore } from '../game/save';
import { POTION_BY_ID } from '../sim/alchemy';
import { getEquipmentDef } from '../sim/equipment';
import {
  evaluateLanternQuest, lanternQuestMaterial, LANTERN_QUEST_NPCS, LANTERN_QUESTS,
  type LanternQuestNpc, type LanternQuestRewardChoice,
} from '../sim/lanternQuests';
import { acceptLanternQuest, claimLanternQuest, type Progression } from '../sim/progression';
import { hudToggleSwitchHtml } from './questTrackerPins';
import './lanternQuests.css';

const STATUS_TEXT = {
  locked: 'Locked', available: 'Available', active: 'In progress', ready: 'Return to NPC', claimed: 'Completed',
};

export function lanternQuestCards(
  p: Progression, npc?: LanternQuestNpc, busy = false, isPinned?: (id: string) => boolean,
): string {
  return LANTERN_QUESTS.filter((quest) => !npc || quest.npc === npc).map((quest) => {
    const { counts, status, marks, lockReason } = evaluateLanternQuest(p, quest);
    const { objective, reward } = quest;
    const giver = LANTERN_QUEST_NPCS[quest.npc];
    const rewards = marks > 0 ? [`${marks} Grave Marks`] : [];
    if (reward.cyan) rewards.push(`${reward.cyan} Cyan Crystal${reward.cyan === 1 ? '' : 's'}`);
    if (reward.equipment) rewards.push(getEquipmentDef(reward.equipment)?.name ?? reward.equipment);
    if (reward.item) rewards.push(POTION_BY_ID[reward.item]?.name ?? reward.item);
    const equipmentChoice = reward.choice && (getEquipmentDef(reward.choice.equipment)?.name ?? reward.choice.equipment);
    if (reward.choice) rewards.push(`${equipmentChoice} (melee) or ${reward.choice.purple} Purple Crystals`);

    let action = '';
    if (npc && status === 'available') {
      action = `<button type="button" class="rj-task-btn" data-lq-accept="${quest.id}" ${busy ? 'disabled' : ''}>Accept quest</button>`;
    } else if (npc && status === 'ready') {
      if (reward.choice) {
        action = `<div class="lq-reward-choices" role="group" aria-label="Deliver crystals and choose a reward">
          <button type="button" class="rj-task-btn highlight" data-lq-claim="${quest.id}" data-lq-choice="equipment" ${busy ? 'disabled' : ''}>Claim ${equipmentChoice}</button>
          <button type="button" class="rj-task-btn" data-lq-claim="${quest.id}" data-lq-choice="crystals" ${busy ? 'disabled' : ''}>Claim ${reward.choice.purple} Purple Crystals</button>
        </div>`;
      } else {
        const label = objective.kind === 'delivery' ? 'Deliver goods &amp; claim' : 'Claim reward';
        action = `<button type="button" class="rj-task-btn highlight" data-lq-claim="${quest.id}" ${busy ? 'disabled' : ''}>${label}</button>`;
      }
    } else if (!npc && (status === 'ready' || status === 'available')) {
      action = `<button type="button" class="rj-task-btn" data-lq-npc="${quest.npc}">${status === 'ready' ? 'Return to NPC' : 'Visit NPC'}</button>`;
    } else if (!npc && status === 'active') {
      if (objective.kind === 'hunt') {
        const stage = `0${objective.stages[0]}`;
        action = `<button type="button" class="rj-task-btn" data-go-target="${objective.map}-${stage}">Go to Emberstead ${stage}</button>`;
      } else if (objective.cryptLevel) {
        action = '<button type="button" class="rj-task-btn" data-go-target="crypt">Go to The Crypt</button>';
      } else {
        action = '<button type="button" class="rj-task-btn" data-go-target="workers">Open Workers</button>';
      }
    }
    const detail = status === 'locked' ? lockReason : quest.description;
    const pending = status === 'active' && objective.kind === 'delivery'
      ? objective.goods.flatMap(({ id, label, target }) => {
        if (lanternQuestMaterial(p, id) >= target) return [];
        const amount = Object.values(p.town.pendingGoods).reduce((sum, bag) => sum + (bag[id] ?? 0), 0);
        return amount ? [`${amount} ${label}`] : [];
      }) : [];
    const statusText = npc && status === 'ready' ? 'Ready to claim' : STATUS_TEXT[status];
    const hudToggle = !npc && isPinned && (status === 'active' || status === 'ready')
      ? hudToggleSwitchHtml(quest.id, quest.title, isPinned(quest.id))
      : '';
    const cta = `${hudToggle}${action}`;
    return `<article class="rj-task-card lq-card ${status === 'ready' ? 'is-claimable' : ''}"
      ${npc ? '' : `data-journal-task="${quest.id}" tabindex="-1"`} aria-label="${quest.title}">
      <div class="rj-task-main">
        <div class="rj-task-top"><strong>${quest.title}</strong><span class="lq-state" data-state="${status}">${quest.category ?? 'Easy'} · ${statusText}</span></div>
        ${npc ? '' : `<p class="lq-giver">${giver.name} · ${giver.landmark}</p>`}
        <p>${detail}</p>
        <ul class="lq-objectives">${counts.map(({ label, current, target }) => `
          <li${status === 'claimed' || current >= target ? ' class="is-complete"' : ''}>
            <span>${label}</span><strong>${status === 'claimed' ? target : Math.min(current, target)}/${target}</strong>
          </li>`).join('')}</ul>
        ${pending.length ? `<p>Ready to collect from Workers · ${pending.join(', ')}</p>` : ''}
        <div class="rj-task-rewards">${rewards.map((reward) => `<span class="qt-reward-chip">${reward}</span>`).join('')}</div>
      </div>${cta ? `<div class="rj-task-cta">${cta}</div>` : ''}
    </article>`;
  }).join('');
}

export function mountLanternQuestNpc(
  appRoot: HTMLElement, store: ProgressionStore, onOpenJournal: () => void, onOpenForge: () => void,
) {
  const dialog = document.createElement('dialog');
  dialog.id = 'lantern-quest-npc';
  dialog.className = 'rank-journal-dialog lq-dialog';
  dialog.setAttribute('aria-labelledby', 'lq-npc-title');
  dialog.innerHTML = `<div class="scroll-sheet rank-journal-sheet">
    <header class="rj-header">
      <h2 id="lq-npc-title" tabindex="-1"></h2>
      <button type="button" class="rj-close-btn" aria-label="Close conversation">×</button>
    </header>
    <p class="rj-summary lq-location"></p>
    <div class="rj-tasks lq-cards"></div>
    <footer class="lq-footer">
      <button type="button" data-lq-journal class="rj-task-btn">Open Quest Journal</button>
      <button type="button" data-lq-forge class="rj-task-btn" hidden>Open forge</button>
      <p class="lq-feedback" role="status"></p>
    </footer>
  </div>`;
  appRoot.append(dialog);

  const title = dialog.querySelector<HTMLElement>('h2')!;
  const location = dialog.querySelector<HTMLElement>('.lq-location')!;
  const cards = dialog.querySelector<HTMLElement>('.lq-cards')!;
  const feedback = dialog.querySelector<HTMLElement>('.lq-feedback')!;
  const journal = dialog.querySelector<HTMLButtonElement>('[data-lq-journal]')!;
  const forge = dialog.querySelector<HTMLButtonElement>('[data-lq-forge]')!;
  let npc: LanternQuestNpc = 'lantern-scout';
  let busy = false;
  let renderedCards = '';

  function render(): void {
    const html = lanternQuestCards(store.state, npc, busy);
    if (html === renderedCards) return;
    renderedCards = html;
    const focused = cards.contains(document.activeElement);
    cards.innerHTML = html;
    if (focused) journal.focus({ preventScroll: true });
  }

  dialog.querySelector('button')!.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  journal.addEventListener('click', () => {
    dialog.close();
    onOpenJournal();
  });
  forge.addEventListener('click', () => {
    dialog.close();
    onOpenForge();
  });
  cards.addEventListener('click', async (event) => {
    if (busy || !(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>('button');
    const claim = button?.dataset.lqClaim;
    const choice = button?.dataset.lqChoice as LanternQuestRewardChoice | undefined;
    const id = claim ?? button?.dataset.lqAccept;
    if (!id) return;
    const giver = npc;
    busy = true;
    feedback.textContent = '';
    render();
    try {
      const result = await store.commit((p) => claim ? claimLanternQuest(p, id, giver, choice) : acceptLanternQuest(p, id, giver));
      feedback.textContent = result.ok ? (claim ? 'Reward claimed.' : 'Quest added to your Journal.')
        : 'Quest or supplies changed. Check the objective and try again.';
    } catch {
      feedback.textContent = 'Could not save. Try the quest action again.';
    } finally {
      busy = false;
      render();
    }
  });

  store.onChange(() => { if (dialog.open) render(); });
  return {
    open(giver: LanternQuestNpc) {
      if (busy) return;
      npc = giver;
      forge.hidden = giver !== 'lanternhold-blacksmith';
      title.textContent = LANTERN_QUEST_NPCS[npc].name;
      location.textContent = `Lanternhold · ${LANTERN_QUEST_NPCS[npc].landmark}`;
      feedback.textContent = '';
      render();
      if (!dialog.open) dialog.showModal();
      title.focus({ preventScroll: true });
    },
  };
}
