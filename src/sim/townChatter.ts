// Ambient town chatter: idle characters in Lanternhold, Steppe Town and Frostveil Town pair up,
// walk next to each other, trade a few speech bubbles and sometimes show off a skill.
// Purely visual: it moves walkers and picks lines, and never touches progression or combat.
// No Phaser; the scene renders bubbles and runs the isolated skill demo (createSkillDemo).
import type { Direction } from './clips';
import { hasSkillDemo, type LiveClassId } from './encounter';
import { facingFromGridDelta, type GridPoint } from './iso';
import { advanceWalker, routeWalker, type OverworldMap, type Walker } from './overworld';
import { nextRandom } from './rng';
import { cellCenter, cellKey, cellOf, inBounds, type Cell } from './room';
import { SKILLS, SKILL_BY_ID } from './skills';

export type ChatMapId = 'town' | 'steppetown' | 'frostveiltown';
export const CHAT_MAPS: readonly ChatMapId[] = ['town', 'steppetown', 'frostveiltown'];
export const isChatMap = (id: string): id is ChatMapId => (CHAT_MAPS as readonly string[]).includes(id);

/** Provisional pacing. */
export const CHATTER = {
  maxConversations: 2,
  /** Delay before the first conversation after entering town. */
  firstDelayMs: 2500,
  /** Gap between conversation starts, random in [min, max]. */
  startGapMinMs: 5000,
  startGapMaxMs: 9000,
  /** A character rests this long after a conversation before joining another. */
  personalCooldownMs: 18_000,
  /** Partners must be at most this many tiles apart (Manhattan) to pair. */
  pairRange: 9,
  /** Give up walking over after this long. */
  approachTimeoutMs: 9000,
  /** Chance a conversation becomes a skill showcase (requirement: 30–40%). */
  showcaseChance: 0.35,
  walkPace: 1.6,
  /** Pause between turning to face and the first line. */
  greetMs: 350,
  showcaseLeadMs: 250,
  showcaseMs: 3000,
  longShowcaseMs: 4400,
} as const;

/** Skills that move the performer around; the town demo keeps them on their tile. */
const MOVING_SKILLS = new Set([
  'archer-quickstep', 'ninja-smoke-veil', 'rogue-shadow-step', 'gunner-backstep-shot', 'warden-shielded-lunge',
  'brawler-comet-drive', 'rogue-backstab', 'samurai-crimson-iaido', 'fencer-piercing-lunge',
  // Riposte only fires in answer to an enemy swing.
  'fencer-riposte',
]);
const LONG_SKILLS = new Set(['wizard-storm-rain', 'wizard-meteor-storm', 'archer-skyfall-arrowstorm', 'reaper-crimson-eclipse']);
/** Characters who chat but never show off a combat skill. */
const NON_COMBATANTS = new Set(['merchant']);

export interface ChatParticipant {
  /** Stable id (the scene uses `party-1`, `folk-3`, ...). */
  id: string;
  /** Class id for lines and skill demos (`warden`, `wizard`, ...). */
  classId: string;
  walker: Walker;
  /** Off-duty townsfolk: their spot. They walk back to it after chatting. */
  home?: Cell;
}

export type ChatLineKind = 'speech' | 'emote' | 'sparkle';
export interface ChatLine {
  /** 0: initiator, 1: partner. */
  speaker: 0 | 1;
  text: string;
  kind: ChatLineKind;
  ms: number;
}

export interface ChatShowcase {
  performer: 0 | 1;
  skillId: string;
  /** Unit grid axis the demo aims along: away from the watcher. */
  aim: { gx: number; gy: number };
  durationMs: number;
  /** Lines after the showcase (reactions from the watcher). */
  reactions: ChatLine[];
}

export type ChatPhase = 'approach' | 'greet' | 'talk' | 'showcase' | 'react';

export interface Conversation {
  id: number;
  ids: [string, string];
  phase: ChatPhase;
  phaseMs: number;
  lines: ChatLine[];
  line: number;
  showcase?: ChatShowcase;
}

export interface ChatterState {
  rng: number;
  nextId: number;
  untilNextMs: number;
  conversations: Conversation[];
  /** Per-character rest after a conversation. */
  rest: Map<string, number>;
  /** Townsfolk walking back to their spots. */
  returning: Set<string>;
}

export function createChatter(seed: number): ChatterState {
  return { rng: seed >>> 0, nextId: 1, untilNextMs: CHATTER.firstDelayMs, conversations: [], rest: new Map(), returning: new Set() };
}

