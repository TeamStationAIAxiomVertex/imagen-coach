#!/usr/bin/env python3
"""Root check of the Recursive Agent Harness: python3 .claude/harness/verify_gate.py

It hashes every guarded harness file on disk and compares it to the copy on origin/main.
Exit 0 MATCH. Exit 1 DRIFT: a guarded file is changed, missing, or not on main yet.
Exit 2: origin/main was not found, so nothing could be compared.
The rules in force are main's copy. A local edit counts as drift until the owner merges it.
"""
import os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
GUARDED = (".claude/harness/", ".claude/settings.json", ".claude/done_gate.json", ".claude/skills/full-harness/",
           "check_rules.py", ".github/workflows/harness-gate.yml")


def git(*a):
    r = subprocess.run(["git", "-C", ROOT, *a], capture_output=True, text=True)
    return r.returncode, r.stdout


def guarded(path):
    return path.startswith(GUARDED) or path in GUARDED


def drift():
    """Return (problems, error). Each problem is (kind, path)."""
    rc, out = git("rev-parse", "--verify", "-q", "origin/main^{commit}")
    if rc:
        return [], "origin/main was not found, fetch it first"
    rc, out = git("ls-tree", "-r", "origin/main")
    on_main = {}
    for line in out.splitlines():
        meta, path = line.split("\t", 1)
        if guarded(path):
            on_main[path] = meta.split()[2]
    rc, out = git("ls-files", "-co", "--exclude-standard")
    on_disk = {p for p in out.splitlines() if guarded(p) and os.path.isfile(os.path.join(ROOT, p))}
    problems = []
    for path in sorted(on_main):
        if not os.path.isfile(os.path.join(ROOT, path)):
            problems.append(("missing", path))
            continue
        rc, sha = git("hash-object", "--", path)
        if sha.strip() != on_main[path]:
            problems.append(("changed", path))
    problems += [("not on main", p) for p in sorted(on_disk - set(on_main))]
    return problems, ""


def main():
    problems, error = drift()
    if error:
        print(f"ERROR  {error}")
        return 2
    for kind, path in problems:
        print(f"{kind}  {path}")
    if problems:
        print(f"DRIFT  {len(problems)} guarded file(s) differ from origin/main. Edits stay locked until the owner merges or reverts them.")
        return 1
    print("MATCH  every guarded harness file equals origin/main")
    return 0


if __name__ == "__main__":
    sys.exit(main())
