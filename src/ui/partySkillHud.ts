import { SKILL_ICONS } from '../game/assets';
import type { Combatant, Encounter } from '../sim/encounter';
import { getTroopProgress, xpToNext, type Progression } from '../sim/progression';
import { isEmergencyRetreatSkill, SKILL_BY_ID, SKILL_MIN_LEVEL, type SkillDef } from '../sim/skills';
import { baseTroopId, getPortraitStyle } from './partyCards';
import './partySkillHud.css';

interface Options {
  toggleMode: () => void;
  cast: (actorId: string, skillId: string) => boolean;
  follow?: (index: number) => void;
  portrait?: (actor: Combatant) => string;
}

interface RenderOptions {
  followedIndex?: number | null;
  respawns?: Readonly<Record<string, number>>;
}

const vitals = [
  { label: 'HP', name: 'Health', id: 'hp' },
  { label: 'SP', name: 'Mana', id: 'sp' },
  { label: 'EXP', name: 'Experience', id: 'exp' },
] as const;

function text(element: HTMLElement, value: string): void {
  if (element.textContent !== value) element.textContent = value;
}

function attribute(element: HTMLElement, name: string, value: string): void {
  if (element.getAttribute(name) !== value) element.setAttribute(name, value);
}

function portrait(actor: Combatant, id: string): HTMLSpanElement {
  const image = document.createElement('span');
  image.className = 'psh-portrait';
  image.setAttribute('aria-hidden', 'true');
  const style = getPortraitStyle(id);
  if (style) Object.assign(image.style, style);
  else image.textContent = actor.name.slice(0, 1);
  return image;
}

function skillIcon(id: string): HTMLImageElement | null {
  const url = SKILL_ICONS[id];
  if (!url) return null;
  const icon = document.createElement('img');
  icon.src = url;
  icon.alt = '';
  icon.width = 24;
  icon.height = 24;
  return icon;
}

function setVital(bar: HTMLProgressElement, caption: HTMLElement, value: number, max: number): void {
  const current = Math.max(0, Math.min(max, Math.floor(value)));
  const description = max > 0 ? `${current} / ${max}` : 'Unavailable';
  if (bar.getAttribute('aria-valuetext') === description) return;
  bar.max = Math.max(1, max);
  bar.value = current;
  bar.title = description;
  bar.setAttribute('aria-valuetext', description);
  text(caption, max > 0 ? `${Math.floor(100 * current / max)}%` : '–');
}

function createTroopCard(actor: Combatant, portraitId: string, canFollow: boolean) {
  const card = document.createElement('section');
  card.className = 'psh-troop';
  card.setAttribute('aria-label', `${actor.name} skills`);
  card.innerHTML = `
    <div class="psh-troop-heading">
      <div class="psh-identity"><p class="psh-status" hidden></p></div>
      <span class="psh-troop-level"></span>
    </div>
    <div class="psh-vitals">
      ${vitals.map(({ label, id }) => `
        <div class="psh-vital" data-vital="${id}">
          <div class="psh-vital-caption" aria-hidden="true"><b>${label}</b><span></span></div>
          <progress max="1" value="0"></progress>
        </div>`).join('')}
    </div>
    <div class="psh-skills"></div>`;
  const heading = card.querySelector<HTMLElement>('.psh-troop-heading')!;
  heading.prepend(portrait(actor, portraitId));
  const owner = document.createElement('button');
  owner.type = 'button';
  owner.className = 'psh-owner';
  owner.textContent = actor.name;
  if (canFollow) owner.title = `Follow ${actor.name}`;
  card.querySelector('.psh-identity')!.prepend(owner);
  const bars = [...card.querySelectorAll('progress')];
  bars.forEach((bar, index) => bar.setAttribute('aria-label', `${actor.name} ${vitals[index].name}`));
  const tab = document.createElement('button');
  tab.type = 'button';
  tab.className = 'psh-roster-button';
  tab.title = actor.name;
  tab.setAttribute('aria-label', `Show ${actor.name} skills`);
  tab.append(portrait(actor, portraitId));
  return {
    card, tab, owner, bars,
    level: card.querySelector<HTMLElement>('.psh-troop-level')!,
    status: card.querySelector<HTMLElement>('.psh-status')!,
    captions: [...card.querySelectorAll<HTMLElement>('.psh-vital-caption span')],
    skills: card.querySelector<HTMLElement>('.psh-skills')!,
  };
}

