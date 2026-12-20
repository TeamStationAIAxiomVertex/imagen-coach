#!/usr/bin/env python3
"""Harness receipt of the Recursive Agent Harness: python3 .claude/harness/harness_receipt.py write|check

It lists every harness file (the guarded set in verify_gate.py) and every skill file
(.agents/skills/*/SKILL.md and .claude/skills/*/SKILL.md), each with its sha256 and size.
  write  saves .claude/harness/receipt.json, sorted and stable (no time stamp).
  check  compares the files on disk to receipt.json. Exit 0 MATCH.
         Exit 1 with one line per missing, changed or new file, or when receipt.json is missing or broken.
Exit 2 on a wrong mode. Files git ignores (logs/) and receipt.json itself are left out.
"""
import glob, hashlib, json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
from verify_gate import guarded  # noqa: E402  one guarded set for the root check and the receipt

RECEIPT = ".claude/harness/receipt.json"
SKILLS = (".agents/skills/*/SKILL.md", ".claude/skills/*/SKILL.md")


def listed():
    """Paths (relative, posix) of every harness file and skill file on disk."""
    r = subprocess.run(["git", "-C", ROOT, "ls-files", "-co", "--exclude-standard"], capture_output=True, text=True)
    if r.returncode == 0:
        paths = {p for p in r.stdout.splitlines() if guarded(p)}
    else:  # not a git repo: walk the folders, still leaving out logs and caches
        paths = set()
        for base, dirs, files in os.walk(ROOT):
            dirs[:] = [d for d in dirs if d not in (".git", "logs", "__pycache__", "node_modules")]
            for f in files:
                rel = os.path.relpath(os.path.join(base, f), ROOT).replace(os.sep, "/")
                if guarded(rel):
                    paths.add(rel)
    for pattern in SKILLS:
        paths.update(os.path.relpath(p, ROOT).replace(os.sep, "/") for p in glob.glob(os.path.join(ROOT, pattern)))
    paths.discard(RECEIPT)
    return sorted(p for p in paths if os.path.isfile(os.path.join(ROOT, p)) and "__pycache__/" not in p)


def entry(path):
    with open(os.path.join(ROOT, path), "rb") as fh:
        data = fh.read()
    return {"sha256": hashlib.sha256(data).hexdigest(), "size": len(data)}


def write():
    files = {p: entry(p) for p in listed()}
    with open(os.path.join(ROOT, RECEIPT), "w") as fh:
        json.dump({"version": 1, "files": files}, fh, indent=1, sort_keys=True)
        fh.write("\n")
    print(f"WROTE  {RECEIPT} with {len(files)} files")
    return 0


def check():
    try:
        with open(os.path.join(ROOT, RECEIPT)) as fh:
            saved = json.load(fh)["files"]
    except FileNotFoundError:
        print(f"NO RECEIPT  {RECEIPT} was not found. Make it with: python3 .claude/harness/harness_receipt.py write")
        return 1
    except (ValueError, KeyError, TypeError) as e:
        print(f"BROKEN RECEIPT  {RECEIPT} could not be read: {e}")
        return 1
    now = set(listed())
    missing = sorted(p for p in saved if p not in now)
    changed = sorted(p for p in saved if p in now and entry(p) != saved[p])
    new = sorted(now - set(saved))
    problems = [("missing", p) for p in missing] + [("changed", p) for p in changed] + [("new", p) for p in new]
    for kind, path in problems:
        print(f"{kind}  {path}")
    if problems:
        print(f"DRIFT  {len(problems)} file(s) differ from {RECEIPT}")
        return 1
    print(f"MATCH  {len(saved)} harness and skill files equal {RECEIPT}")
    return 0


def main(argv):
    if argv[:1] == ["write"]:
        return write()
    if argv[:1] == ["check"]:
        return check()
    print("usage: harness_receipt.py write|check")
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
