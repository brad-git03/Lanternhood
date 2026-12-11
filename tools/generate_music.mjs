// Generates background music with the ElevenLabs Music API.
//
//   node tools/generate_music.mjs lanternhold          # one track
//   node tools/generate_music.mjs --all                 # every track in prompts.json
//   node tools/generate_music.mjs lanternhold --force   # overwrite an existing file
//
// Prompts and lengths live in assets/music/prompts.json. Each track is saved as
// assets/music/<name>.mp3, which the game picks up automatically (src/game/audio.ts).
// Set ELEVENLABS_API_KEY in your shell first. Every run spends ElevenLabs credits.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MUSIC_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'music');
const API = 'https://api.elevenlabs.io/v1/music?output_format=mp3_44100_192';

const args = process.argv.slice(2);
const force = args.includes('--force');
const prompts = JSON.parse(readFileSync(join(MUSIC_DIR, 'prompts.json'), 'utf8'));
const names = args.includes('--all') ? Object.keys(prompts) : args.filter((a) => !a.startsWith('--'));

if (!names.length) {
  console.error(`Usage: node tools/generate_music.mjs <track...> | --all [--force]\nTracks: ${Object.keys(prompts).join(', ')}`);
  process.exit(1);
}
const key = process.env.ELEVENLABS_API_KEY;
if (!key) {
  console.error('Set ELEVENLABS_API_KEY in this shell first.');
  process.exit(1);
}

let failed = false;
for (const name of names) {
  const track = prompts[name];
  if (!track) { console.error(`Unknown track "${name}".`); failed = true; continue; }
  const out = join(MUSIC_DIR, `${name}.mp3`);
  if (existsSync(out) && !force) { console.log(`${name}: ${out} exists, skipping (use --force to replace).`); continue; }

  console.log(`${name}: generating ${Math.round(track.lengthMs / 1000)} s…`);
  const res = await fetch(API, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: track.prompt,
      music_length_ms: track.lengthMs,
      model_id: track.model ?? 'music_v1',
      force_instrumental: true,
    }),
  });
  if (!res.ok) {
    console.error(`${name}: HTTP ${res.status} ${await res.text()}`);
    failed = true;
    continue;
  }
  const bytes = Buffer.from(await res.arrayBuffer());
  writeFileSync(out, bytes);
  console.log(`${name}: saved ${out} (${(bytes.length / 1024 / 1024).toFixed(1)} MB)`);
}
process.exit(failed ? 1 : 0);
