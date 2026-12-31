MONSTER PROMPT PACK: Kharok, the Sunscarred Colossus (kharok)
Biome: Wild Bosses (steppe) | Cell: 96x96

1. Generate assets using Nano Banana (or Astra GPT 6.3 as fallback):
   - Step A: Run 01-turnaround-prompt.md with style-reference-sheet.png attached.
             Save as: assets/monsters/kharok/source/turnaround.png (192x192)
   - Step B: Run the action prompts with BOTH style-reference-sheet.png and
             source/turnaround.png attached. Save as:
               assets/monsters/kharok/source/idle.png (6 cols x 2 rows = 576x192)
               assets/monsters/kharok/source/walk.png (8 cols x 2 rows = 768x192)
               assets/monsters/kharok/source/attack.png (10 cols x 2 rows = 960x192)
               assets/monsters/kharok/source/cast.png (8 cols x 2 rows = 768x192)
               assets/monsters/kharok/source/death.png (10 cols x 2 rows = 960x192)

2. Pack & normalize into crisp game-ready 4-dir sheets + QA preview:
   python tools/monster_pipeline.py pack kharok
   (Existing legacy boss sheets & manifest will be auto-backed up to backup-legacy/ first!)

3. Open assets/monsters/kharok/qa-preview.html in your browser to inspect
   all clips side-by-side against Crypt Skeleton and Earthliar!
