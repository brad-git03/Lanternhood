"""Pack a rendered directory using the local character specification."""
import sys
from pathlib import Path

folder = Path(__file__).resolve().parent
sys.path[:0] = [str(folder), str(folder.parents[4] / 'tools' / 'lantern_sprites')]
from necromancer import SPEC
from pack_sheets import pack

if __name__ == '__main__':
    pack(folder, SPEC, Path(sys.argv[1]))
