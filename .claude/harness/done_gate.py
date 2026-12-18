#!/usr/bin/env python3
"""TeamStation done gate for Claude Code (SessionStart and Stop hooks).

Stop: if the code changed, run the project's tests. Red tests block "done".
Every turn prints a token line counted from the transcript, never guessed.
Config: .claude/done_gate.json  {"test": "command", "max_rounds": 5, "timeout": 900, "tail_lines": 30}
"""
import glob, hashlib, json, os, re, shutil, signal, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
DOCS = (".md", ".rst")
GATE = (".claude/done_gate.json", ".claude/settings.json", ".claude/harness/", ".claude/skills/full-harness/", "check_rules.py", ".github/workflows/harness-gate.yml")


def law(root):
    """Folder whose harness files are in force: main's pinned copy when boot.py picked one, else the project."""
    pin = os.environ.get("TS_PIN")
    return pin if pin and os.path.realpath(os.path.join(pin, ".claude", "harness")) == os.path.realpath(HERE) else root


def git(root, *args):
    return subprocess.run(["git", "-C", root, *args], capture_output=True).stdout


def changed_files(root, base):
    tracked = git(root, "diff", "--name-only", "-z", base).split(b"\0")
    fresh = git(root, "ls-files", "--others", "--exclude-standard", "-z").split(b"\0")
    names = {os.fsdecode(f) for f in tracked + fresh if f}
    # The sandbox hides .env files, so git reports them as deleted. They hold settings, not code.
    return sorted(n for n in names if not os.path.basename(n).startswith(".env"))


def fingerprint(root, files):
    h = hashlib.sha256()
    for f in files:
        h.update(f.encode("utf-8", "surrogateescape") + b"\0")
        p = os.path.join(root, f)
        if os.path.isfile(p):
            with open(p, "rb") as fh:
                h.update(hashlib.sha256(fh.read()).digest())
        else:
            h.update(b"gone")
    return h.hexdigest()


def tree(root):
    """Content id of the whole working tree. The same before and after a commit."""
    with tempfile.TemporaryDirectory() as d:
        env = {**os.environ, "GIT_INDEX_FILE": os.path.join(d, "index")}
        real = os.path.join(root, os.fsdecode(git(root, "rev-parse", "--git-path", "index")).strip())
        if os.path.exists(real):
            shutil.copy(real, env["GIT_INDEX_FILE"])
        subprocess.run(["git", "-C", root, "add", "-A"], env=env, capture_output=True)
        return subprocess.run(["git", "-C", root, "write-tree"], env=env, capture_output=True, text=True).stdout.strip()


def run_tests(cmd, root, code, timeout):
    """Run the test command. On timeout kill the whole process group, not only the shell."""
    p = subprocess.Popen(cmd, shell=True, cwd=root, env={**os.environ, "TS_CHANGED": "\n".join(code) or "all"},
                         stdout=subprocess.PIPE, stderr=subprocess.STDOUT, start_new_session=True)
    try:
        out = p.communicate(timeout=timeout)[0]
        return p.returncode, out.decode("utf-8", "replace")
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        p.communicate()
        return 124, "tests timed out"


def tokens(transcript):
    """Sum real usage once per message id, sub agents included."""
    paths = [transcript] + glob.glob(os.path.join(glob.escape(os.path.splitext(transcript)[0]), "subagents", "**", "*.jsonl"), recursive=True)
    seen = {}
    for p in paths:
        try:
            with open(p, encoding="utf-8") as fh:
                for line in fh:
                    try:
                        m = json.loads(line).get("message") or {}
                    except (ValueError, AttributeError):
                        continue
                    if isinstance(m, dict) and m.get("usage") and m.get("id"):
                        seen[m["id"]] = m["usage"]
        except OSError:
            pass
    g = lambda k: sum(u.get(k) or 0 for u in seen.values())
    return g("input_tokens") + g("cache_creation_input_tokens"), g("cache_read_input_tokens"), g("output_tokens")


def only_known(text, known):
    """True when every failure is on the approved known_red list and none is hidden."""
    names = set(re.findall(r"^(?:FAILED|ERROR) (\S+)", text, re.M))
    summary = text.strip().splitlines()[-1:] or [""]
    count = sum(int(n) for n in re.findall(r"(\d+) (?:failed|errors?)\b", summary[0]))
    return bool(names) and names <= set(known) and count == len(names)


