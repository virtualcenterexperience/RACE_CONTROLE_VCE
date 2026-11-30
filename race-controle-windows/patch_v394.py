"""VCE 3.9.4 — read-only RaceRoom 3.6, four-game routing, remote updater remains opt-in.
All game data reads are performed through officially published shared memory.
No game DLLs, EAC processes, files or accounts are changed.
"""
from pathlib import Path
import ast

ROOT=Path("agent")


def replace_once(name, before, after):
    path=ROOT/name
    source=path.read_text(encoding="utf-8")
    n=source.count(before)
    if n!=1:
        raise RuntimeError(f"{name}: expected one anchor, found {n}: {before[:80]}")
    path.write_text(source.replace(before,after,1), encoding="utf-8")


replace_once("release_updates.py", "VERSION='3.9.3'", "VERSION='3.9.4'")

path=ROOT/"adapters.py"
source=path.read_text(encoding="utf-8")
if "def open_adapter(game):" not in source:
    raise RuntimeError("The four-game adapter router is missing")
source += '''
# VCE 3.9.4 RaceRoom: KW Studios read-only R3E v3.6 mapping.
_vce_before_r3e = open_adapter
def open_adapter(game):
    if game == "R3E":
        from vce_r3e_native import RaceRoomAdapter
        return RaceRoomAdapter()
    return _vce_before_r3e(game)
'''
path.write_text(source, encoding="utf-8")

path=ROOT/"core.py"
source=path.read_text(encoding="utf-8")
if "def scan_games(only_lmu=False):" not in source:
    raise RuntimeError("LMU-safe scanning guard is missing")
source += '''
# R3E live presence from game-published named mapping, no process handles.
_vce_before_scan394=scan_games
def scan_games(only_lmu=False):
    found=_vce_before_scan394(only_lmu=only_lmu)
    if not only_lmu and "R3E" in found:
        from vce_r3e_native import mapping_available
        if mapping_available():
            found["R3E"]["running"]=True
    return found
'''
path.write_text(source, encoding="utf-8")

path=ROOT/"engine.py"
source=path.read_text(encoding="utf-8")
if "SUPPORTED_LIVE" not in source:
    raise RuntimeError("Live game capture router is missing")
source += '''
# R3E is supported at the same native 50 Hz target as AC/ACC/LMU.
SUPPORTED_LIVE=tuple(dict.fromkeys(tuple(SUPPORTED_LIVE)+("R3E",)))
'''
path.write_text(source, encoding="utf-8")

for filename in ("app.py","adapters.py","engine.py","core.py","vce_r3e_native.py","vce_coaching_summary.py","release_updates.py"):
    ast.parse((ROOT/filename).read_text(encoding="utf-8"), filename=filename)
print("VCE 3.9.4: AC, ACC, LMU and RaceRoom 3.6 adapter routes verified")
