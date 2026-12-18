import json, os, re, shutil, subprocess, sys, tempfile, unittest
H = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, H)
class T(unittest.TestCase):
    def setUp(self):
        self.d, self.home = tempfile.mkdtemp(), tempfile.mkdtemp()
        os.makedirs(self.d + "/.claude/harness")
        for f in ("harness.py", "done_gate.py", "lock.py", "LESSONS.md", ".gitignore"): shutil.copy(f"{H}/{f}", self.d + "/.claude/harness/")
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
        r = subprocess.run([sys.executable, "-B", self.d + "/.claude/harness/harness.py", *a], input=json.dumps({"cwd": self.d, "session_id": "s1", **ev}), text=True, capture_output=True, cwd=self.d, env={**os.environ, "TS_HARNESS_HOME": self.home, "CLAUDE_PROJECT_DIR": self.d})
        return r if a else json.loads(r.stdout)
    def tool(self, t, **i): return self.go(hook_event_name="PreToolUse", tool_name=t, tool_input=i).get("hookSpecificOutput", {}).get("permissionDecision")
    def log(self): return [os.path.join(self.home, f) for f in os.listdir(self.home) if f.endswith(".jsonl")][0]
    def miss(self, s, v):
        self.go(hook_event_name="SessionStart", session_id=s); self.w("calc.py", f"x={v}\n")
        r = self.go(hook_event_name="Stop", session_id=s); self.assertEqual(r["decision"], "block"); self.w("calc.py", "x=4\n")
    def ctx(self, s): return self.go(hook_event_name="SessionStart", session_id=s)["hookSpecificOutput"]["additionalContext"]
    def test_default_log_dir_is_repo_local(self):
        env = {k: v for k, v in os.environ.items() if k != "TS_HARNESS_HOME"}
        code = f"import sys; sys.path.insert(0, {H!r}); import harness; print(harness.HOME)"
        out = subprocess.run([sys.executable, "-B", "-c", code], capture_output=True, text=True, env=env).stdout.strip()
        self.assertEqual(out, os.path.join(H, "logs"))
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
    def lock_on(self):
        self.w(".claude/done_gate.json", json.dumps({"test": f"{sys.executable} -B t.py", "lock": {"skill": "full-harness"}}))
        subprocess.run(["git", "-C", self.d, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qam", "l"], check=True)
        c = self.ctx("s1"); self.assertIn("LOCKED", c); self.plan = re.search(r"write (\S+plan-\S+\.md)", c).group(1)
    def did(self, tool, **i): self.go(hook_event_name="PostToolUse", tool_name=tool, tool_input=i)
    def say(self, text, again=False): return self.go(hook_event_name="Stop", last_assistant_message=text, stop_hook_active=again)
    def test_lock_opens_only_after_all_three(self):
        self.lock_on(); e = lambda: self.tool("Edit", file_path=self.d + "/calc.py")
        self.assertEqual(e(), "deny"); self.did("Read", file_path=self.d + "/.claude/harness/LESSONS.md", limit=1); self.assertIn("LESSONS", self.ctx("s1"))
        self.did("Read", file_path=self.d + "/.claude/harness/LESSONS.md"); self.assertEqual(e(), "deny")
        self.did("Skill", skill="other"); self.did("Skill", skill="full-harness"); self.assertEqual(e(), "deny")
        self.assertIsNone(self.tool("Write", file_path=self.plan)); os.makedirs(os.path.dirname(self.plan), exist_ok=True)
        open(self.plan, "w").write("## Intent\nx\n## Context\n## Plan\n## Tests\n"); self.assertEqual(e(), "deny")
        open(self.plan, "w").write("".join(f"## {h}\n{'real words here ' * 3}\n" for h in ("Intent", "Context", "PRD", "Plan", "Tests"))); self.assertIsNone(e())
        self.assertEqual(self.go(hook_event_name="PreToolUse", session_id="other", tool_name="Edit", tool_input={"file_path": "x"})["hookSpecificOutput"]["permissionDecision"], "deny")
    def test_lock_bash(self):
        self.lock_on()
        for c in ("git status && ls -la", "cat a | grep b 2>/dev/null", "git fetch origin 2>&1", "cd x && git log"): self.assertIsNone(self.tool("Bash", command=c), c)
        for c in ("echo x > calc.py", "python3 fix.py", "ls; rm a", "git commit -m x", "cat $(rm a)", "sed -i s/a/b/ c", "git branch -D x", "ls & touch a", "find . -delete", "git checkout x", "git diff --output=f", "rg --pre ./x a", "ls &> f", "ls 1> f"): self.assertEqual(self.tool("Bash", command=c), "deny", c)
    def test_sandbox_stays_on(self):
        self.lock_on(); self.assertEqual(self.tool("Bash", command="ls", dangerouslyDisableSandbox=True), "deny"); self.assertIsNone(self.tool("Bash", command="ls", dangerouslyDisableSandbox=False))
    def test_chat_rules(self):
        self.lock_on(); self.assertNotIn("decision", self.say("All quiet. Want me to start?"))
        self.assertIn("more than one question", self.say("Ready? Go now?")["reason"])
        self.assertIn("hand step", self.say("You need to open the settings file.")["reason"])
        self.assertIn("too long", self.say("word " * 81)["reason"]); self.assertNotIn("decision", self.say("word " * 80))
        self.assertNotIn("decision", self.say('He said "you need to open it". Sign in is needed.'))
    def test_chat_gives_up_loudly(self):
        self.lock_on(); self.assertIn("decision", self.say("A? B?")); self.assertIn("decision", self.say("A? B?", True))
        r = self.say("A? B?", True); self.assertNotIn("decision", r); self.assertIn("CHAT RULES BROKEN", r["systemMessage"])
    def test_receipt_and_false_complete(self):
        self.lock_on(); self.w("calc.py", "x=4 \n"); r = self.say("Fixed it."); self.assertIn("no receipt", r["reason"]); self.assertIn("GATE: PASS", r["reason"])
        self.assertIn("no receipt", self.say("Fixed.", True)["reason"])
        self.assertNotIn("decision", self.say("Fixed. GATE: PASS | TOK 1 | STATE COMPLETE", True))
        self.w("t.py", "print('GATE-PARTIAL: no db')\n"); self.assertIn("gate says PARTIAL", self.say("GATE: PASS | TOK 1 | STATE COMPLETE")["reason"])
    def test_lock_off_by_default(self): self.assertIsNone(self.tool("Edit", file_path=self.d + "/calc.py")); self.assertNotIn("decision", self.say("A? B?"))
    def test_mac_wide(self):
        import install
        home = tempfile.mkdtemp(); os.makedirs(home + "/.claude"); p = home + "/.claude/settings.json"
        open(p, "w").write('{"model": "x", "hooks": {"Stop": [{"hooks": [{"type": "command", "command": "mine"}]}]}}')
        install.install(home); install.install(home); s = json.load(open(p))
        self.assertEqual((s["model"], len(s["hooks"]["Stop"]), s["hooks"]["Stop"][0]["hooks"][0]["command"]), ("x", 2, "mine"))
        plain = tempfile.mkdtemp()
        def go(cwd, **ev):
            r = subprocess.run([sys.executable, "-B", home + "/.claude/harness/harness.py", "user"], input=json.dumps({"cwd": cwd, "session_id": "m", **ev}), text=True, capture_output=True, env={**os.environ, "HOME": home, "CLAUDE_PROJECT_DIR": cwd})
            return json.loads(r.stdout)
        edit = dict(hook_event_name="PreToolUse", tool_name="Edit", tool_input={"file_path": plain + "/a"})
        ctx = go(plain, hook_event_name="SessionStart")["hookSpecificOutput"]["additionalContext"]; plan = re.search(r"write (\S+plan-\S+\.md)", ctx).group(1)
        self.assertEqual(go(plain, **edit)["hookSpecificOutput"]["permissionDecision"], "deny")
        self.assertEqual([f for f in os.listdir() if f.startswith("done_gate_")] + os.listdir(plain), [])
        self.assertEqual(go(self.d, **edit), {})  # this project has its own lock
        self.assertEqual(go(plain, hook_event_name="Stop", last_assistant_message="A? B?")["decision"], "block")
        go(plain, hook_event_name="PostToolUse", tool_name="Read", tool_input={"file_path": home + "/.claude/harness/LESSONS.md"}); go(plain, hook_event_name="PostToolUse", tool_name="Skill", tool_input={"skill": "full-harness"})
        self.assertTrue(plan.startswith(home)); open(plan, "w").write("".join(f"## {h}\n{'real words here ' * 3}\n" for h in ("Intent", "Context", "PRD", "Plan", "Tests"))); self.assertEqual(go(plain, **edit), {})
        install.remove(home); s = json.load(open(p)); self.assertEqual((len(s["hooks"]["Stop"]), "PreToolUse" in s["hooks"]), (1, False))
    def test_report(self):
        self.miss("a", 1); r = json.loads(self.go("report").stdout); self.assertEqual((r["false_done_blocked"], r["green_first_try"]), (1, 0))
if __name__ == "__main__":
    unittest.main()