/** Drop every conversation and returning walk (map change, raid, party change). */
export function resetChatter(state: ChatterState): void {
  state.conversations = [];
  state.rest.clear();
  state.returning.clear();
  state.untilNextMs = CHATTER.firstDelayMs;
}

function roll(state: ChatterState): number {
  const r = nextRandom(state.rng);
  state.rng = r.state;
  return r.value;
}
const pick = <T>(state: ChatterState, items: readonly T[]): T => items[Math.floor(roll(state) * items.length)];

/** True while the chatter owns this walker (the scene skips its usual roaming). */
export function isChatting(state: ChatterState, id: string): boolean {
  return state.returning.has(id) || state.conversations.some((c) => c.ids.includes(id));
}

export interface ChatBubble {
  conversation: number;
  speakerId: string;
  text: string;
  kind: ChatLineKind;
  /** 0..1 progress through the line, for pop-in. */
  progress: number;
}

/** The bubble each active conversation shows right now. */
export function activeBubbles(state: ChatterState): ChatBubble[] {
  const out: ChatBubble[] = [];
  for (const c of state.conversations) {
    const lines = c.phase === 'talk' ? c.lines : c.phase === 'react' ? c.showcase?.reactions ?? [] : [];
    const line = lines[c.line];
    if (line) out.push({ conversation: c.id, speakerId: c.ids[line.speaker], text: line.text, kind: line.kind, progress: Math.min(1, c.phaseMs / line.ms) });
    if (c.phase === 'showcase' && c.showcase && c.phaseMs > CHATTER.showcaseLeadMs + 600) {
      // The watcher reacts while the skill plays.
      out.push({ conversation: c.id, speakerId: c.ids[c.showcase.performer === 0 ? 1 : 0], text: '!', kind: 'emote', progress: 1 });
    }
  }
  return out;
}

/** The skill a class shows off in town, or null for non-combatants and classes without a demo. */
export function pickShowcaseSkill(classId: string, random: () => number): string | null {
  if (NON_COMBATANTS.has(classId)) return null;
  const own = SKILLS.filter((s) => s.troopId === classId && s.enabled && hasSkillDemo(s.id) && !MOVING_SKILLS.has(s.id));
  const actives = own.filter((s) => s.kind === 'active');
  if (actives.length) return actives[Math.floor(random() * actives.length)].id;
  // Fall back to the basic attack or cast.
  return own.find((s) => s.kind === 'basic')?.id ?? null;
}

export const showcaseDurationMs = (skillId: string) => LONG_SKILLS.has(skillId) ? CHATTER.longShowcaseMs : CHATTER.showcaseMs;

const LIVE_CLASSES = new Set<string>(['warden', 'wizard', 'priest', 'bard', 'merchant', 'rogue', 'ninja', 'brawler', 'crusader', 'gunner', 'reaper', 'dragoon', 'samurai', 'alchemist', 'aegis-sage', 'archer', 'fencer']);
export const asLiveClass = (classId: string): LiveClassId | null => (LIVE_CLASSES.has(classId) ? classId as LiveClassId : null);

// ---------------------------------------------------------------- dialogue

