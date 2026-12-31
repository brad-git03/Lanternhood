MONSTER PROMPT PACK: Glacier Beetle (glacier-beetle)
Biome: Frostveil Field (frostveil)

1. Generate assets using Nano Banana (or Astra GPT 6.3 as fallback):
   - Step A: Run 01-turnaround-prompt.md with style-reference-sheet.png attached.
             Save as: assets/monsters/glacier-beetle/source/turnaround.png
   - Step B: Run 02-idle, 03-walk, 04-attack, 05-death prompts with BOTH
             style-reference-sheet.png and source/turnaround.png attached.
             Save as:
               assets/monsters/glacier-beetle/source/idle.png   (6 cols x 2 rows)
               assets/monsters/glacier-beetle/source/walk.png   (8 cols x 2 rows)
               assets/monsters/glacier-beetle/source/attack.png (8 cols x 2 rows)
               assets/monsters/glacier-beetle/source/death.png  (8 cols x 2 rows)

2. Pack & normalize into crisp game-ready 4-dir sheets + QA preview:
   python tools/monster_pipeline.py pack glacier-beetle

   Optional cleanup flags:
     --quantize 28   Snap colors to a tight 28-color pixel palette
     --outline       Enforce a crisp 1px dark outline (#1B1418)
     --tol 48        Adjust chroma-key tolerance (default 42)

3. Open assets/monsters/glacier-beetle/qa-preview.html in your browser to inspect
   all 4 clips side-by-side against Crypt Skeleton and Earthliar!
