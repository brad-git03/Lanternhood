import { SOUL_BURST_ACTION, SOUL_BURSTS } from '../sim/soulburst/catalog';
import { soulBurstReady } from '../sim/soulburst/combat';
import { getActorIdleSheetUrl, SKILL_ICONS } from '../game/assets';
import { elementIconUrl } from '../game/elementIcons';
import type { Combatant, Encounter } from '../sim/encounter';
import { ELEMENT_LABELS } from '../sim/elements';
import { isEmergencyRetreatSkill, SKILL_BY_ID, SKILL_MIN_LEVEL, type SkillDef } from '../sim/skills';
import { baseTroopId, getPortraitStyle } from './partyCards';
import './partySkillHud.css';

interface Options {
  toggleMode: () => void;
  cast: (actorId: string, skillId: string) => boolean;
  follow?: (index: number) => void;
  selectLeader?: (id: string) => void;
  portrait?: (actor: Combatant) => string;
}

interface RenderOptions {
  followedIndex?: number | null;
  respawns?: Readonly<Record<string, number>>;
  control?: { leaderId: string | null };
  targetMonster?: Combatant;
}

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

function createTroopCard(actor: Combatant, portraitId: string, canFollow: boolean) {
  const card = document.createElement('section');
  card.className = 'psh-troop';
  card.setAttribute('aria-label', `${actor.name} skills`);
  card.innerHTML = `
    <div class="psh-troop-heading">
      <div class="psh-identity"><p class="psh-status"></p></div>
    </div>
    <div class="psh-skills"></div>
    <div class="psh-soul" hidden>
      <button type="button"></button>
      <progress max="100" value="0"></progress>
    </div>`;
  const heading = card.querySelector<HTMLElement>('.psh-troop-heading')!;
  heading.prepend(portrait(actor, portraitId));
  const owner = document.createElement('button');
  owner.type = 'button';
  owner.className = 'psh-owner';
  owner.textContent = actor.name;
  if (canFollow) owner.title = `Follow ${actor.name}`;
  card.querySelector('.psh-identity')!.prepend(owner);
  const tab = document.createElement('button');
  tab.type = 'button';
  tab.className = 'psh-roster-button';
  tab.title = actor.name;
  tab.setAttribute('aria-label', `Show ${actor.name} skills`);
  tab.append(portrait(actor, portraitId));
  return {
    card, tab, owner,
    status: card.querySelector<HTMLElement>('.psh-status')!,
    skills: card.querySelector<HTMLElement>('.psh-skills')!,
    soul: card.querySelector<HTMLElement>('.psh-soul')!,
    soulButton: card.querySelector<HTMLButtonElement>('.psh-soul button')!,
    soulMeter: card.querySelector<HTMLProgressElement>('.psh-soul progress')!,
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
  button.title = skill.name;
  return {
    button, skill, retreat,
    level: button.querySelector<HTMLElement>('.psh-skill-level')!,
    state: button.querySelector<HTMLElement>('.psh-skill-state')!,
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
    </div>
    <div class="psh-roster" role="group" aria-label="Choose a troop"></div>
    <div class="psh-groups"></div>
    <section class="psh-target" aria-label="Targeted monster" hidden>
      <div class="psh-target-frame" aria-hidden="true"><span class="psh-target-portrait"></span></div>
      <div class="psh-target-details">
        <div class="psh-target-heading"><strong></strong><span class="psh-target-level"></span></div>
        <div class="psh-target-health"><b>HP</b><span></span></div>
        <progress max="1" value="0"></progress>
        <div class="psh-target-element" hidden><img width="12" height="12" alt=""><span></span></div>
      </div>
    </section>`;
  const mode = element.querySelector<HTMLButtonElement>('.psh-mode')!;
  const roster = element.querySelector<HTMLElement>('.psh-roster')!;
  const groups = element.querySelector<HTMLElement>('.psh-groups')!;
  const target = element.querySelector<HTMLElement>('.psh-target')!;
  const targetPortrait = target.querySelector<HTMLElement>('.psh-target-portrait')!;
  const targetName = target.querySelector('strong')!;
  const targetLevel = target.querySelector<HTMLElement>('.psh-target-level')!;
  const targetHealth = target.querySelector<HTMLElement>('.psh-target-health span')!;
  const targetBar = target.querySelector('progress')!;
  const targetElement = target.querySelector<HTMLElement>('.psh-target-element')!;
  const targetIcon = targetElement.querySelector('img')!;
  const targetElementLabel = targetElement.querySelector('span')!;

  const hotkeys = new Map<string, () => boolean>();
  let signature = '';
  let cards: TroopCard[] = [];
  let selectedId: string | undefined;
  let portraitAnim: Combatant['anim'] | undefined;

  function renderTarget(monster: Combatant | undefined): void {
    target.hidden = !monster;
    if (!monster) return;
    const { name, anim, hp, stats, monsterLevel } = monster;
    text(targetName, name);
    attribute(targetName, 'title', name);
    text(targetLevel, monsterLevel !== undefined ? `Lv ${monsterLevel}` : '');
    if (anim !== portraitAnim) {
      portraitAnim = anim;
      const url = getActorIdleSheetUrl(anim.id);
      const { width, height } = anim.frameSize;
      const scale = 36 / Math.max(width, height);
      targetPortrait.style.width = `${width * scale}px`;
      targetPortrait.style.height = `${height * scale}px`;
      targetPortrait.style.backgroundImage = url ? `url("${url}")` : '';
      targetPortrait.style.backgroundSize = `${width * scale * anim.clips.idle.framesPerDirection}px ${height * scale * anim.rowOrder.length}px`;
    }
    const current = Math.ceil(hp);
    if (targetBar.max !== stats.maxHp) targetBar.max = stats.maxHp;
    if (targetBar.value !== hp) targetBar.value = hp;
    attribute(targetBar, 'aria-label', `${name} health`);
    text(targetHealth, `${current.toLocaleString()} / ${stats.maxHp.toLocaleString()}`);
    const affinity = stats.element;
    targetElement.hidden = affinity === undefined;
    if (affinity !== undefined) {
      attribute(targetIcon, 'src', elementIconUrl(affinity));
      text(targetElementLabel, ELEMENT_LABELS[affinity]);
    }
  }

  function select(actorId: string | undefined): void {
    selectedId = actorId;
    for (const card of cards) {
      const selected = card.actorId === actorId;
      card.card.classList.toggle('is-selected', selected);
      attribute(card.tab, 'aria-pressed', String(selected));
      if (!options.follow) attribute(card.owner, 'aria-pressed', String(selected));
    }
  }

  mode.addEventListener('click', options.toggleMode);

  function render(encounter: Encounter, heroes: readonly Combatant[], view: RenderOptions = {}): void {
    renderTarget(view.targetMonster);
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
        troop.tab.dataset.actorId = actor.id;
        troop.tab.addEventListener('click', () => {
          if (element.classList.contains('is-field-control')) options.selectLeader?.(actor.id);
          else select(actor.id);
        });
        troop.owner.addEventListener('click', () => {
          if (element.classList.contains('is-field-control')) {
            options.selectLeader?.(actor.id);
            return;
          }
          select(actor.id);
          options.follow?.(index);
        });
        troop.soulMeter.setAttribute('aria-label', `${actor.name} Soul Energy`);
        troop.soulButton.addEventListener('click', () => {
          if (!troop.soulButton.disabled) options.cast(actor.id, SOUL_BURST_ACTION);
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
    element.classList.toggle('is-field-control', Boolean(view.control));
    groups.hidden = Boolean(view.control);
    if (view.control && view.control.leaderId !== selectedId) select(view.control.leaderId ?? undefined);
    cards.forEach((card, index) => {
      const actor = heroes[index];
      const dead = actor.hp <= 0;
      card.tab.disabled = Boolean(view.control && dead);
      card.owner.disabled = Boolean(view.control && dead);
      card.tab.classList.toggle('is-down', dead);
      if (options.follow) attribute(card.owner, 'aria-pressed', String(index === view.followedIndex));
      const respawn = view.respawns?.[actor.id];
      const troopStatus = respawn != null ? `Respawn ${(Math.max(0, respawn) / 1000).toFixed(1)}s` : 'Down';
      const status: string[] = [];
      if (view.control && !dead) {
        if ((actor.stunUntilMs ?? 0) > encounter.timeMs) status.push('Stunned');
        if ((actor.freezeUntilMs ?? 0) > encounter.timeMs) status.push('Frozen');
        if ((actor.rootUntilMs ?? 0) > encounter.timeMs) status.push('Rooted');
        if (actor.shield && actor.shield.untilMs > encounter.timeMs) status.push('Shielded');
        if (actor.gunnerCartridges !== undefined) status.push(`${actor.gunnerCartridges} cartridges`);
        if (actor.brawlerMomentum && actor.brawlerMomentum.untilMs > encounter.timeMs) {
          status.push(`${actor.brawlerMomentum.stacks} momentum`);
        }
      }
      const statusText = dead ? troopStatus : status.join(' · ');
      text(card.status, statusText);
      if (view.control) {
        const label = statusText ? `${actor.name} · ${statusText}` : actor.name;
        attribute(card.tab, 'title', label);
        attribute(card.tab, 'aria-label', `Control ${label}${dead ? '' : `, ${Math.ceil(actor.hp)} health`}`);
        attribute(card.tab, 'aria-keyshortcuts', `Shift+${index + 1}`);
      } else {
        attribute(card.tab, 'title', actor.name);
        attribute(card.tab, 'aria-label', `Show ${actor.name} skills`);
        card.tab.removeAttribute('aria-keyshortcuts');
      }
      const burst = actor.soulBurst;
      card.soul.hidden = !burst;
      if (burst) {
        card.soulMeter.value = Math.floor(burst.energy);
        const cooldown = Math.max(0, Math.ceil((burst.readyAt - encounter.timeMs) / 1000));
        const available = soulBurstReady(encounter, actor) && !burst.queued;
        const status = dead ? 'Down' : burst.cast ? 'Casting' : burst.queued ? 'Queued'
          : cooldown ? `${cooldown}s` : available ? (manual ? 'Ready' : 'Auto') : `${Math.floor(burst.energy)}%`;
        const name = SOUL_BURSTS[burst.classId].name;
        text(card.soulButton, `Soul Burst · ${status}`);
        card.soulButton.disabled = !manual || !available;
        card.soulButton.title = name;
        attribute(card.soulButton, 'aria-label', `${actor.name}, Soul Burst, ${name}, ${status}`);
      }
      for (const tile of card.tiles) {
        const id = tile.skill.id;
        const state = actor.skillStates?.find(({ skillId }) => skillId === id);
        const remaining = state?.remainingMs ?? 0;
        const queued = encounter.queuedSkills.some((entry) => entry.actorId === actor.id && entry.skillId === id);
        const unavailable = dead || encounter.winner !== null || Boolean(actor.exitPath || actor.soulBurst?.cast);
        const cooldown = `${(Math.ceil(remaining / 100) / 10).toFixed(1)}s`;
        const ready = !unavailable && manual && !queued && remaining <= 0;
        const rank = tile.retreat ? SKILL_MIN_LEVEL : encounter.skillLevels[id] ?? SKILL_MIN_LEVEL;
        text(tile.level, `Lv ${rank}`);
        text(tile.state, unavailable ? '' : queued ? 'Queued' : remaining > 0 ? cooldown : '');
        attribute(tile.button, 'aria-disabled', String(!ready));
        const status = unavailable ? 'Unavailable' : queued ? 'Queued' : remaining > 0 ? 'Cooling down' : manual ? 'Ready' : 'Auto-cast';
        attribute(tile.button, 'aria-label', `${actor.name}, ${tile.skill.name}, skill level ${rank}, ${status}`);
        tile.button.classList.toggle('is-cooling', remaining > 0);
        tile.button.classList.toggle('is-queued', queued);
        tile.button.classList.toggle('is-unavailable', unavailable);
      }
    });
  }

  return {
    render,
    castHotkey: (key: string) => hotkeys.get(key)?.() ?? false,
    hide() {
      element.hidden = true;
    },
  };
}
