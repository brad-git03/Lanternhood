import { BLESSING_DURATION_MS } from '../sim/priestBlessing';
import { SKILL_ICONS } from '../game/assets';
import { DIRECTIONS } from '../sim/clips';
import { SAGE } from '../sim/aegisSageCombat';
import { skillStatusEffect } from '../sim/statusEffects';
import { SKILL_TUNING } from '../sim/combatSkills';
import type { Combatant } from '../sim/encounter';
import { SKILL_BY_ID } from '../sim/skills';
import { ultimateDurationMs } from '../sim/ultimateCombat';
import { RECRUIT_KIT } from '../sim/troops';

interface ActiveBuffView {
  key: string;
  name: string;
  iconUrl: string;
  remainingMs: number;
  totalMs: number;
  description: string;
  harmful?: boolean;
  kind: 'shield' | 'guard' | 'song' | 'evasion';
}

function collectHeroBuffs(actor: Combatant, now: number): ActiveBuffView[] {
  const out: ActiveBuffView[] = [];
  if (actor.shield && actor.shield.amount > 0 && actor.shield.untilMs > now) {
    const def = SKILL_BY_ID[actor.shield.skillId];
    const totalMs = actor.shield.skillId === 'wizard-arcane-ward' ? SKILL_TUNING.arcaneWard.durationMs
      : actor.shield.skillId === 'priest-sanctuary' ? SKILL_TUNING.sanctuary.durationMs
        : skillStatusEffect(actor.shield.skillId).durationMs || SKILL_TUNING.inspiringAura.durationMs;
    out.push({
      key: `shield:${actor.shield.skillId}`,
      name: def?.name ?? 'Shield',
      iconUrl: SKILL_ICONS[actor.shield.skillId] ?? '',
      remainingMs: actor.shield.untilMs - now,
      totalMs,
      description: `Absorbs up to ${actor.shield.amount} incoming damage before HP is lost.`,
      kind: 'shield',
    });
  }
  if (actor.guard && actor.guard.untilMs > now) {
    const pct = Math.round(actor.guard.reduction * 100);
    out.push({
      key: 'guard:warden-lantern-guard',
      name: SKILL_BY_ID['warden-lantern-guard']?.name ?? 'Lantern Guard',
      iconUrl: SKILL_ICONS['warden-lantern-guard'] ?? '',
      remainingMs: actor.guard.untilMs - now,
      totalMs: SKILL_TUNING.lanternGuard.windowMs,
      description: `Braces against danger: reduces the next incoming hit by ${pct}%.`,
      kind: 'guard',
    });
  }
  const tailwind = actor.songBuff?.tailwind;
  if (tailwind && actor.songBuff && actor.songBuff.untilMs > now) {
    const id = 'dragoon-tailwind-stride';
    out.push({ key: id, name: SKILL_BY_ID[id].name, iconUrl: SKILL_ICONS[id],
      remainingMs: actor.songBuff.untilMs - now, totalMs: actor.songBuff.untilMs - tailwind.startedAt, kind: 'song',
      description: `+${actor.songBuff.attackSpeedPct}% Attack Speed.` });
  }
  if (!tailwind && actor.songBuff && actor.songBuff.untilMs > now) {
    out.push({
      key: 'song:bard-battle-song',
      name: SKILL_BY_ID['bard-battle-song']?.name ?? 'Battle Song',
      iconUrl: SKILL_ICONS['bard-battle-song'] ?? '',
      remainingMs: actor.songBuff.untilMs - now,
      totalMs: SKILL_TUNING.battleSong.durationMs,
      description: `Rallied by music: +${Math.round(actor.songBuff.attackSpeedPct)}% Attack Speed and +${Math.round(actor.songBuff.castSpeedPct)}% Cast Speed.`,
      kind: 'song',
    });
  }
  if (actor.blessing && actor.blessing.untilMs > now) {
    const id = 'priest-blessing';
    out.push({ key: id, name: 'Blessing', iconUrl: SKILL_ICONS[id], kind: 'song',
      remainingMs: actor.blessing.untilMs - now, totalMs: BLESSING_DURATION_MS,
      description: `+${actor.blessing.damagePct}% physical damage · +${actor.blessing.movePct}% movement speed` });
  }
  if (actor.evasion && actor.evasion.untilMs > now) {
    const pct = Math.round(actor.evasion.reduction * 100);
    out.push({
      key: 'evasion:rogue-evasion',
      name: SKILL_BY_ID['rogue-evasion']?.name ?? 'Evasion',
      iconUrl: SKILL_ICONS['rogue-evasion'] ?? '',
      remainingMs: actor.evasion.untilMs - now,
      totalMs: SKILL_TUNING.evasion.durationMs,
      description: `Agile footwork: reduces incoming hit damage by ${pct}%.`,
      kind: 'evasion',
    });
  }
  if (actor.enlightenment && actor.enlightenment.untilMs > now) {
    const { untilMs, matkPct, manaPct } = actor.enlightenment;
    out.push({ key: SAGE.enlightenment, name: SKILL_BY_ID[SAGE.enlightenment].name,
      iconUrl: SKILL_ICONS[SAGE.enlightenment], remainingMs: untilMs - now,
      totalMs: skillStatusEffect(SAGE.enlightenment).durationMs, kind: 'song',
      description: `+${matkPct}% MATK and −${manaPct}% mana cost.` });
  }
  for (const [id, untilMs] of [
    ['reaper-deaths-arrival', actor.deathArrivalGuardUntilMs],
    ['reaper-blood-pact', actor.bloodPact?.untilMs],
  ] as const) {
    if (untilMs === undefined || untilMs <= now) continue;
    const effect = skillStatusEffect(id);
    const arrival = id === 'reaper-deaths-arrival';
    out.push({ key: id, name: SKILL_BY_ID[id].name, iconUrl: SKILL_ICONS[id], remainingMs: untilMs - now,
      totalMs: arrival ? effect.modifiers.reductionMs : effect.durationMs, kind: 'guard',
      description: arrival ? `${effect.modifiers.reductionPct}% damage reduction.`
        : `${effect.value}% damage reduction. Basic attacks heal for ${effect.modifiers.lifestealPct}% of damage dealt.` });
  }
  for (const [id, untilMs, kind, description] of [
    ['priest-guardian-angel', actor.guardianAngelUntilMs, 'guard', '20% less damage taken and 15% more healing received.'],
    ['rogue-killing-intent', actor.killingIntentUntilMs, 'song', '+20% attack speed, +15 pp critical chance, and +15 pp critical damage.'],
  ] as const) {
    if (untilMs === undefined || untilMs <= now) continue;
    out.push({ key: id, name: SKILL_BY_ID[id].name, iconUrl: SKILL_ICONS[id],
      remainingMs: untilMs - now, totalMs: skillStatusEffect(id).durationMs, kind, description });
  }
  const feintUntil = actor.feintEvasionUntilMs ?? 0;
  if (feintUntil > now) {
    const id = 'fencer-feinting-step';
    const status = skillStatusEffect(id);
    out.push({ key: id, name: SKILL_BY_ID[id].name, iconUrl: SKILL_ICONS[id],
      remainingMs: feintUntil - now, totalMs: status.durationMs, kind: 'evasion',
      description: `+${status.value} percentage points of evasion against physical hits.` });
  }
  const elixirUntil = actor.experimentalElixirUntilMs ?? 0;
  if (elixirUntil > now) {
    const id = 'alchemist-experimental-elixir';
    out.push({ key: id, name: SKILL_BY_ID[id].name, iconUrl: SKILL_ICONS[id],
      remainingMs: elixirUntil - now, totalMs: skillStatusEffect(id).durationMs, kind: 'song',
      description: '+20% MATK, −15% MP cost, and +10% outgoing healing.' });
  }
  const spiritUntil = actor.dragonsSpiritUntilMs ?? 0;
  if (spiritUntil > now) {
    const id = 'dragoon-dragons-spirit';
    const effect = skillStatusEffect(id);
    out.push({ key: id, name: SKILL_BY_ID[id].name, iconUrl: SKILL_ICONS[id],
      remainingMs: spiritUntil - now, totalMs: effect.durationMs, kind: 'song',
      description: `+${effect.value}% physical damage, +${effect.modifiers.critChancePct} pp critical chance, and +1 s Tailwind Stride duration.` });
  }
  const symphony = actor.grandSymphony;
  if (symphony && symphony.untilMs > now) {
    const id = 'bard-grand-symphony';
    out.push({ key: id, name: SKILL_BY_ID[id].name, iconUrl: SKILL_ICONS[id],
      remainingMs: symphony.untilMs - now, totalMs: ultimateDurationMs(id, 1), kind: 'song',
      description: `+${symphony.damagePct}% physical and magic damage, ${symphony.reductionPct}% damage reduction, and +${symphony.manaPerTick} MP per second.` });
  }
  const tempestUntil = actor.petalTempestUntilMs ?? 0;
  if (tempestUntil > now) {
    const id = 'samurai-thousand-petal-tempest';
    out.push({key:id,name:SKILL_BY_ID[id].name,iconUrl:SKILL_ICONS[id],remainingMs:tempestUntil-now,
      totalMs:ultimateDurationMs(id,1),kind:'guard',description:'20% less damage while executing Thousand Petal Tempest.'});
  }
  const woundUntil = actor.petalWoundUntilMs ?? 0;
  if (woundUntil > now) {
    const id = 'samurai-thousand-petal-tempest';
    out.push({key:'petal-wound',name:'Petal Wound',iconUrl:SKILL_ICONS[id],remainingMs:woundUntil-now,
      totalMs:5000,kind:'guard',harmful:true,description:'20% slower attacks.'});
  }
  const curseUntil = actor.deathsCurseUntilMs ?? 0;
  if (curseUntil > now) {
    const id = 'reaper-last-reaping';
    out.push({key:'deaths-curse',name:"Death's Curse",iconUrl:SKILL_ICONS[id],remainingMs:curseUntil-now,
      totalMs:5000,kind:'guard',harmful:true,description:'40% reduced incoming healing.'});
  }
  const armorUntil = actor.fracturedArmorUntilMs ?? 0;
  if (armorUntil > now) {
    const id = 'brawler-heaven-shattering-fist';
    out.push({key:'fractured-armor',name:'Fractured Armor',iconUrl:SKILL_ICONS[id],remainingMs:armorUntil-now,
      totalMs:5000,kind:'guard',harmful:true,description:'20% reduced physical defense.'});
  }
  const brokenUntil = actor.brokenEquipmentUntilMs ?? 0;
  if (brokenUntil > now) {
    const id = 'merchant-runaway-fortune';
    out.push({key:'broken-equipment',name:'Broken Equipment',iconUrl:SKILL_ICONS[id],remainingMs:brokenUntil-now,
      totalMs:6000,kind:'guard',harmful:true,description:'20% reduced physical defense.'});
  }
  const deepWoundUntil = actor.deepWoundUntilMs ?? 0;
  if (deepWoundUntil > now) {
    const id = 'rogue-thousand-cuts';
    out.push({key:'deep-wound',name:'Deep Wound',iconUrl:SKILL_ICONS[id],remainingMs:deepWoundUntil-now,
      totalMs:5000,kind:'guard',harmful:true,description:'30% ATK/s bleed and 25% reduced incoming healing.'});
  }
  return out;
}