const CLASS_LINES: Record<string, readonly string[]> = {
  warden: ['My lantern never goes out.', 'Kept the wick trimmed all night.', 'The crypt is quieter with a light in it.', 'Copper sword, fresh edge.'],
  wizard: ['I smell ozone. Storm coming?', 'Read three grimoires before breakfast.', 'My wand is still warm.', 'Fire solves most problems.'],
  priest: ['Bless your boots, friend.', 'Bring me your bruises.', 'I mended six scrapes today.', 'Light keeps the grave quiet.'],
  bard: ['I wrote a verse about you!', 'Hum along, it is catchy.', 'My lute needs new strings.', 'Every hero needs a song.'],
  merchant: ['Fine goods, fair prices!', 'Grave Marks spend twice here.', 'Business is good today.', 'Never pay full price, friend.'],
  rogue: ['Did you hear that? No?', 'Hands where I can see them.', 'Shadows are comfy.', 'I only borrow things.'],
  ninja: ['...', 'Silent steps, sharp stars.', 'I was here the whole time.', 'Shuriken polished. All forty.'],
  brawler: ['Fists ready!', 'Did a hundred push-ups.', 'Wanna spar later?', 'Wraps are tight today.'],
  crusader: ['Faith and a good shield.', 'Stand firm, stand true.', 'My mace is blessed twice.', 'Order before rest.'],
  gunner: ['Powder is dry. Good.', 'Cleaned the carbine twice.', 'Smell that? Black powder.', 'One shot, one bell ring.'],
  reaper: ['The harvest is near.', 'Do not mind the scythe.', 'Everyone meets me eventually.', 'Crimson suits me.'],
  dragoon: ['High ground wins battles.', 'Keep the halberd oiled.', 'Nothing outruns a Skyward Leap.', 'Steel wings, steady lance.'],
  'aegis-sage': ['Keep close when the ground lights up.', 'My grimoire keeps its own counsel.'],
  fencer: ['Footwork first. The blade follows.', 'Three touches, then the opening.'],
  alchemist: ['Mind the fumes.', 'Never drink the purple one.', 'Every flask has a purpose.', 'Science, with a little sparkle.'],
  samurai: ['Two blades, one breath.', 'Steel remembers discipline.', 'Wait for the opening.', 'Crimson Iaido ends the duel.'],
  archer: ['Wind is calm. Perfect.', 'Fletched new arrows today.', 'I can hit a bell at 80 paces.', 'Eyes on the rooftops.'],
};

const SKILL_TEASE: Record<string, readonly string[]> = {
  'warden-tempered-strike': ['Feel the heat of a tempered blade!'],
  'warden-sweeping-cut': ['One sweep clears the room. Watch!'],
  'warden-moon-slice': ['Moon Slice. Step back a bit.'],
  'warden-lantern-flare': ['Look into the lantern... Flare!'],
  'wizard-storm-rain': ['Want to see Storm Rain? Watch!', 'Clouds, gather!'],
  'wizard-meteor-storm': ['Meteor Storm. Cover your ears!'],
  'wizard-firebolt': ['Firebolt! Quicker than a fireball.'],
  'wizard-frost-nova': ['Brr... Frost Nova!'],
  'wizard-ignite': ['A little spark, that is all.'],
  'priest-mend': ['Hold still, let me Mend that.'],
  'priest-blessing': ['Blessing for the whole party!'],
  'priest-purifying-light': ['Purifying Light, just for you.'],
  'priest-consecrated-nova': ['Hallowed ground, coming up!'],
  'bard-battle-song': ['A Battle Song for you!'],
  'bard-resonant-chord': ['Listen to this chord!'],
  'bard-tempo-break': ['Out of rhythm, out of time!'],
  'rogue-fan-of-knives': ['Fan of Knives. Do not blink.'],
  'rogue-venom-coating': ['Two daggers, one venomous finish.'],
  'ninja-shuriken-fan': ['Shuriken Fan!'],
  'ninja-shadow-clone-technique': ['Two shadows. One strike.'],
  'ninja-thunder-seal': ['Thunder Seal set. Watch the spark.'],
  'brawler-spinning-kick': ['Spinning Kick! Hiyah!'],
  'brawler-flurry-of-blows': ['Flurry of Blows, watch my fists!'],
  'crusader-judgement-smite': ['Judgement Smite!'],
  'crusader-sanctified-bastion': ['Stand within the light.'],
  'crusader-guardians-covenant': ['Stay close. My shield takes the blow.'],
  'gunner-buckshot-blast': ['Buckshot Blast! Stand back!'],
  'gunner-trigger-rush': ['Trigger Rush! Watch the barrel glow!'],
  'gunner-deadeye-cannon': ['Locked on. Deadeye Cannon!'],
  'archer-skyfall-arrowstorm': ['Skyfall Arrowstorm over the rooftops!'],
  'archer-horizon-piercer': ['Horizon Piercer. Through four targets!'],
  'archer-predators-tether': ['Predator\'s Tether — nowhere to run.'],
  'reaper-blood-harvest': ['Blood Harvest... just a taste.'],
  'reaper-crimson-eclipse': ['Behold, Crimson Eclipse.'],
  'dragoon-skyward-leap': ['Watch the skies! Skyward Leap!'],
  'dragoon-dragonrend-sweep': ['Dragonrend Sweep — clear the ring!'],
  'samurai-triple-slash': ['Triple Slash — three breaths, one cut!'],
  'samurai-crimson-iaido': ['Crimson Iaido!'],
  'alchemist-miasma-pool': ['Hold your breath — Miasma Pool!'],
  'alchemist-volatile-flask': ['Volatile Flask, coming through!'],
  'fencer-en-garde': ['En garde! Ready your blade.'],
};

