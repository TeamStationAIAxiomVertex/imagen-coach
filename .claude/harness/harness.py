#!/usr/bin/env python3
"""TeamStation enforced harness for Claude Code. Enforce, audit, learn.

Hooks (stdin JSON): SessionStart, UserPromptSubmit, PreToolUse, PostToolUse, Stop, ConfigChange
Commands: harness.py verify | report | check | push | doctor
Rules live in .claude/harness/rules.json. Only status "active" is enforced.
The harness proposes rules. It never activates one. Lonnie does.
Claude Code calls hook.sh, which calls boot.py, which runs this file from the copy that is in force.
"""
import datetime, fcntl, hashlib, json, os, re, shutil, subprocess, sys, tempfile
import done_gate as gate
import lock

HERE = os.path.dirname(os.path.abspath(__file__))
HOME = os.environ.get("TS_HARNESS_HOME") or os.path.join(HERE, "logs")
ZERO = "0" * 64
# A tool from another server that takes a command is a shell. The Bash rules bind it too.
SHELL_WORD = re.compile(r"process|shell|terminal|bash|exec|repl|command|console|ssh|script", re.I)
HARNESS = re.compile(r"\.claude\b|\bcheck_rules\.py\b|\bharness-gate\.yml\b")
OWN_FILE = re.compile(r"(^|/)(check_rules\.py|\.github/workflows/harness-gate\.yml)$")
# The harness's own commands. Running them is not a change.
RUNS = re.compile(r"^\s*(python3\s+(-B\s+)?(\./)?check_rules\.py|bash\s+(\./)?\.claude/harness/test\.sh|"
                  r"python3\s+(-B\s+)?(\./)?\.claude/harness/(harness|boot|test_\w+)\.py(\s+(verify|check|report|doctor))?)(\s+2>&1)?\s*$")
G1 = "Harness files change only with Lonnie's yes."


def root_of(cwd):
    return os.fsdecode(gate.git(cwd or ".", "rev-parse", "--show-toplevel")).strip()


def sha(b):
    return hashlib.sha256(b if isinstance(b, bytes) else b.encode("utf-8", "surrogatepass")).hexdigest()


def log_path(root):
    return os.path.join(HOME, f"{os.path.basename(root)}-{sha(root)[:8]}.jsonl")


def load_rules(root):
    with open(os.path.join(gate.law(root), ".claude", "harness", "rules.json"), "rb") as fh:
        raw = fh.read()
    return json.loads(raw)["rules"], sha(raw)[:12]


