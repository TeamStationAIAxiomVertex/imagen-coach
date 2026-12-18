#!/usr/bin/env python3
"""Puts the harness where it must run. One kit for the whole company.

install.py install            this Mac: every Claude Code session, in any folder, trusted or not (~/.claude)
install.py project <folder>   one repo: its own copy of the kit, its gate config and its GitHub check
install.py check <folder>     does that repo's copy still match this one
install.py remove             take the Mac wide hooks out again

Other settings and hooks are kept. A backup of each settings file is written first.
Nothing is committed, pushed or deployed. A repo's own files (its PRD rules, its test script) are never touched.
"""
import hashlib, json, os, shutil, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
SOURCE = os.path.dirname(os.path.dirname(HERE))  # the repo this copy sits in
# What runs on a Mac wide install.
FILES = ("hook.sh", "boot.py", "harness.py", "done_gate.py", "lock.py", "rules.json", "LESSONS.md")
# The whole kit a repo carries: the code above, the installer, the kit's own tests and the templates.
# The lessons file is left out: each repo adds its own lessons, so it is seeded once and never replaced.
KIT = tuple(f for f in FILES if f != "LESSONS.md") + ("install.py", ".gitignore", "test_harness.py", "test_done_gate.py", "test_check_rules.py", "test_lockdown.py",
                                                      "rah.py", "verify_gate.py", "test_rah.py",  # Recursive Agent Harness: root check, self-test, done gate
                                                      "harness_receipt.py", "test_harness_receipt.py",  # RAH receipt gate
                                                      "kit/SKILL.md", "kit/done_gate.json", "kit/harness-gate.yml", "kit/plans.gitignore")
MARKS = ("/.claude/harness/harness.py\"", "/.claude/harness/hook.sh\"")  # the old entry point and the new one
MAC = 'sh "$HOME/.claude/harness/hook.sh" user'
REPO = 'sh "$CLAUDE_PROJECT_DIR/.claude/harness/hook.sh"'
EVENTS = {"SessionStart": (None, 30), "UserPromptSubmit": (None, 10), "PreToolUse": (None, 15), "PostToolUse": ("Read|Skill", 15), "Stop": (None, 960)}
REPO_EVENTS = {**EVENTS, "ConfigChange": ("project_settings|local_settings|user_settings", 10)}
# Prompts that hold in every permission mode, even when a hook cannot run.
ASK = ("Bash(git push)", "Bash(git push *)", "Bash(gh pr merge *)", "Bash(gh workflow run *)", "Edit(/.claude/harness/**)", "Edit(/.claude/settings.json)", "Edit(/.claude/done_gate.json)",
       "Edit(/check_rules.py)", "Edit(/.github/workflows/harness-gate.yml)", "mcp__*__send_message", "mcp__*__slack_send_message", "mcp__*__slack_schedule_message",
       "mcp__*__merge_pull_request", "mcp__*__push_files")


def held_by_git(path):
    """True when git already holds this exact file. A backup copy would then only be litter in the repo."""
    git = lambda *a: subprocess.run(["git", "-C", os.path.dirname(path), *a], capture_output=True).returncode
    return os.path.exists(path) and git("ls-files", "--error-unmatch", path) == 0 and git("diff", "--quiet", "HEAD", "--", path) == 0


def settings(path, command=None, events=None, ask=(), backup=True):
    """Rewrite one settings file: drop this harness's old hook entries, then add the given ones. All else is kept."""
    data, indent = {}, 2
    if os.path.exists(path):
        with open(path) as fh:
            text = fh.read()
        data = json.loads(text)  # stops here if the file is broken, so nothing is lost
        lines = text.splitlines()
        indent = len(lines[1]) - len(lines[1].lstrip()) if len(lines) > 1 and lines[1].startswith(" ") else 2  # keep the file's own style
        if backup:
            shutil.copy(path, f"{path}.backup-{time.strftime('%Y%m%d%H%M%S')}")
    hooks = data.setdefault("hooks", {})
    for ev in list(hooks):
        hooks[ev] = [g for g in hooks[ev] if not any(m in h.get("command", "") for m in MARKS for h in g.get("hooks", []))]
        if not hooks[ev]:
            del hooks[ev]
    for ev, (match, limit) in (events or {}).items():
        group = {"hooks": [{"type": "command", "command": command, "timeout": limit}]}
        if match:
            group["matcher"] = match
        hooks.setdefault(ev, []).append(group)
    if ask:
        rules = data.setdefault("permissions", {}).setdefault("ask", [])
        rules += [r for r in ask if r not in rules]
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path + ".new", "w") as fh:
        json.dump(data, fh, indent=indent)
        fh.write("\n")
    os.replace(path + ".new", path)


