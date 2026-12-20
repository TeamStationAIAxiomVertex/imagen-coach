#!/usr/bin/env python3
"""Sonia harness: skill loader, requirements doc, checklist and pre-tool locks.

Adapted for coachdeimagen.com from the shared "nuclear harness" bundle (enforce_harness.py).
Python 3 stdlib only. It never downloads anything (no npx), and it sits beside RAH:
RAH (.claude/harness/) owns the Stop done gate; this script adds the objective, skills and locks.

  python3 -B harness/enforce_harness.py --load-skills "<objective>"
  python3 -B harness/enforce_harness.py --gauntlet --checklist "<objective>"
  python3 -B harness/enforce_harness.py --verify-checklist <path>
  Hook use: UserPromptSubmit and PreToolUse read a JSON payload on stdin. Exit 2 blocks.
"""

import argparse
import json
import os
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

REQUIRED_HARNESS_FILES = [
    "harness/AGENT_HARNESS.md",
    "harness/sonia-objective.md",
    "harness/skills-index.json",
    "harness/enforce_harness.py",
]

DANGEROUS_CMD_PATTERNS = [
    r"\brm\s+-rf\s+/",
    r"--no-verify",
    r"\bgit\s+push\s+.*--force",
    r"\bcurl\b.*\|\s*(bash|sh)\b",
]

# MCP tools that write something for a real person. They run only after the person confirms.
CONFIRM_TOOLS = ("solicitar_diagnostico", "request_diagnostic")

HAND_ASSUMPTION_REGEX = re.compile(r"\b(click here|press ctrl|scroll down|type into|copy and paste)\b", re.I)


