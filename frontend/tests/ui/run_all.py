"""Draait alle UI-tests na elkaar. Exitcode 1 als er een faalt."""
import glob, os, subprocess, sys

here = os.path.dirname(os.path.abspath(__file__))
failed = []
for path in sorted(glob.glob(os.path.join(here, "test_*.py"))):
    name = os.path.basename(path)
    result = subprocess.run([sys.executable, path], cwd=here, capture_output=True, text=True, timeout=300)
    ok = result.returncode == 0
    print(("OK   " if ok else "FOUT ") + name, flush=True)
    if not ok:
        failed.append(name)
        print(result.stdout[-3000:], result.stderr[-3000:], sep="\n")
print(f"{len(failed)} gefaald" if failed else "Alle UI-tests geslaagd")
sys.exit(1 if failed else 0)
