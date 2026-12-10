#!/usr/bin/env bash
# Auto commit + push: runs when Claude finishes a turn (Stop hook).
# Commits every change not ignored by .gitignore and pushes the current branch to origin.
cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/../..}" || exit 0
git rev-parse --is-inside-work-tree >/dev/null 2>&1 || exit 0
export GIT_TERMINAL_PROMPT=0

git add -A
if ! git diff --cached --quiet; then
  files=$(git diff --cached --name-only | head -10 | sed 's/^/- /')
  count=$(git diff --cached --name-only | wc -l | tr -d ' ')
  git commit -q -m "chore: auto-commit $(date '+%Y-%m-%d %H:%M:%S') ($count files)" \
    -m "$files" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" || exit 0
fi

branch=$(git symbolic-ref --short HEAD 2>/dev/null) || exit 0
# Push only when there are local commits not on origin yet
if [ -z "$(git rev-parse --verify -q "origin/$branch")" ] || [ -n "$(git log "origin/$branch..HEAD" --oneline 2>/dev/null)" ]; then
  if git push -q -u origin "$branch" 2>.claude/hooks/push-error.log; then
    rm -f .claude/hooks/push-error.log
    echo "{\"systemMessage\": \"Auto-pushed $branch to origin\"}"
  else
    echo "{\"systemMessage\": \"Auto-push failed - see .claude/hooks/push-error.log\"}"
  fi
fi
exit 0
