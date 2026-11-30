"""VCE 3.9.3 — coaching reports after archived sessions + optional website handoff.

No modified game file, no injected DLL, no EAC access, no changes to native capture
or the existing 50Hz network transport.
"""
from pathlib import Path
import ast

ROOT=Path("agent")


def replace_once(name, before, after):
    path=ROOT/name
    source=path.read_text(encoding="utf-8")
    n=source.count(before)
    if n != 1:
        raise RuntimeError(f"{name}: expected 1 anchor, found {n} for {before[:80]}")
    path.write_text(source.replace(before,after,1),encoding="utf-8")


replace_once("release_updates.py", "VERSION='3.9.2'", "VERSION='3.9.3'")
replace_once("app.py",
    "        self.archive_button.pack(side='right',padx=(0,8))",
    "        self.archive_button.pack(side='right',padx=(0,8))\n"
    "        self.coaching_button=self._button(permission,'COACHING VCE',self.open_coaching_page)\n"
    "        self.coaching_button.pack(side='right',padx=(0,8))")

replace_once("app.py",
    "    def open_local_archives(self):",
    '''    def open_coaching_page(self):
        """Open site voluntarily. No token, password or archive is sent here."""
        try:
            import webbrowser
            url="https://virtualcenterexperience.github.io/RACE_CONTROLE_VCE/avec-coach.html#vce-pace-diagnostic"
            if not webbrowser.open(url):
                self.log_msg("Site coaching : "+url)
        except Exception as exc:
            self.log_msg("Ouverture coaching indisponible : "+str(exc)[:120])

    def open_local_archives(self):''')

# The archive worker already exports complete sessions without blocking game capture.
# Add the coaching report only AFTER the complete JSON/CSV is written.
replace_once("vce_local_archive.py",
    '    return True\n\n\ndef start_archiver',
    '''    try:
        from vce_coaching_summary import export_summary
        export_summary(data, target.with_suffix(".coaching.json"))
    except (OSError, ValueError, TypeError) as exc:
        # Archive JSON and CSV were already saved: never block their delivery.
        print("VCE coaching local summary skipped:", str(exc)[:100])
    return True


def start_archiver''')


# Check official GitHub Releases every six hours, but NEVER auto-execute an
# unsigned installer. The existing update button still requires confirmation.
replace_once("app.py",
    "        self.root.after(3000,self._check_updates_background)",
    "        self.root.after(3000,self._check_updates_background)\n"
    "        self.root.after(6*60*60*1000,self._vce_remote_update_poll)")

replace_once("app.py",
    "    def open_coaching_page(self):",
    '''    def _vce_remote_update_poll(self):
        """Periodic checks only; install remains a user decision."""
        if not self.alive:
            return
        if self.cfg.get('auto_update',True):
            self._check_updates_background()
        self.root.after(6*60*60*1000,self._vce_remote_update_poll)

    def open_coaching_page(self):''')

for p in ROOT.glob("*.py"):
    ast.parse(p.read_text(encoding="utf-8"), filename=str(p))
print("VCE 3.9.3: optional coaching handoff and completed-session reports syntax OK")