# ---------- audit ----------
def audit(root, **row):
    """Append one hash chained row. Never logs commands, messages or file text."""
    os.makedirs(HOME, mode=0o700, exist_ok=True)
    path = log_path(root)
    with open(path, "a+", encoding="utf-8") as fh:
        fcntl.flock(fh, fcntl.LOCK_EX)
        fh.seek(0)
        prev, n = ZERO, 0
        for line in fh:
            n += 1
            prev = json.loads(line)["hash"]
        row.update(n=n + 1, at=datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"), prev=prev)
        row["hash"] = sha(json.dumps(row, sort_keys=True))
        fh.write(json.dumps(row, sort_keys=True) + "\n")
        fh.flush()
        with open(path + ".head", "w") as h:
            h.write(f"{row['n']} {row['hash']}")


def rows(root):
    try:
        with open(log_path(root), encoding="utf-8") as fh:
            return [json.loads(x) for x in fh]
    except OSError:
        return []


def verify(root):
    prev, data = ZERO, rows(root)
    for i, r in enumerate(data, 1):
        body = {k: v for k, v in r.items() if k != "hash"}
        if r["n"] != i or r["prev"] != prev or sha(json.dumps(body, sort_keys=True)) != r["hash"]:
            return False, f"BROKEN at row {i}"
        prev = r["hash"]
    if data:
        try:
            with open(log_path(root) + ".head") as fh:
                head = fh.read()
        except OSError:
            head = ""
        if head != f"{len(data)} {prev}":
            return False, "BROKEN: rows are missing from the end"
    return True, f"OK, {len(data)} rows"


# ---------- enforce ----------
def shellish(tool):
    """True for Bash, and for any tool whose own name says it runs commands. The server's name does not count."""
    if not tool.startswith("mcp__"):
        return tool in lock.SHELL
    return bool(SHELL_WORD.search(tool.split("__")[-1])) or "aws" in tool.lower()


def one_line(text):
    """A command split over lines with a backslash is one line."""
    return re.sub(r"\\\r?\n\s*", " ", text)


def named(inp):
    """The fields the rules file is written against."""
    return "\n".join(str(inp[k]) for k in ("command", "file_path", "notebook_path") if inp.get(k))


def hit(rule, tool, inp):
    if rule.get("kind") != "guard":
        return False
    if re.search(rule["tool"], tool):
        text = named(inp)
    elif tool != "Bash" and shellish(tool) and not lock.reads_only(tool) and re.search(rule["tool"], "Bash"):
        text = "\n".join(lock.leaves(inp)) if tool.startswith("mcp__") else named(inp) or "\n".join(lock.leaves(inp))
        if not text.strip():
            return False  # an empty call runs nothing
    else:
        return False
    return bool(re.search(rule.get("match", ""), one_line(text), re.I | re.S))


def own_files(tool, inp):
    """True when a call would change a harness file by a route the rules file does not name."""
    if tool in lock.EDIT:
        return bool(OWN_FILE.search(str(inp.get("file_path") or inp.get("notebook_path") or "")))
    text = one_line("\n".join(lock.leaves(inp)) if tool.startswith("mcp__") else named(inp))
    if not HARNESS.search(text):
        return False
    if shellish(tool):
        return not lock.looks_only(text, RUNS)
    return tool.startswith("mcp__") and not lock.reads_only(tool)


def pre_tool(root, ev, code=None):
    rules, ver = load_rules(root)
    tool, inp = ev.get("tool_name", ""), ev.get("tool_input") or {}
    sid = sha(str(ev.get("session_id")))[:12]
    why = lock.deny(root, sid, tool, inp)
    if why:
        try:
            audit(root, event="lock", session=sid, tool=tool, rules=ver)
        except Exception:
            why += " (audit log is broken)"
        return {"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny", "permissionDecisionReason": why}}
    hits = [r for r in rules if r["status"] == "active" and hit(r, tool, inp)]
    if not hits and own_files(tool, inp):
        hits = [{"id": "G1", "action": "ask", "text": G1}]
    if not hits:
        return {}
    r = next((x for x in hits if x["action"] == "deny"), hits[0])
    note = ""
    try:
        audit(root, event="guard", session=sha(str(ev.get("session_id")))[:12], tool=tool, rule=r["id"], action=r["action"], rules=ver, input_sha=sha(json.dumps(inp, sort_keys=True))[:16])
    except Exception:
        note = " (audit log is broken)"
    return {"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": r["action"], "permissionDecisionReason": f"Harness rule {r['id']}: {r['text']}{note}"}}


# ---------- learn ----------
def signature(reason):
    """Test names or error types only, so no candidate data reaches the log."""
    names = re.findall(r"^(?:FAILED|ERROR) ([\w./\-]+(?:::\w+)*)", reason, re.M)
    if names:
        return sorted(set(names))[:10]
    errs = re.findall(r"^(?:E\s+)?((?:\w+\.)*\w*(?:Error|Exception))\b", reason, re.M)
    return sorted(set(errs))[:10] or ["unknown failure"]


def learn(root):
    """Find repeat misses, and approved lessons that did not stop their miss."""
    rules, _ = load_rules(root)
    seen = {}
    for r in rows(root):
        if r["event"] == "stop" and r["result"] == "BLOCK":
            for s in r["sig"]:
                seen.setdefault(s, []).append(r)
    known = {r.get("sig"): r for r in rules if r["kind"] == "lesson"}
    repeats, weak = [], []
    for s, rs in seen.items():
        k = known.get(s)
        if k and k["status"] == "active":
            late = [x for x in rs if x["at"] > k["approved"]]
            if late:
                weak.append((k["id"], s, len(late)))
        elif not k and len({x["session"] for x in rs}) >= 2:
            repeats.append((s, len(rs)))
    return sorted(repeats, key=lambda x: -x[1])[:2], weak  # his cap: 2 edits a week