const MAP_LINES: Record<ChatMapId, readonly string[]> = {
  town: ['The river sounds lovely today.', 'Herbs are growing fast south of the bridge.', 'Lanternhold feels safe tonight.', 'Did you try the well water?', 'The watchtowers look sharp.'],
  steppetown: ['This sun could cook an egg.', 'Sand in my boots again.', 'The oasis palms are so green.', 'Saffron smells wonderful here.', 'Quarry dust everywhere!'],
  frostveiltown: ['My nose is frozen.', 'The braziers are a blessing.', 'Snow on every roof!', 'The pond froze solid.', 'Hot cider at the plaza?'],
};

const CASUAL_OPENERS = ['Hey there!', 'Fine day, isn\'t it?', 'Busy morning?', 'Heard any news?', 'Long time no see!', 'Taking a break?'];
const CASUAL_REPLIES = ['Same old, same old.', 'Ha, you bet.', 'Could be worse!', 'Just stretching my legs.', 'Tell me about it.', 'Not bad at all.'];
const CLOSERS = ['See you around.', 'Catch you later!', 'Stay safe out there.', 'Back to it, then.'];
const SHOWCASE_LEADS = ['Want to see something?', 'Watch this!', 'Been practising. Look!'];
const PRAISE = ['Amazing!', 'Wow, so cool!', 'Bravo!', 'Teach me that!', 'Incredible!', 'Show-off!'];

function lineMs(text: string): number {
  return Math.round(Math.min(3200, Math.max(1500, 1100 + text.length * 45)));
}
const say = (speaker: 0 | 1, text: string, kind: ChatLineKind = 'speech'): ChatLine => ({ speaker, text, kind, ms: kind === 'speech' ? lineMs(text) : 900 });

/** Build a 2–4 line exchange, plus an optional showcase with reactions. */
export function scriptConversation(
  state: ChatterState, mapId: ChatMapId, classes: [string, string], showcaseSkill: { performer: 0 | 1; skillId: string } | null,
): { lines: ChatLine[]; showcase?: Omit<ChatShowcase, 'aim'> } {
  const opener = (speaker: 0 | 1) => {
    const r = roll(state);
    const own = CLASS_LINES[classes[speaker]];
    if (r < 0.4 && own) return pick(state, own);
    if (r < 0.75) return pick(state, MAP_LINES[mapId]);
    return pick(state, CASUAL_OPENERS);
  };
  if (showcaseSkill) {
    const { performer, skillId } = showcaseSkill;
    const watcher: 0 | 1 = performer === 0 ? 1 : 0;
    const lines = [say(0, opener(0)), say(1, pick(state, CASUAL_REPLIES))];
    const tease = SKILL_TEASE[skillId] ?? [`Watch my ${SKILL_BY_ID[skillId]?.name ?? 'move'}!`];
    if (roll(state) < 0.5) lines.push(say(performer, pick(state, SHOWCASE_LEADS)));
    lines.push(say(performer, pick(state, tease)));
    return {
      lines: lines.slice(0, 4),
      showcase: {
        performer, skillId, durationMs: showcaseDurationMs(skillId),
        reactions: [say(watcher, '✦', 'sparkle'), say(watcher, pick(state, PRAISE)), ...(roll(state) < 0.5 ? [say(performer, 'Thanks!')] : [])],
      },
    };
  }
  const lines = [say(0, opener(0)), say(1, roll(state) < 0.5 ? pick(state, CASUAL_REPLIES) : opener(1))];
  const extra = Math.floor(roll(state) * 3); // 0..2 more lines → 2–4 total
  if (extra >= 1) lines.push(say(0, opener(0)));
  if (extra >= 2) lines.push(say(1, pick(state, CLOSERS)));
  return { lines };
}

// ---------------------------------------------------------------- stepping

export interface ChatterContext {
  mapId: string;
  map: OverworldMap;
  participants: readonly ChatParticipant[];
  /** Other walkers that block conversation spots (the player-controlled leader). */
  obstacles?: readonly GridPoint[];
  /** False during raids, guild wars, or off town maps; ends conversations at once. */
  enabled: boolean;
}

const manhattan = (a: GridPoint, b: GridPoint) => Math.abs(a.gx - b.gx) + Math.abs(a.gy - b.gy);
const AXES: readonly Cell[] = [{ gx: 1, gy: 0 }, { gx: -1, gy: 0 }, { gx: 0, gy: 1 }, { gx: 0, gy: -1 }];