const renderedWalk = import.meta.glob<string>(
  '../../assets/characters/*/source/blender/out/*-preview-walk-4dir.png',
  { eager: true, import: 'default' },
);
const walkSheets = import.meta.glob<string>('../../assets/characters/*/modular/*-body-walk-4dir.png', {
  eager: true, query: '?url', import: 'default',
});
const flatWalkSheets = import.meta.glob<string>('../../assets/characters/*/*-body-walk-4dir.png', {
  eager: true, query: '?url', import: 'default',
});

// Top-left of the 24 px head crop within the first southwest frame.
export const PORTRAIT_CROPS: Readonly<Record<string, { x: number; y: number; frameHeight?: number }>> = {
  'lantern-warden': { x: 10, y: 5 },
  'crimson-knight': { x: 10, y: 5 },
  wizard: { x: 11, y: 7 },
  priest: { x: 11, y: 7 },
  bard: { x: 12, y: 9 },
  merchant: { x: 19, y: 16, frameHeight: 64 },
  rogue: { x: 35, y: 34, frameHeight: 96 },
  ninja: { x: 9, y: 12 },
  brawler: { x: 12, y: 7 },
  crusader: { x: 19, y: 12, frameHeight: 56 },
  gunner: { x: 17, y: 11, frameHeight: 56 },
  reaper: { x: 24, y: 30, frameHeight: 88 },
  dragoon: { x: 44, y: 34, frameHeight: 96 },
  samurai: { x: 52, y: 34, frameHeight: 96 },
  'aegis-sage': { x: 20, y: 13, frameHeight: 64 },
  alchemist: { x: 20, y: 15, frameHeight: 64 },
  archer: { x: 10, y: 10 },
  fencer: { x: 36, y: 31, frameHeight: 96 },
  druid: { x: 20, y: 15, frameHeight: 64 },
  necromancer: { x: 20, y: 15, frameHeight: 64 },
  cryomancer: { x: 20, y: 15, frameHeight: 64 },
};

