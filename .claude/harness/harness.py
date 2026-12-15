#!/usr/bin/env python3
"""Enforced harness for Claude Code. Enforce, audit, learn.

Hooks (stdin JSON): SessionStart, PreToolUse, Stop
Commands: harness.py verify | report | check
Rules live in .claude/harness/rules.json. Only status "active" is enforced.
The harness proposes rules. It never activates one. The owner does.
"""
import datetime, fcntl, hashlib, json, os, re, subprocess, sys
import done_gate as gate

HOME = os.environ.get("HARNESS_HOME") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "logs")
ZERO = "0" * 64


def root_of(cwd):
    return os.fsdecode(gate.git(cwd or ".", "rev-parse", "--show-toplevel")).strip()


def sha(b):
    return hashlib.sha256(b if isinstance(b, bytes) else b.encode("utf-8", "surrogatepass")).hexdigest()


def log_path(root):
    return os.path.join(HOME, f"{os.path.basename(root)}-{sha(root)[:8]}.jsonl")


def load_rules(root):
    with open(os.path.join(root, ".claude", "harness", "rules.json"), "rb") as fh:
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
def hit(rule, tool, inp):
    if rule.get("kind") != "guard" or not re.search(rule["tool"], tool):
        return False
    text = "\n".join(str(inp[k]) for k in ("command", "file_path", "notebook_path") if inp.get(k))
    return bool(re.search(rule.get("match", ""), text, re.I | re.S))


def pre_tool(root, ev):
    rules, ver = load_rules(root)
    tool, inp = ev.get("tool_name", ""), ev.get("tool_input") or {}
    hits = [r for r in rules if r["status"] == "active" and hit(r, tool, inp)]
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
    steps = re.findall(r"^FAIL  +(\S[\w ,()/.-]*?)  ", reason, re.M)
    if steps:
        return sorted(set(steps))[:10]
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
    return sorted(repeats, key=lambda x: -x[1])[:2], weak  # cap: 2 edits a week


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
                if hit(r, tool, {"command": text} if tool == "Bash" else {"file_path": text}) != want:
                    bad.append(f"{r['id']}: wrong on {text or tool}")
    return bad, n


def start(root, ev):
    gate.run(ev, root)
    rules, ver = load_rules(root)
    ok, msg = verify(root)
    repeats, weak = learn(root)
    audit(root, event="start", session=sha(str(ev.get("session_id")))[:12], rules=ver, log_ok=ok)
    out = ["Harness rules are enforced by code."]
    out += [f"Lesson {r['id']}: {r['text']}" for r in rules if r["kind"] == "lesson" and r["status"] == "active"]
    out += [f"Repeat miss, {n} times: {s}. Propose one lesson to the owner. Do not activate it." for s, n in repeats]
    out += [f"Lesson {i} is not working, missed {n} more times: {s}. Propose a better one." for i, s, n in weak]
    res = {"hookSpecificOutput": {"hookEventName": "SessionStart", "additionalContext": "\n".join(out)}}
    if not ok:
        res["systemMessage"] = f"AUDIT LOG {msg}"
    return res


def stop(root, ev):
    res = gate.run(ev, root)
    msg = res.get("systemMessage", "")
    if res.get("decision") == "block":
        result, sig = "BLOCK", signature(res["reason"])
    else:
        result, sig = next((w for w in ("PASS", "PARTIAL", "FAILED", "UNVERIFIED") if f"GATE: {w}" in msg), "NO_CODE"), []
    try:
        new, cached, out = gate.tokens(ev.get("transcript_path") or "")
        audit(root, event="stop", session=sha(str(ev.get("session_id")))[:12], result=result, sig=sig, rules=load_rules(root)[1], tok_new=new, tok_cached=cached, tok_out=out, flagged="WARNING" in msg)
    except Exception as e:  # a broken log must never release a red gate
        res["systemMessage"] = f"{msg} | AUDIT LOG BROKEN ({type(e).__name__}), this turn was not logged".strip(" |")
    return res


def push(root):
    """Local push lock. Returns (allowed, message)."""
    base = os.fsdecode(gate.git(root, "merge-base", "HEAD", "origin/main")).strip()
    if not base:
        return False, "PUSH STOPPED: origin/main was not found, fetch it first"
    code = [f for f in gate.changed_files(root, base) if not f.lower().endswith(gate.skips(root))]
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
            "guard_stops": sum(r["event"] == "guard" for r in data),
            "tokens_out": sum(s[-1]["tok_out"] for s in by.values()), "tokens_new_in": sum(s[-1]["tok_new"] for s in by.values()),
            "rule_examples": f"{n} checked, {len(bad)} wrong", "repeat_misses": repeats, "lessons_not_working": weak}


def hook():
    name = ""
    try:
        ev = json.load(sys.stdin)
        name = ev.get("hook_event_name", "")
        root = root_of(os.environ.get("CLAUDE_PROJECT_DIR") or ev.get("cwd"))
        return {"SessionStart": start, "PreToolUse": pre_tool, "Stop": stop}[name](root, ev)
    except Exception as e:  # a broken harness must be loud, never silent
        why = f"HARNESS BROKEN ({type(e).__name__}). Treat all work as UNVERIFIED."
        if name == "PreToolUse":
            return {"hookSpecificOutput": {"hookEventName": name, "permissionDecision": "ask", "permissionDecisionReason": why}}
        return {"systemMessage": why}


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "hook"
    if cmd == "hook":
        print(json.dumps(hook()))
    else:
        r = root_of(".")
        if cmd == "verify":
            ok, m = verify(r); print(m); sys.exit(not ok)
        if cmd == "push":
            ok, m = push(r); print(m); sys.exit(not ok)
        if cmd == "check":
            bad, n = check(r); print(f"{n} examples, {len(bad)} wrong", *bad, sep="\n"); sys.exit(bool(bad))
        print(json.dumps(report(r), indent=1))
