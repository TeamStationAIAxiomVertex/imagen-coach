#!/usr/bin/env python3
"""Picks which copy of the harness runs, then runs it.

The rules in force are the copy on origin/main. When a harness file in the working tree differs from main,
main's copy runs from a cache inside .git. So an edit to the harness changes nothing until it is merged,
and a broken edit cannot switch the rules off.
"""
import io, os, runpy, shutil, subprocess, sys, tarfile, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
PINNED = (".claude/harness", ".claude/done_gate.json", "check_rules.py")


def git(root, *args):
    return subprocess.run(["git", "-C", root, *args], capture_output=True, text=True)


def build(root, base, cache):
    """Unpack main's harness files into the cache. Two calls at once are fine: both unpack the same commit."""
    have = [p for p in PINNED if git(root, "cat-file", "-e", f"{base}:{p}").returncode == 0]
    tmp = ""
    try:
        os.makedirs(os.path.dirname(cache), exist_ok=True)
        tmp = tempfile.mkdtemp(dir=os.path.dirname(cache))
        tar = subprocess.run(["git", "-C", root, "archive", "--format=tar", base, "--", *have], capture_output=True, check=True).stdout
        with tarfile.open(fileobj=io.BytesIO(tar)) as t:
            try:
                t.extractall(tmp, filter="data")
            except TypeError:  # Python before 3.9.17 has no filter
                t.extractall(tmp)
        open(os.path.join(tmp, ".ok"), "w").close()
        os.rename(tmp, cache)
    except (OSError, subprocess.CalledProcessError, tarfile.TarError):
        pass  # pin() sees there is no cache and flags it
    finally:
        if tmp:
            shutil.rmtree(tmp, ignore_errors=True)


def pin(root):
    """Folder holding main's copy of the harness. None when the working tree already matches main."""
    base = git(root, "rev-parse", "-q", "--verify", "origin/main^{commit}").stdout.strip()
    if not base or git(root, "cat-file", "-e", f"{base}:.claude/harness/boot.py").returncode:
        return None  # no main to pin to, or main's harness is from before the pin
    same = git(root, "diff", "--quiet", base, "--", *PINNED).returncode == 0
    new = git(root, "ls-files", "--others", "--exclude-standard", "--", ".claude/harness").stdout.strip()
    if same and not new:
        return None
    cache = os.path.join(git(root, "rev-parse", "--path-format=absolute", "--git-common-dir").stdout.strip(), "ts-harness-pin", base)
    if not os.path.isfile(os.path.join(cache, ".ok")):
        build(root, base, cache)
    if os.path.isfile(os.path.join(cache, ".ok")):
        return cache
    os.environ["TS_PIN_MISS"] = "1"  # the harness says so out loud: local files ran, not main's
    return None


def main():
    run = HERE
    os.environ.pop("TS_PIN", None)  # never inherit a pin from an outer run
    os.environ.pop("TS_PIN_MISS", None)
    if sys.argv[1:2] in ([], ["hook"]):  # the Mac wide copy (mode "user") lives outside a repo and is not pinned
        root = git(os.environ.get("CLAUDE_PROJECT_DIR") or HERE, "rev-parse", "--show-toplevel").stdout.strip()
        cache = pin(root) if root else None
        if cache:
            os.environ["TS_PIN"] = cache
            os.environ.setdefault("TS_HARNESS_HOME", os.path.join(root, ".claude", "harness", "logs"))
            run = os.path.join(cache, ".claude", "harness")
    sys.path.insert(0, run)
    sys.argv[0] = os.path.join(run, "harness.py")
    runpy.run_path(sys.argv[0], run_name="__main__")


if __name__ == "__main__":
    main()