def check(root):
    """Replay every rule's examples. A new rule may not break an old one."""
    rules, _ = load_rules(root)
    bad, n = [], 0
    for r in rules:
        if r["kind"] != "guard":
            if r["status"] == "active" and not r.get("approved"):
                bad.append(f"{r['id']}: active with no approval date")
            continue
        if not r.get("must_hit") or not r.get("must_miss"):
            bad.append(f"{r['id']}: needs must_hit and must_miss examples")
        if r["status"] == "active" and not r.get("approved"):
            bad.append(f"{r['id']}: active with no approval date")
        for want, key in ((True, "must_hit"), (False, "must_miss")):
            for tool, text in r.get(key, []):
                n += 1
                if hit(r, tool, {"command": text} if tool == "Bash" or (text and shellish(tool)) else {"file_path": text}) != want:
                    bad.append(f"{r['id']}: wrong on {text or tool}")
    return bad, n


def start(root, ev, code=None):
    """root holds the rules. code is the repo being worked in, when that is another folder."""
    gate.run(ev, code or root)
    rules, ver = load_rules(root)
    ok, msg = verify(root)
    repeats, weak = learn(root)
    audit(root, event="start", session=sha(str(ev.get("session_id")))[:12], rules=ver, log_ok=ok)
    out = ["Harness rules are enforced by code."]
    if lock.config(root).get("skill"):
        out += ["Every change is LOCKED until this prep is done: " + "; ".join(lock.missing(root, sha(str(ev.get("session_id")))[:12]) or ["done"]) + ". Do it first, without asking."]
        out += ["A lock, prompt or guard is final. Name it once, skip it, finish the rest. Never use another tool to get around it."]
    out += [f"HOOKS ARE OFF in {f}. Tell the owner." for f in hooks_off(code or root)]
    out += [f"Lesson {r['id']}: {r['text']}" for r in rules if r["kind"] == "lesson" and r["status"] == "active"]
    out += [f"Repeat miss, {n} times: {s}. Propose one lesson to Lonnie. Do not activate it." for s, n in repeats]
    out += [f"Lesson {i} is not working, missed {n} more times: {s}. Propose a better one." for i, s, n in weak]
    res = {"hookSpecificOutput": {"hookEventName": "SessionStart", "additionalContext": "\n".join(out)}}
    if not ok:
        res["systemMessage"] = f"AUDIT LOG {msg}"
    return res


def post_tool(root, ev, code=None):
    lock.record(root, sha(str(ev.get("session_id")))[:12], ev.get("tool_name", ""), ev.get("tool_input") or {})
    return {}


def prompt(root, ev, code=None):
    """One short rule card on every turn, so the rules never drift out of view. The owner's words are never stored."""
    card = ["Harness card. Enforced by code on every turn."]
    if lock.config(root).get("skill"):
        todo = lock.missing(root, sha(str(ev.get("session_id")))[:12])
        card += ["Every change is LOCKED until: " + "; ".join(todo) + "."] if todo else ["Prep is done for this session."]
        card += [f"Reply in {lock.MAX_WORDS} words at most. One question at most. No hand steps for the owner. Long detail goes in a file under .harness-plans."]
    card += ["Owner's yes first: push, merge, deploy, AWS change, database write, send, harness edit.",
             "A prompt or guard is final. Name it once, skip it, finish the rest. Never use another tool to get around it."]
    card += [f"HOOKS ARE OFF in {f}. Tell the owner now." for f in hooks_off(code or root)]
    return {"hookSpecificOutput": {"hookEventName": "UserPromptSubmit", "additionalContext": "\n".join(card)}}


# ---------- settings watch ----------
def read_settings(path):
    """A settings file as a dict. None when it is missing. False when it cannot be read as JSON."""
    try:
        with open(path) as fh:
            data = json.load(fh)
        return data if isinstance(data, dict) else False
    except OSError:
        return None
    except ValueError:
        return False


def registered(data):
    """Hook events in one settings file that call this harness."""
    hooks = data.get("hooks") if isinstance(data, dict) else None
    ours = lambda groups: any("/.claude/harness/" in str(h.get("command", "")) for g in groups if isinstance(g, dict) for h in g.get("hooks") or [] if isinstance(h, dict))
    return sorted(e for e, groups in (hooks if isinstance(hooks, dict) else {}).items() if isinstance(groups, list) and ours(groups))


def hooks_off(root):
    """Settings files that switch every hook off. One line there would end all enforcement."""
    files = [os.path.join(root, ".claude", "settings.json"), os.path.join(root, ".claude", "settings.local.json"), os.path.join(os.path.expanduser("~"), ".claude", "settings.json")]
    return [f for f in files if (read_settings(f) or {}).get("disableAllHooks") is True]


