MONSTER PROMPT PACK: Vaelthorn, the Antlered Gloam (vaelthorn)
Biome: Wild Bosses (forest) | Cell: 144x144

1. Generate assets using Nano Banana (or Astra GPT 6.3 as fallback):
   - Step A: Run 01-turnaround-prompt.md with style-reference-sheet.png attached.
             Save as: assets/monsters/vaelthorn/source/turnaround.png (288x288)
   - Step B: Run the action prompts with BOTH style-reference-sheet.png and
             source/turnaround.png attached. Save as:
               assets/monsters/vaelthorn/source/idle.png (6 cols x 2 rows = 864x288)
               assets/monsters/vaelthorn/source/walk.png (8 cols x 2 rows = 1152x288)
               assets/monsters/vaelthorn/source/attack.png (10 cols x 2 rows = 1440x288)
               assets/monsters/vaelthorn/source/cast.png (8 cols x 2 rows = 1152x288)
               assets/monsters/vaelthorn/source/death.png (10 cols x 2 rows = 1440x288)

2. Pack & normalize into crisp game-ready 4-dir sheets + QA preview:
   python tools/monster_pipeline.py pack vaelthorn
   (Existing legacy boss sheets & manifest will be auto-backed up to backup-legacy/ first!)

3. Open assets/monsters/vaelthorn/qa-preview.html in your browser to inspect
   all clips side-by-side against Crypt Skeleton and Earthliar!