export const baseTroopId = (id: string) => id.replace(/-\d+$/, '');

interface PartyMember {
  id: string;
  name: string;
  portrait: string;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  level?: number;
  xp?: number;
  xpNext?: number;
  shield?: number;
  buffs?: ActiveBuffView[];
  status?: string;
  focused: boolean;
}

export function combatPartyMember(
  actor: Combatant,
  now: number,
  options: Pick<PartyMember, 'focused' | 'status' | 'level' | 'xp' | 'xpNext'> & { portrait?: string },
): PartyMember {
  const dead = actor.hp <= 0;
  return {
    id: actor.id,
    name: actor.name,
    portrait: options.portrait ?? baseTroopId(actor.id),
    hp: actor.hp,
    maxHp: actor.stats.maxHp,
    mp: dead ? 0 : actor.mp,
    maxMp: actor.stats.maxMp ?? 0,
    level: options.level,
    xp: options.xp,
    xpNext: options.xpNext,
    shield: !dead && actor.shield && actor.shield.untilMs > now ? actor.shield.amount : 0,
    buffs: dead ? [] : collectHeroBuffs(actor, now),
    status: options.status ?? (dead ? 'Defeated' : undefined),
    focused: options.focused,
  };
}

function setText(el: HTMLElement, value: string): void {
  if (el.textContent !== value) el.textContent = value;
}