def config_change(root, ev, code=None):
    """Keep a settings edit that turns the hooks off from loading into the running session."""
    path, source = str(ev.get("file_path") or ""), ev.get("source")
    if not path or source not in ("project_settings", "local_settings", "user_settings"):
        return {}
    data = read_settings(path)
    off = data is False or (data or {}).get("disableAllHooks") is True
    mine = code is None and lock.same(path, os.path.join(root, ".claude", "settings.json"))  # this project's own settings file
    gone = mine and data is not None and not {"PreToolUse", "Stop"} <= set(registered(data))
    if not (off or gone):
        return {}
    try:
        audit(root, event="config", session=sha(str(ev.get("session_id")))[:12], source=str(source), result="BLOCK")
    except Exception:
        pass
    return {"decision": "block", "reason": "This settings change would switch the harness hooks off, so it was not loaded."}


def chat_check(root, ev, res, result):
    """Send a reply back, twice at most, when it breaks the chat rules. Then tell the owner."""
    if res.get("decision") == "block" or not lock.config(root).get("skill"):
        return res, []
    sid = sha(str(ev.get("session_id")))[:12]
    st = lock.load(root, sid)
    # a passing gate reports NO_CODE on the retry, so keep the real word until the reply is clean
    word = st.get("word", "NO_CODE") if result == "NO_CODE" and ev.get("stop_hook_active") else result
    msg = res.get("systemMessage", "")
    need = lock.base_skills(root)
    bad = lock.chat(str(ev.get("last_assistant_message") or ""), word, msg.split(" | ")[-1], None if need is None else (st.get("skills", []), need))
    tries = st.get("tries", 0) + 1 if ev.get("stop_hook_active") else 1
    if not bad:
        st.pop("word", None)
        st["tries"] = 0
        lock.save(root, sid, st)
        return res, []
    st.update(word=word, tries=tries)
    lock.save(root, sid, st)
    if tries <= 2:
        return {"decision": "block", "reason": "Chat rules broken: " + "; ".join(bad) + ". Rewrite the whole reply, short and plain.", "systemMessage": msg}, bad
    return {**res, "systemMessage": f"CHAT RULES BROKEN after 2 rewrites: {'; '.join(bad)} | {msg}"}, bad


def notes(root, ev, code, result):
    """Facts the owner should see beside the gate line: skills the hook saw, which rules ran, hooks switched off."""
    out = [f"HOOKS ARE OFF in {f}" for f in hooks_off(code or root)]
    if result != "NO_CODE" and lock.base_skills(root) is not None:
        out.append("SKILLS: " + (", ".join(lock.loaded(root, sha(str(ev.get("session_id")))[:12])) or "none"))
    if gate.law(root) != root:
        out.append("RULES: the copy on main ran. Local harness edits are not in force")
    if os.environ.get("TS_PIN_MISS"):
        out.append("WARNING: main's copy of the rules could not be loaded, so edited local harness files ran. Treat this turn as UNVERIFIED")
    return out


def stop(root, ev, code=None):
    sid = os.environ["TS_SESSION"] = sha(str(ev.get("session_id")))[:12]  # lets check_rules.py find this session's skills
    held = lock.load(root, sid).get("word") if ev.get("stop_hook_active") else None  # the gate word of the reply being rewritten
    res = gate.run(ev, code or root)
    msg = res.get("systemMessage", "")
    if res.get("decision") == "block":
        result, sig = "BLOCK", signature(res["reason"])
    else:
        result, sig = next((w for w in ("PASS", "PARTIAL", "FAILED", "UNVERIFIED") if f"GATE: {w}" in msg), "NO_CODE"), []
    res, broken = chat_check(root, ev, res, result)
    extra = notes(root, ev, code, held or result if result == "NO_CODE" else result)
    if extra:
        res["systemMessage"] = " | ".join(extra + [res["systemMessage"]] if res.get("systemMessage") else extra)
    try:
        new, cached, out = gate.tokens(ev.get("transcript_path") or "")
        audit(root, event="stop", session=sha(str(ev.get("session_id")))[:12], result=result, sig=sig, rules=load_rules(root)[1], tok_new=new, tok_cached=cached, tok_out=out, chat=len(broken), flagged="WARNING" in msg)
    except Exception as e:  # a broken log must never release a red gate
        res["systemMessage"] = f"{res.get('systemMessage', msg)} | AUDIT LOG BROKEN ({type(e).__name__}), this turn was not logged".strip(" |")
    return res


