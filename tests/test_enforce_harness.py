"""Tests for harness/enforce_harness.py, fitted to Sonia's repo.
Run: python3 -B -m unittest discover -s tests -p "test_*.py"
"""
import json
import os
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "harness" / "enforce_harness.py"
FORBIDDEN = ("teamstation", "nebula", "axiom", "veteran", "pharmacy", "refill", "988")


def run(args=None, payload=None):
    env = {k: v for k, v in os.environ.items() if k not in ("CLAUDE_PROJECT_DIR", "GEMINI_PROJECT_DIR", "CODEX_PROJECT_DIR")}
    env["CLAUDE_PROJECT_DIR"] = str(ROOT)
    return subprocess.run([sys.executable, "-B", str(SCRIPT), *(args or [])], input=json.dumps(payload) if payload is not None else "",
                          capture_output=True, text=True, cwd=ROOT, env=env, timeout=120)


def load(objective):
    r = run(["--load-skills", objective])
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


class SkillIndex(unittest.TestCase):
    def test_index_has_exactly_sonias_six_skills(self):
        index = json.loads((ROOT / "harness" / "skills-index.json").read_text(encoding="utf-8"))
        ids = sorted(s["id"] for s in index["skills"])
        self.assertEqual(ids, ["listings", "mcp_server", "publish_gate", "seo_ranking", "site_content", "spanish_summary"])

    def test_harness_files_hold_no_other_project_terms(self):
        for name in ("skills-index.json", "AGENT_HARNESS.md", "sonia-objective.md"):
            text = (ROOT / "harness" / name).read_text(encoding="utf-8").lower()
            for term in FORBIDDEN:
                self.assertNotIn(term, text, f"{term} found in harness/{name}")


class Loader(unittest.TestCase):
    def test_mcp_objective_loads_the_mcp_skill(self):
        ids = [s["id"] for s in load("fix the MCP server tool descriptions for 3.0.0")["matchedSkills"]]
        self.assertIn("mcp_server", ids)

    def test_publish_objective_loads_the_publish_gate_first(self):
        ids = [s["id"] for s in load("deploy the site and merge the pull request")["matchedSkills"]]
        self.assertEqual(ids[0], "publish_gate")

    def test_publish_gate_outranks_a_skill_with_more_keyword_hits(self):
        ids = [s["id"] for s in load("publish the new mcp tool")["matchedSkills"]]
        self.assertEqual(ids[0], "publish_gate")

    def test_unknown_objective_falls_back_to_site_content(self):
        ids = [s["id"] for s in load("zzzz qqqq")["matchedSkills"]]
        self.assertEqual(ids, ["site_content"])

    def test_requirements_doc_carries_sonias_facts(self):
        criteria = " ".join(load("update the answer cards")["requirementsDoc"]["acceptanceCriteria"])
        self.assertIn("2011", criteria)
        self.assertIn("no prices", criteria.lower())


class Gates(unittest.TestCase):
    def test_force_push_is_blocked(self):
        r = run(payload={"hook_event_name": "PreToolUse", "tool_name": "Bash", "tool_input": {"command": "git push --force origin main"}})
        self.assertEqual(r.returncode, 2)

    def test_diagnosis_request_needs_confirm(self):
        r = run(payload={"hook_event_name": "PreToolUse", "tool_name": "mcp__sonia__solicitar_diagnostico", "tool_input": {}})
        self.assertEqual(r.returncode, 2)
        r = run(payload={"hook_event_name": "PreToolUse", "tool_name": "mcp__sonia__solicitar_diagnostico", "tool_input": {"confirmed": True, "idempotencyKey": "k1"}})
        self.assertEqual(r.returncode, 0)

    def test_plain_read_is_allowed(self):
        r = run(payload={"hook_event_name": "PreToolUse", "tool_name": "Read", "tool_input": {"file_path": "README.md"}})
        self.assertEqual(r.returncode, 0)

    def test_checklist_lists_requirements_sections(self):
        r = run(["--checklist", "update the answer cards"])
        self.assertEqual(r.returncode, 0, r.stderr)
        for section in ("Requirements Document", "Proper Skills Loaded", "Execution Plan", "Acceptance Criteria", "Execution Checklist"):
            self.assertIn(section, r.stdout)


if __name__ == "__main__":
    unittest.main()