function createSkillTile(skill: SkillDef, retreat: boolean, key?: string) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'psh-skill';
  button.classList.toggle('is-retreat', retreat);
  if (key) button.setAttribute('aria-keyshortcuts', key);
  button.innerHTML = `
    <span class="psh-skill-icon" aria-hidden="true"></span>
    <span class="psh-key" aria-hidden="true"></span>
    <span class="psh-skill-level"></span>
    <span class="psh-skill-state" aria-hidden="true"></span>`;
  const icon = skillIcon(skill.id);
  if (icon) button.querySelector('.psh-skill-icon')!.append(icon);
  const tag = button.querySelector<HTMLElement>('.psh-key')!;
  tag.textContent = retreat ? 'Dash' : key ?? '';
  button.title = `${skill.name} · ${skill.description}`;
  return {
    button, skill, retreat,
    level: button.querySelector<HTMLElement>('.psh-skill-level')!,
    state: button.querySelector<HTMLElement>('.psh-skill-state')!,
    rank: SKILL_MIN_LEVEL,
    cooldownMs: skill.cooldownMs,
  };
}

type SkillTile = ReturnType<typeof createSkillTile>;
type TroopCard = ReturnType<typeof createTroopCard> & {
  actorId: string;
  tiles: SkillTile[];
};

