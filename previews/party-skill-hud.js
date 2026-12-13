const troop = (id, name, level, crop, vitals, skills) => ({ id, name, level, crop, vitals, skills });
const skill = (id, name, level, cooldown, remaining = 0) => ({ id, name, level, cooldown, remaining });
const retreat = (id, name) => ({ ...skill(id, name, 1, 15), retreat: true });
const party = [
  troop('warden', 'Lantern Warden', 18, [10, 53], [[84, 108], [21, 40], [960, 1800]], [
    skill('sweeping-cut', 'Sweeping Cut', 4, 6),
    skill('tempered-strike', 'Tempered Strike', 3, 8, 5.2),
    skill('lantern-guard', 'Lantern Guard', 2, 10),
    retreat('escape-warden-iron-backslide', 'Iron Backslide'),
  ]),
  troop('wizard', 'Wizard', 16, [11, 55], [[46, 64], [36, 80], [1120, 1600]], [
    skill('firebolt', 'Firebolt', 5, 5),
    skill('storm-rain', 'Storm Rain', 3, 12, 8),
    skill('arcane-ward', 'Arcane Ward', 2, 10),
    retreat('escape-wizard-arcane-blink', 'Arcane Blink'),
  ]),
  troop('priest', 'Priest', 16, [11, 55], [[53, 68], [56, 74], [620, 1600]], [
    skill('mend', 'Mend', 4, 7),
    skill('radiant-bolt', 'Radiant Bolt', 3, 6),
    skill('sanctuary', 'Sanctuary', 2, 14, 11),
    retreat('escape-priest-divine-passage', 'Divine Passage'),
  ]),
  troop('archer', 'Archer', 14, [13, 56], [[69, 76], [25, 45], [740, 1400]], [
    skill('pinning-shot', 'Pinning Shot', 3, 6),
    skill('piercing-shot', 'Piercing Shot', 2, 8),
    skill('volley', 'Volley', 1, 10),
    retreat('escape-archer-windstep', 'Windstep'),
  ]),
  { ...troop('bard', 'Bard', 12, [12, 57], [[0, 60], [19, 60], [390, 1200]], [
    skill('battle-song', 'Battle Song', 2, 12),
    skill('discord', 'Discord', 2, 8),
    skill('lullaby', 'Lullaby', 1, 10),
    retreat('escape-bard-harmonic-glide', 'Harmonic Glide'),
  ]), downed: true },
];

const viewport = document.querySelector('.viewport');
const roster = document.querySelector('.roster');
const groups = document.querySelector('.groups');
const mode = document.querySelector('.mode');
const dialog = document.querySelector('#skill-details');
const worldMap = document.querySelector('#world-map');
const announcement = document.querySelector('[role="status"]');
let selected = party[0];
let manual = true;
let nextKey = 1;
const icon = (member, ability) => {
  const folder = member.id === 'warden' ? 'lantern-warden' : member.id;
  return `../assets/ui/skills/${folder}/${ability.id}.png`;
};
const portrait = (member) => {
  const folder = member.id === 'warden' ? 'lantern-warden' : member.id;
  const kit = member.id === 'archer' ? folder : `${folder}/modular`;
  const [x, y] = member.crop;
  return `<span class="portrait" aria-hidden="true" style="--pose:url('../assets/characters/${kit}/${folder}-body-walk-4dir.png');--crop:-${x}px -${y}px"></span>`;
};
const vitalLabels = [
  { label: 'HP', name: 'Health' },
  { label: 'SP', name: 'Mana' },
  { label: 'EXP', name: 'Experience' },
];

function renderVitals(member) {
  return vitalLabels.map(({ label, name }, index) => {
    const [value, max] = member.vitals[index];
    return `<div class="vital" data-vital="${label.toLowerCase()}">
      <div class="vital-caption" aria-hidden="true"><b>${label}</b><span>${Math.floor(value / max * 100)}%</span></div>
      <progress value="${value}" max="${max}" aria-label="${member.name} ${name}"
        aria-valuetext="${value} of ${max}" title="${label} ${value} / ${max}"></progress>
    </div>`;
  }).join('');
}

