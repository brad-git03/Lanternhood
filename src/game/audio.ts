// Sound engine for every cue in SOUND_EFFECTS.md. Files live in assets/sounds/<folder>/<cue>_<NN>.mp3 (or .wav/.ogg);
// a cue with several numbered takes picks one at random (never the same twice in a row) with a
// slight pitch change, so repeated hits don't sound robotic.
//
// Web Audio, independent of Phaser, so the HTML HUD and every scene share one mixer:
// master → { world (combat, workers), music, ui }. Browsers block audio until the first
// click or key press, so the context starts on that gesture. Nothing plays while the tab is hidden.

const FILES = import.meta.glob<string>('../../assets/sounds/**/*_[0-9][0-9].{mp3,wav,ogg}', { eager: true, import: 'default', query: '?url' });
/** Background music, one looping track per file: assets/music/<track>.mp3 (tools/generate_music.mjs). */
const MUSIC_FILES = import.meta.glob<string>('../../assets/music/*.{mp3,wav,ogg}', { eager: true, import: 'default', query: '?url' });
const MUSIC: Map<string, string> = new Map(
  Object.entries(MUSIC_FILES).map(([path, url]) => [path.split('/').pop()!.replace(/\.(mp3|wav|ogg)$/, ''), url]),
);
/** Only files named after a cue load; loose files dropped into the folder (e.g. `ef_hit2.wav`) are ignored. */
const CUE_FILE = /^(?:hero|monster|combat|battle|worker|ui|raid|build|step)_[a-z0-9-]+(?:_[a-z0-9-]+)*_\d+$/;

export type SoundCategory = 'world' | 'ui';

export interface PlayOptions {
  category?: SoundCategory;
  /** Extra gain on top of the cue's own level (1 = as authored). */
  volume?: number;
  /** Playback rate multiplier before the random variation (0.85 deepens a boss). */
  rate?: number;
  /** Seconds from now. */
  delay?: number;
}

/** Relative levels: frequent basics sit lower than rare skills (SOUND_EFFECTS.md, "Level"). */
const LEVELS: Record<string, number> = {
  'combat_hit-flesh': 0.35, 'combat_hit-bone': 0.4, 'combat_hit-armor': 0.35, 'combat_hit-slime': 0.4,
  'combat_projectile-fizzle': 0.35, 'hero_ninja_bleed-tick': 0.35, 'monster_bat_flap': 0.3,
  'hero_warden_sword-swing': 0.55, 'hero_warden_sword-hit': 0.6, 'hero_wizard_fireball-cast': 0.55,
  'hero_wizard_fireball-impact': 0.55, 'hero_priest_spark-cast': 0.55, 'hero_priest_spark-impact': 0.55,
  'hero_bard_sound-wave': 0.55, 'hero_bard_sound-wave-impact': 0.45, 'hero_merchant_axe-swing': 0.55,
  'hero_merchant_axe-hit': 0.6, 'hero_rogue_dagger-slash': 0.55, 'hero_ninja_shuriken-throw': 0.5,
  'hero_ninja_shuriken-hit': 0.5, 'hero_brawler_punch': 0.5, 'hero_crusader_mace-strike': 0.6,
  'hero_gunner_carbine-shot': 0.55, 'hero_gunner_bullet-hit': 0.45, 'hero_merchant_appraise-spark': 0.4,
  'monster_skeleton_swipe': 0.55, 'monster_zombie_attack': 0.55, 'monster_slime_attack': 0.55,
  'monster_bat_attack': 0.5, 'monster_earthlime_attack': 0.55, 'monster_earthliar_attack': 0.5,
  'monster_treant_attack': 0.55, 'hero_wizard_channel': 0.55, 'worker_miner_pick-hit': 0.6,
  'worker_farmer_chop': 0.5, 'worker_farmer_plant': 0.45, 'worker_item-collect': 0.5,
  'raid_hall-hit': 0.5, 'ui_button-click': 0.6, 'ui_tab-switch': 0.6,
};

