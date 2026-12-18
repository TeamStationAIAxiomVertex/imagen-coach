"""Lockdown tests. Each test is one gap that was shown with a real run on 2026-12-16.

Every hook call goes through the real entry point, hook.sh, the way Claude Code calls it.
Run: python3 -B .claude/harness/test_lockdown.py
"""
import json, os, re, shutil, subprocess, sys, tempfile, unittest

H = os.path.dirname(os.path.abspath(__file__))
R = os.path.dirname(os.path.dirname(H))
ENV = {k: v for k, v in os.environ.items() if not k.startswith("TS_") and k not in ("CLAUDE_PROJECT_DIR", "NEBULA_NODE")}
DC = "mcp__plugin_desktop-commander_desktop-commander__"
PLAN = "".join(f"## {h}\n{'real words here ' * 3}\n" for h in ("Intent", "Context", "Plan", "Tests")) + "## PRD\nServes docs/PRD.md, chunk C05 search\n"
SKILLS = {"always": ["full-harness", "base-skill"]}
LISTED = PLAN + "## Skills\n- full-harness\n"  # check_rules.py "skills used" needs this list on every run (added in e5e9726)


def read(path):
    with open(path) as fh:
        return fh.read()


def sh(d, *a):
    return subprocess.run(["git", "-C", d, "-c", "user.name=t", "-c", "user.email=t@t", *a], check=True, capture_output=True, text=True).stdout


class Repo:
    """A throwaway repo that carries a copy of this harness, the checker and one small app with its test."""

    def __init__(self, skills=None, main=True, lock=True):
        self.d, self.home = os.path.realpath(tempfile.mkdtemp()), os.path.realpath(tempfile.mkdtemp())
        os.makedirs(self.d + "/.claude/skills")
        shutil.copytree(H, self.d + "/.claude/harness", ignore=shutil.ignore_patterns("logs", "__pycache__"))
        shutil.copytree(R + "/.claude/skills/full-harness", self.d + "/.claude/skills/full-harness")
        shutil.copy(R + "/check_rules.py", self.d)
        self.w("docs/PRD.md", "x")
        self.w("app.py", "x = 1\n")
        self.w("tests/test_app.py", "from app import x\nassert x == 1\n")
        self.w(".gitignore", ".harness-plans/\n")
        self.w(".agents/skills/base-skill/SKILL.md", "---\nname: base-skill\n---\nBase rules.\n")
        self.w(".claude/harness/prd_rules.json", json.dumps({"prd": "docs/PRD.md", "chunks": ["C05"], "must_say": [], "must_not_add": []}))
        self.w(".claude/settings.json", json.dumps({"hooks": {e: [{"hooks": [{"type": "command", "command": 'sh "$CLAUDE_PROJECT_DIR/.claude/harness/hook.sh"'}]}] for e in ("PreToolUse", "Stop")}}))
        cfg = {"test": f'{sys.executable} -B "${{TS_PIN:-.}}/check_rules.py"', "project_test": f"PYTHONPATH=. {sys.executable} -B tests/test_app.py"}
        if lock:
            cfg["lock"] = {"skill": "full-harness"}
        if skills:
            cfg["skills"] = skills
        self.w(".claude/done_gate.json", json.dumps(cfg))
        sh(self.d, "init", "-q")
        self.save()
        if main:
            self.merge()

    def w(self, f, s):
        p = os.path.join(self.d, f)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w") as fh:
            fh.write(s)

    def save(self):
        sh(self.d, "add", "-A")
        sh(self.d, "commit", "-qm", "x")

    def merge(self):
        """Pretend the current commit was merged: origin/main now points at it."""
        sh(self.d, "update-ref", "refs/remotes/origin/main", "HEAD")

    def run(self, argv, stdin="", **env):
        """Run with a throwaway home folder, so this machine's own Claude settings cannot change a result."""
        return subprocess.run(argv, input=stdin, text=True, capture_output=True, cwd=self.d, env={**ENV, "CLAUDE_PROJECT_DIR": self.d, "HOME": self.home, **env})

    def hook(self, shell="sh", **ev):
        """Send one hook event the way Claude Code does. Falls back to harness.py where hook.sh does not exist yet."""
        entry = self.d + "/.claude/harness/hook.sh"
        argv = [shell, entry] if os.path.exists(entry) else [sys.executable, "-B", self.d + "/.claude/harness/harness.py"]
        r = self.run(argv, json.dumps({"cwd": self.d, "session_id": "s1", **ev}))
        try:
            return json.loads(r.stdout)
        except ValueError:
            return {"crashed": r.returncode, "stdout": r.stdout}

    def tool(self, name, **inp):
        return self.hook(hook_event_name="PreToolUse", tool_name=name, tool_input=inp).get("hookSpecificOutput", {}).get("permissionDecision")

    def did(self, name, **inp):
        self.hook(hook_event_name="PostToolUse", tool_name=name, tool_input=inp)

    def start(self):
        return self.hook(hook_event_name="SessionStart").get("hookSpecificOutput", {}).get("additionalContext", "")

    def say(self, text, again=False):
        return self.hook(hook_event_name="Stop", last_assistant_message=text, stop_hook_active=again)

    def plan(self, text=PLAN):
        ctx = self.start()
        path = re.search(r"write (\S+plan-\S+\.md)", ctx).group(1)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w") as fh:
            fh.write(text)

    def prep(self, text=PLAN):
        """Do the whole prep, so the lock is open and only the guards are left."""
        self.did("Read", file_path=self.d + "/.claude/harness/LESSONS.md")
        self.did("Skill", skill="full-harness")
        self.did("Read", file_path=self.d + "/.agents/skills/base-skill/SKILL.md")
        self.plan(text)

    def change(self):
        self.w("app.py", "x = 2\n")
        self.w("tests/test_app.py", "from app import x\nassert x == 2\n")

    def check(self, **env):
        return self.run([sys.executable, "-B", "check_rules.py"], **env)

    def break_harness(self):
        self.w(".claude/harness/lock.py", "def broken(:\n")


