MONSTER PROMPT PACK: Coral Myrmidon (coral-myrmidon)
Biome: Cursed Atlantis (cursed-atlantis) | Cell: 72x72

1. Generate assets using Nano Banana (or Astra GPT 6.3 as fallback):
   - Step A: Run 01-turnaround-prompt.md with style-reference-sheet.png attached.
             Save as: assets/monsters/coral-myrmidon/source/turnaround.png (144x144)
   - Step B: Run the action prompts with BOTH style-reference-sheet.png and
             source/turnaround.png attached. Save as:
               assets/monsters/coral-myrmidon/source/idle.png (6 cols x 2 rows = 432x144)
               assets/monsters/coral-myrmidon/source/walk.png (8 cols x 2 rows = 576x144)
               assets/monsters/coral-myrmidon/source/attack.png (10 cols x 2 rows = 720x144)
               assets/monsters/coral-myrmidon/source/death.png (8 cols x 2 rows = 576x144)

2. Pack & normalize into crisp game-ready 4-dir sheets + QA preview:
   python tools/monster_pipeline.py pack coral-myrmidon
   

3. Open assets/monsters/coral-myrmidon/qa-preview.html in your browser to inspect
   all clips side-by-side against Crypt Skeleton and Earthliar!
