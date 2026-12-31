MONSTER PROMPT PACK: Barnacle Crawler (barnacle-crawler)
Biome: Cursed Atlantis (cursed-atlantis) | Cell: 48x48

1. Generate assets using Nano Banana (or Astra GPT 6.3 as fallback):
   - Step A: Run 01-turnaround-prompt.md with style-reference-sheet.png attached.
             Save as: assets/monsters/barnacle-crawler/source/turnaround.png (96x96)
   - Step B: Run the action prompts with BOTH style-reference-sheet.png and
             source/turnaround.png attached. Save as:
               assets/monsters/barnacle-crawler/source/idle.png (6 cols x 2 rows = 288x96)
               assets/monsters/barnacle-crawler/source/walk.png (8 cols x 2 rows = 384x96)
               assets/monsters/barnacle-crawler/source/attack.png (8 cols x 2 rows = 384x96)
               assets/monsters/barnacle-crawler/source/death.png (8 cols x 2 rows = 384x96)

2. Pack & normalize into crisp game-ready 4-dir sheets + QA preview:
   python tools/monster_pipeline.py pack barnacle-crawler
   

3. Open assets/monsters/barnacle-crawler/qa-preview.html in your browser to inspect
   all clips side-by-side against Crypt Skeleton and Earthliar!
