#!/usr/bin/env python3
"""Checks every rule a machine can check. Run at the end of every task: python3 check_rules.py

Exit 0 PASS. Exit 1 FAIL: fix the work and run it again, never the rule.
Exit 2 PARTIAL: something could not run on this machine. Say so. It is not a PASS, and code cannot fix it.
The Stop hook runs this too, so skipping it does not skip the rules.
The hook runs main's copy of this file. An edit to this file changes nothing until it is merged.
TS_CI=1 is for GitHub: no session there, so the plan, skills and audit log checks are left out.
"""
import glob, json, os, re, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, ".claude", "harness"))
try:
    import done_gate as gate, harness, lock  # noqa: E402
except Exception as e:
    print(f"FAIL  harness files are broken: {e}\nFAIL")
    sys.exit(1)

PINNED = bool(gate.law(""))  # this file is main's copy, run by the hook against the project in the current folder
ROOT = os.getcwd() if PINNED else HERE
CI = bool(os.environ.get("TS_CI"))
GUARDED = (".claude/harness/", ".claude/settings.json", ".claude/done_gate.json", ".claude/skills/full-harness/", "check_rules.py", ".github/workflows/harness-gate.yml")
SECRET = re.compile(r"AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{36}|sk-[A-Za-z0-9_-]{32,}|-----BEGIN [A-Z ]*PRIVATE KEY")
SKIP = re.compile(r"pytest\.(mark\.)?(skip|xfail)|unittest\.skip|\b(test|it|describe)\.(skip|only|todo)\b|\bassert True\b")
CODE = re.compile(r"\.(py|tsx?|m?js|sql|sh)$")
is_test = lambda f: bool(re.search(r"(^|/)(tests?|__tests__)/|(^|/)test_|\.test\.", f))


def prd_rules():
    """The project's fixed PRD values. None for a repo that keeps no prd_rules.json."""
    try:
        with open(os.path.join(HERE, ".claude", "harness", "prd_rules.json")) as fh:
            return json.load(fh)
    except OSError:
        return None


def newest_plan():
    found = sorted(glob.glob(os.path.join(ROOT, ".harness-plans", "plan-*.md")), key=os.path.getmtime)
    return found[-1] if found else ""


def part(text, name):
    """The words under one ## heading of the plan."""
    return (re.search(rf"^## {name}\s*\n(.*?)(?=^## |\Z)", text, re.M | re.S) or ["", ""])[1].strip()


def skills(code):
    """The plan lists the skills. The hook must have seen each one, and each base skill, load in this session."""
    need = lock.base_skills(ROOT)
    if need is None or not code:
        return ""
    path, text = newest_plan(), ""
    if path:
        with open(path, encoding="utf-8") as fh:
            text = fh.read()
    listed = [lock.short(x) for x in re.findall(r"^\s*[-*]\s*`?([\w:./-]+)`?", part(text, "Skills"), re.M)]
    if not listed:
        return "the plan needs a ## Skills heading with one skill per line"
    states = sorted(glob.glob(os.path.join(ROOT, ".claude", "harness", "logs", "lock-*.json")), key=os.path.getmtime)
    sid = os.environ.get("TS_SESSION") or (os.path.basename(states[-1])[5:-5] if states else "")
    seen = lock.loaded(ROOT, sid)
    lost = [x for x in dict.fromkeys(need + listed) if x not in seen]
    return "not loaded in this session: " + ", ".join(lost) if lost else ""


def prd_kept(code, new):
    """The PRD's fixed values must still be in the code, and nothing it bans may be added."""
    rules, bad = prd_rules(), []
    if not rules:
        return ""
    for label, path, want in rules["must_say"]:
        try:
            with open(os.path.join(ROOT, path), encoding="utf-8") as fh:
                ok = re.search(want, fh.read(), re.M)
        except OSError:
            ok = None
        if not ok:
            bad.append(f"{label} ({path})")
    for label, ban in rules["must_not_add"]:
        bad += [f"{label} ({f})" for f in code if not is_test(f) and re.search(ban, new[f])]
    return "; ".join(bad)


def plan():
    path = newest_plan()
    if not path:
        return "no plan file in .harness-plans"
    if time.time() - os.path.getmtime(path) > 86400:
        return "the newest plan is over a day old"
    with open(path, encoding="utf-8") as fh:
        text = fh.read()
    thin = [p for p in lock.PARTS if len(part(text, p)) < 20]
    if thin:
        return "not filled in: " + ", ".join(thin)
    prd = prd_rules()
    if prd and (prd["prd"] not in part(text, "PRD") or not os.path.isfile(os.path.join(ROOT, prd["prd"]))):
        return f"## PRD must name {prd['prd']}"
    if prd and not re.search(rf"\b({'|'.join(prd['chunks'])})\b", part(text, "PRD")):
        return f"## PRD must name the chunk this work serves, {prd['chunks'][0]} to {prd['chunks'][-1]}"
    return ""