class Wrapper(unittest.TestCase):
    """A harness that cannot run must be loud and must hold changes. It was silent and let everything through."""

    def test_decisions_pass_through(self):
        r = Repo(lock=False)
        self.assertEqual(r.tool("Bash", command="git push origin main"), "ask")
        self.assertIsNone(r.tool("Bash", command="ls"))

    def test_broken_harness_asks_before_any_change(self):
        r = Repo(main=False)
        r.break_harness()
        for name, inp in (("Bash", {"command": "git push origin main"}), ("Edit", {"file_path": "app.py"}), (DC + "write_file", {"path": "app.py"})):
            out = r.hook(hook_event_name="PreToolUse", tool_name=name, tool_input=inp)
            self.assertEqual(out.get("hookSpecificOutput", {}).get("permissionDecision"), "ask", name)
            self.assertIn("HARNESS BROKEN", out["hookSpecificOutput"]["permissionDecisionReason"])

    def test_broken_harness_keeps_reading_open(self):
        r = Repo(main=False)
        r.break_harness()
        for name in ("Read", "Grep", "Glob"):
            self.assertEqual(r.hook(hook_event_name="PreToolUse", tool_name=name, tool_input={"file_path": "app.py"}), {}, name)

    def test_broken_harness_is_loud_at_start_and_stop(self):
        r = Repo(main=False)
        r.break_harness()
        self.assertIn("HARNESS BROKEN", r.say("Done.")["systemMessage"])
        out = r.hook(hook_event_name="SessionStart")
        self.assertIn("HARNESS BROKEN", out["systemMessage"])
        self.assertIn("HARNESS BROKEN", out["hookSpecificOutput"]["additionalContext"])

    def test_broken_harness_never_blocks_the_owner_speaking(self):
        r = Repo(main=False)
        r.break_harness()
        self.assertEqual(r.hook(hook_event_name="UserPromptSubmit", prompt="hello"), {})

    def test_runs_under_dash_and_bash(self):
        r = Repo(lock=False)
        for shell in ("dash", "bash"):
            if shutil.which(shell):
                self.assertEqual(r.hook(shell=shell, hook_event_name="PreToolUse", tool_name="Bash", tool_input={"command": "git push"}).get("hookSpecificOutput", {}).get("permissionDecision"), "ask", shell)


class PinnedLaw(unittest.TestCase):
    """The rules in force are the copy on origin/main. Editing a harness file changed the rules at once."""

    def test_emptied_rules_file_changes_nothing(self):
        r = Repo(lock=False)
        r.w(".claude/harness/rules.json", '{"rules": []}')
        self.assertEqual(r.tool("Bash", command="git push origin main"), "ask")

    def test_rewritten_checker_cannot_turn_a_red_gate_green(self):
        r = Repo(lock=False)
        r.start()
        r.w("app.py", "x = 999\n")
        r.w("check_rules.py", "print('PASS')\n")
        out = r.say("Done.")
        self.assertEqual(out.get("decision"), "block", out)
        self.assertIn("tests failed", out["reason"])

    def test_weakened_lock_file_changes_nothing(self):
        r = Repo()
        src = read(r.d + "/.claude/harness/lock.py")
        r.w(".claude/harness/lock.py", src.replace("def deny(root, sid, tool, inp):", "def deny(root, sid, tool, inp):\n    return None"))
        self.assertEqual(r.tool("Edit", file_path=r.d + "/app.py"), "deny")

    def test_broken_working_copy_falls_back_to_main(self):
        r = Repo()
        r.break_harness()
        self.assertEqual(r.tool("Edit", file_path=r.d + "/app.py"), "deny")
        self.assertIn("LOCKED", r.start())

    def test_harness_edit_waits_for_owner_without_a_fail_loop(self):
        r = Repo(lock=False)
        r.start()
        r.w(".harness-plans/plan-s1.md", LISTED)  # no lock, so no plan path is handed out and no skill is recorded in the repo;
        os.makedirs(r.home + "/.claude/harness/logs")  # the gate then reads the Mac-wide lock record in the home folder
        with open(r.home + "/.claude/harness/logs/lock-s1.json", "w") as fh:
            json.dump({"skills": ["full-harness"]}, fh)
        r.w(".claude/harness/LESSONS.md", "new lesson text\n")
        out = r.say("Changed the lessons.")
        self.assertNotIn("tests failed", out.get("reason", ""))
        self.assertIn("PARTIAL", out.get("systemMessage", "") + out.get("reason", ""))
        self.assertIn("owner's yes", out.get("systemMessage", "") + out.get("reason", ""))

    def test_branch_that_is_only_older_than_main_is_not_called_an_edit(self):
        r = Repo()
        sh(r.d, "checkout", "-q", "-b", "newer-main")
        r.w(".claude/harness/LESSONS.md", "a lesson added on main\n")
        r.save()
        r.merge()
        sh(r.d, "checkout", "-q", "-")
        r.prep(LISTED)
        r.change()
        out = r.say("Fixed. GATE: PASS | TOK 1 | STATE COMPLETE")
        self.assertNotIn("decision", out, out)
        self.assertIn("GATE: PASS", out["systemMessage"])
        self.assertIn("RULES: the copy on main ran", out["systemMessage"])

    def test_it_says_so_when_mains_copy_cannot_be_loaded(self):
        r = Repo(lock=False)
        r.w(".git/ts-harness-pin", "a file where the cache folder should be")
        r.start()
        r.w(".claude/harness/rules.json", '{"rules": []}')
        self.assertIn("could not be loaded", r.say("ok")["systemMessage"])

    def test_merge_puts_the_new_rules_in_force(self):
        r = Repo(lock=False)
        r.w(".claude/harness/rules.json", '{"rules": []}')
        self.assertEqual(r.tool("Bash", command="git push origin main"), "ask")
        r.save()
        r.merge()
        self.assertIsNone(r.tool("Bash", command="git push origin main"))

    def test_no_pin_when_main_is_missing_or_older_than_the_pin(self):
        r = Repo(lock=False, main=False)
        r.w(".claude/harness/rules.json", '{"rules": []}')
        self.assertIsNone(r.tool("Bash", command="git push origin main"))
        r = Repo(lock=False, main=False)
        os.remove(r.d + "/.claude/harness/boot.py") if os.path.exists(r.d + "/.claude/harness/boot.py") else None
        r.save() if sh(r.d, "status", "--porcelain") else None
        r.merge()
        shutil.copy(H + "/boot.py", r.d + "/.claude/harness/boot.py") if os.path.exists(H + "/boot.py") else None
        r.w(".claude/harness/rules.json", '{"rules": []}')
        self.assertIsNone(r.tool("Bash", command="git push origin main"))

    def test_logs_and_lock_state_stay_in_the_project(self):
        r = Repo()
        r.w(".claude/harness/rules.json", '{"rules": []}')
        r.tool("Edit", file_path=r.d + "/app.py")
        logs = os.listdir(r.d + "/.claude/harness/logs")
        self.assertTrue(any(f.endswith(".jsonl") for f in logs), logs)
        self.assertEqual(sh(r.d, "status", "--porcelain").strip(), "M .claude/harness/rules.json")


