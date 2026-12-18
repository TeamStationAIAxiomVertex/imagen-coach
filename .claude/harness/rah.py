#!/usr/bin/env python3
"""Recursive Agent Harness: one local command. python3 .claude/harness/rah.py [--local]

It runs four gates in order and stops at the first red one:
  1. root check  verify_gate.py: every guarded harness file equals origin/main.
  2. receipt     harness_receipt.py check: every harness and skill file equals receipt.json.
                 receipt.json is local, so this gate runs even with --local.
  3. self-test   every test_*.py beside this file. A red harness judges no work.
  4. done gate   check_rules.py at the repo root. PASS means done. PARTIAL is not PASS.
Each gate writes one JSON line (gate, result, reason, time) to .claude/harness/logs/rah-runs.jsonl.
--local skips the root check while the harness itself is being edited, and says so in the log.
Exit 0 PASS, 1 FAIL, 2 PARTIAL.
"""
import datetime, json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
LOG = os.path.join(HERE, "logs", "rah-runs.jsonl")


def record(gate, result, reason=""):
    os.makedirs(os.path.dirname(LOG), exist_ok=True)
    line = {"gate": gate, "result": result, "reason": reason[-400:],
            "time": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")}
    with open(LOG, "a") as fh:
        fh.write(json.dumps(line) + "\n")
    print(f"{result if result != 'PASS' else 'ok  '}  {gate}  {reason.splitlines()[-1] if reason else ''}".rstrip())


def run(cmd, cwd):
    r = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True)
    return r.returncode, (r.stdout + r.stderr).strip()


def main(argv):
    py = [sys.executable, "-B"]
    if "--local" in argv:
        record("root check", "SKIPPED", "--local: the harness is being edited here, so main's copy was not compared")
    else:
        rc, out = run(py + [os.path.join(HERE, "verify_gate.py")], ROOT)
        if rc:
            record("root check", "FAIL", out)
            print("FAIL")
            return 1
        record("root check", "PASS", out)
    rc, out = run(py + [os.path.join(HERE, "harness_receipt.py"), "check"], ROOT)
    if rc:
        record("receipt", "FAIL", out)
        print("FAIL")
        return 1
    record("receipt", "PASS", out)
    rc, out = run(py + ["-m", "unittest", "discover", "-s", HERE, "-p", "test_*.py"], HERE)
    if rc:
        record("self-test", "FAIL", out)
        print(out.splitlines()[-1] if out else "")
        print("FAIL")
        return 1
    record("self-test", "PASS", out)
    rc, out = run(py + [os.path.join(ROOT, "check_rules.py")], ROOT)
    if rc == 2 or (rc == 0 and out.splitlines()[-1:] == ["PARTIAL"]):
        record("done gate", "PARTIAL", out)
        print(out)
        print("PARTIAL")
        return 2
    if rc:
        record("done gate", "FAIL", out)
        print(out)
        print("FAIL")
        return 1
    record("done gate", "PASS", out)
    print("PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
