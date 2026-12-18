# Sonia harness: session contract

Repo: coachdeimagen.com (Sonia McRorey). This sits beside RAH (`.claude/harness/`). RAH is the done gate. This file and `harness/enforce_harness.py` add the objective, the skill loader and the checklist.

## At the start of a task
1. Read `harness/sonia-objective.md`.
2. Load the skills for the task: `python3 -B harness/enforce_harness.py --load-skills "<objective>"`.
3. Follow `.claude/harness/LESSONS.md`.

## Before calling a task done
1. `npm run verify` passes.
2. `python3 -B harness/enforce_harness.py --gauntlet --checklist "<objective>"` prints the checklist.
3. `python3 -B .claude/harness/rah.py` reports PASS, or each open item is named.

## Locks
- A force push, `--no-verify` and piping a download into a shell are blocked.
- A diagnosis request through the MCP needs `confirmed: true` and an `idempotencyKey`.
- Push, merge, deploy and sends wait for Lonnie's YES. A merge publishes the site.
