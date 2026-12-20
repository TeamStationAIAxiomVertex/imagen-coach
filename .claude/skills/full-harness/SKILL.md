---
name: full-harness
description: Required before any change in this repo. Loads the full working rules. Edits stay locked until this skill runs, LESSONS.md is read and the plan file is written.
---

# Full harness

## Before any change
1. Read the lessons file the lock message names. Apply each rule that fits.
2. Write the plan file named in the lock message. Use these headings:
   - `## Intent` what the owner asked for, in his words, and what is out of scope
   - `## Context` the files and facts you checked, each with its source
   - `## PRD` the spec or PRD this work serves and which part of it. If the repo has none, say so and say what the work is for
   - `## Plan` the smallest steps
   - `## Tests` the test that proves each step, written before the code
   - `## Skills` one skill per line, like `- code-review`. List only skills you loaded in this session
3. Load the base skills the lock names. Then load every skill the task needs: code review, testing, database, security, AWS. The hook records each load. `check_rules.py` fails if the plan names a skill that never loaded.

## While working
- Tests first. See the test fail, then make it pass.
- Never weaken a test or a check.
- A prompt or safety lock stops a step: name it once, skip it, finish the rest. Never work around it with another tool.
- Database writes, AWS changes, pushes, merges, deploys and sends need the owner's own yes.
- Harness files change only with the owner's yes. The rules in force are the copy on main, so an edit does nothing until it is merged.

## End of every task
Run `python3 check_rules.py`. FAIL: fix the work, never the rule, and run it again. After 5 rounds stop and report FAILED. PARTIAL: say what could not run here. Only PASS means done.

## Replies
- 3 to 5 short lines, 80 words at most. Plain words. One question at most.
- A long report goes in a file under `.harness-plans`, never in chat. Say in one line where it is.
- The owner cannot use his hands. Never give him steps to do. Sign in and approvals are the only exceptions.
- Every claim has a tool result behind it, or it says UNVERIFIED.
- After code changes, end with one receipt line: GATE, SKILLS, TOK and one STATE: COMPLETE, PARTIAL, BLOCKED or FAILED. COMPLETE only when the gate says PASS. SKILLS names only skills the hook saw load.