def run(ev, root=None):
    root = root or os.fsdecode(git(ev.get("cwd") or ".", "rev-parse", "--show-toplevel")).strip()
    if not root:
        return {}
    sid = hashlib.sha256(str(ev.get("session_id", "")).encode()).hexdigest()[:16]
    gitdir = os.fsdecode(git(root, "rev-parse", "--absolute-git-dir")).strip()
    if not gitdir:
        return {}  # not a git folder, so there is no code to gate
    state_path = os.path.join(gitdir, f"done_gate_{sid}.json")
    red_path = os.path.join(gitdir, "done_gate_red")  # last red tree, shared by all sessions
    try:
        with open(state_path) as fh:
            st = json.load(fh)
    except (OSError, ValueError):
        st = {}

    def save():
        with open(state_path, "w") as fh:
            json.dump(st, fh)

    if ev.get("hook_event_name") == "SessionStart":
        if not st:  # keep the first baseline across resume and compact
            head = os.fsdecode(git(root, "rev-parse", "HEAD")).strip()
            st.update(base=head, ok=fingerprint(root, changed_files(root, head)), rounds=0)
            if os.path.exists(red_path):
                with open(red_path) as fh:
                    st["force"] = fh.read() == tree(root)
            save()
        return {}

    new, cached, out = tokens(ev.get("transcript_path") or "")
    tok = f"TOK session: new in={new:,} cached in={cached:,} out={out:,} (counted)"
    base = st.get("base") or os.fsdecode(git(root, "rev-parse", "HEAD")).strip()
    files = changed_files(root, base)
    fp = fingerprint(root, files)
    code = [f for f in files if not f.lower().endswith(DOCS) or f.startswith(GATE)]  # a lessons or skill file is a rule, not a doc
    if not st.get("force") and (fp == st.get("ok") or not code):
        return {"systemMessage": f"GATE: no new code to test | {tok}"}

    notes = ""
    if any(f.startswith(GATE) for f in files):
        notes += " | WARNING: gate files were changed"
    t = [f for f in code if "test" in f.lower()]
    if t:
        notes += f" | NOTE: {len(t)} test file(s) changed"
    try:
        with open(os.path.join(law(root), ".claude", "done_gate.json")) as fh:
            cfg = json.load(fh)
        cmd = cfg["test"]
    except (OSError, ValueError, KeyError):
        return {"systemMessage": f"GATE: UNVERIFIED, code changed but no test command is set{notes} | {tok}"}

    if fp == st.get("bad"):
        return {"systemMessage": f"GATE: FAILED, tests still red and no new fix was tried. NOT DONE{notes} | {tok}"}
    rc, text = run_tests(cmd, root, code, cfg.get("timeout", 900))
    moved = fingerprint(root, files) != fp
    fp = fingerprint(root, changed_files(root, base))  # tests may write new files
    part = re.findall(r"^GATE-PARTIAL: (.{1,200})", text, re.M)
    known = rc != 0 and only_known(re.sub(r"^GATE-PARTIAL:.*\n?", "", text, flags=re.M), cfg.get("known_red", []))
    if known:
        part.append("no new failures, but known failing tests are still open")
    if rc == 0 or known:
        if moved:
            part.append("files changed while the tests ran, so test again")
        st.update(ok=None if moved else fp, bad=None, rounds=0, force=False)
        if os.path.exists(red_path):
            os.remove(red_path)
        save()
        word = f"PARTIAL, {'. '.join(part)}. NOT COMPLETE" if part else "PASS, tests green"
        return {"systemMessage": f"GATE: {word}{notes} | {tok}"}
    limit = cfg.get("max_rounds", 5)
    st.update(bad=fp, rounds=st.get("rounds", 0) + 1)
    n = st["rounds"]
    with open(red_path, "w") as fh:
        fh.write(tree(root))
    if n >= limit:
        st["rounds"] = 0
        save()
        return {"systemMessage": f"GATE: FAILED after {n} rounds, tests still red. NOT DONE{notes} | {tok}"}
    save()
    tail = "\n".join(text.splitlines()[-cfg.get("tail_lines", 30):])[-4000:]
    return {"decision": "block", "reason": f"Done gate: tests failed (exit {rc}), round {n} of {limit}. Fix the cause. Do not weaken the tests. If you cannot fix it, report FAILED.\n{tail}"}


if __name__ == "__main__":
    print(json.dumps(run(json.load(sys.stdin))))