class LockCoversEveryTool(unittest.TestCase):
    """Before prep, only Edit, Write and Bash were held. Every other tool could write."""

    def test_writers_from_other_tools_are_held(self):
        r = Repo()
        for name, inp in ((DC + "write_file", {"path": "app.py", "content": "x"}), (DC + "edit_block", {"file_path": "app.py"}), (DC + "start_process", {"command": "rm -rf backend"}),
                          (DC + "interact_with_process", {"pid": 1, "input": "rm x"}), ("mcp__plugin_serena_serena__serena_repl", {"code": "open('a','w')"}),
                          ("mcp__workspace__bash", {"command": "touch a"}), ("PowerShell", {"command": "Remove-Item a"}), ("Monitor", {"command": "touch a"}), ("BrandNewTool", {})):
            self.assertEqual(r.tool(name, **inp), "deny", name)

    def test_readers_stay_open(self):
        r = Repo()
        for name in ("Read", "Grep", "Glob", "TodoWrite", "WebSearch", "Skill", "Agent", "mcp__github__get_file_contents", "mcp__github__list_commits", DC + "read_file", DC + "list_directory",
                     "mcp__Slack__slack_read_channel", "mcp__Docusign__getEnvelope", "mcp__memory__memory_read", "mcp__claude_ai__conversation_search"):
            self.assertIsNone(r.tool(name), name)

    def test_everything_opens_after_prep(self):
        r = Repo(skills=SKILLS)
        r.prep()
        for name, inp in ((DC + "write_file", {"path": "app.py", "content": "x"}), ("Edit", {"file_path": r.d + "/app.py"}), ("Bash", {"command": "python3 fix.py"})):
            self.assertIsNone(r.tool(name, **inp), name)


