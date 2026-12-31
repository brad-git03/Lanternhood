MONSTER PROMPT PACK: Skarr, the Glacial Monarch (skarr)
Biome: Wild Bosses (frostveil) | Cell: 180x180

1. Generate assets using Nano Banana (or Astra GPT 6.3 as fallback):
   - Step A: Run 01-turnaround-prompt.md with style-reference-sheet.png attached.
             Save as: assets/monsters/skarr/source/turnaround.png (360x360)
   - Step B: Run the action prompts with BOTH style-reference-sheet.png and
             source/turnaround.png attached. Save as:
               assets/monsters/skarr/source/idle.png (6 cols x 2 rows = 1080x360)
               assets/monsters/skarr/source/walk.png (8 cols x 2 rows = 1440x360)
               assets/monsters/skarr/source/hurt.png (4 cols x 2 rows = 720x360)
               assets/monsters/skarr/source/attack.png (10 cols x 2 rows = 1800x360)
               assets/monsters/skarr/source/cast.png (8 cols x 2 rows = 1440x360)
               assets/monsters/skarr/source/death.png (10 cols x 2 rows = 1800x360)

2. Pack & normalize into crisp game-ready 4-dir sheets + QA preview:
   python tools/monster_pipeline.py pack skarr
   (Existing legacy boss sheets & manifest will be auto-backed up to backup-legacy/ first!)

3. Open assets/monsters/skarr/qa-preview.html in your browser to inspect
   all clips side-by-side against Crypt Skeleton and Earthliar!
