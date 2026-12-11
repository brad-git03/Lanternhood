const byId = (id) => document.getElementById(id);
const dialog = byId('equipped-preview');
const skill = byId('equipped-skill');
const pause = byId('equipped-pause');
const replay = byId('equipped-replay');
const status = byId('equipped-status');
const combatClasses = new Set([
  'warden', 'wizard', 'priest', 'bard', 'merchant', 'rogue', 'ninja', 'brawler',
  'crusader', 'gunner', 'reaper', 'dragoon', 'samurai', 'archer',
]);
let demo;
let source;
let request = 0;
let ready = false;

export function combatClass(id) {
  if (id === 'lantern-warden' || id === 'crimson-knight') return 'warden';
  return combatClasses.has(id) ? id : undefined;
}

export function poseAction(pose) {
  return pose.skillClip ?? pose.bardSkillClip ?? pose.merchantSkillClip ?? pose.rogueSkillClip
    ?? pose.ninjaSkillClip ?? pose.brawlerSkillClip ?? pose.crusaderSkillClip ?? pose.gunnerSkillClip
    ?? pose.reaperSkillClip ?? pose.dragoonSkillClip ?? pose.samuraiAction ?? pose.action;
}

function play() {
  pause.textContent = 'Pause';
  demo.select({
    classId: combatClass(source.classId),
    guardSkin: source.classId === 'crimson-knight',
    skillId: skill.value,
    weaponId: source.weaponId === 'default' ? undefined : source.weaponId,
    weaponFrame: source.weaponFrame,
  }, true);
}

async function open(getSource) {
  const token = ++request;
  source = getSource();
  const classId = combatClass(source.classId);
  if (!classId) return;
  byId('equipped-name').textContent = source.label;
  skill.replaceChildren();
  skill.disabled = pause.disabled = replay.disabled = true;
  status.textContent = 'Loading combat animations…';
  dialog.showModal();
  try {
    const [{ SkillDemoView }, { skillsForTroop }, { hasSkillDemo }] = await Promise.all([
      import('../src/game/SkillDemoView.ts'),
      import('../src/sim/skills.ts'),
      import('../src/sim/encounter.ts'),
    ]);
    if (token !== request || !dialog.open) return;
    const moves = skillsForTroop(classId).filter((move) => move.enabled && hasSkillDemo(move.id));
    if (!moves.length) {
      status.textContent = 'This character has no playable skill demos.';
      return;
    }
    skill.replaceChildren(...moves.map((move) => new Option(move.name, move.id)));
    const action = source.preferred;
    const preferred = moves.find((move) => move.id === classId + '-' + action
      || move.id.startsWith(classId + '-' + action + '-'));
    skill.value = (preferred ?? moves.find((move) => move.kind === 'basic') ?? moves[0]).id;
    const start = () => {
      if (!dialog.open || !source || !skill.options.length) return;
      skill.disabled = pause.disabled = replay.disabled = false;
      status.textContent = source.note ?? '';
      play();
    };
    if (!demo) {
      demo = new SkillDemoView(byId('equipped-stage'), undefined, () => { ready = true; start(); });
    } else if (ready) {
      start();
    }
  } catch (error) {
    if (token === request) status.textContent = 'Could not start the preview. ' + error.message;
  }
}

export function bindEquippedPreview(button, getSource) {
  button.addEventListener('click', () => open(getSource));
}

skill.onchange = replay.onclick = play;
pause.onclick = () => {
  const paused = pause.textContent === 'Pause';
  demo.setPaused(paused);
  pause.textContent = paused ? 'Play' : 'Pause';
};
dialog.addEventListener('close', () => {
  if (dialog.open) return;
  ++request;
  demo?.select(undefined);
  source = undefined;
});
