import json, os, shutil, subprocess, sys, tempfile, unittest
H = os.path.dirname(os.path.abspath(__file__))
PASSING = "import unittest\nclass A(unittest.TestCase):\n    def test_a(self): pass\n"
FAILING = "import unittest\nclass A(unittest.TestCase):\n    def test_a(self): self.fail('red')\n"


class T(unittest.TestCase):
    """The root check and the one local command (rah.py). Each runs in a throwaway git repo."""
    def setUp(self):
        self.d = tempfile.mkdtemp()
        os.makedirs(self.d + "/.claude/harness")
        for f in ("rah.py", "verify_gate.py", "harness_receipt.py"):
            shutil.copy(f"{H}/{f}", f"{self.d}/.claude/harness/{f}")
        self.w(".claude/harness/test_dummy.py", PASSING)
        self.w(".claude/harness/.gitignore", "logs/\n")
        self.w("check_rules.py", "print('PASS')\n")
        self.w("app.py", "x = 1\n")
        self.git("init", "-q"); self.seal()

    def tearDown(self): shutil.rmtree(self.d, ignore_errors=True)
    def w(self, f, s):
        os.makedirs(os.path.dirname(os.path.join(self.d, f)), exist_ok=True)
        with open(os.path.join(self.d, f), "w") as fh: fh.write(s)
    def git(self, *a): subprocess.run(["git", "-C", self.d, "-c", "user.name=t", "-c", "user.email=t@t", *a], check=True, capture_output=True)
    def save(self): self.git("add", "-A"); self.git("commit", "-qm", "x")
    def receipt(self): r = self.run_py("harness_receipt.py", "write"); self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
    def seal(self): self.receipt(); self.save(); self.git("update-ref", "refs/remotes/origin/main", "HEAD")
    def run_py(self, f, *a):
        return subprocess.run([sys.executable, "-B", f"{self.d}/.claude/harness/{f}", *a], cwd=self.d, text=True, capture_output=True)
    def log(self):
        p = self.d + "/.claude/harness/logs/rah-runs.jsonl"
        if not os.path.exists(p): return []
        with open(p) as fh: return [json.loads(l) for l in fh]

    # Root check
    def test_root_check_passes_when_harness_matches_main(self):
        r = self.run_py("verify_gate.py"); self.assertEqual(r.returncode, 0, r.stdout + r.stderr); self.assertIn("MATCH", r.stdout)
    def test_root_check_fails_on_a_changed_harness_file(self):
        self.w(".claude/harness/test_dummy.py", PASSING + "\n# drift\n")
        r = self.run_py("verify_gate.py"); self.assertEqual(r.returncode, 1); self.assertIn("changed  .claude/harness/test_dummy.py", r.stdout)
    def test_root_check_fails_on_a_missing_harness_file(self):
        os.remove(self.d + "/check_rules.py")
        r = self.run_py("verify_gate.py"); self.assertEqual(r.returncode, 1); self.assertIn("missing  check_rules.py", r.stdout)
    def test_root_check_fails_on_a_new_harness_file_not_on_main(self):
        self.w(".claude/harness/extra.py", "x = 1\n")
        r = self.run_py("verify_gate.py"); self.assertEqual(r.returncode, 1); self.assertIn("not on main  .claude/harness/extra.py", r.stdout)
    def test_root_check_ignores_files_outside_the_harness(self):
        self.w("app.py", "x = 2\n"); r = self.run_py("verify_gate.py"); self.assertEqual(r.returncode, 0, r.stdout)
    def test_root_check_without_main_is_exit_2(self):
        self.git("update-ref", "-d", "refs/remotes/origin/main")
        r = self.run_py("verify_gate.py"); self.assertEqual(r.returncode, 2); self.assertIn("origin/main", r.stdout)

    # One local command
    def test_rah_passes_all_four_gates_and_logs_each(self):
        r = self.run_py("rah.py"); self.assertEqual(r.returncode, 0, r.stdout + r.stderr); self.assertTrue(r.stdout.rstrip().endswith("PASS"), r.stdout)
        self.assertEqual([(e["gate"], e["result"]) for e in self.log()], [("root check", "PASS"), ("receipt", "PASS"), ("self-test", "PASS"), ("done gate", "PASS")])
        self.assertTrue(all(e["time"] and "reason" in e for e in self.log()))
    def test_rah_stops_at_root_check_on_drift(self):
        self.w(".claude/harness/test_dummy.py", PASSING + "\n# drift\n")
        r = self.run_py("rah.py"); self.assertEqual(r.returncode, 1); self.assertIn("FAIL  root check", r.stdout)
        self.assertEqual([e["gate"] for e in self.log()], ["root check"])
    def test_rah_red_self_test_stops_before_done_gate(self):
        self.w(".claude/harness/test_dummy.py", FAILING); self.seal()
        r = self.run_py("rah.py"); self.assertEqual(r.returncode, 1); self.assertIn("FAIL  self-test", r.stdout)
        self.assertEqual([(e["gate"], e["result"]) for e in self.log()], [("root check", "PASS"), ("receipt", "PASS"), ("self-test", "FAIL")])
    def test_rah_failing_done_gate_fails(self):
        self.w("check_rules.py", "import sys\nprint('FAIL  tests first')\nprint('FAIL')\nsys.exit(1)\n"); self.seal()
        r = self.run_py("rah.py"); self.assertEqual(r.returncode, 1); self.assertIn("FAIL  done gate", r.stdout)
        self.assertEqual(self.log()[-1]["result"], "FAIL")
    def test_rah_partial_done_gate_is_not_pass(self):
        self.w("check_rules.py", "import sys\nprint('PARTIAL')\nsys.exit(2)\n"); self.seal()
        r = self.run_py("rah.py"); self.assertEqual(r.returncode, 2); self.assertTrue(r.stdout.rstrip().endswith("PARTIAL"), r.stdout)
    def test_rah_local_mode_skips_root_check_and_says_so(self):
        self.w(".claude/harness/test_dummy.py", PASSING + "\n# local edit\n"); self.receipt()
        r = self.run_py("rah.py", "--local"); self.assertEqual(r.returncode, 0, r.stdout)
        self.assertIn("SKIPPED  root check", r.stdout); self.assertEqual(self.log()[0]["result"], "SKIPPED")
        self.assertEqual([e["gate"] for e in self.log()], ["root check", "receipt", "self-test", "done gate"])

    # Receipt gate: after the root check, before the self-test. It runs even with --local.
    def test_rah_stops_at_receipt_on_a_changed_file_even_in_local_mode(self):
        self.w(".claude/harness/test_dummy.py", PASSING + "\n# edit without a new receipt\n")
        r = self.run_py("rah.py", "--local"); self.assertEqual(r.returncode, 1); self.assertIn("FAIL  receipt", r.stdout)
        self.assertEqual([(e["gate"], e["result"]) for e in self.log()], [("root check", "SKIPPED"), ("receipt", "FAIL")])
        self.assertIn("changed  .claude/harness/test_dummy.py", self.log()[-1]["reason"])
    def test_rah_without_receipt_fails_at_receipt(self):
        os.remove(self.d + "/.claude/harness/receipt.json")
        r = self.run_py("rah.py", "--local"); self.assertEqual(r.returncode, 1); self.assertIn("FAIL  receipt", r.stdout)
        self.assertEqual([e["gate"] for e in self.log()], ["root check", "receipt"]); self.assertIn("NO RECEIPT", self.log()[-1]["reason"])
    def test_rah_stops_at_receipt_on_a_new_skill_file_the_root_check_does_not_guard(self):
        self.w(".agents/skills/x/SKILL.md", "# x\n"); self.save(); self.git("update-ref", "refs/remotes/origin/main", "HEAD")
        r = self.run_py("rah.py"); self.assertEqual(r.returncode, 1); self.assertIn("FAIL  receipt", r.stdout)
        self.assertEqual([(e["gate"], e["result"]) for e in self.log()], [("root check", "PASS"), ("receipt", "FAIL")])


if __name__ == "__main__": unittest.main()
