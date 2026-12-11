// Generates sound effects with the ElevenLabs Sound Effects API.
//
//   node tools/generate_sfx.mjs hero_sage_gold-dart          # one cue
//   node tools/generate_sfx.mjs --all                        # every cue in sfx-prompts.json
//   node tools/generate_sfx.mjs hero_sage_* --takes 3        # wildcard, three takes per cue
//   node tools/generate_sfx.mjs --all --dry-run              # print the plan, call nothing
//   node tools/generate_sfx.mjs hero_sage_gold-dart --force  # regenerate an existing cue
//
// Prompts and durations live in assets/sounds/sfx-prompts.json. Each take is saved as
// assets/sounds/<folder>/<cue>_<NN>.mp3, which the game loads automatically (src/game/audio.ts
// picks one take at random per play). The placeholder files a cue replaces (any other
// <cue>_<NN>.wav/.mp3/.ogg) move to assets/sounds-replaced/, outside the game's sound folder,
// so you can restore them by moving them back.
// Set ELEVENLABS_API_KEY in your shell first. Every take spends ElevenLabs credits.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOUNDS = join(ROOT, 'assets', 'sounds');
const REPLACED = join(ROOT, 'assets', 'sounds-replaced');
const API = 'https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const force = flag('--force');
const dryRun = flag('--dry-run');
const takes = Math.max(1, Math.min(5, Number(option('--takes', '1')) || 1));
const influence = Number(option('--influence', '0.5'));

const raw = JSON.parse(readFileSync(join(SOUNDS, 'sfx-prompts.json'), 'utf8'));
const style = raw._style ?? '';
const prompts = Object.fromEntries(Object.entries(raw).filter(([k]) => !k.startsWith('_')));

const positional = args.filter((a, i) => !a.startsWith('--') && !['--takes', '--influence'].includes(args[i - 1]));
const matches = (pattern) => {
  if (!pattern.includes('*')) return prompts[pattern] ? [pattern] : [];
  const re = new RegExp(`^${pattern.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`);
  return Object.keys(prompts).filter((k) => re.test(k));
};
const names = flag('--all') ? Object.keys(prompts) : [...new Set(positional.flatMap((p) => {
  const found = matches(p);
  if (!found.length) console.error(`No cue matches "${p}".`);
  return found;
}))];

if (!names.length) {
  console.error(`Usage: node tools/generate_sfx.mjs <cue|pattern...> | --all [--takes N] [--force] [--dry-run] [--influence 0-1]\nCues: ${Object.keys(prompts).join(', ')}`);
  process.exit(1);
}
const key = process.env.ELEVENLABS_API_KEY;
if (!key && !dryRun) {
  console.error('Set ELEVENLABS_API_KEY in this shell first (or add --dry-run).');
  process.exit(1);
}

const takeName = (cue, n) => `${cue}_${String(n).padStart(2, '0')}`;

/** Move the cue's existing files that this run doesn't own out of the game's sound folder. */
function retireOldTakes(folder, cue) {
  const dir = join(SOUNDS, folder);
  const pattern = new RegExp(`^${cue.replace(/[.+?^${}()|[\]\\]/g, '\\$&')}_\\d+\\.(mp3|wav|ogg)$`);
  for (const file of readdirSync(dir)) {
    if (!pattern.test(file)) continue;
    mkdirSync(join(REPLACED, folder), { recursive: true });
    let target = join(REPLACED, folder, file);
    if (existsSync(target)) target = join(REPLACED, folder, `${Date.now()}-${file}`);
    renameSync(join(dir, file), target);
    console.log(`  moved old ${folder}/${file} → assets/sounds-replaced/${folder}/`);
  }
}

let failed = false;
let credits = 0;
for (const cue of names) {
  const { folder, prompt, duration } = prompts[cue];
  const dir = join(SOUNDS, folder);
  const first = join(dir, `${takeName(cue, 1)}.mp3`);
  if (existsSync(first) && !force) { console.log(`${cue}: already generated, skipping (use --force to replace).`); continue; }
  const seconds = Math.max(0.5, Math.min(30, duration));
  const text = style ? `${prompt}. ${style}` : prompt;
  if (dryRun) { console.log(`${cue}: ${takes} × ${seconds}s → ${folder}/  "${prompt}"`); continue; }

  const results = [];
  for (let n = 1; n <= takes; n++) {
    console.log(`${cue}: generating take ${n}/${takes} (${seconds} s)…`);
    const res = await fetch(API, {
      method: 'POST',
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, duration_seconds: seconds, prompt_influence: influence }),
    });
    if (!res.ok) {
      console.error(`${cue}: HTTP ${res.status} ${await res.text()}`);
      failed = true;
      break;
    }
    const cost = Number(res.headers.get('character-cost'));
    if (cost) credits += cost;
    results.push(Buffer.from(await res.arrayBuffer()));
  }
  // Only replace the old sound once every take arrived, so a failed run never leaves a cue silent.
  if (results.length !== takes) continue;
  retireOldTakes(folder, cue);
  results.forEach((bytes, i) => {
    const out = join(dir, `${takeName(cue, i + 1)}.mp3`);
    writeFileSync(out, bytes);
    console.log(`  saved ${folder}/${takeName(cue, i + 1)}.mp3 (${(bytes.length / 1024).toFixed(0)} KB)`);
  });
}
if (credits) console.log(`Credits used (reported): ${credits}`);
process.exit(failed ? 1 : 0);