function walkable(map: OverworldMap, c: Cell): boolean {
  return inBounds(map.grid, c) && !map.props.has(cellKey(c));
}

/** Stop a walker after the tile it is stepping onto. */
function halt(w: Walker): void {
  w.route = w.route.slice(0, 1);
}

function face(w: Walker, toward: GridPoint): void {
  w.facing = facingFromGridDelta(toward.gx - w.pos.gx, toward.gy - w.pos.gy, w.facing) as Direction;
}

function available(state: ChatterState, p: ChatParticipant): boolean {
  return !isChatting(state, p.id) && !(state.rest.get(p.id)! > 0);
}

function endConversation(state: ChatterState, c: Conversation, byId: Map<string, ChatParticipant>, map: OverworldMap): void {
  state.conversations = state.conversations.filter((x) => x !== c);
  for (const id of c.ids) {
    state.rest.set(id, CHATTER.personalCooldownMs);
    const p = byId.get(id);
    if (!p) continue;
    p.walker.walkMs = 0;
    p.walker.restMs = 600 + roll(state) * 1500;
    if (p.home) {
      const here = cellOf(p.walker.pos);
      if (here.gx !== p.home.gx || here.gy !== p.home.gy) {
        p.walker.pace = CHATTER.walkPace;
        if (routeWalker(p.walker, map, p.home)) state.returning.add(id);
      }
    }
  }
}

