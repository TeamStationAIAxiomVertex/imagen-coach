import json, os, subprocess, sys, tempfile, unittest
GATE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "done_gate.py")

class T(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp(); self.tr = os.path.join(tempfile.mkdtemp(), "s.jsonl")
        self.g("init", "-q"); self.g("config", "user.email", "t@t"); self.g("config", "user.name", "t")
        self.w("calc.py", "def add(a,b): return a+b\n")
        self.w("test_calc.py", "from calc import add\nassert add(2,2)==4\n")
        self.cfg(); self.commit(); self.run_gate("SessionStart")
    def g(self, *a): subprocess.run(["git", "-C", self.d, *a], check=True, capture_output=True)
    def commit(self): self.g("add", "-A"); self.g("commit", "-qm", "x")
    def w(self, f, s):
        p = os.path.join(self.d, f); os.makedirs(os.path.dirname(p), exist_ok=True); open(p, "w").write(s)
    def cfg(self, **k):
        self.w(".claude/done_gate.json", json.dumps({"test": f"{sys.executable} -B test_calc.py", **k}))
    def run_gate(self, e="Stop"):
        r = subprocess.run([sys.executable, GATE], input=json.dumps({"hook_event_name": e, "session_id": getattr(self, "sid", "s"), "cwd": self.d, "transcript_path": self.tr}), text=True, capture_output=True)
        self.assertEqual(r.returncode, 0, r.stderr); return json.loads(r.stdout)
    def test_no_change(self): self.assertIn("no new code", self.run_gate()["systemMessage"])
    def test_docs_only(self): self.w("a.md", "hi"); self.assertIn("no new code", self.run_gate()["systemMessage"])
    def test_hidden_env_files_are_not_a_change(self):
        self.w(".env.example", "A=1\n"); self.commit(); self.sid = "e"; self.run_gate("SessionStart")
        os.remove(self.d + "/.env.example"); self.assertIn("no new code", self.run_gate()["systemMessage"])
    def test_red_blocks_then_green_passes(self):
        self.w("calc.py", "def add(a,b): return a-b\n"); r = self.run_gate()
        self.assertEqual(r["decision"], "block"); self.assertIn("AssertionError", r["reason"])
        self.w("calc.py", "def add(a,b): return b+a\n"); self.assertIn("PASS", self.run_gate()["systemMessage"])
        self.assertIn("no new code", self.run_gate()["systemMessage"])
    def test_commit_cannot_hide_red(self):
        self.w("calc.py", "def add(a,b): return 0\n"); self.commit(); self.assertEqual(self.run_gate()["decision"], "block")
    def test_untracked_code(self):
        self.w("new.py", "x=1\n"); self.assertIn("PASS", self.run_gate()["systemMessage"])
    def test_same_failure_twice_stops(self):
        self.w("calc.py", "def add(a,b): return 0\n"); self.run_gate(); r = self.run_gate()
        self.assertNotIn("decision", r); self.assertIn("NOT DONE", r["systemMessage"])
    def test_round_limit(self):
        out = []
        for i in range(5):
            self.w("calc.py", f"def add(a,b): return {i+10}\n"); out.append(self.run_gate())
        self.assertTrue(all(o.get("decision") == "block" for o in out[:4])); self.assertIn("FAILED after 5", out[4]["systemMessage"])
    def test_timeout(self):
        self.cfg(timeout=1); self.w("test_calc.py", "import time; time.sleep(5)\n"); r = self.run_gate()
        self.assertEqual(r["decision"], "block"); self.assertIn("timed out", r["reason"])
    def test_no_config_is_unverified(self):
        os.remove(os.path.join(self.d, ".claude/done_gate.json")); self.w("calc.py", "x=1\n")
        r = self.run_gate(); self.assertIn("UNVERIFIED", r["systemMessage"]); self.assertIn("WARNING", r["systemMessage"])
    def fake(self, text, rc, **k):
        self.w("test_calc.py", f"import sys\nprint({text!r})\nsys.exit({rc})\n"); self.cfg(**k); return self.run_gate()
    def test_known_red_is_partial_never_pass(self):
        m = self.fake("FAILED t.py::a - x\n1 failed, 9 passed in 1s", 1, known_red=["t.py::a"])["systemMessage"]
        self.assertIn("PARTIAL", m); self.assertIn("NOT COMPLETE", m); self.assertNotIn("GATE: PASS", m)
    def test_new_red_beside_known_blocks(self):
        self.assertEqual(self.fake("FAILED t.py::a - x\nFAILED t.py::b - x\n2 failed in 1s", 1, known_red=["t.py::a"])["decision"], "block")
    def test_hidden_failure_count_blocks(self):
        self.assertEqual(self.fake("FAILED t.py::a - x\n2 failed in 1s", 1, known_red=["t.py::a"])["decision"], "block")
    def test_crash_with_known_list_blocks(self):
        self.assertEqual(self.fake("boom", 3, known_red=["t.py::a"])["decision"], "block")
    def test_skipped_checks_are_partial(self):
        self.assertIn("PARTIAL, database tests not run", self.fake("GATE-PARTIAL: database tests not run", 0)["systemMessage"])
    def test_requirements_txt_is_code(self):
        self.w("requirements.txt", "x\n"); self.assertIn("PASS", self.run_gate()["systemMessage"])
    def test_red_carries_to_next_session(self):
        for commit in (False, True):
            self.w("calc.py", f"def add(a,b): return {7 + commit}\n"); self.assertEqual(self.run_gate()["decision"], "block")
            if commit: self.commit()
            self.sid = f"new{commit}"; self.run_gate("SessionStart"); self.assertEqual(self.run_gate()["decision"], "block")
    def test_edit_during_tests_is_not_ok(self):
        self.w("calc.py", "def add(a,b): return b+a\n")
        self.w("test_calc.py", "open('calc.py','a').write('# x\\n')\n")
        self.assertIn("test again", self.run_gate()["systemMessage"]); self.assertNotIn("no new code", self.run_gate()["systemMessage"])
    def test_timeout_kills_children(self):
        self.cfg(test="sleep 3 && touch late; true", timeout=1); self.w("calc.py", "x=1\n"); self.run_gate()
        import time; time.sleep(3); self.assertFalse(os.path.exists(self.d + "/late"))
    def test_token_count(self):
        u = lambda i, o: json.dumps({"message": {"id": i, "usage": {"input_tokens": 10, "cache_read_input_tokens": 100, "output_tokens": o}}}) + "\n"
        open(self.tr, "w").write(u("a", 1) + u("a", 5) + u("b", 7) + "bad\n")
        s = self.tr[:-6] + "/subagents"; os.makedirs(s); open(s + "/x.jsonl", "w").write(u("c", 3))
        self.assertIn("new in=30 cached in=300 out=15", self.run_gate()["systemMessage"])
if __name__ == "__main__": unittest.main()
