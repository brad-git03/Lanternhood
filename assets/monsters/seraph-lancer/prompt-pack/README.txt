MONSTER PROMPT PACK: Seraph Lancer (seraph-lancer)
Biome: Holy Astral Temple (astral-temple) | Cell: 72x72

1. Generate assets using Nano Banana (or Astra GPT 6.3 as fallback):
   - Step A: Run 01-turnaround-prompt.md with style-reference-sheet.png attached.
             Save as: assets/monsters/seraph-lancer/source/turnaround.png (144x144)
   - Step B: Run the action prompts with BOTH style-reference-sheet.png and
             source/turnaround.png attached. Save as:
               assets/monsters/seraph-lancer/source/idle.png (6 cols x 2 rows = 432x144)
               assets/monsters/seraph-lancer/source/walk.png (8 cols x 2 rows = 576x144)
               assets/monsters/seraph-lancer/source/attack.png (10 cols x 2 rows = 720x144)
               assets/monsters/seraph-lancer/source/death.png (8 cols x 2 rows = 576x144)

2. Pack & normalize into crisp game-ready 4-dir sheets + QA preview:
   python tools/monster_pipeline.py pack seraph-lancer
   

3. Open assets/monsters/seraph-lancer/qa-preview.html in your browser to inspect
   all clips side-by-side against Crypt Skeleton and Earthliar!