/** A free walkable cell next to `partner`, nearest to `from`, not taken by anyone else. */
function meetingCell(map: OverworldMap, partner: GridPoint, from: GridPoint, taken: Set<string>): Cell | null {
  const pc = cellOf(partner);
  let best: Cell | null = null;
  let bestD = Infinity;
  for (const a of AXES) {
    const c = { gx: pc.gx + a.gx, gy: pc.gy + a.gy };
    if (!walkable(map, c) || taken.has(cellKey(c))) continue;
    const d = manhattan(cellCenter(c.gx, c.gy), from);
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}

function tryStart(state: ChatterState, ctx: ChatterContext): boolean {
  const mapId = ctx.mapId as ChatMapId;
  const free = ctx.participants.filter((p) => available(state, p));
  if (free.length < 2) return false;
  const initiator = pick(state, free);
  const partners = free
    .filter((p) => p !== initiator && manhattan(p.walker.pos, initiator.walker.pos) <= CHATTER.pairRange)
    .sort((a, b) => manhattan(a.walker.pos, initiator.walker.pos) - manhattan(b.walker.pos, initiator.walker.pos));
  const partner = partners[0];
  if (!partner) return false;
  const taken = new Set<string>();
  for (const p of ctx.participants) if (p !== initiator) taken.add(cellKey(cellOf(p.walker.route.at(-1) ?? p.walker.pos)));
  for (const o of ctx.obstacles ?? []) taken.add(cellKey(cellOf(o)));
  const spot = meetingCell(ctx.map, partner.walker.pos, initiator.walker.pos, taken);
  if (!spot) return false;
  const here = cellOf(initiator.walker.pos);
  if (here.gx !== spot.gx || here.gy !== spot.gy) {
    initiator.walker.route = [];
    if (!routeWalker(initiator.walker, ctx.map, spot)) return false;
    if (initiator.walker.pace <= 0) initiator.walker.pace = CHATTER.walkPace;
  }
  halt(partner.walker);

  const classes: [string, string] = [initiator.classId, partner.classId];
  let showcase: { performer: 0 | 1; skillId: string } | null = null;
  if (roll(state) < CHATTER.showcaseChance) {
    const order: (0 | 1)[] = roll(state) < 0.7 ? [0, 1] : [1, 0];
    for (const who of order) {
      const skillId = pickShowcaseSkill(classes[who], () => roll(state));
      if (skillId) { showcase = { performer: who, skillId }; break; }
    }
  }
  const script = scriptConversation(state, mapId, classes, showcase);
  state.conversations.push({
    id: state.nextId++, ids: [initiator.id, partner.id], phase: 'approach', phaseMs: 0, lines: script.lines, line: 0,
    ...(script.showcase ? { showcase: { ...script.showcase, aim: { gx: 1, gy: 0 } } } : {}),
  });
  return true;
}

/** Aim the demo along the grid axis that points most away from the watcher. */
function aimAway(performer: GridPoint, watcher: GridPoint): { gx: number; gy: number } {
  const dx = performer.gx - watcher.gx;
  const dy = performer.gy - watcher.gy;
  if (Math.abs(dx) >= Math.abs(dy)) return { gx: dx >= 0 ? 1 : -1, gy: 0 };
  return { gx: 0, gy: dy >= 0 ? 1 : -1 };
}

/** Advance chatter by `dt` ms. Moves walkers it owns; the scene roams everyone else. */
export function stepChatter(state: ChatterState, ctx: ChatterContext, dt: number): void {
  const byId = new Map(ctx.participants.map((p) => [p.id, p]));
  if (!ctx.enabled || !isChatMap(ctx.mapId)) {
    if (state.conversations.length || state.returning.size) resetChatter(state);
    return;
  }
  for (const [id, ms] of state.rest) {
    if (ms - dt <= 0) state.rest.delete(id);
    else state.rest.set(id, ms - dt);
  }
  // Townsfolk walking home.
  for (const id of [...state.returning]) {
    const p = byId.get(id);
    if (!p) { state.returning.delete(id); continue; }
    advanceWalker(p.walker, dt);
    if (!p.walker.route.length) {
      state.returning.delete(id);
      p.walker.facing = p.walker.facing === 'nw' || p.walker.facing === 'ne' ? 'se' : p.walker.facing;
    }
  }

  for (const c of [...state.conversations]) {
    const a = byId.get(c.ids[0]);
    const b = byId.get(c.ids[1]);
    if (!a || !b) {
      // Someone left (party change): end without stranding the other.
      endConversation(state, c, byId, ctx.map);
      continue;
    }
    c.phaseMs += dt;
    const [wa, wb] = [a.walker, b.walker];
    switch (c.phase) {
      case 'approach': {
        advanceWalker(wa, dt);
        if (wb.route.length) advanceWalker(wb, dt);
        if (!wa.route.length && !wb.route.length) {
          wa.walkMs = 0;
          wb.walkMs = 0;
          face(wa, wb.pos);
          face(wb, wa.pos);
          c.phase = 'greet';
          c.phaseMs = 0;
        } else if (c.phaseMs > CHATTER.approachTimeoutMs) {
          endConversation(state, c, byId, ctx.map);
        } else if (manhattan(wa.pos, wb.pos) < 3) {
          face(wb, wa.pos);
        }
        break;
      }
      case 'greet':
        if (c.phaseMs >= CHATTER.greetMs) { c.phase = 'talk'; c.phaseMs = 0; c.line = 0; }
        break;
      case 'talk': {
        const line = c.lines[c.line];
        if (line && c.phaseMs < line.ms) break;
        c.line++;
        c.phaseMs = 0;
        if (c.line < c.lines.length) break;
        if (c.showcase) {
          const performer = c.showcase.performer === 0 ? a : b;
          const watcher = c.showcase.performer === 0 ? b : a;
          c.showcase.aim = aimAway(performer.walker.pos, watcher.walker.pos);
          face(performer.walker, { gx: performer.walker.pos.gx + c.showcase.aim.gx, gy: performer.walker.pos.gy + c.showcase.aim.gy });
          c.phase = 'showcase';
          c.line = 0;
        } else {
          endConversation(state, c, byId, ctx.map);
        }
        break;
      }
      case 'showcase':
        if (c.phaseMs >= c.showcase!.durationMs) {
          const performer = c.showcase!.performer === 0 ? a : b;
          const watcher = c.showcase!.performer === 0 ? b : a;
          face(performer.walker, watcher.walker.pos);
          c.phase = 'react';
          c.phaseMs = 0;
          c.line = 0;
        }
        break;
      case 'react': {
        const lines = c.showcase!.reactions;
        const line = lines[c.line];
        if (line && c.phaseMs < line.ms) break;
        c.line++;
        c.phaseMs = 0;
        if (c.line >= lines.length) endConversation(state, c, byId, ctx.map);
        break;
      }
    }
  }

  state.untilNextMs -= dt;
  if (state.untilNextMs <= 0 && state.conversations.length < CHATTER.maxConversations) {
    const started = tryStart(state, ctx);
    state.untilNextMs = started
      ? CHATTER.startGapMinMs + roll(state) * (CHATTER.startGapMaxMs - CHATTER.startGapMinMs)
      : 1500;
  }
}
