# Puts every folder of the kit's tools on sys.path, so a script in any of them can import the others:
#
#   import os, sys
#   sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))   # tools/
#   import kitpath  # noqa: F401
#
# (Run with `python -I`, the script's own folder is not on sys.path, so each script adds tools/ itself.)
import os
import sys

TOOLS = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.dirname(TOOLS)
FOLDERS = ('disk', 'program', 'gfx', 'emu', 'sound')

for name in (TOOLS,) + tuple(os.path.join(TOOLS, f) for f in FOLDERS):
    if name not in sys.path:
        sys.path.insert(0, name)