const menuIcons = [
  ['Home', 'menu-icons/home-cartoon.png'],
  ['Map', 'menu-icons/map-cartoon.png'],
  ['Troops', 'menu-icons/troops-cartoon.png'],
  ['Bag', 'menu-icons/bag-cartoon.png'],
  ['Summon', 'menu-icons/summon-cartoon.png'],
  ['Shop', 'menu-icons/shop-cartoon.png'],
  ['Raids', 'menu-icons/raid-cartoon.png'],
  ['Boss Raid', 'mvp.png'],
  ['Guild War', 'cyan-crystal-icon.png'],
  ['Battle Arena', 'menu-icons/equipment-cartoon.png'],
  ['Dummy Test', 'dummy'],
  ['Journal', '📜'],
  ['Workers', 'menu-icons/worker-cartoon.png'],
  ['Enchanting', 'items/verdant-rune-stone.png', 'Enchant'],
  ['Monster Album', '📖'],
  ['Status', 'menu-icons/status-cartoon.png'],
  ['Settings', 'menu-icons/settings-cartoon.png'],
  ['Fullscreen', 'icons/fullscreen.svg', 'Full screen'],
];

document.querySelector('.game-menu').innerHTML = menuIcons.map(([label, art, caption = label]) => {
  const iconMarkup = art === 'dummy' ? '<span class="menu-dummy" aria-hidden="true"></span>'
    : art.includes('.') ? `<img src="../assets/ui/${art}" width="25" height="25" alt="">`
    : `<span class="menu-glyph" aria-hidden="true">${art}</span>`;
  const content = `${iconMarkup}<span class="menu-label">${caption}</span>`;
  return label === 'Map'
    ? `<button type="button" class="menu-tile map-opener" aria-haspopup="dialog" title="World map">${content}</button>`
    : `<div class="menu-tile" title="${label}">${content}</div>`;
}).join('');

for (const button of document.querySelectorAll('.map-opener')) {
  button.addEventListener('click', () => worldMap.showModal());
}

roster.innerHTML = party.map((member) => `
  <button type="button" data-select="${member.id}" aria-label="${member.name}${member.downed ? ', downed' : ''}" aria-pressed="false">${portrait(member)}</button>
`).join('');
groups.innerHTML = party.map((member) => `
  <section class="troop" data-troop="${member.id}" aria-label="${member.name} skills">
    <div class="troop-heading">
      ${portrait(member)}
      <div class="identity">
        <button type="button" class="owner" data-select="${member.id}">${member.name}${member.downed ? ' · Down' : ''}</button>
        <span class="troop-level" aria-label="Troop level ${member.level}">Lv ${member.level}</span>
      </div>
    </div>
    <div class="vitals">${renderVitals(member)}</div>
    <div class="skills">
      ${member.skills.map((ability) => {
        ability.key = !ability.retreat && nextKey <= 9 ? String(nextKey++) : '';
        const tag = ability.retreat ? '<span class="key dash">Dash</span>'
          : ability.key ? `<span class="key" aria-hidden="true">${ability.key}</span>` : '';
        return `<button type="button" class="skill${ability.retreat ? ' is-retreat' : ''}" data-skill="${ability.id}"
          ${ability.key ? `aria-keyshortcuts="${ability.key}"` : ''}>
          ${tag}<img src="${icon(member, ability)}" alt="" width="24" height="24">
          <span class="skill-level">Lv ${ability.level}</span><span class="state" aria-hidden="true"></span>
        </button>`;
      }).join('')}
    </div>
  </section>
`).join('');

const started = performance.now();
const slots = party.flatMap((member) => member.skills.map((ability) => {
  const button = groups.querySelector(`[data-skill="${ability.id}"]`);
  return {
    member, ability, button, state: button.querySelector('.state'),
    queuedUntil: 0, readyAt: started + ability.remaining * 1000,
  };
}));

