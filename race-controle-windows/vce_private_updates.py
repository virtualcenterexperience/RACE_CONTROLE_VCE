"""VCE private updater: approved device token and SHA-256 verified releases.
No public GitHub Releases. No unsigned or unauthenticated downloads.
"""
import hashlib, json, os, re
from pathlib import Path
from urllib import request, parse
from release_updates import VERSION

BASE="https://jitrxizvzamimbvfzuri.supabase.co"
API=BASE+"/functions/v1/vce-private-update"
PREFIX="/storage/v1/object/sign/vce-private-installers/"
LIMIT=1024**3

def version(v):
    v=str(v).lstrip("vV")
    return tuple(map(int,v.split("."))) if re.fullmatch(r"\d+\.\d+\.\d+",v) else (0,0,0)

def identity():
    from core import read_config
    cfg=read_config() or {}
    device_id=str(cfg.get("device_id") or "")
    secret=str(cfg.get("device_secret") or "")
    if not re.fullmatch(r"[a-fA-F0-9-]{36}",device_id) or not re.fullmatch(r"[a-fA-F0-9]{64}",secret):
        return None
    return {"device_id":device_id,"device_secret":secret}

def api(action):
    credentials=identity()
    if not credentials:return None
    from vce_public_config import PUBLIC_SUPABASE_ANON
    body=json.dumps({"action":action,**credentials}).encode("utf-8")
    req=request.Request(API,body,headers={"Content-Type":"application/json","apikey":PUBLIC_SUPABASE_ANON},method="POST")
    with request.urlopen(req,timeout=18) as response:
        if response.geturl()!=API:raise RuntimeError("Unexpected update API redirect")
        return json.loads(response.read(8192))

def check_release(*args,**kwargs):
    data=api("check")
    if not isinstance(data,dict) or data.get("available") is not True:return None
    v=data.get("version")
    sha=data.get("sha256")
    size=data.get("size_bytes")
    if version(v)<=version(VERSION):return None
    if not re.fullmatch(r"[0-9a-f]{64}",str(sha)) or type(size)!=int or not 0<size<=LIMIT:
        raise ValueError("Invalid signed release metadata")
    return {"version":v,"sha256":sha,"size_bytes":size,
      "notes":"Mise à jour privée VCE, réservée aux pilotes autorisés.",
      "url":"https://virtualcenterexperience.github.io/RACE_CONTROLE_VCE/telecharger-application.html"}

def trusted_url(url):
    try:
        u=parse.urlsplit(url)
        return u.scheme=="https" and u.hostname=="jitrxizvzamimbvfzuri.supabase.co" and u.port is None and u.path.startswith(PREFIX) and "token=" in u.query
    except (ValueError,TypeError):
        return False

def download_release(info,target):
    if not isinstance(info,dict) or not re.fullmatch(r"[0-9a-f]{64}",str(info.get("sha256"))):
        raise ValueError("Invalid SHA-256")
    data=api("download")
    if not isinstance(data,dict) or any(data.get(k)!=info.get(k) for k in ("version","sha256","size_bytes")):
        raise RuntimeError("Private release changed or access denied")
    url=data.get("download_url")
    if not trusted_url(url):raise RuntimeError("Untrusted installer URL")
    target=Path(target);target.parent.mkdir(parents=True,exist_ok=True)
    partial=target.with_name(target.name+".partial")
    size=info["size_bytes"];digest=hashlib.sha256();length=0
    try:
        req=request.Request(url,headers={"User-Agent":"VCE-private-updater"})
        with request.urlopen(req,timeout=90) as response,partial.open("wb") as file:
            if not trusted_url(response.geturl()):raise RuntimeError("Unexpected installer redirect")
            while True:
                block=response.read(1024*1024)
                if not block:break
                length+=len(block)
                if length>size or length>LIMIT:raise ValueError("Installer exceeds expected size")
                digest.update(block);file.write(block)
        if length!=size or digest.hexdigest()!=info["sha256"]:raise ValueError("SHA-256 mismatch")
        os.replace(partial,target)
        return target
    except Exception:
        partial.unlink(missing_ok=True)
        raise