def estimate_tokens(value: object) -> int:
    text = value if isinstance(value, str) else json.dumps(value)
    return max(1, (len(text) + 3) // 4) if text else 0


def block_action(reason: str) -> None:
    print(reason, file=sys.stderr)
    sys.exit(2)


def allow_action(context_injection: str = "") -> None:
    if context_injection:
        print(context_injection)
    sys.exit(0)


def check_harness_integrity(project_dir: Path) -> list:
    return [rel for rel in REQUIRED_HARNESS_FILES if not (project_dir / rel).exists()]


def build_requirements_doc(objective: str, capsules: list, total: int, ceiling: int, standing: list) -> dict:
    slug = re.sub(r"[^a-z0-9]+", "-", objective.lower()).strip("-")[:36] or "objective"
    mutates = any(s.get("mutatesState", False) for s in capsules)
    criteria = []
    for cap in capsules:
        for item in cap.get("expertChecklist", []):
            if item not in criteria:
                criteria.append(item)
    criteria += [c for c in standing if c not in criteria]
    if mutates:
        criteria.append("Stop at the publish gate until Lonnie says YES to this exact action.")
    plan = [
        f"1. Lock this requirements doc and load only the matched skills ({', '.join(s['id'] for s in capsules)}).",
        "2. Read harness/sonia-objective.md and .claude/harness/LESSONS.md.",
        "3. Write the failing test first, then the change, then see it pass.",
        "4. Run npm run verify and RAH.",
        "5. Print the checklist and report in plain words.",
    ]
    return {
        "objectiveId": f"REQ-{slug}",
        "rawObjective": objective,
        "intentSummary": "Do " + " + ".join(s["plainTitle"] for s in capsules) + " for coachdeimagen.com from Sonia's approved facts.",
        "properSkills": [{"id": s["id"], "plainTitle": s["plainTitle"], "scopedTool": s["scopedTool"],
                          "mutatesState": bool(s.get("mutatesState")), "confirmationRequired": bool(s.get("mutatesState"))} for s in capsules],
        "deferredSkillCount": max(0, total - len(capsules)),
        "executionPlan": plan,
        "acceptanceCriteria": criteria,
        "constraints": {"iceTokenCeiling": ceiling, "requireOwnerYesToPublish": True, "requireTwoStepMutationConfirm": mutates},
    }


def load_skills_for_objective(project_dir: Path, objective: str, max_skills: int = 2) -> dict:
    """Deterministic keyword match. Loads at most max_skills skills; the rest stay deferred."""
    data = json.loads((project_dir / "harness" / "skills-index.json").read_text(encoding="utf-8"))
    skills = data.get("skills", [])
    ceiling = int(data.get("tokenCeilingPerTurn", 1200))
    text = re.sub(r"\s+", " ", re.sub(r"[^a-z0-9ñáéíóú\s]", " ", objective.lower())).strip()
    words = set(text.split())
    scored = []
    for skill in skills:
        score = sum(3.0 if kw in words else 1.5 if kw in text else 0.0 for kw in skill.get("keywords", []))
        if skill.get("priorityOverride") and score > 0:
            score += 6.0
        if score > 0:
            scored.append((score, skill))
    scored.sort(key=lambda item: item[0], reverse=True)
    selected = [s for _, s in scored[:max_skills]]
    if not selected and skills:
        fallback = data.get("fallbackSkill")
        selected = [next((s for s in skills if s["id"] == fallback), skills[0])]
    keys = ("id", "plainTitle", "mcpServer", "scopedTool", "mutatesState", "allowedFields", "expertChecklist", "capsulePrompt", "spokenTemplate")
    capsules = [{k: s.get(k) for k in keys} for s in selected]
    packet = {
        "objective": objective,
        "totalCatalogSkills": len(skills),
        "loadedSkillCount": len(capsules),
        "deferredSkillsSkipped": len(skills) - len(capsules),
        "requirementsDoc": build_requirements_doc(objective, capsules, len(skills), ceiling, data.get("standingCriteria", [])),
        "matchedSkills": capsules,
        "tokenCeilingPerTurn": ceiling,
    }
    packet["estimatedPacketTokens"] = estimate_tokens(packet)
    return packet


def run_gauntlet_checks(project_dir: Path) -> tuple:
    """The fast gate: the ontology tests. The full gate is npm run verify, run by RAH's Stop hook."""
    try:
        r = subprocess.run(["node", "--test", "tests/sonia-ontology.test.mjs"], cwd=str(project_dir), capture_output=True, text=True, timeout=120)
    except FileNotFoundError:
        return False, "GAUNTLET_BLOCKED: node was not found"
    except subprocess.TimeoutExpired:
        return False, "GAUNTLET_BLOCKED: the ontology tests timed out"
    if r.returncode != 0:
        return False, "GAUNTLET_BLOCKED: tests/sonia-ontology.test.mjs failed"
    return True, "GAUNTLET_PASS: ontology tests green"


def render_execution_checklist_markdown(project_dir: Path, packet: dict, gauntlet_ran=False, gauntlet_ok=False, gauntlet_report="") -> str:
    req = packet["requirementsDoc"]
    boot = estimate_tokens((project_dir / "harness" / "AGENT_HARNESS.md").read_text(encoding="utf-8"))
    rows = [
        ("SESSION_BOOT", "Session contract loaded", boot <= 950, f"AGENT_HARNESS.md ({boot}/950 tok)"),
        ("REQUIREMENTS_DOC", "Requirements document locked", True, f"{req['objectiveId']} ({len(req['acceptanceCriteria'])} criteria)"),
        ("SKILL_LOADING", "Matched skills loaded", packet["loadedSkillCount"] >= 1, f"{', '.join(s['id'] for s in req['properSkills'])}; {packet['deferredSkillsSkipped']} deferred"),
        ("ICE_CONTEXT", "Context packet within budget", packet["estimatedPacketTokens"] <= packet["tokenCeilingPerTurn"], f"{packet['estimatedPacketTokens']}/{packet['tokenCeilingPerTurn']} tok"),
        ("TDD_GATE", "Test failed first, then passed", False, "Record the red and green runs for this change"),
        ("GAUNTLET", "Ontology tests", gauntlet_ran and gauntlet_ok, gauntlet_report if gauntlet_ran else "Run with --gauntlet"),
        ("VERIFY", "npm run verify passes", False, "Run npm run verify and quote its ledger"),
        ("RAH", "RAH done gate", False, "Run python3 -B .claude/harness/rah.py"),
        ("OWNER_YES", "Lonnie's YES before any push, merge or deploy", False, "A merge to main publishes the site"),
    ]
    done = sum(1 for _, _, ok, _ in rows if ok)
    lines = [
        "# Sonia: requirements and execution checklist",
        f"Generated: `{datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}` | Objective ID: `{req['objectiveId']}` | Checked here: `{done}/{len(rows)}`",
        "",
        "## 1. Requirements Document",
        f"- **Objective**: {req['rawObjective']}",
        f"- **Intent**: {req['intentSummary']}",
        "",
        f"### Proper Skills Loaded ({len(req['properSkills'])}, {req['deferredSkillCount']} deferred)",
        *[f"- `{s['id']}` -> `{s['scopedTool']}` (confirmRequired={s['confirmationRequired']})" for s in req["properSkills"]],
        "",
        "### Execution Plan",
        *req["executionPlan"],
        "",
        "### Acceptance Criteria",
        *[f"- {c}" for c in req["acceptanceCriteria"]],
        "",
        "## 2. Execution Checklist",
        *[f"- [{'x' if ok else ' '}] **{cid}** — {label}: {ev}" for cid, label, ok, ev in rows],
    ]
    return "\n".join(lines)


def verify_checklist_markdown(path: Path) -> tuple:
    if not path.exists():
        return False, f"CHECKLIST_BLOCKED: no checklist at {path}"
    text = path.read_text(encoding="utf-8")
    missing = [s for s in ("Requirements Document", "Proper Skills Loaded", "Execution Plan", "Acceptance Criteria", "Execution Checklist") if s not in text]
    if missing:
        return False, f"CHECKLIST_BLOCKED: missing sections: {', '.join(missing)}"
    open_rows = re.findall(r"^- \[ \]\s+\*\*([A-Z0-9_]+)\*\*", text, flags=re.M)
    if open_rows:
        return False, f"CHECKLIST_BLOCKED: open items: {', '.join(open_rows)}"
    checked = re.findall(r"^- \[x\]\s+\*\*([A-Z0-9_]+)\*\*", text, flags=re.M)
    if len(checked) < 9:
        return False, f"CHECKLIST_BLOCKED: expected 9 checked items, found {len(checked)}"
    return True, "CHECKLIST_PASS: all 9 items checked"


def resolve_project_dir(payload=None) -> Path:
    payload = payload or {}
    return Path(os.environ.get("CLAUDE_PROJECT_DIR") or payload.get("cwd") or os.getcwd())


def main() -> None:
    parser = argparse.ArgumentParser(description="Sonia harness: skills, requirements, checklist, locks")
    parser.add_argument("--load-skills", default=None)
    parser.add_argument("--max-skills", type=int, default=2)
    parser.add_argument("--gauntlet", action="store_true")
    parser.add_argument("--checklist", default=None)
    parser.add_argument("--verify-checklist", default=None)
    args = parser.parse_args()
    project_dir = resolve_project_dir()

    if args.verify_checklist is not None:
        ok, report = verify_checklist_markdown(Path(args.verify_checklist))
        print(report)
        sys.exit(0 if ok else 2)

    if args.load_skills is not None or args.gauntlet or args.checklist is not None:
        missing = check_harness_integrity(project_dir)
        if missing:
            block_action(f"HARNESS_BLOCKED: missing files: {', '.join(missing)}")
        if args.load_skills is not None:
            print(json.dumps(load_skills_for_objective(project_dir, args.load_skills, args.max_skills), indent=2, ensure_ascii=False))
            sys.exit(0)
        ok, report = run_gauntlet_checks(project_dir) if args.gauntlet else (True, "")
        if args.checklist is None:
            print(report)
            sys.exit(0 if ok else 2)
        if not ok:
            block_action(report)
        packet = load_skills_for_objective(project_dir, args.checklist, args.max_skills)
        print(render_execution_checklist_markdown(project_dir, packet, args.gauntlet, ok, report))
        sys.exit(0)

    raw = sys.stdin.read().strip()
    try:
        payload = json.loads(raw) if raw else {}
    except json.JSONDecodeError:
        payload = {}
    project_dir = resolve_project_dir(payload)
    event = payload.get("hook_event_name", "")

    if event in ("UserPromptSubmit", "SessionStart"):
        missing = check_harness_integrity(project_dir)
        if missing:
            block_action(f"HARNESS_BLOCKED: missing files ({', '.join(missing)}).")
        prompt = str(payload.get("prompt", "")).strip()
        note = "Sonia harness: read harness/sonia-objective.md. Skills for this task:"
        if prompt:
            packet = load_skills_for_objective(project_dir, prompt)
            note += " " + ", ".join(s["id"] for s in packet["matchedSkills"]) + f" ({packet['requirementsDoc']['objectiveId']})."
        allow_action(note)

    if event == "PreToolUse":
        tool = str(payload.get("tool_name", ""))
        tool_input = payload.get("tool_input") or {}
        cmd = str(tool_input.get("command", ""))
        for pattern in DANGEROUS_CMD_PATTERNS:
            if re.search(pattern, cmd):
                block_action(f"PRETOOL_BLOCKED: forbidden command pattern ({pattern}).")
        if any(t in tool.lower() for t in CONFIRM_TOOLS):
            if not (tool_input.get("confirmed") is True and tool_input.get("idempotencyKey")):
                block_action(f"CONFIRM_LOCK_BLOCKED: {tool} needs confirmed=true and an idempotencyKey after the person confirms.")
        allow_action()

    if event == "Stop":
        last = str(payload.get("last_assistant_message", ""))
        if last and HAND_ASSUMPTION_REGEX.search(last):
            block_action("HANDS_FREE_BLOCKED: the reply asks for hand steps. Rewrite it.")
        allow_action()

    allow_action()


if __name__ == "__main__":
    main()