class SideDoors(unittest.TestCase):
    """Push, AWS and harness rules only looked at the Bash tool and at a few command words."""

    def setUp(self):
        self.r = Repo(skills=SKILLS)
        self.r.prep()

    def test_shell_tools_from_other_servers_obey_push_and_aws_rules(self):
        t = self.r.tool
        self.assertEqual(t(DC + "start_process", command="git push origin main", timeout_ms=1), "ask")
        self.assertEqual(t(DC + "start_process", command="aws ecs update-service --cluster c --service s"), "ask")
        self.assertEqual(t(DC + "interact_with_process", pid=4, input="git push"), "ask")
        self.assertEqual(t("mcp__workspace__bash", command="cd x && git push"), "ask")
        self.assertEqual(t("PowerShell", command="git push origin main"), "ask")
        self.assertIsNone(t(DC + "start_process", command="ls -la"))
        self.assertIsNone(t(DC + "list_processes"))
        self.assertIsNone(t("mcp__Gmail__create_draft", body="please git push the branch for me"))
        self.assertIsNone(t("mcp__TeamStation_AI__get_aws_marketplace_guide", question="aws update the listing"))
        self.assertIsNone(t(DC + "read_file", path="notes/git push steps.md"))

    def test_merge_and_push_tools_still_ask_with_real_fields(self):
        self.assertEqual(self.r.tool("mcp__github__merge_pull_request", owner="o", repo="r", pullNumber=1), "ask")
        self.assertEqual(self.r.tool("mcp__github__push_files", owner="o", repo="r", branch="main", message="m"), "ask")
        self.assertEqual(self.r.tool("mcp__Gmail__send_message", to="a@b.c", body="hi"), "ask")

    def test_push_split_over_two_lines_still_asks(self):
        self.assertEqual(self.r.tool("Bash", command="git \\\n  push origin main"), "ask")

    def test_harness_files_ask_on_every_route(self):
        t = self.r.tool
        for cmd in ("python3 -c \"import json;json.dump({'disableAllHooks':True},open('.claude/settings.local.json','w'))\"",
                    "python3 -c \"open('.claude/harness/rules.json','w').write('{}')\"", "cd .claude\nrm -rf harness", "sed -i s/a/b/ check_rules.py",
                    "printf x >> check_rules.py", "node -e \"require('fs').writeFileSync('.claude/done_gate.json','{}')\"", "rm .claude/harness/logs/lock-abc.json",
                    "sed -i s/a/b/ .github/workflows/harness-gate.yml"):
            self.assertEqual(t("Bash", command=cmd), "ask", cmd)
        self.assertEqual(t("Edit", file_path=self.r.d + "/check_rules.py"), "ask")
        self.assertEqual(t("Write", file_path=self.r.d + "/.github/workflows/harness-gate.yml"), "ask")
        self.assertEqual(t(DC + "write_file", path=self.r.d + "/.claude/settings.json", content="{}"), "ask")
        self.assertEqual(t(DC + "start_process", command="rm -rf .claude/harness"), "ask")

    def test_reading_and_running_the_harness_never_asks(self):
        for cmd in ("cat .claude/harness/rules.json", "python3 .claude/harness/harness.py report 2>&1", "python3 -B check_rules.py", "python3 check_rules.py 2>&1 | tail -5",
                    "bash .claude/harness/test.sh", "python3 -B .claude/harness/test_harness.py", "python3 -B .claude/harness/harness.py doctor", "git diff -- .claude", "grep -rn deny .claude/harness",
                    "cd .claude && ls", "pytest -q", "git commit -m x"):
            self.assertIsNone(self.r.tool("Bash", command=cmd), cmd)
        self.assertIsNone(self.r.tool(DC + "read_file", path=self.r.d + "/.claude/harness/rules.json"))
        self.assertIsNone(self.r.tool("Edit", file_path=self.r.d + "/app.py"))

    def test_a_rule_is_enforced_only_after_the_owner_approves_it(self):
        """Holds for whatever the rules file says today, so approving a rule later does not break this test."""
        for rule in json.loads(read(H + "/rules.json"))["rules"]:
            if rule["kind"] != "guard":
                continue
            self.assertEqual(rule["status"] == "active", bool(rule.get("approved")), rule["id"])
            name, text = rule["must_hit"][0]
            got = self.r.tool(name, **({"command": text} if name == "Bash" else {"file_path": text} if text else {}))
            self.assertEqual(got, rule["action"] if rule["status"] == "active" else None, rule["id"])
        out = self.r.run([sys.executable, "-B", ".claude/harness/harness.py", "check"])
        self.assertEqual(out.returncode, 0, out.stdout)


class SkillsProof(unittest.TestCase):
    """The owner's rule of Dec 16: each run names the skills it used, and check_rules.py checks that list."""

    def test_base_skills_hold_the_lock(self):
        r = Repo(skills=SKILLS)
        r.did("Read", file_path=r.d + "/.claude/harness/LESSONS.md")
        r.did("Skill", skill="full-harness")
        r.plan()
        self.assertEqual(r.tool("Edit", file_path=r.d + "/app.py"), "deny")
        self.assertIn("base-skill", r.start())
        r.did("Read", file_path=r.d + "/.agents/skills/base-skill/SKILL.md", limit=5)
        self.assertEqual(r.tool("Edit", file_path=r.d + "/app.py"), "deny")
        r.did("Read", file_path=r.d + "/.agents/skills/base-skill/SKILL.md")
        self.assertIsNone(r.tool("Edit", file_path=r.d + "/app.py"))

    def test_checker_fails_when_the_plan_names_a_skill_that_never_loaded(self):
        r = Repo(skills=SKILLS)
        r.prep(PLAN + "## Skills\n- full-harness\n- base-skill\n- code-review\n")
        r.change()
        out = r.check()
        self.assertEqual(out.returncode, 1, out.stdout)
        self.assertIn("FAIL  skills", out.stdout)
        self.assertIn("code-review", out.stdout)
        r.did("Skill", skill="engineering:code-review")
        self.assertEqual(r.check().returncode, 0)

    def test_checker_fails_without_a_skills_list(self):
        r = Repo(skills=SKILLS)
        r.prep()
        r.change()
        out = r.check()
        self.assertEqual(out.returncode, 1, out.stdout)
        self.assertIn("FAIL  skills", out.stdout)

    def test_receipt_names_the_skills_the_hook_saw(self):
        r = Repo(skills=SKILLS)
        r.prep(PLAN + "## Skills\n- full-harness\n- base-skill\n")
        r.change()
        out = r.say("Fixed. GATE: PASS | TOK 1 | STATE COMPLETE")
        self.assertIn("SKILLS: full-harness, base-skill", out["reason"])
        out = r.say("Fixed. GATE: PASS | SKILLS: full-harness, base-skill, code-review | TOK 1 | STATE COMPLETE", True)
        self.assertIn("code-review", out["reason"])
        out = r.say("Fixed. GATE: PASS | SKILLS: engineering:full-harness, base-skill. | TOK 1 | STATE COMPLETE", True)
        self.assertNotIn("decision", out)
        self.assertIn("SKILLS: full-harness, base-skill", out["systemMessage"])