def copy(names, folder):
    for name in names:
        dest = os.path.join(folder, name)
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        shutil.copy(os.path.join(HERE, name), dest)


def install(home):
    """Mac wide: covers every session whose project has no live lock of its own."""
    base, skill, plans = (os.path.join(home, *x) for x in ((".claude", "harness"), (".claude", "skills", "full-harness"), (".harness-plans",)))
    for d in (base, skill, plans):
        os.makedirs(d, exist_ok=True)
    copy(FILES, base)
    shutil.copy(os.path.join(HERE, "kit", "SKILL.md"), skill)  # the general skill text, not one project's
    with open(os.path.join(home, ".claude", "done_gate.json"), "w") as fh:
        json.dump({"lock": {"skill": "full-harness"}}, fh)
    settings(os.path.join(home, ".claude", "settings.json"), MAC, EVENTS)


def remove(home):
    settings(os.path.join(home, ".claude", "settings.json"))


def project(target):
    """Put the kit into one repo. Returns the lines to show: what was written and what was left alone."""
    target = os.path.realpath(target)
    if not os.path.exists(os.path.join(target, ".git")):
        raise SystemExit(f"{target} is not the top folder of a git repo")
    if target == os.path.realpath(SOURCE):
        raise SystemExit("that is the copy this installer runs from")
    said = []
    copy(KIT, os.path.join(target, ".claude", "harness"))
    shutil.copy(os.path.join(SOURCE, "check_rules.py"), os.path.join(target, "check_rules.py"))
    said.append(f"wrote  the kit: {len(KIT)} files in .claude/harness, and check_rules.py")
    for name, dest in (("LESSONS.md", ".claude/harness/LESSONS.md"), ("kit/SKILL.md", ".claude/skills/full-harness/SKILL.md"), ("kit/done_gate.json", ".claude/done_gate.json"),
                       ("kit/plans.gitignore", ".harness-plans/.gitignore"), ("kit/harness-gate.yml", ".github/workflows/harness-gate.yml")):
        full = os.path.join(target, dest)
        if os.path.exists(full):
            said.append(f"kept   {dest} (the repo's own)")
        else:
            os.makedirs(os.path.dirname(full), exist_ok=True)
            shutil.copy(os.path.join(HERE, name), full)
            said.append(f"wrote  {dest}")
    gate = os.path.join(target, ".claude", "done_gate.json")
    with open(gate) as fh:
        cfg = json.load(fh)
    if not (cfg.get("lock") or {}).get("skill"):
        cfg["lock"] = {"skill": "full-harness"}
        with open(gate, "w") as fh:
            json.dump(cfg, fh, indent=1)
            fh.write("\n")
        said.append("wrote  the lock is now on in .claude/done_gate.json")
    conf = os.path.join(target, ".claude", "settings.json")
    settings(conf, REPO, REPO_EVENTS, ASK, backup=not held_by_git(conf))
    said.append("wrote  hooks and ask rules in .claude/settings.json (other settings kept)")
    said.append("next   review, commit and push in that repo. This installer never does.")
    return said


def digest(path):
    try:
        with open(path, "rb") as fh:
            return hashlib.sha256(fh.read()).hexdigest()
    except OSError:
        return ""


def check(target):
    """Kit files in a repo that differ from this copy, or are missing there."""
    target = os.path.realpath(target)
    pairs = [(os.path.join(HERE, n), os.path.join(target, ".claude", "harness", n), ".claude/harness/" + n) for n in KIT]
    pairs.append((os.path.join(SOURCE, "check_rules.py"), os.path.join(target, "check_rules.py"), "check_rules.py"))
    return [name for mine, theirs, name in pairs if digest(mine) != digest(theirs)]


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd in ("install", "mac"):
        install(os.path.expanduser("~"))
        print("install done")
    elif cmd == "remove":
        remove(os.path.expanduser("~"))
        print("remove done")
    elif cmd == "project" and len(sys.argv) > 2:
        print(*project(sys.argv[2]), sep="\n")
    elif cmd == "check" and len(sys.argv) > 2:
        drift = check(sys.argv[2])
        print(*([f"differs  {n}" for n in drift] or ["same as this copy"]), sep="\n")
        sys.exit(bool(drift))
    else:
        raise SystemExit(__doc__)