function fraction(value: number, max: number): number {
  return max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
}

export function getPortraitStyle(portrait: string): { backgroundImage: string; backgroundPosition: string } | null {
  const base = RECRUIT_KIT[portrait] ?? portrait;
  const kit = base === 'warden' ? portrait === 'warden' ? 'lantern-warden' : 'crimson-knight' : base;
  const crop = PORTRAIT_CROPS[kit];
  const url = renderedWalk[`../../assets/characters/${kit}/source/blender/out/${kit}-preview-walk-4dir.png`]
    ?? walkSheets[`../../assets/characters/${kit}/modular/${kit}-body-walk-4dir.png`]
    ?? flatWalkSheets[`../../assets/characters/${kit}/${kit}-body-walk-4dir.png`];
  if (!url || !crop) return null;
  return {
    backgroundImage: `url("${url}")`,
    backgroundPosition: `-${crop.x}px -${(crop.frameHeight ?? 48) * DIRECTIONS.indexOf('sw') + crop.y}px`,
  };
}

function setPortrait(avatar: HTMLElement, portrait: string, name: string): void {
  const style = getPortraitStyle(portrait);
  setText(avatar, style ? '' : name.slice(0, 1));
  avatar.style.backgroundImage = style?.backgroundImage ?? '';
  avatar.style.backgroundPosition = style?.backgroundPosition ?? '';
}

