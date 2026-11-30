"""Race Control VCE: local Daily race results discovery.

Detects finished RaceRoom local result files; never equates them to final LFM
results. A provider verification step is required before publishing VCE points.
Files are only read; nothing is sent to LFM or Supabase by this module.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import threading
import time

MAX_BYTES=2_000_000
RACE_FILE=re.compile(r".*_Race\d*\.txt$",re.I)
STEAM64=re.compile(r"^7656119\d{10}$")


def queue_root(data_root):
    root=Path(data_root)/"daily_results_pending"
    root.mkdir(parents=True,exist_ok=True)
    return root


def game_results_dir():
    return Path.home()/"Documents"/"My Games"/"SimBin"/"RaceRoom Racing Experience"/"UserData"/"Log"/"Results"


def _clean(text):
    return re.sub(r"[^a-z0-9]+","",str(text or "").casefold())


def _result_rows(payload):
    if not isinstance(payload,dict):
        return []
    for key in ("results","Results","drivers","Drivers","standings","Standings"):
        rows=payload.get(key)
        if isinstance(rows,list):
            return [r for r in rows if isinstance(r,dict)]
    for key in ("race","Race","session","Session","result","Result"):
        node=payload.get(key)
        if isinstance(node,dict):
            sub=_result_rows(node)
            if sub:
                return sub
    return []


def local_position(payload, pilot_name):
    """Only matches exact normalized driver name; never guesses a VCE pilot."""
    if not _clean(pilot_name):
        return None
    rows=_result_rows(payload)
    matches=[]
    for row in rows:
        names=[row.get(x) for x in ("driverName","driver_name","name","Name","userName")]
        if not any(_clean(x)==_clean(pilot_name) for x in names):
            continue
        position=next((row[k] for k in ("position","Position","place","Place","finishPosition","positionOverall") if k in row),None)
        if isinstance(position,int) and 1<=position<=500:
            matches.append(position)
    if len(matches)==1:
        return matches[0]
    return None


def inspect_raceroom_result(path,pilot_name=""):
    """Read one stable local RaceRoom RaceN result; no external API queries."""
    path=Path(path)
    if not RACE_FILE.fullmatch(path.name):
        return None
    stat=path.stat()
    if not 30<=stat.st_size<=MAX_BYTES or time.time()-stat.st_mtime<10:
        return None
    content=path.read_bytes()
    try:
        raw=json.loads(content.decode("utf-8-sig"))
    except (ValueError,UnicodeDecodeError):
        return None
    if not isinstance(raw,dict):
        return None
    digest=hashlib.sha256(content).hexdigest()
    position=local_position(raw,pilot_name)
    return {
        "schema_version":1,
        "type":"local_race_result_candidate",
        "game":"R3E",
        "source":"RaceRoom local result file",
        "source_name":path.name,
        "sha256":digest,
        "pilot_name":pilot_name if position else "",
        "position_local":position,
        "detected_at":time.strftime("%Y-%m-%dT%H:%M:%SZ",time.gmtime()),
        "lfm_account_confirmed":False,
        "lfm_daily_confirmed":False,
        "lfm_official_result_url":None,
        "lfm_official_race_id":None,
        "status":"pending_official_source_and_staff_review",
        "auto_points":False,
        "reason":"Le résultat du jeu n'est pas le classement LFM final après pénalités."
    }


def scan_raceroom_once(data_root,pilot_name=""):
    directory=game_results_dir()
    if not directory.is_dir():
        return 0
    destination=queue_root(data_root)
    matches=sorted((p for p in directory.glob("*_Race*.txt") if RACE_FILE.fullmatch(p.name)),key=lambda p:p.stat().st_mtime,reverse=True)[:100]
    created=0
    for p in matches:
        try:
            candidate=inspect_raceroom_result(p,pilot_name)
            if not candidate:
                continue
            target=destination/("r3e_"+candidate["sha256"]+".json")
            if target.exists():
                continue
            # Exclusive create prevents duplicating the same race on repeated scans.
            try:
                with target.open("x",encoding="utf-8") as file:
                    json.dump(candidate,file,ensure_ascii=False,indent=2)
                created+=1
            except FileExistsError:
                continue
        except (OSError,ValueError,TypeError):
            continue
    return created


def start_daily_result_watch(data_root,stop_event,log,cfg):
    """Opt-in local detection, never a network upload or point award."""
    def worker():
        while not stop_event.is_set():
            try:
                if cfg.get("auto_capture",True):
                    added=scan_raceroom_once(data_root,str(cfg.get("registered_pilot_name") or ""))
                    if added:
                        log(f"RaceRoom : {added} course(s) détectée(s) localement, en attente du résultat officiel LFM et du staff.")
            except (OSError,ValueError) as error:
                log("Résultats Daily locaux indisponibles : "+str(error)[:100])
            stop_event.wait(30)
    thread=threading.Thread(target=worker,daemon=True,name="VCE-Daily-results")
    thread.start()
    return thread