def skills_used():
    """The newest plan must list '## Skills' with full-harness, and every listed skill must be on this session's lock record as loaded."""
    homes = [os.path.join(ROOT, ".harness-plans"), os.environ.get("TS_HOME_PLANS") or os.path.expanduser("~/.harness-plans")]
    found = sorted((f for h in homes for f in glob.glob(os.path.join(h, "plan-*.md"))), key=os.path.getmtime)
    if not found:
        return "no plan file, so no Skills list"
    with open(found[-1], encoding="utf-8") as fh:
        text = fh.read()
    block = (re.search(r"^## Skills\s*\n(.*?)(?=^## |\Z)", text, re.M | re.S) or [0, ""])[1]
    listed = [m.strip().split(":")[-1] for m in re.findall(r"^\s*[-*]\s*(\S+)", block, re.M)]
    if not listed:
        return "plan has no ## Skills list"
    if "full-harness" not in listed:
        return "## Skills must include full-harness"
    sid = re.sub(r"^plan-|\.md$", "", os.path.basename(found[-1]))
    state = lock.load(ROOT, sid) or {}
    if not state:
        try:
            with open(os.path.expanduser(f"~/.claude/harness/logs/lock-{sid}.json")) as fh:
                state = json.load(fh)
        except (OSError, ValueError):
            state = {}
    loaded = [str(x).split(":")[-1] for x in state.get("skills", [])]
    if not loaded:
        return "no lock record of loaded skills for this plan"
    never = [x for x in listed if x not in loaded]
    return "listed but never loaded: " + ", ".join(never) if never else ""


def main():
    rows, gaps = [], []
    add = lambda name, why="": rows.append((name, why))
    base = os.fsdecode(gate.git(ROOT, "merge-base", "HEAD", "origin/main")).strip()
    add("compared with main", "" if base else "origin/main was not found, fetch it first")
    files = gate.changed_files(ROOT, base or "HEAD")
    code = [f for f in files if CODE.search(f) and not f.startswith(GUARDED)]
    tests = [f for f in code if is_test(f)]
    diff = os.fsdecode(gate.git(ROOT, "diff", "-U0", base or "HEAD"))
    new = {f: "" for f in files}
    name = ""
    for line in diff.splitlines():
        if line.startswith("+++ b/"):
            name = line[6:]
        elif line.startswith("+") and name in new:
            new[name] += line[1:] + "\n"
    for f in os.fsdecode(gate.git(ROOT, "ls-files", "--others", "--exclude-standard", "-z")).split("\0"):
        if f in new:
            with open(os.path.join(ROOT, f), errors="replace") as fh:
                new[f] = fh.read()

    add("lessons file", "" if os.path.isfile(os.path.join(ROOT, ".claude/harness/LESSONS.md")) else "LESSONS.md is missing")
    add("plan", plan() if code and not CI else "")
    add("skills", "" if CI else skills(code))
    add("skills used", "" if CI else skills_used())
    add("tests first", "code changed but no test changed: " + ", ".join(code[:3]) if code and not tests else "")
    gone = [f for f in tests if not os.path.exists(os.path.join(ROOT, f))]
    soft = [f for f in tests if SKIP.search(new[f])]
    add("no weakened tests", "; ".join(x for x in ("deleted " + ", ".join(gone) if gone else "", "skipped or empty checks in " + ", ".join(soft) if soft else "") if x))
    leak = [f for f in files if SECRET.search(new[f])]
    add("no secrets", "looks like a secret in " + ", ".join(leak) if leak else "")
    # Owner rule (2026-11-04): no Co-Authored-By trailer on any commit of this branch.
    msgs = os.fsdecode(gate.git(ROOT, "log", "--format=%B", f"{base}..HEAD")) if base else ""
    add("no co-author lines", "a commit on this branch has a Co-Authored-By line" if re.search(r"(?im)^co-authored-by:", msgs) else "")
    # Compared with main as it is now: lock files copied from main are fine, any other version is not.
    same = lambda f: os.path.isfile(os.path.join(ROOT, f)) and gate.git(ROOT, "show", f"origin/main:{f}") == open(os.path.join(ROOT, f), "rb").read()
    own = [f for f in files if f.startswith(GUARDED) and not same(f)]
    add("PRD kept", prd_kept(code, new))
    if PINNED or CI:  # main's rules ran, so an edit is not in force. It waits. It did not break a rule.
        at_base = lambda f: os.path.isfile(os.path.join(ROOT, f)) and gate.git(ROOT, "show", f"{base}:{f}") == open(os.path.join(ROOT, f), "rb").read()
        own = [f for f in own if not at_base(f)]  # a file this branch never touched is only older than main, not edited
        if own:
            gaps.append("harness edits wait for the owner's yes: " + ", ".join(own[:4]))
    else:
        add("harness untouched", "needs the owner's yes: " + ", ".join(own[:4]) if own else "")
    bad, _ = harness.check(ROOT)
    add("rule examples", "; ".join(bad))
    ok, msg = harness.verify(ROOT)
    add("audit log", "" if CI or ok else msg)

    cfg = lock.settings(ROOT)
    if (code or own) and not cfg.get("project_test"):
        gaps.append("no project test command is set in .claude/done_gate.json, so only the rule checks ran")
    elif code or own:
        rc, out = gate.run_tests(cfg["project_test"], ROOT, code + own, cfg.get("timeout", 900) - 60)
        gaps += re.findall(r"^GATE-PARTIAL: (.+)$", out, re.M)
        add("project tests", "" if rc == 0 else f"exit {rc}")
        if rc:
            print("\n".join(out.splitlines()[-25:]))
    for n, why in rows:
        print(f"{'FAIL' if why else 'ok  '}  {n}  {why}")
    if any(why for _, why in rows):
        print("FAIL")
        return 1
    if gaps:
        for g in gaps:
            print(f"GATE-PARTIAL: {g}")
            if CI:
                print(f"::warning title=Harness gate::{g}")  # shows on the pull request page
        print("PARTIAL")
        return 0 if "TS_CHANGED" in os.environ or CI else 2  # the Stop hook and GitHub read the PARTIAL lines themselves
    print("PASS")
    return 0


if __name__ == "__main__":
    try:
        code = main()
    except Exception as e:
        print(f"FAIL  the rule checker broke: {type(e).__name__}: {e}\nFAIL")
        code = 1
    sys.exit(code)