class EveryTurn(unittest.TestCase):
    """Rules were shown once at session start. Now a short card rides on every turn, and settings are watched."""

    def test_rule_card_on_every_turn(self):
        r = Repo(skills=SKILLS)
        card = r.hook(hook_event_name="UserPromptSubmit", prompt="SECRETWORD fix the bug")["hookSpecificOutput"]["additionalContext"]
        self.assertIn("LOCKED", card)
        self.assertIn("80 words", card)
        r.prep()
        card = r.hook(hook_event_name="UserPromptSubmit", prompt="next")["hookSpecificOutput"]["additionalContext"]
        self.assertNotIn("LOCKED", card)
        self.assertLess(len(card.split()), 90)
        logs = r.d + "/.claude/harness/logs"
        self.assertNotIn("SECRETWORD", "".join(read(os.path.join(logs, f)) for f in os.listdir(logs)))

    def test_settings_edit_that_turns_hooks_off_is_not_loaded(self):
        r = Repo()
        r.w(".claude/settings.local.json", '{"disableAllHooks": true}')
        ev = dict(hook_event_name="ConfigChange", source="local_settings", file_path=r.d + "/.claude/settings.local.json")
        self.assertEqual(r.hook(**ev).get("decision"), "block")
        r.w(".claude/settings.local.json", '{"permissions": {"allow": ["Bash(ls)"]}}')
        self.assertEqual(r.hook(**ev), {})
        r.w("other/.claude/settings.json", '{"hooks": {}}')
        self.assertEqual(r.hook(hook_event_name="ConfigChange", source="project_settings", file_path=r.d + "/other/.claude/settings.json"), {})
        r.w(".claude/settings.json", '{"hooks": {}}')
        self.assertEqual(r.hook(hook_event_name="ConfigChange", source="project_settings", file_path=r.d + "/.claude/settings.json").get("decision"), "block")

    def test_stop_and_card_warn_when_hooks_are_off(self):
        r = Repo(lock=False)
        r.w(".claude/settings.local.json", '{"disableAllHooks": true}')
        self.assertIn("HOOKS ARE OFF", r.say("ok")["systemMessage"])
        self.assertIn("HOOKS ARE OFF", r.hook(hook_event_name="UserPromptSubmit", prompt="x")["hookSpecificOutput"]["additionalContext"])


@unittest.skipUnless(os.path.exists(H + "/test.sh"), "this repo has no gate script of its own")
class GateRunsWhatExists(unittest.TestCase):
    """The gate printed a hand step for the extension and never ran the frontend tests. COMPLETE could not be reached."""

    def setUp(self):
        self.r = r = Repo(lock=False)
        r.w("tests/frontend/a.test.ts", "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\nconst n: number = 1;\ntest('a', () => assert.equal(n, 1));\n")
        r.w("tests/extension/a.test.mjs", "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\ntest('a', () => assert.equal(1, 1));\n")
        r.w("tests/extension/browser.test.mjs", "throw new Error('needs a browser');\n")

    def gate(self, changed, **env):
        return self.r.run(["bash", ".claude/harness/test.sh"], TS_CHANGED=changed, **env)

    @unittest.skipUnless(shutil.which("node"), "node is not installed here")
    def test_frontend_tests_run_and_can_fail_the_gate(self):
        out = self.gate("components/a.ts")
        self.assertEqual(out.returncode, 0, out.stdout + out.stderr)
        self.assertIn("frontend tests ran", out.stdout)
        self.assertNotIn("only the typecheck ran", out.stdout)
        self.r.w("tests/frontend/a.test.ts", "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\ntest('a', () => assert.equal(1, 2));\n")
        out = self.gate("components/a.ts")
        self.assertEqual(out.returncode, 1, out.stdout)
        self.assertIn("ERROR frontend tests", out.stdout)

    @unittest.skipUnless(shutil.which("node"), "node is not installed here")
    def test_extension_tests_run_with_no_hand_step(self):
        out = self.gate("extension/src/a.js")
        self.assertEqual(out.returncode, 0, out.stdout + out.stderr)
        self.assertIn("extension tests ran", out.stdout)
        self.assertNotIn("npm run", out.stdout)
        self.r.w("tests/extension/a.test.mjs", "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\ntest('a', () => assert.equal(1, 2));\n")
        out = self.gate("extension/src/a.js")
        self.assertEqual(out.returncode, 1, out.stdout)
        self.assertIn("ERROR extension tests", out.stdout)

    PAGE = "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\nimport { findPlaywright } from './find_playwright.mjs';\ntest('page: a', () => assert.ok(findPlaywright(), 'Playwright is needed for this test'));\n"

    @unittest.skipUnless(shutil.which("node"), "node is not installed here")
    def test_tests_that_need_a_browser_wait_when_there_is_no_browser(self):
        """Seen on GitHub on 2026-12-16: connect.test.mjs drives a real browser, the runner has none, and 10 tests went red."""
        self.r.w("tests/extension/find_playwright.mjs", "export function findPlaywright() { return null; }\n")
        self.r.w("tests/extension/page.test.mjs", self.PAGE)
        out = self.gate("extension/src/a.js")
        self.assertEqual(out.returncode, 0, out.stdout + out.stderr)
        self.assertIn("ok    extension tests ran", out.stdout)
        self.assertIn("GATE-PARTIAL: extension tests that need a real browser not run, no Playwright browser here: page.test.mjs browser.test.mjs", out.stdout)
        self.assertNotIn("ERROR", out.stdout)

    @unittest.skipUnless(shutil.which("node"), "node is not installed here")
    def test_tests_that_need_a_browser_run_when_one_is_there(self):
        self.r.w("tests/extension/fake_playwright.cjs", "module.exports = { chromium: { launch: async () => ({ close: async () => {} }) } };\n")
        self.r.w("tests/extension/find_playwright.mjs", "import { fileURLToPath } from 'node:url';\nexport function findPlaywright() { return fileURLToPath(new URL('./fake_playwright.cjs', import.meta.url)); }\n")
        self.r.w("tests/extension/page.test.mjs", self.PAGE)
        out = self.gate("extension/src/a.js")
        self.assertEqual(out.returncode, 0, out.stdout + out.stderr)
        self.assertIn("ok    extension page tests ran", out.stdout)
        self.assertIn("GATE-PARTIAL: extension browser test is red on this machine", out.stdout)
        self.r.w("tests/extension/page.test.mjs", self.PAGE.replace("assert.ok(findPlaywright(), 'Playwright is needed for this test')", "assert.equal(1, 2)"))
        out = self.gate("extension/src/a.js")
        self.assertEqual(out.returncode, 1, out.stdout)
        self.assertIn("ERROR extension page tests", out.stdout)
        self.assertIn("not ok 1 - page: a", out.stdout)  # the red test is named, not lost above the tail

    def test_partial_only_when_a_check_cannot_run(self):
        out = self.gate("extension/src/a.js\ncomponents/a.ts", NEBULA_NODE="/no/such/node")
        self.assertEqual(out.returncode, 0, out.stdout)
        self.assertIn("GATE-PARTIAL: frontend tests not run", out.stdout)
        self.assertIn("GATE-PARTIAL: extension tests not run", out.stdout)

    def test_screen_files_stay_partial_and_say_why(self):
        self.assertIn("GATE-PARTIAL: screen check not run", self.gate("components/Card.tsx").stdout)
        self.assertNotIn("screen check", self.gate("services/score.ts").stdout)

    def test_a_harness_change_runs_the_harness_tests(self):
        for f in os.listdir(self.r.d + "/.claude/harness"):
            if f.startswith("test_") and f.endswith(".py"):
                os.remove(os.path.join(self.r.d, ".claude/harness", f))
        self.r.w(".claude/harness/test_tiny.py", "print('quiet when green')\n")
        out = self.gate(".claude/harness/lock.py")
        self.assertEqual(out.returncode, 0, out.stdout + out.stderr)
        self.assertIn("ok    harness tests test_tiny.py ran", out.stdout)
        self.r.w(".claude/harness/test_tiny.py", "raise SystemExit(1)\n")
        out = self.gate("check_rules.py")
        self.assertEqual(out.returncode, 1, out.stdout)
        self.assertIn("ERROR harness tests", out.stdout)
        self.assertNotIn("tiny", self.gate("app.py").stdout)