function makeCard(id: string) {
  const card = document.createElement('div');
  card.className = 'party-card';
  card.dataset.partyCard = id;
  card.innerHTML = `
    <button type="button" class="party-focus">
      <span class="party-avatar-wrap" aria-hidden="true">
        <span class="party-avatar"></span>
        <span class="party-avatar-respawn" hidden></span>
      </span>
      <span class="party-info">
        <span class="party-head"><strong class="party-name"></strong><span class="party-lv" hidden></span><span class="party-hp-text"></span></span>
        <span class="party-hp-bar" aria-hidden="true"><i class="party-hp-fill"></i><i class="party-shield-fill"></i></span>
        <span class="party-mp-bar"><i class="party-mp-fill"></i></span>
        <span class="party-xp-bar" hidden><i class="party-xp-fill"></i></span>
      </span>
    </button>`;
  const row = document.createElement('div');
  row.className = 'party-buffs';
  const status = document.createElement('span');
  status.className = 'party-status';
  return {
    card, row, status,
    member: undefined as PartyMember | undefined,
    focus: card.querySelector<HTMLButtonElement>('.party-focus')!,
    avatar: card.querySelector<HTMLElement>('.party-avatar')!,
    avatarRespawn: card.querySelector<HTMLElement>('.party-avatar-respawn')!,
    name: card.querySelector<HTMLElement>('.party-name')!,
    lv: card.querySelector<HTMLElement>('.party-lv')!,
    hpText: card.querySelector<HTMLElement>('.party-hp-text')!,
    hpFill: card.querySelector<HTMLElement>('.party-hp-fill')!,
    shieldFill: card.querySelector<HTMLElement>('.party-shield-fill')!,
    mpBar: card.querySelector<HTMLElement>('.party-mp-bar')!,
    mpFill: card.querySelector<HTMLElement>('.party-mp-fill')!,
    xpBar: card.querySelector<HTMLElement>('.party-xp-bar')!,
    xpFill: card.querySelector<HTMLElement>('.party-xp-fill')!,
    badges: new Map<string, ReturnType<typeof makeBadge>>(),
  };
}

function makeBadge(actorId: string, buff: ActiveBuffView) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `buff-badge is-${buff.kind}`;
  button.dataset.actorId = actorId;
  button.dataset.buffKey = buff.key;
  button.setAttribute('aria-label', buff.name);
  if (buff.iconUrl) {
    const icon = new Image(16, 16);
    icon.src = buff.iconUrl;
    icon.alt = '';
    button.append(icon);
  }
  const sweep = document.createElement('span');
  sweep.className = 'buff-sweep';
  sweep.setAttribute('aria-hidden', 'true');
  const time = document.createElement('span');
  time.className = 'buff-time';
  time.setAttribute('aria-hidden', 'true');
  button.append(sweep, time);
  return { button, sweep, time, buff };
}

