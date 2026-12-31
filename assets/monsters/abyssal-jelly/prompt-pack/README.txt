MONSTER PROMPT PACK: Abyssal Jelly (abyssal-jelly)
Biome: Cursed Atlantis (cursed-atlantis) | Cell: 48x48

1. Generate assets using Nano Banana (or Astra GPT 6.3 as fallback):
   - Step A: Run 01-turnaround-prompt.md with style-reference-sheet.png attached.
             Save as: assets/monsters/abyssal-jelly/source/turnaround.png (96x96)
   - Step B: Run the action prompts with BOTH style-reference-sheet.png and
             source/turnaround.png attached. Save as:
               assets/monsters/abyssal-jelly/source/idle.png (6 cols x 2 rows = 288x96)
               assets/monsters/abyssal-jelly/source/walk.png (8 cols x 2 rows = 384x96)
               assets/monsters/abyssal-jelly/source/attack.png (8 cols x 2 rows = 384x96)
               assets/monsters/abyssal-jelly/source/death.png (8 cols x 2 rows = 384x96)

2. Pack & normalize into crisp game-ready 4-dir sheets + QA preview:
   python tools/monster_pipeline.py pack abyssal-jelly
   

3. Open assets/monsters/abyssal-jelly/qa-preview.html in your browser to inspect
   all clips side-by-side against Crypt Skeleton and Earthliar!