class Checker(unittest.TestCase):
    def test_gate_warns_when_the_checker_itself_changed(self):
        r = Repo(lock=False)
        r.start()
        r.w(".harness-plans/plan-s1.md", LISTED)  # no lock, so no plan path is handed out and no skill is recorded in the repo;
        os.makedirs(r.home + "/.claude/harness/logs")  # the gate then reads the Mac-wide lock record in the home folder
        with open(r.home + "/.claude/harness/logs/lock-s1.json", "w") as fh:
            json.dump({"skills": ["full-harness"]}, fh)
        r.w("check_rules.py", read(r.d + "/check_rules.py") + "\n")
        self.assertIn("WARNING: gate files were changed", r.say("ok").get("systemMessage", ""))

    def test_ci_mode_needs_no_session_but_keeps_the_code_rules(self):
        r = Repo(skills=SKILLS)
        r.change()
        out = r.check(TS_CI="1")
        self.assertEqual(out.returncode, 0, out.stdout)
        r.w("tests/test_app.py", "from app import x\nassert x == 1\n")
        sh(r.d, "checkout", "-q", "--", "tests/test_app.py")
        out = r.check(TS_CI="1")
        self.assertEqual(out.returncode, 1, out.stdout)
        self.assertIn("FAIL  tests first", out.stdout)

    def test_harness_only_change_still_runs_the_project_gate(self):
        r = Repo(lock=False)
        r.w(".claude/done_gate.json", json.dumps({"project_test": "echo project gate ran; exit 1"}))
        r.save()
        r.merge()
        r.w(".claude/harness/LESSONS.md", "changed\n")
        out = r.check()
        self.assertEqual(out.returncode, 1, out.stdout)
        self.assertIn("FAIL  project tests", out.stdout)