function updateCard(view: ReturnType<typeof makeCard>, member: PartyMember): void {
  const { id, name, hp, maxHp, mp, maxMp, shield = 0, buffs = [], status, focused } = member;
  const previous = view.member;
  view.member = member;

  if (focused !== previous?.focused) {
    view.card.classList.toggle('is-focused', focused);
    if (focused) view.focus.setAttribute('aria-current', 'true');
    else view.focus.removeAttribute('aria-current');
  }
  if (member.portrait !== previous?.portrait || name !== previous.name) {
    setPortrait(view.avatar, member.portrait, name);
    setText(view.name, name);
  }
  if (hp !== previous?.hp || maxHp !== previous.maxHp || shield !== (previous.shield ?? 0) || name !== previous.name) {
    const health = fraction(hp, maxHp);
    const shieldPart = fraction(shield, maxHp);
    view.card.classList.toggle('is-dead', hp <= 0);
    view.focus.setAttribute('aria-label', `Focus ${name}, ${hp} of ${maxHp} HP${shield > 0 ? `, ${shield} shield` : ''}`);
    setText(view.hpText, `${hp}/${maxHp}${shield > 0 ? ` +${shield}` : ''}`);
    view.hpFill.dataset.health = health > 0.5 ? 'high' : health >= 0.25 ? 'mid' : 'low';
    view.hpFill.style.width = `${health * 100}%`;
    view.shieldFill.hidden = shieldPart <= 0;
    view.shieldFill.style.width = `${shieldPart * 100}%`;
    // Extend into missing HP where possible, then overlap HP to keep the full shield visible.
    view.shieldFill.style.left = `${Math.min(health, 1 - shieldPart) * 100}%`;
  }
  if (mp !== previous?.mp || maxMp !== previous.maxMp) {
    view.mpBar.hidden = maxMp <= 0;
    view.mpFill.style.width = `${fraction(mp, maxMp) * 100}%`;
    const mpTitle = `MP ${Math.floor(mp)}/${maxMp}`;
    if (view.mpBar.title !== mpTitle) view.mpBar.title = mpTitle;
  }
  const { level, xp = 0, xpNext = 0 } = member;
  if (level !== previous?.level) {
    view.lv.hidden = level === undefined;
    if (level !== undefined) setText(view.lv, `Lv${level}`);
  }
  if (xp !== previous?.xp || xpNext !== previous?.xpNext) {
    view.xpBar.hidden = xpNext <= 0;
    view.xpFill.style.width = `${fraction(xp, xpNext) * 100}%`;
    const xpTitle = `EXP ${Math.floor(xp)}/${xpNext}`;
    if (view.xpBar.title !== xpTitle) view.xpBar.title = xpTitle;
  }

  for (const [key, badge] of view.badges) {
    if (buffs.some((buff) => buff.key === key)) continue;
    badge.button.remove();
    view.badges.delete(key);
  }
  for (const buff of buffs) {
    let badge = view.badges.get(buff.key);
    if (!badge) {
      badge = makeBadge(id, buff);
      view.badges.set(buff.key, badge);
      view.row.append(badge.button);
    }
    badge.buff = buff;
    const seconds = buff.remainingMs / 1000;
    setText(badge.time, seconds < 10 ? `${seconds.toFixed(1)}s` : `${Math.ceil(seconds)}s`);
    const sweep = `${Math.round((1 - fraction(buff.remainingMs, buff.totalMs)) * 100)}%`;
    if (badge.sweep.style.getPropertyValue('--pct') !== sweep) badge.sweep.style.setProperty('--pct', sweep);
  }
  if (status) {
    setText(view.status, status);
    if (!view.status.parentElement) view.row.append(view.status);
    const shortTimer = status.match(/\d+(?:\.\d+)?s/)?.[0] ?? 'KO';
    setText(view.avatarRespawn, shortTimer);
    view.avatarRespawn.hidden = false;
  } else {
    view.status.remove();
    view.avatarRespawn.hidden = true;
  }

  if (status || buffs.length) {
    if (!view.row.parentElement) view.card.append(view.row);
  } else view.row.remove();
}

