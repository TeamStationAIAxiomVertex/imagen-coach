import hashlib, json, os, shutil, subprocess, sys, tempfile, unittest
H = os.path.dirname(os.path.abspath(__file__))


class T(unittest.TestCase):
    """The harness receipt (harness_receipt.py). Each test runs in a throwaway git repo."""
    def setUp(self):
        self.d = tempfile.mkdtemp()
        os.makedirs(self.d + "/.claude/harness")
        for f in ("harness_receipt.py", "verify_gate.py"):
            shutil.copy(f"{H}/{f}", f"{self.d}/.claude/harness/{f}")
        self.w(".claude/harness/.gitignore", "logs/\n")
        self.w(".claude/harness/rules.json", "{}\n")
        self.w(".claude/skills/full-harness/SKILL.md", "# full harness\n")
        self.w(".agents/skills/nebula-a/SKILL.md", "# a\n")
        self.w(".agents/skills/nebula-a/notes.md", "not a skill file\n")
        self.w("check_rules.py", "print('PASS')\n")
        self.w("app.py", "x = 1\n")
        self.w(".claude/harness/logs/rah-runs.jsonl", "{}\n")
        subprocess.run(["git", "-C", self.d, "init", "-q"], check=True, capture_output=True)

    def tearDown(self): shutil.rmtree(self.d, ignore_errors=True)
    def w(self, f, s):
        os.makedirs(os.path.dirname(os.path.join(self.d, f)), exist_ok=True)
        with open(os.path.join(self.d, f), "w") as fh: fh.write(s)
    def run_py(self, *a):
        return subprocess.run([sys.executable, "-B", f"{self.d}/.claude/harness/harness_receipt.py", *a], cwd=self.d, text=True, capture_output=True)
    def receipt(self):
        with open(self.d + "/.claude/harness/receipt.json") as fh: return json.load(fh)

    def test_write_lists_harness_and_skill_files_with_sha256_and_size(self):
        r = self.run_py("write"); self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        files = self.receipt()["files"]
        self.assertEqual(sorted(files), [".agents/skills/nebula-a/SKILL.md", ".claude/harness/.gitignore", ".claude/harness/harness_receipt.py",
                                         ".claude/harness/rules.json", ".claude/harness/verify_gate.py", ".claude/skills/full-harness/SKILL.md", "check_rules.py"])
        self.assertEqual(files[".claude/harness/rules.json"], {"sha256": hashlib.sha256(b"{}\n").hexdigest(), "size": 3})
    def test_write_is_sorted_and_stable(self):
        self.run_py("write")
        with open(self.d + "/.claude/harness/receipt.json", "rb") as fh: first = fh.read()
        self.run_py("write")
        with open(self.d + "/.claude/harness/receipt.json", "rb") as fh: second = fh.read()
        self.assertEqual(first, second)
        self.assertEqual(list(self.receipt()["files"]), sorted(self.receipt()["files"]))
    def test_check_matches_right_after_write(self):
        self.run_py("write"); r = self.run_py("check")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr); self.assertIn("MATCH", r.stdout)
    def test_check_fails_on_a_changed_file(self):
        self.run_py("write"); self.w(".claude/harness/rules.json", "{\"x\": 1}\n")
        r = self.run_py("check"); self.assertEqual(r.returncode, 1); self.assertIn("changed  .claude/harness/rules.json", r.stdout)
    def test_check_fails_on_a_changed_skill_file(self):
        self.run_py("write"); self.w(".agents/skills/nebula-a/SKILL.md", "# a, edited\n")
        r = self.run_py("check"); self.assertEqual(r.returncode, 1); self.assertIn("changed  .agents/skills/nebula-a/SKILL.md", r.stdout)
    def test_check_fails_on_a_missing_file(self):
        self.run_py("write"); os.remove(self.d + "/check_rules.py")
        r = self.run_py("check"); self.assertEqual(r.returncode, 1); self.assertIn("missing  check_rules.py", r.stdout)
    def test_check_fails_on_a_new_file(self):
        self.run_py("write"); self.w(".claude/skills/new-one/SKILL.md", "# new\n")
        r = self.run_py("check"); self.assertEqual(r.returncode, 1); self.assertIn("new  .claude/skills/new-one/SKILL.md", r.stdout)
    def test_check_gives_one_line_per_problem(self):
        self.run_py("write"); self.w(".claude/harness/rules.json", "[]\n"); os.remove(self.d + "/check_rules.py"); self.w(".claude/harness/extra.py", "x = 1\n")
        r = self.run_py("check"); self.assertEqual(r.returncode, 1)
        lines = [l for l in r.stdout.splitlines() if l.startswith(("changed  ", "missing  ", "new  "))]
        self.assertEqual(lines, ["missing  check_rules.py", "changed  .claude/harness/rules.json", "new  .claude/harness/extra.py"])
    def test_check_ignores_files_outside_the_harness_and_logs(self):
        self.run_py("write"); self.w("app.py", "x = 2\n"); self.w(".agents/skills/nebula-a/notes.md", "edited\n"); self.w(".claude/harness/logs/rah-runs.jsonl", "{}\n{}\n")
        r = self.run_py("check"); self.assertEqual(r.returncode, 0, r.stdout)
    def test_check_without_receipt_is_exit_1_with_a_clear_message(self):
        r = self.run_py("check"); self.assertEqual(r.returncode, 1); self.assertIn("NO RECEIPT", r.stdout); self.assertIn("receipt.json", r.stdout)
    def test_check_with_a_broken_receipt_is_exit_1(self):
        self.w(".claude/harness/receipt.json", "{not json")
        r = self.run_py("check"); self.assertEqual(r.returncode, 1); self.assertIn("receipt.json", r.stdout)
    def test_unknown_mode_is_exit_2(self):
        r = self.run_py("bogus"); self.assertEqual(r.returncode, 2)


if __name__ == "__main__": unittest.main()