/** At most this many copies of one cue overlap, and repeats closer than MIN_GAP_MS merge. */
const MAX_PER_CUE = 3;
const MIN_GAP_MS = 45;
const BASIC_MIN_GAP_MS = 70;
const RAPID_DUCK_WINDOW_MS = 280;
/** Cap on simultaneous world voices, so a ten-troop brawl stays readable. */
const MAX_WORLD_VOICES = 14;
const MUSIC_LEVEL = 0.6;

const CRISP_STING_PREFIXES = ['battle_', 'ui_'];

/**
 * Pick a randomized playback-rate multiplier for a cue, avoiding landing right next to the
 * previous pitch so consecutive combat hits never sound mechanical. UI & battle stings stay crisp.
 */
export function rollPitchMultiplier(
  cue: string,
  category: SoundCategory,
  takeCount: number,
  lastPitch: number | undefined,
  rand: () => number = Math.random,
): number {
  if (category === 'ui' || CRISP_STING_PREFIXES.some((p) => cue.startsWith(p))) return 1;
  const halfSpread = takeCount > 1 ? 0.08 : 0.11;
  const minDelta = halfSpread * 0.55;
  let candidate = 1 + (rand() * 2 - 1) * halfSpread;
  if (lastPitch !== undefined) {
    for (let i = 0; i < 4 && Math.abs(candidate - lastPitch) < minDelta; i++) {
      candidate = 1 + (rand() * 2 - 1) * halfSpread;
    }
    if (Math.abs(candidate - lastPitch) < minDelta) {
      const dir = lastPitch >= 1 ? -1 : 1;
      candidate = Math.max(1 - halfSpread, Math.min(1 + halfSpread, lastPitch + dir * minDelta));
    }
  }
  return candidate;
}

/** Subtle gain jitter (±10%) plus gentle ducking when a frequent basic cue repeats rapidly. */
export function rollGainVariation(
  category: SoundCategory,
  isFrequent: boolean,
  gapMs: number,
  rand: () => number = Math.random,
): number {
  if (category === 'ui') return 1;
  const jitter = 1 + (rand() * 2 - 1) * 0.1;
  const duck = isFrequent && gapMs < RAPID_DUCK_WINDOW_MS
    ? 0.72 + 0.28 * Math.max(0, gapMs / RAPID_DUCK_WINDOW_MS)
    : 1;
  return jitter * duck;
}

export interface SoundLevels { master: number; effects: number; music: number; ui: number; muted: boolean }

function buildBank(): Map<string, string[]> {
  const bank = new Map<string, string[]>();
  for (const [path, url] of Object.entries(FILES)) {
    const name = path.split('/').pop()!.replace(/\.(mp3|wav|ogg)$/, '');
    if (!CUE_FILE.test(name)) continue;
    const cue = name.replace(/_\d+$/, '');
    if (!bank.has(cue)) bank.set(cue, []);
    bank.get(cue)!.push(url);
  }
  for (const list of bank.values()) list.sort();
  return bank;
}

interface Decoded { buffer: AudioBuffer; offset: number }

/** A looping music bed that crossfades when its track changes. */
interface LoopSlot {
  group: 'music';
  level: number;
  fade: number;
  wanted: string | null;
  current: { id: string; source: AudioBufferSourceNode | null; gain: GainNode | null } | null;
}

class SoundEngine {
  readonly bank = buildBank();
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private groups: Record<SoundCategory | 'music', GainNode> | null = null;
  private decoded = new Map<string, Decoded>();
  private loading = new Map<string, Promise<Decoded | null>>();
  private lastPick = new Map<string, number>();
  private lastPitch = new Map<string, number>();
  private lastPlayAt = new Map<string, number>();
  private active = new Map<string, number>();
  private worldVoices = 0;
  private levels: SoundLevels = { master: 80, effects: 100, music: 60, ui: 70, muted: false };
  private music: LoopSlot = { group: 'music', level: MUSIC_LEVEL, fade: 1.5, wanted: null, current: null };
  /** Every play request, for browser checks (`window.__lantern.sound.log`). */
  readonly log: { cue: string; at: number; played: boolean }[] = [];