export function mountPartyCards(
  stage: HTMLElement,
  id: string,
  onFocus: (actorId: string, index: number) => void,
  onToggleCollapse?: (collapsed: boolean) => void,
) {
  const list = document.createElement('aside');
  list.id = id;
  list.className = 'party-cards';
  list.setAttribute('aria-label', 'Party status');
  list.hidden = true;

  const header = document.createElement('div');
  header.className = 'party-cards-header';
  const hideBtn = document.createElement('button');
  hideBtn.type = 'button';
  hideBtn.className = 'party-hide-btn';
  hideBtn.title = 'Hide party cards (P)';
  hideBtn.setAttribute('aria-expanded', 'true');
  hideBtn.textContent = 'Hide Party';
  header.append(hideBtn);

  const cardsWrap = document.createElement('div');
  cardsWrap.className = 'party-cards-list';

  const pill = document.createElement('button');
  pill.type = 'button';
  pill.className = 'party-collapsed-pill';
  pill.title = 'Show party cards (P)';
  pill.setAttribute('aria-expanded', 'false');
  pill.hidden = true;
  pill.textContent = 'Party (0)';

  const detailToggle = document.createElement('button');
  detailToggle.type = 'button';
  detailToggle.className = 'party-detail-toggle';
  detailToggle.title = 'Expand party details';
  detailToggle.setAttribute('aria-label', 'Expand party details');
  detailToggle.setAttribute('aria-expanded', 'false');
  detailToggle.textContent = '▾';

  list.append(header, cardsWrap, detailToggle, pill);

  const tooltip = document.createElement('div');
  tooltip.id = `${id}-tooltip`;
  tooltip.className = 'buff-tooltip';
  tooltip.setAttribute('role', 'tooltip');
  tooltip.hidden = true;
  tooltip.innerHTML = '<div class="buff-tip-head"><strong></strong><span class="buff-tip-time"></span></div><p></p>';
  const tipName = tooltip.querySelector<HTMLElement>('strong')!;
  const tipTime = tooltip.querySelector<HTMLElement>('.buff-tip-time')!;
  const tipDescription = tooltip.querySelector<HTMLElement>('p')!;
  stage.append(list, tooltip);
  const cards = new Map<string, ReturnType<typeof makeCard>>();

  let anchor: HTMLButtonElement | null = null;
  let pinned = false;
  let collapsed = false;
  let landscapeExpanded = false;
  let memberCount = 0;

  function isMobileLandscape(): boolean {
    return window.matchMedia(
      '(orientation: landscape) and (max-height: 500px), (orientation: portrait) and (max-width: 600px)',
    ).matches;
  }

  function setLandscapeExpanded(next: boolean): void {
    if (landscapeExpanded === next) return;
    landscapeExpanded = next;
    list.classList.toggle('is-landscape-expanded', landscapeExpanded);
    detailToggle.setAttribute('aria-expanded', String(landscapeExpanded));
    detailToggle.setAttribute('aria-label', landscapeExpanded ? 'Collapse party details' : 'Expand party details');
    detailToggle.title = landscapeExpanded ? 'Collapse party details' : 'Expand party details';
    detailToggle.textContent = landscapeExpanded ? '▴' : '▾';
  }

  function syncCollapseDom(): void {
    list.classList.toggle('is-collapsed', collapsed);
    header.hidden = collapsed;
    cardsWrap.hidden = collapsed;
    pill.hidden = !collapsed;
    hideBtn.setAttribute('aria-expanded', String(!collapsed));
    pill.setAttribute('aria-expanded', String(!collapsed));
    setText(pill, `Party (${memberCount})`);
    if (collapsed) {
      dismiss();
      setLandscapeExpanded(false);
    }
  }

  function setCollapsed(next: boolean): void {
    if (collapsed === next) return;
    collapsed = next;
    syncCollapseDom();
  }

  detailToggle.addEventListener('click', (event) => {
    event.stopPropagation();
    setLandscapeExpanded(!landscapeExpanded);
  });
  hideBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    setCollapsed(true);
    onToggleCollapse?.(true);
  });
  pill.addEventListener('click', (event) => {
    event.stopPropagation();
    setCollapsed(false);
    onToggleCollapse?.(false);
  });

  function dismiss(): void {
    anchor?.removeAttribute('aria-describedby');
    anchor = null;
    pinned = false;
    tooltip.hidden = true;
  }

  function updateTooltip(): void {
    if (!anchor) return;
    const view = cards.get(anchor.dataset.actorId!);
    const buff = view?.badges.get(anchor.dataset.buffKey!)?.buff;
    if (!anchor.isConnected || !buff) { dismiss(); return; }
    setText(tipName, buff.name);
    setText(tipTime, `${(buff.remainingMs / 1000).toFixed(1)}s left`);
    setText(tipDescription, buff.description);
  }

  function positionTooltip(): void {
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = tooltip;
    const left = Math.max(8, Math.min(rect.left + rect.width / 2 - width / 2, document.documentElement.clientWidth - width - 8));
    const above = rect.top - height - 6;
    tooltip.style.left = `${Math.round(left)}px`;
    const top = above >= 8 ? above : Math.min(rect.bottom + 6, window.innerHeight - height - 8);
    tooltip.style.top = `${Math.round(Math.max(8, top))}px`;
  }

  function show(badge: HTMLButtonElement, pin = false): void {
    if (anchor !== badge) dismiss();
    anchor = badge;
    pinned = pin;
    badge.setAttribute('aria-describedby', tooltip.id);
    updateTooltip();
    tooltip.hidden = false;
    positionTooltip();
  }

  function badgeFrom(target: EventTarget | null): HTMLButtonElement | null {
    return target instanceof Element ? target.closest<HTMLButtonElement>('.buff-badge') : null;
  }

  list.addEventListener('pointerover', (event) => {
    const badge = badgeFrom(event.target);
    if (event.pointerType !== 'touch' && !pinned && badge && badge !== badgeFrom(event.relatedTarget)) show(badge);
  });
  list.addEventListener('pointerout', (event) => {
    if (!pinned && anchor && badgeFrom(event.target) === anchor && badgeFrom(event.relatedTarget) !== anchor) dismiss();
  });
  list.addEventListener('focusin', (event) => {
    const badge = badgeFrom(event.target);
    if (badge?.matches(':focus-visible')) show(badge);
  });
  list.addEventListener('focusout', (event) => {
    if (!pinned && anchor && event.target === anchor) dismiss();
  });
  list.addEventListener('click', (event) => {
    const badge = badgeFrom(event.target);
    if (badge) {
      if (anchor === badge && pinned) dismiss();
      else show(badge, true);
      return;
    }
    if ((event.target as Element).closest('.party-detail-toggle')) return;
    dismiss();
    const card = (event.target as Element).closest<HTMLElement>('.party-card');
    if (card) {
      onFocus(card.dataset.partyCard!, [...cardsWrap.children].indexOf(card));
      if (isMobileLandscape() && !landscapeExpanded) setLandscapeExpanded(true);
    }
  });
  document.addEventListener('click', (event) => {
    const target = event.target as Node;
    if (anchor && !list.contains(target)) dismiss();
    if (landscapeExpanded && !list.contains(target)) setLandscapeExpanded(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (anchor) dismiss();
      if (landscapeExpanded) setLandscapeExpanded(false);
    }
  });
  stage.addEventListener('scroll', positionTooltip);
  window.addEventListener('resize', positionTooltip);
  const layoutObserver = new ResizeObserver(positionTooltip);
  layoutObserver.observe(list);
  layoutObserver.observe(tooltip);

  function hide(): void {
    list.hidden = true;
    dismiss();
  }

  return {
    hide,
    setCollapsed,
    isCollapsed: () => collapsed,
    render(members: PartyMember[]): void {
      if (!members.length) { hide(); return; }
      memberCount = members.length;
      list.hidden = false;
      list.classList.toggle('is-grid-2', members.length > 5 && !collapsed);
      cardsWrap.classList.toggle('is-grid-2', members.length > 5);
      syncCollapseDom();
      const active = new Set(members.map(({ id: actorId }) => actorId));
      for (const [actorId, view] of cards) {
        if (active.has(actorId)) continue;
        view.card.remove();
        cards.delete(actorId);
      }
      members.forEach((member, index) => {
        let view = cards.get(member.id);
        if (!view) {
          view = makeCard(member.id);
          cards.set(member.id, view);
        }
        const atIndex = cardsWrap.children[index];
        if (view.card !== atIndex) cardsWrap.insertBefore(view.card, atIndex ?? null);
        updateCard(view, member);
      });
      updateTooltip();
    },
  };
}
