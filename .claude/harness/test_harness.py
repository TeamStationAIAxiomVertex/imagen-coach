import json, os, shutil, subprocess, sys, tempfile, unittest
H = os.path.dirname(os.path.abspath(__file__))
class T(unittest.TestCase):
    def setUp(self):
        self.d, self.home = tempfile.mkdtemp(), tempfile.mkdtemp()
        os.makedirs(self.d + "/.claude/harness")
        for f in ("harness.py", "done_gate.py"): shutil.copy(f"{H}/{f}", self.d + "/.claude/harness/")
        self.R = json.load(open(H + "/rules.json"))
        for r in self.R["rules"]:
            if r["id"] != "G5": r.update(status="active", approved="2026-01-01T00:00:00+00:00")
        self.rules(); self.w("calc.py", "x=4\n"); self.w("t.py", "from calc import x\nassert x==4\n")
        self.w(".claude/done_gate.json", json.dumps({"test": f"{sys.executable} -B t.py"}))
        for a in (["init", "-q"], ["add", "-A"], ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "x"]):
            subprocess.run(["git", "-C", self.d, *a], check=True)
    def w(self, f, s):
        with open(f"{self.d}/{f}", "w") as fh: fh.write(s)
    def rules(self): self.w(".claude/harness/rules.json", json.dumps(self.R))
    def go(self, *a, **ev):
        r = subprocess.run([sys.executable, "-B", self.d + "/.claude/harness/harness.py", *a], input=json.dumps({"cwd": self.d, "session_id": "s1", **ev}), text=True, capture_output=True, cwd=self.d, env={**os.environ, "HARNESS_HOME": self.home, "CLAUDE_PROJECT_DIR": self.d})
        return r if a else json.loads(r.stdout)
    def tool(self, t, **i): return self.go(hook_event_name="PreToolUse", tool_name=t, tool_input=i).get("hookSpecificOutput", {}).get("permissionDecision")
    def log(self): return [os.path.join(self.home, f) for f in os.listdir(self.home) if f.endswith(".jsonl")][0]
    def miss(self, s, v):
        self.go(hook_event_name="SessionStart", session_id=s); self.w("calc.py", f"x={v}\n")
        r = self.go(hook_event_name="Stop", session_id=s); self.assertEqual(r["decision"], "block"); self.w("calc.py", "x=4\n")
    def ctx(self, s): return self.go(hook_event_name="SessionStart", session_id=s)["hookSpecificOutput"]["additionalContext"]
    def test_guards(self):
        self.assertEqual(self.tool("mcp__Gmail__send_message", body="hi"), "ask")
        self.assertEqual(self.tool("Bash", command="git push origin main"), "ask")
        self.assertEqual(self.tool("Edit", file_path=self.d + "/.claude/harness/rules.json"), "ask")
        self.assertEqual(self.tool("mcp__github__merge_pull_request", pullNumber=1), "ask"); self.assertIsNone(self.tool("Bash", command="ls")); self.assertIsNone(self.tool("mcp__Gmail__create_draft"))
    def test_proposed_rule_not_enforced(self): self.assertIsNone(self.tool("Bash", command="rm -rf x"))
    def test_log_has_no_content(self):
        self.tool("mcp__Gmail__send_message", body="SECRETNAME"); self.assertNotIn("SECRETNAME", open(self.log()).read())
    def test_audit_detects_edit_and_cut(self):
        for _ in range(3): self.tool("Bash", command="git push")
        self.assertEqual(self.go("verify").returncode, 0); good = open(self.log()).read()
        open(self.log(), "w").write(good.replace('"G3"', '"G9"', 1)); self.assertEqual(self.go("verify").returncode, 1)
        open(self.log(), "w").write("\n".join(good.splitlines()[:2]) + "\n"); self.assertEqual(self.go("verify").returncode, 1)
    def test_learns_repeat_only_across_sessions(self):
        self.miss("a", 1); self.assertNotIn("Repeat miss", self.ctx("b")); self.miss("c", 2); self.assertIn("Repeat miss, 2 times: AssertionError", self.ctx("d"))
    def test_recursive_flags_lesson_that_fails(self):
        self.miss("a", 1); self.miss("b", 2)
        self.R["rules"].append(dict(id="L1", kind="lesson", status="active", sig="AssertionError", text="Check x", approved="2099-01-01")); self.rules()
        c = self.ctx("c"); self.assertIn("Lesson L1: Check x", c); self.assertNotIn("not working", c)
        self.R["rules"][-1]["approved"] = "2026-01-01"; self.rules(); self.assertIn("L1 is not working", self.ctx("d"))
    def test_rule_replay(self):
        self.assertEqual(self.go("check").returncode, 0); self.R["rules"][-2]["match"] = "."; self.rules(); self.assertEqual(self.go("check").returncode, 1)
    def test_active_needs_approval(self):
        del self.R["rules"][0]["approved"]; self.rules(); self.assertEqual(self.go("check").returncode, 1)
    def test_broken_is_loud(self):
        self.w(".claude/harness/rules.json", "{"); self.assertEqual(self.tool("Bash", command="ls"), "ask")
        self.assertIn("BROKEN", self.go(hook_event_name="Stop")["systemMessage"])
    def test_broken_log_keeps_block_and_guard(self):
        self.go(hook_event_name="SessionStart"); open(self.log(), "a").write('{"cut'); self.w("calc.py", "x=9\n")
        r = self.go(hook_event_name="Stop"); self.assertEqual(r["decision"], "block"); self.assertIn("AUDIT LOG BROKEN", r["systemMessage"])
        self.assertEqual(self.tool("Bash", command="git push"), "ask")
    def test_cwd_elsewhere_still_gates(self):
        self.go(hook_event_name="SessionStart"); self.w("calc.py", "x=9\n")
        self.assertEqual(self.go(hook_event_name="Stop", cwd=tempfile.gettempdir())["decision"], "block")
    def test_push_lock(self):
        subprocess.run(["git", "-C", self.d, "update-ref", "refs/remotes/origin/main", "HEAD"], check=True)
        self.assertEqual(self.go("push").returncode, 0)
        self.w("calc.py", "x=9\n"); r = self.go("push"); self.assertEqual(r.returncode, 1); self.assertIn("STOPPED", r.stdout)
        self.w("calc.py", "x=4 \n"); self.assertEqual(self.go("push").returncode, 0)
    def test_push_lock_needs_base(self): self.assertEqual(self.go("push").returncode, 1)
    def test_step_ledger_signature(self):
        sys.path.insert(0, H); import harness
        self.assertEqual(harness.signature("PASS  build main site     1.0 s\nFAIL  validate main site      4.3 s  x"), ["validate main site"])
    def test_report(self):
        self.miss("a", 1); r = json.loads(self.go("report").stdout); self.assertEqual((r["false_done_blocked"], r["green_first_try"]), (1, 0))
unittest.main()
