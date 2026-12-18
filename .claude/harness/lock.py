"""Full lock. No change is allowed until the session did its prep, and no reply ends if it breaks the chat rules.

Prep, each step proven by a real tool call in this session:
  1. Read .claude/harness/LESSONS.md   2. Run the skill named in the config   3. Write the plan file
  4. Load each base skill the config lists under skills.always

Every tool is held until then, not only Edit and Bash. A tool the lock does not know counts as one that changes things.
"""
import json, os, re
import done_gate as gate

EDIT = ("Write", "Edit", "MultiEdit", "NotebookEdit")
SHELL = ("Bash", "PowerShell", "Monitor")
# Built in tools that change no file. Agent only starts a helper: each of its tool calls comes back through this lock.
QUIET = ("Read", "Grep", "Glob", "LS", "NotebookRead", "TodoWrite", "TodoRead", "WebSearch", "WebFetch", "ToolSearch", "Skill", "Agent", "Task", "TaskCreate", "TaskUpdate",
         "TaskGet", "TaskList", "TaskOutput", "TaskStop", "AskUserQuestion", "EnterPlanMode", "ExitPlanMode", "BashOutput", "KillShell", "ListMcpResourcesTool", "ReadMcpResourceTool")
# For tools from other servers, the first of these words in the tool's name decides.
READS = {"get", "list", "read", "search", "find", "describe", "view", "show", "whoami", "resolve", "fetch", "status", "count", "lookup", "info", "context", "inventory", "check", "validate", "verify"}
WRITES = {"create", "update", "delete", "remove", "trash", "untrash", "send", "reply", "forward", "write", "edit", "move", "copy", "merge", "push", "post", "publish", "share", "set", "add", "apply",
          "run", "execute", "exec", "start", "stop", "kill", "terminate", "trigger", "cancel", "schedule", "label", "unlabel", "mark", "unmark", "respond", "invite", "complete", "resume", "pause",
          "upload", "commit", "fork", "save", "insert", "append", "replace", "rename", "install", "deploy", "restore", "revoke", "sign", "fill", "click", "type", "navigate", "drag", "draft",
          "import", "sync", "register", "record", "declare", "pin", "unpin", "watch", "unwatch", "interact", "force", "give", "activate", "control"}
SKILL_FILE = re.compile(r"(^|/)\.(agents|claude)/skills/([^/]+)/SKILL\.md$")
PARTS = ("Intent", "Context", "PRD", "Plan", "Tests")
MAX_WORDS = 80  # the receipt line does not count
# Looking is always allowed. Anything else counts as a change.
LOOK = re.compile(r"^\s*(cd\s+\S+|pwd|ls|cat|head|tail|wc|grep|rg|which|date|echo|true|"
                  r"git\s+(-C\s+\S+\s+)?(status|log|diff|show|fetch|rev-parse|ls-files|blame|branch(\s+(-a|-r|-v|--list)\S*)*\s*$)|"
                  r"python3\s+-B\s+\.claude/harness/harness\.py\s+(verify|check|report))(\s|$)")


def settings(root):
    """The whole gate config, from the copy of the harness that is in force."""
    try:
        with open(os.path.join(gate.law(root), ".claude", "done_gate.json")) as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return {}


def config(root):
    return settings(root).get("lock") or {}


def base_skills(root):
    """Skills every session must load, or None when this project does not use the skills proof."""
    skills = settings(root).get("skills")
    return None if skills is None else list(skills.get("always") or [])


def short(name):
    """engineering:code-review and /code-review are both code-review."""
    return str(name).split(":")[-1].strip().lstrip("/")


def leaves(value):
    """Every string inside a tool input, however deep."""
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for v in value.values():
            yield from leaves(v)
    elif isinstance(value, (list, tuple)):
        for v in value:
            yield from leaves(v)


def reads_only(tool):
    """True for a tool that cannot change anything. An unknown tool counts as one that can."""
    if not tool.startswith("mcp__"):
        return tool in QUIET
    words = [w.lower() for w in re.findall(r"[A-Za-z][a-z]*", tool.split("__")[-1])]
    return next((w for w in words if w in READS or w in WRITES), "") in READS


def paths(root, sid):
    logs = os.path.join(root, ".claude", "harness", "logs")
    return os.path.join(logs, f"lock-{sid}.json"), os.path.join(root, ".harness-plans", f"plan-{sid}.md")


def load(root, sid):
    try:
        with open(paths(root, sid)[0]) as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return {}


def save(root, sid, st):
    p = paths(root, sid)[0]
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w") as fh:
        json.dump(st, fh)


def same(a, b):
    return os.path.realpath(a) == os.path.realpath(b)


def record(root, sid, tool, inp):
    """PostToolUse: note a finished prep step, and every skill this session really loaded."""
    st = load(root, sid)
    whole = tool == "Read" and not inp.get("offset") and not inp.get("limit")
    path = str(inp.get("file_path", ""))
    if whole and same(path, os.path.join(root, ".claude", "harness", "LESSONS.md")):
        st["lessons"] = True
    names = [short(v) for v in inp.values()] if tool == "Skill" else []
    if config(root).get("skill") in names:
        st["skill"] = True
    found = SKILL_FILE.search(os.path.realpath(path)) if whole else None
    for name in ([short(inp.get("skill") or (names or [""])[0])] if tool == "Skill" else []) + ([found.group(3)] if found else []):
        if name and name not in st.setdefault("skills", []):
            st["skills"].append(name)
    save(root, sid, st)


