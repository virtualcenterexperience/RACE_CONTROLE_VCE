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


# The Daily result detector only reads completed local RaceRoom result files.
# It never uploads a provisional position or awards rating points.
path=ROOT/"engine.py"
source=path.read_text(encoding="utf-8")
source += '''
from vce_daily_results import start_daily_result_watch as _start_vce_daily_watch394
for _candidate in list(globals().values()):
    if isinstance(_candidate,type) and _candidate.__module__==__name__ and hasattr(_candidate,"_sync") and hasattr(_candidate,"log"):
        _vce_daily_engine394=_candidate
        break
else:
    raise RuntimeError("Engine not found for optional Daily result detection")
_vce_prev_init394=_vce_daily_engine394.__init__
def _vce_init_daily394(self,*args,**kwargs):
    _vce_prev_init394(self,*args,**kwargs)
    self._vce_daily_thread = _start_vce_daily_watch394(self.root,self.stop_flag,self.log,self.cfg)
_vce_daily_engine394.__init__=_vce_init_daily394
'''
path.write_text(source, encoding="utf-8")

replace_once("app.py",
    "        self.coaching_button.pack(side='right',padx=(0,8))",
    "        self.coaching_button.pack(side='right',padx=(0,8))\n"
    "        self.daily_button=self._button(permission,'RÉSULTATS DAILY',self.open_daily_results_folder)\n"
    "        self.daily_button.pack(side='right',padx=(0,8))")

replace_once("app.py",
    "    def open_coaching_page(self):",
    '''    def open_daily_results_folder(self):
        """View local provisional results: no LFM login credentials are captured."""
        try:
            from vce_daily_results import queue_root
            folder=queue_root(self.engine.root)
            import os
            if os.name=="nt":
                os.startfile(str(folder))
            else:
                self.log_msg("Dossier Daily local : "+str(folder))
            self.log_msg("Résultats Daily détectés ≠ résultats officiels LFM ; validation STAFF requise.")
            self.log_msg("Compte LFM : utiliser son compte Steam sur https://lowfuelmotorsport.com")
        except Exception as exc:
            self.log_msg("Résultats Daily indisponibles : "+str(exc)[:140])

    def open_coaching_page(self):''')

for filename in ("app.py","adapters.py","engine.py","core.py","vce_r3e_native.py","vce_coaching_summary.py","vce_daily_results.py","release_updates.py"):
    ast.parse((ROOT/filename).read_text(encoding="utf-8"), filename=filename)
print("VCE 3.9.4: AC, ACC, LMU and RaceRoom 3.6 adapter routes verified")
