"""Run all MVP API smoke checks against a running local DEV backend."""
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parent
for name in ("test-verification.py", "test-auth.py", "test-workspace.py", "test-memberships.py", "test-projects.py",
             "test-tasks.py", "test-backend-final.py"):
    print("\n=== " + name + " ===", flush=True)
    subprocess.run([sys.executable, str(root / name)], check=True)
print("\nALL BACKEND API SMOKE TESTS PASSED", flush=True)