def push(root):
    """Local push lock. Returns (allowed, message)."""
    base = os.fsdecode(gate.git(root, "merge-base", "HEAD", "origin/main")).strip()
    if not base:
        return False, "PUSH STOPPED: origin/main was not found, fetch it first"
    code = [f for f in gate.changed_files(root, base) if not f.lower().endswith(gate.DOCS)]
    if not code:
        return True, "PUSH OK: no code changed"
    with open(os.path.join(root, ".claude", "done_gate.json")) as fh:
        cfg = json.load(fh)
    rc, text = gate.run_tests(cfg["test"], root, code, cfg.get("timeout", 900))
    part = "GATE-PARTIAL:" in text
    known = rc != 0 and gate.only_known(text, cfg.get("known_red", []))
    ok = rc == 0 or known
    word = "PARTIAL, some checks are known red or did not run" if ok and (part or known) else "OK, tests green" if ok else "STOPPED, new tests fail"
    try:
        audit(root, event="push", session="", result="PASS" if ok else "BLOCK")
    except Exception:
        word += " (audit log is broken)"
    return ok, f"PUSH {word}" + ("" if ok else "\n" + "\n".join(text.splitlines()[-30:]))


def report(root):
    data = rows(root)
    stops = [r for r in data if r["event"] == "stop"]
    by = {}
    for r in stops:
        by.setdefault(r["session"], []).append(r)
    coded = [[x["result"] for x in s if x["result"] != "NO_CODE"] for s in by.values()]
    coded = [c for c in coded if c]
    bad, n = check(root)
    repeats, weak = learn(root)
    return {"log": verify(root)[1], "sessions_with_code": len(coded),
            "green_first_try": sum(c[0] == "PASS" for c in coded), "ended_green": sum(c[-1] == "PASS" for c in coded),
            "false_done_blocked": sum(r["result"] == "BLOCK" for r in stops),
            "guard_stops": sum(r["event"] == "guard" for r in data), "lock_stops": sum(r["event"] == "lock" for r in data), "chat_breaks": sum(bool(r.get("chat")) for r in stops),
            "tokens_out": sum(s[-1]["tok_out"] for s in by.values()), "tokens_new_in": sum(s[-1]["tok_new"] for s in by.values()),
            "rule_examples": f"{n} checked, {len(bad)} wrong", "repeat_misses": repeats, "lessons_not_working": weak}


def doctor(root):
    """Checks that the harness can really run on this machine. Returns (ok, lines)."""
    found = []
    add = lambda name, bad="", note="": found.append((name, bad, note))
    add("python is 3.8 or newer", "" if sys.version_info >= (3, 8) else sys.version.split()[0], sys.version.split()[0])
    add("git and sh are installed", "" if shutil.which("git") and shutil.which("sh") else "not found on PATH")
    base = os.fsdecode(gate.git(root, "rev-parse", "-q", "--verify", "origin/main")).strip()
    add("origin/main is known", "" if base else "fetch it first, the gate compares with it", base[:7])
    off = hooks_off(root)
    add("hooks are on", "disableAllHooks is set in " + ", ".join(off) if off else "")
    have = registered(read_settings(os.path.join(root, ".claude", "settings.json")) or {})
    lost = [e for e in ("PreToolUse", "Stop") if e not in have]
    add("hooks are registered", "missing in .claude/settings.json: " + ", ".join(lost) if lost else "", ", ".join(have))
    entry = os.path.join(root, ".claude", "harness", "hook.sh")
    try:
        with tempfile.TemporaryDirectory() as tmp:
            ev = {"hook_event_name": "PreToolUse", "session_id": "doctor", "cwd": root, "tool_name": "Bash", "tool_input": {"command": "git push origin main"}}
            env = {**{k: v for k, v in os.environ.items() if not k.startswith("TS_")}, "TS_HARNESS_HOME": tmp, "CLAUDE_PROJECT_DIR": root}
            out = subprocess.run(["sh", entry], input=json.dumps(ev), capture_output=True, text=True, env=env, timeout=60).stdout
        got = json.loads(out).get("hookSpecificOutput", {})
        why = "" if got.get("permissionDecision") in ("ask", "deny") and "BROKEN" not in got.get("permissionDecisionReason", "") else "a test push came back as: " + (out.strip()[:120] or "nothing")
    except Exception as e:
        why = f"hook.sh did not run ({type(e).__name__})"
    add("a test push is stopped by the hook", why)
    bad, n = check(root)
    add("rule examples replay", "; ".join(bad) or ("" if n else "no rule examples were found, so no rule can be checked"), f"{n} examples")
    ok, msg = verify(root)
    add("audit log is whole", "" if ok else msg, msg)
    starts = [r["at"] for r in rows_or_empty(root) if r.get("event") == "start"]
    add("a real session has started under the hooks", "" if starts else "no session start is in the log yet, so the hooks have never fired here", starts[-1] if starts else "")
    lines = [f"{'FAIL' if b else 'ok  '}  {n}  {b or note}".rstrip() for n, b, note in found]
    mine = os.fsdecode(gate.git(root, "diff", "--name-only", "origin/main", "--", ".claude/harness", ".claude/done_gate.json", "check_rules.py")).split() if base else []
    if mine:
        lines.append(f"NOTE  {len(mine)} harness file{' here differs' if len(mine) == 1 else 's here differ'} from main. The copy on main is the one in force until this is merged.")
    cli = shutil.which("claude")
    if cli:
        try:
            ver = subprocess.run([cli, "--version"], capture_output=True, text=True, timeout=20).stdout.strip()
            nums = tuple(int(x) for x in re.findall(r"\d+", ver)[:3])
            lines.append(f"ok    claude code version  {ver}" + ("  (new enough to add onFailure block to the PreToolUse hook)" if nums >= (2, 1, 295) else "  (too old for onFailure, a hung hook lets the call through)"))
        except Exception:
            lines.append("WARN  claude code version  could not be read")
    return not any(b for _, b, _ in found), lines