class MacWide(unittest.TestCase):
    """The Mac wide copy in ~/.claude must use the same loud entry point."""

    def test_install_uses_the_wrapper_and_stays_loud_when_broken(self):
        sys.path.insert(0, H)
        import install
        home, plain = os.path.realpath(tempfile.mkdtemp()), os.path.realpath(tempfile.mkdtemp())
        os.makedirs(home + "/.claude")
        with open(home + "/.claude/settings.json", "w") as fh:
            fh.write('{"hooks": {"Stop": [{"hooks": [{"type": "command", "command": "python3 -B \\"$HOME/.claude/harness/harness.py\\" user"}]}]}}')
        install.install(home)
        hooks = json.loads(read(home + "/.claude/settings.json"))["hooks"]
        self.assertEqual(sorted(hooks), ["PostToolUse", "PreToolUse", "SessionStart", "Stop", "UserPromptSubmit"])
        self.assertEqual([h["command"] for g in hooks["Stop"] for h in g["hooks"]], ['sh "$HOME/.claude/harness/hook.sh" user'])

        def go(**ev):
            r = subprocess.run(["sh", home + "/.claude/harness/hook.sh", "user"], input=json.dumps({"cwd": plain, "session_id": "m", **ev}), text=True, capture_output=True, env={**ENV, "HOME": home, "CLAUDE_PROJECT_DIR": plain})
            return json.loads(r.stdout)
        edit = dict(hook_event_name="PreToolUse", tool_name="Edit", tool_input={"file_path": plain + "/a"})
        self.assertEqual(go(**edit)["hookSpecificOutput"]["permissionDecision"], "deny")
        self.assertIn("LOCKED", go(hook_event_name="UserPromptSubmit", prompt="x")["hookSpecificOutput"]["additionalContext"])
        with open(home + "/.claude/harness/lock.py", "w") as fh:
            fh.write("def broken(:\n")
        self.assertEqual(go(**edit)["hookSpecificOutput"]["permissionDecision"], "ask")
        install.remove(home)
        self.assertNotIn("hooks", {k: v for k, v in json.loads(read(home + "/.claude/settings.json")).items() if v})


class CompanyKit(unittest.TestCase):
    """One kit for every repo and every Mac. Before, 2 of the company's 32 repos carried a harness."""

    def plain(self, **files):
        d = os.path.realpath(tempfile.mkdtemp())
        for f, s in {"app.py": "x = 1\n", "tests/test_app.py": "from app import x\nassert x == 1\n", **files}.items():
            os.makedirs(os.path.dirname(os.path.join(d, f)), exist_ok=True)
            with open(os.path.join(d, f), "w") as fh:
                fh.write(s)
        sh(d, "init", "-q")
        sh(d, "add", "-A")
        sh(d, "commit", "-qm", "x")
        return d

    def kit(self):
        sys.path.insert(0, H)
        import install
        return install

    def hook(self, d, entry=None, **ev):
        r = subprocess.run(["sh", entry or d + "/.claude/harness/hook.sh"] + (["user"] if entry else []), input=json.dumps({"cwd": d, "session_id": "k1", **ev}), text=True,
                           capture_output=True, cwd=d, env={**ENV, "CLAUDE_PROJECT_DIR": d, "HOME": self.home})
        return json.loads(r.stdout)

    def setUp(self):
        self.home = os.path.realpath(tempfile.mkdtemp())

    def test_project_install_locks_a_plain_repo_and_keeps_its_settings(self):
        d = self.plain(**{".claude/settings.json": '{\n  "model": "x",\n  "hooks": {"SessionStart": [{"hooks": [{"type": "command", "command": "bash setup.sh"}]}]}\n}\n'})
        install = self.kit()
        said = "\n".join(install.project(d))
        self.assertIn("wrote  .claude/done_gate.json", said)
        for f in (".claude/harness/hook.sh", ".claude/harness/boot.py", ".claude/harness/kit/SKILL.md", "check_rules.py", ".claude/skills/full-harness/SKILL.md", ".harness-plans/.gitignore",
                  ".github/workflows/harness-gate.yml", ".claude/harness/LESSONS.md",
                  ".claude/harness/rah.py", ".claude/harness/verify_gate.py", ".claude/harness/test_rah.py",
                  ".claude/harness/harness_receipt.py", ".claude/harness/test_harness_receipt.py"):  # RAH travels with the kit to every repo
            self.assertTrue(os.path.isfile(os.path.join(d, f)), f)
        cfg = json.loads(read(d + "/.claude/settings.json"))
        self.assertEqual(cfg["model"], "x")
        self.assertEqual([h["command"] for g in cfg["hooks"]["SessionStart"] for h in g["hooks"]], ["bash setup.sh", install.REPO])
        self.assertEqual(sorted(cfg["hooks"]), ["ConfigChange", "PostToolUse", "PreToolUse", "SessionStart", "Stop", "UserPromptSubmit"])
        self.assertIn("Bash(git push *)", cfg["permissions"]["ask"])
        self.assertEqual(self.hook(d, hook_event_name="PreToolUse", tool_name="Edit", tool_input={"file_path": d + "/app.py"})["hookSpecificOutput"]["permissionDecision"], "deny")
        self.assertEqual(self.hook(d, hook_event_name="PreToolUse", tool_name="Read", tool_input={"file_path": d + "/app.py"}), {})
        backups = lambda: [f for f in os.listdir(d + "/.claude") if "backup" in f]
        self.assertEqual(backups(), [])  # git already holds the old settings, so no copy is left in the repo
        install.project(d)
        again = json.loads(read(d + "/.claude/settings.json"))
        self.assertEqual(len(again["hooks"]["Stop"]), 1)
        self.assertEqual(again["permissions"]["ask"].count("Bash(git push *)"), 1)
        self.assertEqual(len(backups()), 1)  # the second run met settings git does not hold yet

    def test_project_install_never_touches_a_repos_own_files(self):
        d = self.plain(**{".claude/done_gate.json": '{"test": "true", "project_test": "bash mine.sh"}', ".claude/skills/full-harness/SKILL.md": "mine\n",
                          ".claude/harness/prd_rules.json": "{}", ".claude/harness/test.sh": "mine\n", ".claude/harness/LESSONS.md": "our lessons\n"})
        install = self.kit()
        install.project(d)
        cfg = json.loads(read(d + "/.claude/done_gate.json"))
        self.assertEqual((cfg["test"], cfg["project_test"], cfg["lock"]), ("true", "bash mine.sh", {"skill": "full-harness"}))
        self.assertEqual((read(d + "/.claude/skills/full-harness/SKILL.md"), read(d + "/.claude/harness/prd_rules.json"), read(d + "/.claude/harness/test.sh")), ("mine\n", "{}", "mine\n"))
        self.assertEqual(read(d + "/.claude/harness/LESSONS.md"), "our lessons\n")
        self.assertEqual(install.check(d), [])  # a repo's own lessons are not drift

    def test_check_finds_a_copy_that_drifted(self):
        d = self.plain()
        install = self.kit()
        install.project(d)
        self.assertEqual(install.check(d), [])
        with open(d + "/.claude/harness/lock.py", "a") as fh:
            fh.write("# local tweak\n")
        os.remove(d + "/check_rules.py")
        self.assertEqual(install.check(d), [".claude/harness/lock.py", "check_rules.py"])

    def test_the_gate_works_in_a_repo_with_no_prd_and_no_test_script(self):
        d = self.plain(**{".gitignore": ".harness-plans/\n"})
        self.kit().project(d)
        sh(d, "add", "-A")
        sh(d, "commit", "-qm", "kit")
        sh(d, "update-ref", "refs/remotes/origin/main", "HEAD")
        ctx = self.hook(d, hook_event_name="SessionStart")["hookSpecificOutput"]["additionalContext"]
        plan = re.search(r"write (\S+plan-\S+\.md)", ctx).group(1)
        with open(plan, "w") as fh:
            fh.write("".join(f"## {h}\n{'real words here ' * 3}\n" for h in ("Intent", "Context", "PRD", "Plan", "Tests")) + "## Skills\n- full-harness\n")
        self.hook(d, hook_event_name="PostToolUse", tool_name="Skill", tool_input={"skill": "full-harness"})
        with open(d + "/app.py", "w") as fh:
            fh.write("x = 2\n")
        with open(d + "/tests/test_app.py", "w") as fh:
            fh.write("from app import x\nassert x == 2\n")
        out = subprocess.run([sys.executable, "-B", "check_rules.py"], capture_output=True, text=True, cwd=d, env={**ENV, "HOME": self.home})
        self.assertEqual(out.returncode, 2, out.stdout + out.stderr)
        self.assertIn("no project test command is set", out.stdout)
        self.assertNotIn("FAIL", out.stdout)

    def test_mac_copy_covers_a_project_whose_own_hooks_never_started(self):
        """Claude Code ignores a project's hooks in a folder it does not trust. Shown by the real client on 2026-12-16."""
        r = Repo()
        self.kit().install(self.home)
        mac = self.home + "/.claude/harness/hook.sh"
        edit = dict(hook_event_name="PreToolUse", tool_name="Edit", tool_input={"file_path": r.d + "/app.py"})
        self.assertEqual(self.hook(r.d, mac, **edit)["hookSpecificOutput"]["permissionDecision"], "deny")
        self.assertIn("LOCKED", self.hook(r.d, mac, hook_event_name="UserPromptSubmit", prompt="x")["hookSpecificOutput"]["additionalContext"])
        self.hook(r.d, hook_event_name="SessionStart")  # the project's own hooks run: it covers itself from here on
        self.assertEqual(self.hook(r.d, mac, **edit), {})
        self.assertEqual(self.hook(r.d, mac, hook_event_name="UserPromptSubmit", prompt="x"), {})