function selectTroop(member) {
  selected = member;
  for (const tab of roster.children) {
    tab.setAttribute('aria-pressed', String(tab.dataset.select === member.id));
  }
  for (const group of groups.children) {
    const active = group.dataset.troop === member.id;
    group.classList.toggle('is-selected', active);
    group.querySelector('.owner').setAttribute('aria-pressed', String(active));
  }
}

function setAttribute(element, name, value) {
  if (element.getAttribute(name) !== value) element.setAttribute(name, value);
}

function updateSlots(now = performance.now()) {
  for (const slot of slots) {
    const { member, ability, button, state, readyAt, queuedUntil } = slot;
    const queued = queuedUntil > now;
    const remaining = Math.max(0, readyAt - now);
    const cooling = !queued && remaining > 0;
    const down = member.downed === true;
    const timer = `${(Math.ceil(remaining / 100) / 10).toFixed(1)}s`;
    const badge = !down && queued ? 'Queued' : !down && cooling ? timer : '';
    const status = down ? 'Troop down' : queued ? 'Queued' : cooling ? 'Cooling down' : manual ? 'Ready' : 'Auto-cast';
    if (state.textContent !== badge) state.textContent = badge;
    button.classList.toggle('is-cooling', cooling && !down);
    button.classList.toggle('is-queued', queued && !down);
    button.classList.toggle('is-unavailable', down);
    setAttribute(button, 'aria-disabled', String(down || !manual || queued || cooling));
    setAttribute(button, 'aria-label', `${member.name}, ${ability.name}, skill level ${ability.level}, ${status}`);
    setAttribute(button, 'title', `${ability.name} · Level ${ability.level} · ${status}`);
  }
}

function cast(slot) {
  const now = performance.now();
  if (!manual || slot.member.downed || slot.readyAt > now) return;
  const moveFocus = document.activeElement === slot.button && selected !== slot.member;
  selectTroop(slot.member);
  if (moveFocus) slot.button.focus();
  slot.queuedUntil = now + 650;
  slot.readyAt = slot.queuedUntil + slot.ability.cooldown * 1000;
  announcement.textContent = `${slot.ability.name} queued.`;
  updateSlots(now);
}

document.querySelector('.devices').addEventListener('click', (event) => {
  const button = event.target.closest('[data-device]');
  if (!button) return;
  viewport.dataset.view = button.dataset.device;
  for (const preset of document.querySelectorAll('[data-device]')) {
    preset.setAttribute('aria-pressed', String(preset === button));
  }
});

document.querySelector('.dock').addEventListener('click', (event) => {
  const chooser = event.target.closest('[data-select]');
  if (chooser) selectTroop(party.find((member) => member.id === chooser.dataset.select));
  const button = event.target.closest('[data-skill]');
  if (button) cast(slots.find((slot) => slot.button === button));
});

mode.addEventListener('click', () => {
  manual = !manual;
  mode.setAttribute('aria-pressed', String(manual));
  mode.querySelector('b').textContent = manual ? 'Manual' : 'Auto';
  updateSlots();
});

document.querySelector('.details').addEventListener('click', () => {
  document.querySelector('#details-title').textContent = `${selected.name} · Lv ${selected.level}`;
  document.querySelector('.detail-list').innerHTML = selected.skills.map((ability) => `
    <li><img src="${icon(selected, ability)}" width="24" height="24" alt="">
      <div><strong>${ability.name}</strong><small>Skill level ${ability.level} · ${ability.cooldown}s cooldown${ability.retreat ? ' · Retreat' : ''}</small></div>
    </li>
  `).join('');
  dialog.showModal();
});

document.addEventListener('keydown', (event) => {
  if (dialog.open || worldMap.open || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
  const slot = slots.find(({ ability }) => ability.key && event.key === ability.key);
  if (slot) cast(slot);
});

selectTroop(selected);
updateSlots();
setInterval(updateSlots, 100);