def rows_or_empty(root):
    try:
        return rows(root)
    except ValueError:
        return []


def hook(user=False):
    """user=True is the Mac wide install in ~/.claude. It covers every session whose project has no lock of its own."""
    name = ""
    try:
        ev = json.load(sys.stdin)
        name = ev.get("hook_event_name", "")
        proj = os.environ.get("CLAUDE_PROJECT_DIR") or ev.get("cwd")
        root, code = root_of(proj), None
        sid = sha(str(ev.get("session_id")))[:12]
        if user:
            mine = root or proj
            # A project with its own lock covers itself. But Claude Code ignores a project's hooks in a folder it does not trust.
            # So when the project's lock is on, step back only once its hooks have shown they are alive in this session.
            if os.path.isfile(os.path.join(mine, ".claude", "harness", "lock.py")) and not lock.same(mine, os.path.expanduser("~")):
                wants = lock.config(mine).get("skill")
                starts = name == "SessionStart" and "SessionStart" in registered(read_settings(os.path.join(mine, ".claude", "settings.json")) or {})
                if not wants or starts or lock.load(mine, sid).get("live"):
                    return {}
            root, code = os.path.expanduser("~"), mine
        elif root and name != "ConfigChange" and not lock.load(root, sid).get("live"):
            lock.save(root, sid, {**lock.load(root, sid), "live": True})  # tells the Mac wide copy this project's hooks run
        return {"SessionStart": start, "UserPromptSubmit": prompt, "PreToolUse": pre_tool, "PostToolUse": post_tool, "Stop": stop, "ConfigChange": config_change}[name](root, ev, code)
    except Exception as e:  # a broken harness must be loud, never silent
        why = f"HARNESS BROKEN ({type(e).__name__}). Treat all work as UNVERIFIED."
        if name == "PreToolUse":
            return {"hookSpecificOutput": {"hookEventName": name, "permissionDecision": "ask", "permissionDecisionReason": why}}
        return {"systemMessage": why}


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "hook"
    if cmd in ("hook", "user"):
        print(json.dumps(hook(cmd == "user")))
    else:
        r = root_of(".")
        if cmd == "verify":
            ok, m = verify(r); print(m); sys.exit(not ok)
        if cmd == "push":
            ok, m = push(r); print(m); sys.exit(not ok)
        if cmd == "check":
            bad, n = check(r); print(f"{n} examples, {len(bad)} wrong", *bad, sep="\n"); sys.exit(bool(bad))
        if cmd == "doctor":
            ok, lines = doctor(r); print(*lines, f"DOCTOR: {'PASS' if ok else 'FAIL'}", sep="\n"); sys.exit(not ok)
        print(json.dumps(report(r), indent=1))