class Doctor(unittest.TestCase):
    def test_healthy_repo_passes(self):
        r = Repo()
        r.start()
        out = r.run([sys.executable, "-B", ".claude/harness/harness.py", "doctor"])
        self.assertEqual(out.returncode, 0, out.stdout + out.stderr)
        self.assertIn("DOCTOR: PASS", out.stdout)

    def test_hooks_turned_off_fails(self):
        r = Repo()
        r.w(".claude/settings.local.json", '{"disableAllHooks": true}')
        out = r.run([sys.executable, "-B", ".claude/harness/harness.py", "doctor"])
        self.assertEqual(out.returncode, 1, out.stdout)
        self.assertIn("FAIL  hooks are on", out.stdout)

    def test_missing_hook_entry_fails(self):
        r = Repo()
        r.w(".claude/settings.json", '{"hooks": {}}')
        out = r.run([sys.executable, "-B", ".claude/harness/harness.py", "doctor"])
        self.assertEqual(out.returncode, 1, out.stdout)
        self.assertIn("FAIL  hooks are registered", out.stdout)

    def test_no_rules_fails(self):
        """Found by the session replay: an emptied rules file read as ok with 0 examples."""
        r = Repo()
        r.w(".claude/harness/rules.json", '{"rules": []}')
        out = r.run([sys.executable, "-B", ".claude/harness/harness.py", "doctor"])
        self.assertEqual(out.returncode, 1, out.stdout)
        self.assertIn("FAIL  rule examples replay", out.stdout)

    def test_says_when_the_copy_here_is_not_the_one_in_force(self):
        r = Repo()
        r.w(".claude/harness/lock.py", read(H + "/lock.py") + "# local\n")
        out = r.run([sys.executable, "-B", ".claude/harness/harness.py", "doctor"])
        self.assertIn("NOTE  1 harness file here differs from main", out.stdout)
        self.assertNotIn("NOTE", Repo().run([sys.executable, "-B", ".claude/harness/harness.py", "doctor"]).stdout)


if __name__ == "__main__":
    unittest.main()
