import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import autoIcon from '../../assets/ui/icons/combat-mode-auto.png';
import manualIcon from '../../assets/ui/icons/combat-mode-manual.png';
import hybridIcon from '../../assets/ui/icons/combat-mode-hybrid.png';
import { SKILL_ICONS } from '../game/assets';
import type { PartyInput } from '../game/PartyInput';
import type { ProgressionStore } from '../game/save';
import { canAimFieldAlly, canAimFieldSkill, fieldSkillAvailability, needsFieldEnemy } from '../sim/encounter';
import { FIELD_BASIC_AIM, fieldSkillAutomatic, type FieldAutomation, type FieldControlPreferences, type FieldPreset } from '../sim/fieldControls';
import { fieldParty, nextFieldLeader, type PartySession } from '../sim/partySession';
import { isEmergencyRetreatSkill, SKILL_BY_ID, type SkillDef } from '../sim/skills';
import './fieldController.css';

const directions = new Map([
  ['KeyW', [0, -1]], ['ArrowUp', [0, -1]], ['KeyS', [0, 1]], ['ArrowDown', [0, 1]],
  ['KeyA', [-1, 0]], ['ArrowLeft', [-1, 0]], ['KeyD', [1, 0]], ['ArrowRight', [1, 0]],
]);
const modes = {
  idle: { label: 'Auto', icon: autoIcon, next: 'manual' },
  manual: { label: 'Manual', icon: manualIcon, next: 'hybrid' },
  hybrid: { label: 'Hybrid', icon: hybridIcon, next: 'idle' },
} as const satisfies Record<FieldPreset, { label: string; icon: string; next: FieldPreset }>;
const automationLabels = { movement: 'Move', basic: 'Attack', active: 'Skills', ultimate: 'Ultimate' };
const automationKeys = ['movement', 'basic', 'active', 'ultimate'] as const;
type Hold = { element: HTMLButtonElement; skillId: string; id: number; x: number; y: number; radius: number; dragged: boolean };