export function mountPartySkillHud(element: HTMLElement, options: Options) {
  element.classList.add('party-skill-hud');
  element.setAttribute('aria-label', 'Party skills');
  element.hidden = true;
  element.innerHTML = `
    <div class="psh-header">
      <button type="button" class="psh-mode" aria-label="Manual casting"></button>
      <button type="button" class="psh-details" aria-haspopup="dialog">Skill details</button>
    </div>
    <div class="psh-roster" role="group" aria-label="Choose a troop"></div>
    <div class="psh-groups"></div>`;
  const mode = element.querySelector<HTMLButtonElement>('.psh-mode')!;
  const details = element.querySelector<HTMLButtonElement>('.psh-details')!;
  const roster = element.querySelector<HTMLElement>('.psh-roster')!;
  const groups = element.querySelector<HTMLElement>('.psh-groups')!;

  // Keep the modal outside the stage so the overlay and keyboard focus work in both scenes.
  const dialog = document.createElement('dialog');
  dialog.className = 'psh-dialog';
  dialog.setAttribute('aria-label', 'Skill details');
  dialog.innerHTML = `
    <div class="psh-dialog-header">
      <h2></h2>
      <form method="dialog"><button type="submit">Close</button></form>
    </div>
    <div class="psh-dialog-list"></div>`;
  document.getElementById('app')!.append(dialog);
  const dialogTitle = dialog.querySelector<HTMLElement>('h2')!;
  const dialogList = dialog.querySelector<HTMLElement>('.psh-dialog-list')!;
  const hotkeys = new Map<string, () => boolean>();
  let signature = '';
  let detailsSignature = '';
  let cards: TroopCard[] = [];
  let selectedId: string | undefined;

  function select(actorId: string | undefined): void {
    selectedId = actorId;
    for (const card of cards) {
      const selected = card.actorId === actorId;
      card.card.classList.toggle('is-selected', selected);
      attribute(card.tab, 'aria-pressed', String(selected));
      if (!options.follow) attribute(card.owner, 'aria-pressed', String(selected));
    }
  }

  function showDetails(): void {
    const card = cards.find(({ actorId }) => actorId === selectedId);
    if (!card) return;
    const title = `${card.owner.textContent} · ${card.level.textContent}`;
    const nextSignature = JSON.stringify([card.actorId, title, card.tiles.map(({ skill, rank, cooldownMs }) => [skill.id, rank, cooldownMs])]);
    if (nextSignature === detailsSignature) return;
    detailsSignature = nextSignature;
    text(dialogTitle, title);
    dialogList.replaceChildren();
    if (card.tiles.length === 0) {
      dialogList.textContent = 'No active skills equipped.';
      return;
    }
    for (const tile of card.tiles) {
      const row = document.createElement('div');
      row.className = 'psh-detail-row';
      row.innerHTML = '<span></span><div><strong></strong><small></small><p></p></div>';
      const icon = skillIcon(tile.skill.id);
      if (icon) row.firstElementChild!.append(icon);
      row.querySelector('strong')!.textContent = tile.skill.name;
      const cooldown = `${Number((tile.cooldownMs / 1000).toFixed(1))}s cooldown`;
      row.querySelector('small')!.textContent = `Skill level ${tile.rank} · ${cooldown}${tile.retreat ? ' · Retreat' : ''}`;
      row.querySelector('p')!.textContent = tile.skill.description;
      dialogList.append(row);
    }
  }

  mode.addEventListener('click', options.toggleMode);
  details.addEventListener('click', () => {
    showDetails();
    dialog.showModal();
  });

  function render(encounter: Encounter, heroes: readonly Combatant[], progress: Progression, view: RenderOptions = {}): void {
    const manual = encounter.skillMode === 'manual';
    attribute(mode, 'aria-pressed', String(manual));
    text(mode, manual ? 'Manual' : 'Auto');
    const nextSignature = JSON.stringify(heroes.map((actor) => [
      actor.id, actor.name, options.portrait?.(actor), actor.skillStates?.map(({ skillId }) => skillId),
    ]));
    if (nextSignature !== signature) {
      signature = nextSignature;
      hotkeys.clear();
      let key = 1;
      cards = heroes.map((actor, index) => {
        const troop = createTroopCard(actor, options.portrait?.(actor) ?? baseTroopId(actor.id), Boolean(options.follow));
        troop.tab.addEventListener('click', () => select(actor.id));
        troop.owner.addEventListener('click', () => {
          select(actor.id);
          options.follow?.(index);
        });
        const tiles: SkillTile[] = [];
        for (const { skillId } of actor.skillStates ?? []) {
          const skill = SKILL_BY_ID[skillId];
          const retreat = isEmergencyRetreatSkill(skillId);
          if (!skill?.enabled || (!retreat && skill.kind !== 'active')) continue;
          const shortcut = !retreat && key <= 9 ? String(key++) : undefined;
          const tile = createSkillTile(skill, retreat, shortcut);
          const cast = () => {
            if (tile.button.getAttribute('aria-disabled') === 'true' || !options.cast(actor.id, skillId)) return false;
            select(actor.id);
            return true;
          };
          tile.button.addEventListener('click', cast);
          if (shortcut) hotkeys.set(shortcut, cast);
          troop.skills.append(tile.button);
          tiles.push(tile);
        }
        if (tiles.length === 0) {
          troop.skills.classList.add('is-empty');
          troop.skills.textContent = 'No active skills equipped';
        } else if (tiles.length > 4) {
          troop.skills.classList.add('has-overflow');
        }
        return { ...troop, actorId: actor.id, tiles };
      });
      roster.replaceChildren(...cards.map(({ tab }) => tab));
      groups.replaceChildren(...cards.map(({ card }) => card));
      element.style.setProperty('--psh-width', `${cards.length * 212 + 12}px`);
      select(heroes.find(({ id }) => id === selectedId)?.id ?? heroes[0]?.id);
    }
    cards.forEach((card, index) => {
      const actor = heroes[index];
      const troop = getTroopProgress(progress, baseTroopId(actor.id));
      const dead = actor.hp <= 0;
      text(card.level, `Lv ${troop.level}`);
      if (options.follow) attribute(card.owner, 'aria-pressed', String(index === view.followedIndex));
      card.status.hidden = !dead;
      const respawn = view.respawns?.[actor.id];
      if (dead) text(card.status, respawn != null ? `Respawn ${(Math.max(0, respawn) / 1000).toFixed(1)}s` : 'Down');
      setVital(card.bars[0], card.captions[0], actor.hp, actor.stats.maxHp);
      setVital(card.bars[1], card.captions[1], dead ? 0 : actor.mp, actor.stats.maxMp ?? 0);
      setVital(card.bars[2], card.captions[2], troop.xp, xpToNext(troop.level));
      for (const tile of card.tiles) {
        const id = tile.skill.id;
        const state = actor.skillStates?.find(({ skillId }) => skillId === id);
        const remaining = state?.remainingMs ?? 0;
        const queued = encounter.queuedSkills.some((entry) => entry.actorId === actor.id && entry.skillId === id);
        const unavailable = dead || encounter.winner !== null || Boolean(actor.exitPath);
        const cooldown = `${(Math.ceil(remaining / 100) / 10).toFixed(1)}s`;
        const ready = !unavailable && manual && !queued && remaining <= 0;
        tile.rank = tile.retreat ? SKILL_MIN_LEVEL : encounter.skillLevels[id] ?? SKILL_MIN_LEVEL;
        tile.cooldownMs = state?.cooldownMs ?? tile.skill.cooldownMs;
        text(tile.level, `Lv ${tile.rank}`);
        text(tile.state, unavailable ? '' : queued ? 'Queued' : remaining > 0 ? cooldown : '');
        attribute(tile.button, 'aria-disabled', String(!ready));
        const status = unavailable ? 'Unavailable' : queued ? 'Queued' : remaining > 0 ? 'Cooling down' : manual ? 'Ready' : 'Auto-cast';
        attribute(tile.button, 'aria-label', `${actor.name}, ${tile.skill.name}, skill level ${tile.rank}, ${status}`);
        tile.button.classList.toggle('is-cooling', remaining > 0);
        tile.button.classList.toggle('is-queued', queued);
        tile.button.classList.toggle('is-unavailable', unavailable);
      }
    });
    if (dialog.open) showDetails();
  }

  return {
    render,
    castHotkey: (key: string) => hotkeys.get(key)?.() ?? false,
    hide() {
      element.hidden = true;
      if (dialog.open) dialog.close();
    },
  };
}