  constructor() {
    if (typeof window === 'undefined') return;
    const unlock = () => this.unlock();
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend();
      else void this.ctx.resume();
    });
  }

  has(cue: string): boolean {
    return this.bank.has(cue);
  }

  get unlocked(): boolean {
    return this.ctx?.state === 'running';
  }

  setLevels(levels: SoundLevels): void {
    this.levels = { ...levels };
    this.applyLevels();
  }

  /** Start audio on the first user gesture, then decode every cue in the background. */
  unlock(): void {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.groups = { world: this.ctx.createGain(), music: this.ctx.createGain(), ui: this.ctx.createGain() };
      this.groups.world.connect(this.master);
      this.groups.music.connect(this.master);
      this.groups.ui.connect(this.master);
      this.applyLevels();
      void this.preloadCore();
    }
    if (this.ctx.state === 'suspended' && !document.hidden) void this.ctx.resume();
    const slot = this.music;
    if (slot.wanted && !slot.current) this.setLoop(slot, slot.wanted, MUSIC.get(slot.wanted));
  }

  play(cue: string, opts: PlayOptions = {}): void {
    const urls = this.bank.get(cue);
    const ctx = this.ctx;
    const category = opts.category ?? 'world';
    const entry = { cue, at: performance.now(), played: false };
    this.log.push(entry);
    if (this.log.length > 400) this.log.splice(0, this.log.length - 400);
    if (!urls || !ctx || !this.groups || ctx.state !== 'running' || this.levels.muted || document.hidden) return;
    const now = performance.now();
    const isFrequent = category === 'world' && cue in LEVELS;
    const gapMs = now - (this.lastPlayAt.get(cue) ?? -1e9);
    const minGap = isFrequent ? BASIC_MIN_GAP_MS : MIN_GAP_MS;
    if (!opts.delay && gapMs < minGap) return;
    if ((this.active.get(cue) ?? 0) >= MAX_PER_CUE) return;
    // Only the frequent cues (those with a reduced level) yield to the voice cap; skills, deaths
    // and wave stings always sound.
    if (isFrequent && this.worldVoices >= MAX_WORLD_VOICES) return;

    let pick = Math.floor(Math.random() * urls.length);
    if (urls.length > 1 && pick === this.lastPick.get(cue)) pick = (pick + 1) % urls.length;
    const url = urls[pick];
    const sound = this.decoded.get(url);
    if (!sound) {
      // Load requested take first, and lazily warm sibling takes for next playback.
      void this.load(url);
      for (const alt of urls) if (alt !== url) void this.load(alt);
      return;
    }
    this.lastPick.set(cue, pick);
    this.lastPlayAt.set(cue, now);

    const source = ctx.createBufferSource();
    source.buffer = sound.buffer;
    const pitchMul = rollPitchMultiplier(cue, category, urls.length, this.lastPitch.get(cue));
    this.lastPitch.set(cue, pitchMul);
    source.playbackRate.value = (opts.rate ?? 1) * pitchMul;
    const gain = ctx.createGain();
    const gainVar = rollGainVariation(category, isFrequent, gapMs);
    gain.gain.value = (LEVELS[cue] ?? 0.8) * (opts.volume ?? 1) * gainVar;
    source.connect(gain).connect(this.groups[category]);
    this.active.set(cue, (this.active.get(cue) ?? 0) + 1);
    if (category === 'world') this.worldVoices++;
    source.onended = () => {
      this.active.set(cue, Math.max(0, (this.active.get(cue) ?? 1) - 1));
      if (category === 'world') this.worldVoices = Math.max(0, this.worldVoices - 1);
      gain.disconnect();
    };
    source.start(ctx.currentTime + (opts.delay ?? 0), sound.offset);
    entry.played = true;
  }

  ui(cue: string, volume = 1): void {
    this.play(cue, { category: 'ui', volume });
  }

  /** Loop one music track (a file name in assets/music), crossfading from the previous one. */
  setMusic(track: string | null): void {
    this.setLoop(this.music, track, track ? MUSIC.get(track) : undefined);
  }

  get musicTrack(): string | null {
    return this.music.current?.source ? this.music.current.id : null;
  }

  private setLoop(slot: LoopSlot, id: string | null, url: string | undefined): void {
    slot.wanted = id;
    const ctx = this.ctx;
    if (!ctx || !this.groups) return;
    if (slot.current?.id === id && slot.current.source) return;
    const old = slot.current;
    if (old?.gain && old.source) {
      const t = ctx.currentTime;
      old.gain.gain.setTargetAtTime(0, t, 0.4);
      old.source.stop(t + 2);
    }
    slot.current = null;
    if (!id || !url) return;
    slot.current = { id, source: null, gain: null };
    void this.load(url).then((sound) => {
      if (!sound || !this.ctx || !this.groups || slot.current?.id !== id || slot.current.source) return;
      const source = this.ctx.createBufferSource();
      source.buffer = sound.buffer;
      source.loop = true;
      // Generated tracks often start and end on a beat of silence; loop only the audible part
      // so the seam doesn't drop out.
      const [loopStart, loopEnd] = audibleSpan(sound.buffer);
      source.loopStart = loopStart;
      source.loopEnd = loopEnd;
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(slot.level, this.ctx.currentTime, slot.fade);
      source.connect(gain).connect(this.groups[slot.group]);
      source.start(0, loopStart);
      slot.current = { id, source, gain };
    });
  }

  private applyLevels(): void {
    if (!this.master || !this.groups || !this.ctx) return;
    const t = this.ctx.currentTime;
    const { master, effects, music, ui, muted } = this.levels;
    this.master.gain.setTargetAtTime(muted ? 0 : (master / 100) ** 2, t, 0.02);
    this.groups.world.gain.setTargetAtTime((effects / 100) ** 2, t, 0.02);
    this.groups.music.gain.setTargetAtTime((music / 100) ** 2, t, 0.02);
    this.groups.ui.gain.setTargetAtTime((ui / 100) ** 2, t, 0.02);
  }

  /** Preload only core UI and frequent combat hit cues; hero/monster/boss cues load lazily on first use. */
  private async preloadCore(): Promise<void> {
    const urls = [...this.bank.entries()]
      .filter(([cue]) => cue.startsWith('ui_') || cue.startsWith('combat_'))
      .flatMap(([, list]) => list);
    let next = 0;
    const worker = async () => {
      while (next < urls.length) await this.load(urls[next++]);
    };
    await Promise.all(Array.from({ length: 2 }, worker));
  }

  private load(url: string): Promise<Decoded | null> {
    const done = this.decoded.get(url);
    if (done) return Promise.resolve(done);
    let pending = this.loading.get(url);
    if (!pending && this.ctx) {
      const ctx = this.ctx;
      pending = fetch(url)
        .then((r) => r.arrayBuffer())
        .then((data) => ctx.decodeAudioData(data))
        .then((buffer) => {
          const sound = { buffer, offset: leadingSilence(buffer, url) };
          this.decoded.set(url, sound);
          return sound;
        })
        .catch(() => null);
      this.loading.set(url, pending);
    }
    return pending ?? Promise.resolve(null);
  }
}

/**
 * Seconds of near-silence before the sound starts. The game triggers each cue on its exact frame,
 * so generated files that begin with a gap would play late. Music keeps its start untouched.
 */
function leadingSilence(buffer: AudioBuffer, url: string): number {
  if (url.includes('/music/')) return 0;
  const data = buffer.getChannelData(0);
  const limit = Math.min(data.length, Math.floor(buffer.sampleRate * 0.4));
  for (let i = 0; i < limit; i++) {
    if (Math.abs(data[i]) > 0.02) return Math.max(0, i / buffer.sampleRate - 0.004);
  }
  return 0;
}

/** Start and end (seconds) of the audible part of a buffer, ignoring near-silence at either end. */
function audibleSpan(buffer: AudioBuffer): [number, number] {
  const data = buffer.getChannelData(0);
  const threshold = 0.004;
  let first = 0;
  let last = data.length - 1;
  while (first < last && Math.abs(data[first]) < threshold) first++;
  while (last > first && Math.abs(data[last]) < threshold) last--;
  if (last - first < buffer.sampleRate) return [0, buffer.duration];
  return [first / buffer.sampleRate, (last + 1) / buffer.sampleRate];
}

export const sound = new SoundEngine();