export function mountFieldController(scene: PartyInput, store: ProgressionStore) {
  const element = document.createElement('section');
  element.className = 'field-controller';
  element.hidden = true;
  element.setAttribute('aria-label', 'Party combat controls');
  element.innerHTML = `
    <div class="fc-automation" role="group" aria-label="Combat options" hidden>
      <div class="fc-target-options" role="group" aria-label="Target selection">
        <button type="button" class="fc-cycle" title="Cycle targets (Q)" aria-keyshortcuts="Q">Target</button>
        <button type="button" class="fc-clear" title="Clear target or cancel aim (Escape)" aria-keyshortcuts="Escape">Clear</button>
      </div>
      <div class="fc-toggles" role="group" aria-label="Leader automation"></div>
      <div class="fc-skill-toggles" role="group" aria-label="Individual skill automation"></div>
      <div class="fc-stick-settings" role="group" aria-label="Joystick settings"></div>
    </div>
    <div class="fc-joystick" aria-hidden="true"><span></span></div>
    <output class="fc-feedback" aria-live="polite"></output>
    <div class="fc-actions">
      <div class="fc-skills"></div>
      <button type="button" class="fc-switch" title="Switch to next living troop" aria-label="Switch to next living troop">SW</button>
      <button class="fc-mode" type="button" aria-label="Combat mode: Auto" aria-expanded="false" aria-keyshortcuts="ArrowDown"><img alt="" width="24" height="24"><small></small></button>
      <button class="fc-attack" type="button" aria-keyshortcuts="Space"><i class="fc-orbit-dot" aria-hidden="true"></i><span></span><b>Attack</b><small></small></button>
    </div>
    <button class="fc-cancel-aim" type="button" aria-label="Cancel skill aim" hidden>×</button>`;
  const get = <T extends HTMLElement = HTMLElement>(query: string) => element.querySelector<T>(query)!;
  const mode = get<HTMLButtonElement>('.fc-mode');
  const modeIcon = get<HTMLImageElement>('.fc-mode img');
  const modeCaption = get('.fc-mode small');
  const joystick = get('.fc-joystick');
  const thumb = get('.fc-joystick span');
  const attack = get<HTMLButtonElement>('.fc-attack');
  const switchButton = get<HTMLButtonElement>('.fc-switch');
  switchButton.addEventListener('click', () => {
    const id = field && nextFieldLeader(field);
    if (id) selectLeader(id);
  });
  const clearButton = get<HTMLButtonElement>('.fc-clear');
  const feedback = get('.fc-feedback');
  const cancelAimButton = get<HTMLButtonElement>('.fc-cancel-aim');
  const automation = get('.fc-automation');
  const controls = get('.fc-toggles');
  const skillToggles = get('.fc-skill-toggles');
  const skillList = get('.fc-skills');
  const stickSettings = get('.fc-stick-settings');
  const stickOptions = [
    { key: 'deadZone', name: 'Dead zone', min: 0, max: 40 },
    { key: 'size', name: 'Size', min: 80, max: 125 },
    { key: 'opacity', name: 'Opacity', min: 40, max: 100 },
  ] as const;
  const held = new Set<string>();
  let field: PartySession | undefined;
  let leaderId: string | null = null;
  let stick: { id: number; x: number; y: number } | undefined;
  let aim: Hold | undefined;

  let desktop = false;
  let skillSignature = '';
  let basicSignature = '';
  let saveFeedback = '';
  let activePreset: 'manual' | 'hybrid' = 'hybrid';
  let modeHold: ReturnType<typeof setTimeout> | undefined;
  let modeWasHeld = false;
  type Tile = { skill: SkillDef; key: string; button: HTMLButtonElement; status: HTMLElement; toggle?: HTMLButtonElement };
  let tiles: Tile[] = [];

  function changePreference(change: (p: FieldControlPreferences) => FieldControlPreferences): void {
    saveFeedback = '';
    void store.commit((p) => ({ ok: true, state: { ...p, fieldControls: change(p.fieldControls) } })).catch(() => {
      saveFeedback = 'Could not save controls';
      render(field);
    });
  }

  function changeAutomation(change: (old: Partial<FieldAutomation>) => Partial<FieldAutomation>): void {
    const id = leaderId;
    if (!id) return;
    changePreference((p) => {
      const troops = p.overrides[p.preset] ?? {};
      return { ...p, overrides: { ...p.overrides, [p.preset]: { ...troops, [id]: change(troops[id] ?? {}) } } };
    });
  }

  function releaseAim(): void {
    const hold = aim;
    aim = undefined;
    hold?.element.classList.remove('is-held-aim');
    element.classList.remove('is-holding-aim');
    cancelAimButton.hidden = true;
    cancelAimButton.classList.remove('is-over');
    scene.updateControllerAim();
    if (hold?.element.hasPointerCapture(hold.id)) hold.element.releasePointerCapture(hold.id);
  }

  function resetAim(): void {
    releaseAim();
    scene.aimFieldSkill(null);
  }
  cancelAimButton.addEventListener('click', resetAim);

  function overCancel(clientX: number, clientY: number): boolean {
    const rect = cancelAimButton.getBoundingClientRect();
    return !cancelAimButton.hidden && clientX >= rect.left && clientX <= rect.right
      && clientY >= rect.top && clientY <= rect.bottom;
  }

  function thumbOffset(hold: Hold, event: PointerEvent) {
    return { x: (event.clientX - hold.x) / hold.radius, y: (event.clientY - hold.y) / hold.radius };
  }

  function resetInput(): void {
    stopModeHold();
    resetAim();
    held.clear();
    const capture = stick;
    stick = undefined;
    if (capture && joystick.hasPointerCapture(capture.id)) joystick.releasePointerCapture(capture.id);
    joystick.classList.remove('is-held');
    thumb.style.transform = '';
    scene.clearFieldControls();
  }

  function stopModeHold(): void {
    clearTimeout(modeHold);
    modeHold = undefined;
  }

  function showCombatOptions(open: boolean): void {
    automation.hidden = !open;
    mode.setAttribute('aria-expanded', String(open));
  }

  function selectLeader(id: string, portrait = false): void {
    const skill = field?.encounter.fieldControl?.reservedSkill;
    if (portrait && skill && canAimFieldAlly(skill)) {
      if (scene.castFieldSkill(skill, { allyId: id })) resetAim();
      return;
    }
    if (id === leaderId) return;
    if (scene.switchFieldLeader(id)) {
      resetInput();
      changePreference((p) => ({ ...p, leaderId: id }));
    }
  }

  function move(): void {
    if (!field?.encounter.fieldControl) return;
    let x = stick?.x ?? 0;
    let y = stick?.y ?? 0;
    for (const key of held) {
      const direction = directions.get(key);
      if (direction) {
        x += direction[0];
        y += direction[1];
      }
    }
    const length = Math.max(1, Math.hypot(x, y));
    if ((x || y) && aim) resetAim();
    scene.moveFieldLeader(x / length, y / length);
  }

  function moveStick(event: PointerEvent): void {
    if (!stick || stick.id !== event.pointerId) return;
    const rect = joystick.getBoundingClientRect();
    const radius = rect.width * 0.32;
    const x = (event.clientX - rect.left - rect.width / 2) / radius;
    const y = (event.clientY - rect.top - rect.height / 2) / radius;
    const length = Math.hypot(x, y);
    const deadZone = (field?.controlPreferences?.joystick.deadZone ?? 16) / 100;
    const strength = Math.max(0, Math.min(1, (length - deadZone) / (1 - deadZone)));
    stick.x = length ? x / length * strength : 0;
    stick.y = length ? y / length * strength : 0;
    thumb.style.transform = `translate(${stick.x * radius}px, ${stick.y * radius}px)`;
    move();
  }

  function releaseStick(event: PointerEvent): void {
    if (event.pointerId !== stick?.id) return;
    stick = undefined;
    joystick.classList.remove('is-held');
    thumb.style.transform = '';
    move();
  }
  joystick.addEventListener('pointerdown', (event) => {
    if (stick || event.button !== 0 || !leaderId) return;
    event.preventDefault();
    joystick.setPointerCapture(event.pointerId);
    stick = { id: event.pointerId, x: 0, y: 0 };
    joystick.classList.add('is-held');
    moveStick(event);
  });
  joystick.addEventListener('pointermove', moveStick);
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    joystick.addEventListener(event, releaseStick);
  }

  function cast(skill: SkillDef): void {
    resetAim();
    if (canAimFieldSkill(skill.id)) scene.aimFieldSkill(skill.id);
    else scene.castFieldSkill(skill.id);
  }

  function setStatus(target: HTMLElement, value: string): void {
    if (target.textContent !== value) target.textContent = value;
  }

  function createTile(skill: SkillDef, key: string): Tile {
    const button = document.createElement('button');
    button.className = 'fc-skill';
    button.type = 'button';
    button.classList.toggle('is-ultimate', Boolean(skill.ultimate));
    button.classList.toggle('is-reposition', isEmergencyRetreatSkill(skill.id));
    const groundAim = canAimFieldSkill(skill.id);
    const allyAim = canAimFieldAlly(skill.id);
    const targetAim = groundAim || allyAim || needsFieldEnemy(skill.id);
    const desktopDrag = groundAim || allyAim;
    button.title = groundAim ? `${skill.name} · Tap then choose a location, or drag to aim`
      : allyAim ? `${skill.name} · Select an ally or drag onto a portrait` : skill.name;
    if (key) button.setAttribute('aria-keyshortcuts', key);
    const icon = SKILL_ICONS[skill.id];
    if (icon) {
      const image = document.createElement('img');
      image.src = icon;
      image.alt = '';
      button.append(image);
    } else {
      const label = document.createElement('span');
      label.className = 'fc-skill-label';
      label.textContent = skill.name;
      button.append(label);
    }
    const legend = document.createElement('kbd');
    legend.textContent = key;
    const status = document.createElement('small');
    const aimThumb = document.createElement('i');
    aimThumb.className = 'fc-aim-thumb';
    aimThumb.setAttribute('aria-hidden', 'true');
    button.append(legend, status, aimThumb);
    button.addEventListener('click', (event) => {
      if (!aim && button.getAttribute('aria-disabled') !== 'true'
        && (event.detail === 0 || (desktop && !desktopDrag))) cast(skill);
    });
    button.addEventListener('pointerdown', (event) => {
      if ((desktop && !desktopDrag) || aim || event.button !== 0 || button.getAttribute('aria-disabled') === 'true') return;
      button.setPointerCapture(event.pointerId);
      const rect = button.getBoundingClientRect();
      const radius = Math.max(rect.width, rect.height) / 2 + 10;
      aim = { element: button, skillId: skill.id, id: event.pointerId, x: event.clientX, y: event.clientY, radius, dragged: false };
      scene.clearAimPointer();
      scene.aimFieldSkill(skill.id);
      if (!desktop) {
        button.classList.add('is-held-aim');
        button.style.setProperty('--fc-aim-x', '0px');
        button.style.setProperty('--fc-aim-y', '0px');
        element.classList.add('is-holding-aim');
        const above = rect.top >= 70;
        const left = above ? rect.left - 30 : rect.left >= 68 ? rect.left - 60 : rect.right + 12;
        cancelAimButton.style.left = `${Math.max(8, Math.min(innerWidth - 56, left))}px`;
        cancelAimButton.style.top = `${above ? rect.top - 62 : Math.max(8, rect.top)}px`;
        cancelAimButton.hidden = false;
      }
    });
    button.addEventListener('pointermove', (event) => {
      if (aim?.id !== event.pointerId) return;
      const outsideDeadZone = Math.hypot(event.clientX - aim.x, event.clientY - aim.y) >= 12;
      aim.dragged ||= outsideDeadZone;
      if (desktop) {
        if (aim.dragged && groundAim) scene.updateAimPointer(event.clientX, event.clientY);
        return;
      }
      const offset = thumbOffset(aim, event);
      const length = Math.hypot(offset.x, offset.y);
      const scale = aim.radius / Math.max(1, length);
      const zoom = button.currentCSSZoom || 1;
      button.style.setProperty('--fc-aim-x', `${offset.x * scale / zoom}px`);
      button.style.setProperty('--fc-aim-y', `${offset.y * scale / zoom}px`);
      const cancelling = overCancel(event.clientX, event.clientY);
      cancelAimButton.classList.toggle('is-over', cancelling);
      scene.updateControllerAim(!cancelling && outsideDeadZone && targetAim ? offset : undefined);
    });
    button.addEventListener('pointerup', (event) => {
      const action = aim;
      if (!action || action.id !== event.pointerId) return;
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      const allyId = hit?.closest<HTMLElement>('[data-actor-id]')?.dataset.actorId;
      const outsideDeadZone = Math.hypot(event.clientX - action.x, event.clientY - action.y) >= 12;
      const dragged = action.dragged || outsideDeadZone;
      if (!desktop) {
        if (overCancel(event.clientX, event.clientY)) {
          resetAim();
        } else if (dragged && targetAim) {
          const selected = outsideDeadZone ? scene.controllerSkillAim(skill.id, thumbOffset(action, event)) : undefined;
          releaseAim();
          if (!(allyAim && allyId && scene.castFieldSkill(skill.id, { allyId }))
              && !(selected && scene.castFieldSkill(skill.id, selected))) resetAim();
          else scene.aimFieldSkill(null);
        } else {
          cast(skill);
        }
        return;
      }
      const overControl = hit?.closest('.field-controller, .party-skill-hud, .floating-top-hud, dialog');
      const point = dragged && groundAim && !overControl ? scene.fieldAimAt(event.clientX, event.clientY) : undefined;
      if (point) {
        releaseAim();
        scene.updateAimPointer(event.clientX, event.clientY);
        scene.castFieldSkill(skill.id, { point });
        if (event.pointerType !== 'mouse') scene.clearAimPointer();
        return;
      }
      resetAim();
      scene.clearAimPointer();
      if (dragged && allyAim && allyId) scene.castFieldSkill(skill.id, { allyId });
      else if (!dragged) cast(skill);
    });
    for (const event of ['pointercancel', 'lostpointercapture'] as const) {
      button.addEventListener(event, (e) => { if (aim?.id === e.pointerId) resetAim(); });
    }
    let toggle: HTMLButtonElement | undefined;
    if (!skill.ultimate && !isEmergencyRetreatSkill(skill.id)) {
      toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.textContent = skill.name;
      toggle.addEventListener('click', () => {
        const enabled = field?.encounter.fieldControl?.automation;
        if (!enabled) return;
        const next = !fieldSkillAutomatic(enabled, skill.id);
        changeAutomation((old) => ({ ...old, skills: { ...old.skills, [skill.id]: next } }));
      });
      skillToggles.append(toggle);
    }
    return { skill, key, button, status, toggle };
  }

  function render(next: PartySession | undefined): void {
    if (next && next.controlPreferences !== store.state.fieldControls) scene.bind(next, store.state.fieldControls);
    const control = next?.encounter.fieldControl;
    const actor = next?.encounter.actors.find((a) => a.id === control?.leaderId);
    const visible = Boolean(control && actor && !next?.defeated);
    if (field && (field !== next || leaderId !== (control?.leaderId ?? null) || !visible)) resetInput();
    if (aim && (control?.reservedSkill !== aim.skillId || next?.encounter.waveClearedAt != null
      || next?.encounter.winner != null)) resetAim();
    field = next;
    leaderId = control?.leaderId ?? null;
    element.hidden = !visible;
    if (!visible && !automation.hidden) showCombatOptions(false);
    element.classList.toggle('is-targeting', Boolean(visible && control?.reservedSkill
      && (control.reservedSkill === FIELD_BASIC_AIM || needsFieldEnemy(control.reservedSkill) || canAimFieldAlly(control.reservedSkill))));
    if (!control || !actor || !next || !visible) return;
    switchButton.disabled = !nextFieldLeader(next);
    const useDesktop = next.controlPreferences?.inputMode === 'desktop';
    if (desktop !== useDesktop) {
      resetInput();
      desktop = useDesktop;
      element.classList.toggle('is-desktop', desktop);
      attack.setAttribute('aria-keyshortcuts', desktop ? 'A' : 'Space');
      switchButton.textContent = desktop ? 'SW (`)' : 'SW';
      if (desktop) switchButton.setAttribute('aria-keyshortcuts', '`');
      else switchButton.removeAttribute('aria-keyshortcuts');
      const cycle = get('.fc-cycle');
      cycle.title = desktop ? 'Cycle targets' : 'Cycle targets (Q)';
      if (desktop) cycle.removeAttribute('aria-keyshortcuts');
      else cycle.setAttribute('aria-keyshortcuts', 'Q');
    }
    const preset = next.controlPreferences?.preset ?? 'idle';
    if (preset !== 'idle') activePreset = preset;
    if (mode.dataset.preset !== preset) {
      const { label, icon } = modes[preset];
      mode.dataset.preset = preset;
      modeIcon.src = icon;
      setStatus(modeCaption, label);
      mode.setAttribute('aria-label', `Combat mode: ${label}`);
      mode.title = `Combat mode: ${label} · Click to cycle · Right-click, hold, or press ↓ for options`;
    }
    const stickPrefs = next.controlPreferences?.joystick;
    if (stickPrefs) {
      const size = String(stickPrefs.size / 100);
      const opacity = String(stickPrefs.opacity / 100);
      if (element.style.getPropertyValue('--fc-stick-scale') !== size) element.style.setProperty('--fc-stick-scale', size);
      if (joystick.style.opacity !== opacity) joystick.style.opacity = opacity;
      for (const { key } of stickOptions) {
        const slider = stickSettings.querySelector<HTMLInputElement>(`[data-stick="${key}"]`)!;
        if (slider !== document.activeElement && slider.value !== String(stickPrefs[key])) slider.value = String(stickPrefs[key]);
      }
    }
    const skills = (actor.skillStates ?? []).flatMap(({ skillId }) => {
      const skill = SKILL_BY_ID[skillId];
      return skill?.enabled && (skill.kind === 'active' || isEmergencyRetreatSkill(skillId)) ? [skill] : [];
    });
    const signature = [desktop, actor.id, ...skills.map(({ id }) => id)].join('|');
    if (signature !== skillSignature) {
      if (aim) resetAim();
      skillSignature = signature;
      skillToggles.replaceChildren();
      let slot = 0;
      tiles = skills.map((skill) => {
        const position = isEmergencyRetreatSkill(skill.id) ? 'E' : String(++slot);
        const key = desktop && position !== 'E' ? 'QWR'[slot - 1] : skill.ultimate ? 'R' : position;
        const tile = createTile(skill, key);
        tile.button.dataset.slot = position;
        return tile;
      });
      skillList.replaceChildren(...tiles.map(({ button }) => button));
    }
    const icon = actor.basicSkillId ? SKILL_ICONS[actor.basicSkillId] : undefined;
    if ((icon ?? '') !== basicSignature) {
      basicSignature = icon ?? '';
      const badge = get('.fc-attack span');
      badge.replaceChildren();
      if (icon) {
        const image = document.createElement('img');
        image.src = icon;
        image.alt = '';
        badge.append(image);
      }
    }
    for (const tile of tiles) {
      const skill = tile.skill;
      const auto = fieldSkillAutomatic(control.automation, skill.id);
      const state = fieldSkillAvailability(next.encounter, actor, skill.id);
      const reserved = control.reservedSkill === skill.id;
      const label = reserved ? 'Aiming' : typeof state === 'number' ? `${(Math.ceil(state / 100) / 10).toFixed(1)}s`
        : state || (auto ? 'Auto' : '');
      setStatus(tile.status, label);
      tile.button.setAttribute('aria-disabled', String(Boolean(state)));
      tile.button.setAttribute('aria-label', [skill.name, label].filter(Boolean).join(', '));
      tile.button.classList.toggle('is-aiming', reserved);
      tile.button.classList.toggle('is-cooling', typeof state === 'number');
      tile.toggle?.setAttribute('aria-pressed', String(auto));
    }
    const attackKey = desktop ? 'A' : 'Space';
    const aimingBasic = control.reservedSkill === FIELD_BASIC_AIM;
    const continuous = desktop && next.controlPreferences?.continuousAttack !== false;
    const recovering = actor.attack !== null || actor.cooldownMs > 0;
    attack.classList.toggle('is-aiming', aimingBasic);
    attack.classList.toggle('is-continuous', continuous);
    attack.classList.toggle('is-cooling', !aimingBasic && recovering);
    attack.title = desktop
      ? `Attack (A) · Right-click to toggle continuous attack (${continuous ? 'On' : 'Off'})`
      : 'Attack (Space)';
    setStatus(get('.fc-attack small'), aimingBasic ? 'Aiming' : actor.attack ? 'Attacking' : recovering ? 'Recovery' : control.automation.basic ? 'Auto ' + attackKey : attackKey);
    const targetButton = get<HTMLButtonElement>('.fc-cycle');
    targetButton.setAttribute('aria-pressed', String(Boolean(control.targetId)));
    setStatus(targetButton, control.targetId ? 'Locked' : 'Target');
    clearButton.disabled = !control.moveRoute && !control.targetId && !scene.selectedMonster && !control.reservedSkill && !control.attackPersist && !next.encounter.queuedSkills.some(q => q.actorId === leaderId);
    const aiming = aim && !desktop ? 'Drag to aim · Release on × to cancel' : control.reservedSkill
      ? control.reservedSkill === FIELD_BASIC_AIM ? 'Select an enemy · Esc to cancel'
        : canAimFieldAlly(control.reservedSkill) ? 'Select an ally or portrait · Esc to cancel'
          : needsFieldEnemy(control.reservedSkill) ? 'Select an enemy · Esc to cancel'
            : 'Choose location · Esc to cancel'
      : '';
    const groundAim = control.reservedSkill && canAimFieldSkill(control.reservedSkill);
    setStatus(feedback, saveFeedback || (groundAim ? control.feedback : '') || aiming
      || scene.groundCastFeedback() || control.feedback);
    for (const key of automationKeys) {
      controls.querySelector(`[data-auto="${key}"]`)?.setAttribute('aria-pressed', String(control.automation[key]));
    }
  }

  for (const key of automationKeys) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.auto = key;
    button.textContent = automationLabels[key];
    button.addEventListener('click', () => {
      const auto = field?.encounter.fieldControl?.automation;
      if (auto) changeAutomation((old) => ({ ...old, [key]: !auto[key] }));
    });
    controls.append(button);
  }
  for (const { key, name, min, max } of stickOptions) {
    const label = document.createElement('label');
    label.append(name);
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = String(min);
    slider.max = String(max);
    slider.dataset.stick = key;
    slider.addEventListener('change', () => {
      const value = slider.valueAsNumber;
      changePreference((p) => ({ ...p, joystick: { ...p.joystick, [key]: value } }));
    });
    label.append(slider);
    stickSettings.append(label);
  }
  mode.addEventListener('click', (event) => {
    if (modeWasHeld && event.detail > 0) return;
    resetInput();
    showCombatOptions(false);
    changePreference((p) => ({ ...p, preset: modes[p.preset].next }));
  });
  mode.addEventListener('pointerdown', (event) => {
    modeWasHeld = false;
    if (event.pointerType === 'mouse' || event.button !== 0) return;
    modeHold = setTimeout(() => {
      modeHold = undefined;
      modeWasHeld = true;
      if (!element.hidden) showCombatOptions(true);
    }, 500);
  });
  for (const event of ['pointerup', 'pointercancel', 'pointerleave']) mode.addEventListener(event, stopModeHold);
  mode.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    if (modeHold !== undefined) modeWasHeld = true;
    stopModeHold();
    showCombatOptions(modeWasHeld || automation.hidden);
  });
  mode.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowDown') return;
    event.preventDefault();
    showCombatOptions(true);
    automation.querySelector('button')?.focus();
  });
  document.addEventListener('pointerdown', (event) => {
    if (!automation.hidden && event.target instanceof Node && !mode.contains(event.target) && !automation.contains(event.target)) {
      showCombatOptions(false);
    }
  });
  get('.fc-cycle').addEventListener('click', () => scene.cycleFieldTarget());
  function cancel(): void {
    resetAim();
    if (desktop) scene.clearFieldControls();
    else scene.cancelFieldSkill();
  }
  clearButton.addEventListener('click', () => {
    cancel();
    scene.clearFieldTarget();
  });
  window.addEventListener('contextmenu', event => {
    if (element.hidden || !(event.target instanceof HTMLCanvasElement)) return;
    event.preventDefault();
    cancel();
  });
  attack.addEventListener('click', () => {
    if (desktop) {
      resetAim();
      scene.aimFieldBasic();
      return;
    }
    scene.fieldBasicAttack();
  });
  attack.addEventListener('contextmenu', (event) => {
    if (!desktop || !field) return;
    event.preventDefault();
    event.stopPropagation();
    changePreference((p) => ({ ...p, continuousAttack: p.continuousAttack === false }));
  });

  function canUseKeys(event: KeyboardEvent): boolean {
    if (!field || element.hidden || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return false;
    const target = event.target instanceof HTMLElement ? event.target : null;
    return !target?.closest('input, textarea, select, [contenteditable], [role="textbox"]')
      && !document.querySelector('dialog[open]');
  }
  window.addEventListener('keydown', (event) => {
    if (!canUseKeys(event)) return;
    if (event.code === 'Escape' && !automation.hidden) {
      showCombatOptions(false);
      mode.focus();
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (desktop && ['KeyA', 'KeyQ', 'KeyW', 'KeyR', 'KeyE', 'Backquote'].includes(event.code)) {
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;
      if (event.code === 'KeyA') attack.click();
      else if (event.code === 'Backquote') switchButton.click();
      else {
        const tile = tiles.find(item => item.key === event.code.slice(3));
        if (tile && tile.button.getAttribute('aria-disabled') !== 'true') {
          releaseAim();
          scene.castFieldHotkey(tile.skill.id);
        }
      }
      return;
    }
    if (!desktop && directions.has(event.code) && !(event.code === 'ArrowDown' && event.target === mode)) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) {
        held.add(event.code);
        move();
      }
      return;
    }
    if (event.repeat) return;
    if (event.shiftKey && /^Digit[1-6]$/.test(event.code)) {
      const party = field ? fieldParty(field) : [];
      const actor = party[Number(event.code.at(-1)) - 1];
      if (actor && actor.hp > 0) selectLeader(actor.id);
    } else if (event.code === 'Space' && !(event.target instanceof HTMLElement && event.target.closest('button, a'))) {
      scene.fieldBasicAttack();
    } else if (event.code === 'KeyQ') {
      scene.cycleFieldTarget();
    } else if (event.code === 'KeyG') {
      resetInput();
      changePreference((p) => ({ ...p, preset: p.preset === 'idle' ? activePreset : 'idle' }));
    } else if (event.code === 'Escape' && !clearButton.disabled) {
      clearButton.click();
    } else {
      const key = event.key.toUpperCase();
      const tile = tiles.find((item) => item.key === key);
      if (!tile || tile.button.getAttribute('aria-disabled') === 'true') return;
      cast(tile.skill);
    }
    event.preventDefault();
    event.stopPropagation();
  }, true);
  window.addEventListener('keyup', (event) => {
    if (held.delete(event.code)) move();
  });
  window.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || !field || element.hidden || aim) return;
    if (event.target instanceof HTMLCanvasElement) scene.updateAimPointer(event.clientX, event.clientY);
    else scene.clearAimPointer();
  });
  document.addEventListener('pointerleave', () => { if (!aim) scene.clearAimPointer(); });
  window.addEventListener('blur', resetInput);
  window.addEventListener('resize', () => { if (aim) resetAim(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) resetInput(); });
  if (Capacitor.isNativePlatform()) {
    void App.addListener('appStateChange', ({ isActive }) => { if (!isActive) resetInput(); });
  }
  document.addEventListener('focusin', (event) => {
    if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable], dialog')) resetInput();
  });
  return { element, render, selectLeader: (id: string) => selectLeader(id, true) };
}
