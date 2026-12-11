// Interface sounds (SOUND_EFFECTS.md section 7) and builder sounds (section 7, "Home and town builder").
// Clicks and windows are caught once for the whole HTML HUD; rewards, purchases and upgrades are
// read from save changes, so every screen that changes progression gets its sound without wiring
// each button by hand.
import { sound } from '../game/audio';
import type { ProgressionStore } from '../game/save';
import type { Progression } from '../sim/progression';
import type { Location } from './overworld';

/** Music track per map, named after its file in assets/music (prompts in assets/music/prompts.json). */
const MUSIC: Partial<Record<Location, string>> = {
  home: 'emberstead',
  town: 'lanternhold',
  steppetown: 'steppetown',
  steppe: 'steppe',
  forest: 'forest',
  fields: 'fields',
  mirewood: 'mirewood',
  crypt: 'crypt',
  bossraid: 'crypt',
  dummytest: 'fields',
  battlearena: 'fields',
};

export function musicFor(where: Location): string | null {
  return MUSIC[where] ?? null;
}

/** Buttons with their own sound; everything else gets the soft click. `data-sfx="none"` stays silent. */
const BUTTON_CUES: Record<string, string> = {
  'select-start': 'ui_level-select',
};

export function installUiSounds(store: ProgressionStore): void {
  document.addEventListener('click', (event) => {
    const button = (event.target as Element | null)?.closest?.('button');
    if (!button || button.disabled) return;
    const own = button.dataset.sfx;
    if (own === 'none') return;
    if (own) { sound.ui(own); return; }
    if (button.id === 'pause') {
      // Pressed state flips after this capture listener, so read the state being left.
      sound.ui(button.getAttribute('aria-pressed') === 'true' ? 'ui_resume' : 'ui_pause');
      return;
    }
    if (BUTTON_CUES[button.id]) { sound.ui(BUTTON_CUES[button.id]); return; }
    if (button.getAttribute('role') === 'tab' || button.closest('[role="tablist"]')) { sound.ui('ui_tab-switch'); return; }
    sound.ui('ui_button-click');
  }, { capture: true });

  // Every native <dialog> window opens and closes with a page sound.
  const proto = HTMLDialogElement.prototype;
  const showModal = proto.showModal;
  const show = proto.show;
  const close = proto.close;
  proto.showModal = function patchedShowModal(this: HTMLDialogElement) {
    if (!this.open) sound.ui('ui_modal-open');
    return showModal.call(this);
  };
  proto.show = function patchedShow(this: HTMLDialogElement) {
    if (!this.open) sound.ui('ui_modal-open');
    return show.call(this);
  };
  proto.close = function patchedClose(this: HTMLDialogElement, returnValue?: string) {
    if (this.open) sound.ui('ui_modal-close');
    return close.call(this, returnValue);
  };

  // A refused commit (not enough Marks or crystals, a locked level) gets the soft "nope".
  const commit = store.commit.bind(store);
  store.commit = ((op: Parameters<typeof commit>[0]) => commit(op).then((res) => {
    if (!res.ok && 'reason' in res && res.reason !== 'already-seeded') sound.ui('ui_error');
    return res;
  })) as typeof store.commit;

  let prev: Progression | null = null;
  store.onChange((p) => {
    sound.setLevels(p.sound);
    if (prev) playProgressionCues(prev, p);
    prev = p;
  });
  prev = store.state;
  sound.setLevels(store.state.sound);
}

function playProgressionCues(a: Progression, b: Progression): void {
  const crystals = (p: Progression) => p.materials.cyanCrystal + p.materials.purpleCrystal;
  const levels = (p: Progression) => Object.values(p.skillLevels).reduce((s, v) => s + v, 0);
  const spentPoints = (p: Progression) => Object.values(p.attributes).reduce((s, v) => s + v, 0);
  const hired = (p: Progression) => Object.values(p.hiredTroops).reduce((s, v) => s + v, 0);
  const marksDown = b.marks < a.marks;
  const manualsBought = (['exp', 'drop'] as const).some((kind) => {
    const before = a.manuals[kind];
    const after = b.manuals[kind];
    return after && (before?.tier !== after.tier || after.remainingMs > before.remainingMs);
  });

  if (b.level > a.level) sound.ui('ui_level-up');
  else if (b.xp !== a.xp && marksDown) sound.ui('ui_train');
  if (levels(b) > levels(a)) sound.ui('ui_skill-upgrade');
  else if (crystals(b) > crystals(a)) sound.ui('ui_crystal-gain');
  if (spentPoints(b) > spentPoints(a)) sound.ui('ui_stat-point');
  if (b.marks > a.marks) sound.ui('ui_marks-gain');
  if (b.cryptHighestCleared > a.cryptHighestCleared) sound.play('ui_level-unlock', { category: 'ui', delay: 0.6 });
  if (JSON.stringify(b.equipped) !== JSON.stringify(a.equipped)) sound.ui('ui_equip');
  // A Lantern Rite summon plays its own cues; a buy chime here would give the result away.
  const summoned = b.gacha.summons !== a.gacha.summons;
  if ((hired(b) > hired(a) && !summoned) || (marksDown && !summoned && (manualsBought || JSON.stringify(b.items) !== JSON.stringify(a.items) || JSON.stringify(b.town.goods) !== JSON.stringify(a.town.goods)))) sound.ui('ui_buy');

  if (b.home !== a.home) {
    if (b.home.lots.length > a.home.lots.length) sound.ui('build_expand');
    else if (b.home.pieces.length > a.home.pieces.length) sound.ui('build_place');
    else if (b.home.pieces.length < a.home.pieces.length) sound.ui('build_remove');
    else if (JSON.stringify(b.home.pieces) !== JSON.stringify(a.home.pieces)) sound.ui('build_move');
  }
  if (b.town.customLayout !== a.town.customLayout && JSON.stringify(b.town.customLayout) !== JSON.stringify(a.town.customLayout)) {
    sound.ui('build_place');
  }
}