def loaded(root, sid):
    return load(root, sid).get("skills", [])


def skill_path(root, name):
    for folder in (".agents", ".claude"):
        p = os.path.join(root, folder, "skills", name, "SKILL.md")
        if os.path.isfile(p):
            return p
    return ""


def missing(root, sid):
    st, out = load(root, sid), []
    if not st.get("lessons"):
        out.append("Read the whole file .claude/harness/LESSONS.md with the Read tool")
    if not st.get("skill"):
        out.append(f"run the Skill tool with {config(root)['skill']}")
    try:
        with open(paths(root, sid)[1], encoding="utf-8") as fh:
            text = fh.read()
    except OSError:
        text = ""
    thin = [p for p in PARTS if len((re.search(rf"^## {p}\s*\n(.*?)(?=^## |\Z)", text, re.M | re.S) or [0, ""])[1].strip()) < 20]
    if thin:
        out.append(f"use the Write tool to write {paths(root, sid)[1]} with the headings ## Intent, ## Context, ## PRD, ## Plan, ## Tests, each filled in (still missing: {', '.join(thin)})")
    for name in base_skills(root) or []:
        if name not in st.get("skills", []) and name != config(root).get("skill"):
            where = skill_path(root, name)
            out.append(f"load the skill {name}: " + (f"Read the whole file {where}" if where else "run the Skill tool with it"))
    return out


def looks_only(cmd, also=None):
    """True when every part of the command only looks. also: one more pattern of commands that count as looking."""
    if re.search(r"--output|--pre\b|--ext-diff|\bdate\s+-|[`]|\$\(|<\(|(?<![\d&])>(?!&)|\d>(?!&|\s*/dev/null)", cmd):
        return False
    return all(LOOK.match(p) or (also and also.match(p)) for p in re.split(r"&&|\|\||[;|\n]|(?<!>)&(?!\d)", cmd) if p.strip())


def deny(root, sid, tool, inp):
    """PreToolUse: the reason to block this call, or None."""
    if not config(root).get("skill"):
        return None
    if inp.get("dangerouslyDisableSandbox"):
        return "LOCKED. The sandbox stays on. A safety block stops this route: name it once, skip it, finish the rest."
    if tool in EDIT:
        if tool == "Write" and same(str(inp.get("file_path", "")), paths(root, sid)[1]):
            return None
    elif tool in SHELL:
        cmd = str(inp.get("command") or "\n".join(leaves(inp)))
        if looks_only(cmd) and (cmd.strip() or tool == "Bash"):
            return None
    elif reads_only(tool):
        return None
    todo = missing(root, sid)
    return "LOCKED. No change until the prep is done in this session: " + "; ".join(f"{i}) {t}" for i, t in enumerate(todo, 1)) if todo else None


HAND = re.compile(r"\b(you(?:'ll| will)? (?:need|have) to|you should|you must|please|can you|could you|go ahead and|you can)\s+(?:\w+\s+){0,3}?"
                  r"(edit|open|click|tap|paste|copy|type|run|install|restart|download|drag|add)\b", re.I)


def chat(text, gate_word, tok, skills=None):
    """Chat rules a machine can judge. Quoted text and code do not count.

    skills: (loaded, needed) when the project uses the skills proof. The receipt must then name the skills,
    and may only name ones the hook saw load.
    """
    plain = re.sub(r"```.*?```|`[^`]*`|\"[^\"]*\"|“[^”]*”|^>.*$|https?://\S+", " ", text, flags=re.S | re.M)
    bad = []
    if len(re.findall(r"\?(?=\s|$)", plain)) > 1:
        bad.append("more than one question. Ask one, or decide and say what you decided")
    words = len(" ".join(x for x in plain.splitlines() if not re.search(r"\b(GATE|TOK|STATE)\b", x)).split())
    if words > MAX_WORDS:
        bad.append(f"too long, {words} words. The limit is {MAX_WORDS}")
    m = HAND.search(plain)
    if m:
        bad.append(f"a hand step for the owner ({m.group(0).strip()!r}). Do it yourself, or name it as BLOCKED")
    if gate_word != "NO_CODE":
        state = re.findall(r"\bSTATE:?\s+(COMPLETE|PARTIAL|BLOCKED|FAILED)\b", plain)
        named = re.search(r"\bSKILLS:\s*([^|\n]*)", plain)
        line = f"GATE: {gate_word} | " + (f"SKILLS: {', '.join(skills[0]) or 'none'} | " if skills else "") + f"{tok} | STATE COMPLETE, PARTIAL, BLOCKED or FAILED"
        if not state or "GATE" not in text or "TOK" not in text or (skills and not named):
            bad.append(f"no receipt. End with this, filled in truthfully: {line}")
        elif state[-1] == "COMPLETE" and gate_word != "PASS":
            bad.append(f"it says COMPLETE but the gate says {gate_word}")
        if skills and named:
            said = [short(x.strip(" .")) for x in re.split(r"[,\s]+", named.group(1)) if x.strip(" .")]
            fake = [x for x in said if x not in skills[0] and x != "none"]
            left = [x for x in skills[1] if x not in said]
            if fake:
                bad.append(f"the receipt names a skill the hook never saw load: {', '.join(fake)}. Load it, or take it out")
            if left:
                bad.append(f"the receipt leaves out a base skill: {', '.join(left)}")
    return bad
