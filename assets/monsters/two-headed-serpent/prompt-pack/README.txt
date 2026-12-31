MONSTER PROMPT PACK: Basilisk (two-headed-serpent)
Biome: Wild Bosses (fields) | Cell: 96x96

1. Generate assets using Nano Banana (or Astra GPT 6.3 as fallback):
   - Step A: Run 01-turnaround-prompt.md with style-reference-sheet.png attached.
             Save as: assets/monsters/two-headed-serpent/source/turnaround.png (192x192)
   - Step B: Run the action prompts with BOTH style-reference-sheet.png and
             source/turnaround.png attached. Save as:
               assets/monsters/two-headed-serpent/source/idle.png (6 cols x 2 rows = 576x192)
               assets/monsters/two-headed-serpent/source/walk.png (8 cols x 2 rows = 768x192)
               assets/monsters/two-headed-serpent/source/attack.png (10 cols x 2 rows = 960x192)
               assets/monsters/two-headed-serpent/source/cast.png (8 cols x 2 rows = 768x192)
               assets/monsters/two-headed-serpent/source/death.png (10 cols x 2 rows = 960x192)

2. Pack & normalize into crisp game-ready 4-dir sheets + QA preview:
   python tools/monster_pipeline.py pack two-headed-serpent
   (Existing legacy boss sheets & manifest will be auto-backed up to backup-legacy/ first!)

3. Open assets/monsters/two-headed-serpent/qa-preview.html in your browser to inspect
   all clips side-by-side against Crypt Skeleton and Earthliar!
