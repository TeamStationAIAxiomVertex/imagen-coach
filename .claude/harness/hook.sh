#!/bin/sh
# Entry point for every Claude Code hook. It makes one promise:
# a harness that cannot run is never silent. It says so, and it holds every change for the owner.
# Reading stays open, so the fault can be found.
here=$(cd "$(dirname "$0")" && pwd) || here=.
input=$(cat)
out=$(printf '%s' "$input" | python3 -B "$here/boot.py" "${1:-hook}" 2>/dev/null)
code=$?
if [ "$code" -eq 0 ] && [ -n "$out" ]; then
  printf '%s\n' "$out"
  exit 0
fi

# First match wins. Hook fields come before tool_input, so text inside a tool call cannot pose as them.
field() {
  printf '%s' "$input" | grep -o "\"$1\"[[:space:]]*:[[:space:]]*\"[^\"]*\"" | head -n 1 | sed 's/.*:[[:space:]]*"\(.*\)"/\1/'
}
why="HARNESS BROKEN: the rule check could not run (exit $code). Treat all work as UNVERIFIED. To see why, run: python3 -B .claude/harness/harness.py doctor"
case "$(field hook_event_name)" in
  PreToolUse)
    case "$(field tool_name)" in
      Read | Grep | Glob | LS | NotebookRead | TodoWrite | WebSearch | WebFetch | ToolSearch) echo '{}' ;;
      *) printf '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"%s"}}\n' "$why" ;;
    esac
    ;;
  UserPromptSubmit | PostToolUse | ConfigChange) echo '{}' ;;
  SessionStart) printf '{"systemMessage":"%s","hookSpecificOutput":{"hookEventName":"SessionStart","additionalContext":"%s Change nothing until it is fixed. Tell the owner in one short line."}}\n' "$why" "$why" ;;
  *) printf '{"systemMessage":"%s"}\n' "$why" ;;
esac
exit 0
