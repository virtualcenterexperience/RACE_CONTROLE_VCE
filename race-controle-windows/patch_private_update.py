"""VCE 3.9.4 — replace PUBLIC release updater by PRIVATE Supabase updater."""
import ast
from pathlib import Path
p=Path("agent/app.py")
s=p.read_text(encoding="utf-8")
before="from release_updates import VERSION,check_release,download_release"
after="from release_updates import VERSION\nfrom vce_private_updates import check_release,download_release"
if s.count(before)!=1:
    raise RuntimeError("Update import anchor ambiguous: expected 1, got "+str(s.count(before)))
s=s.replace(before,after,1)
p.write_text(s,encoding="utf-8")
for q in Path("agent").glob("*.py"):
    ast.parse(q.read_text(encoding="utf-8"), filename=str(q))
assert "from vce_private_updates import check_release,download_release" in s
print("Updater prive VCE 3.9.4 actif ; aucune release GitHub publique utilisee")
