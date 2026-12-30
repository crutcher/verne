#!/bin/bash
# Ships the current branch's commit as one pull request (#794, item 2): push, open the PR with the
# commit's message as its body, and squash-merge it, only if presubmit passed on that commit.
#
#   tools/shell/ship.sh [--no-merge]
#
# The gate is the stamp a passing presubmit writes, `build/presubmit.ok` (tools/shell/presubmit.sh or
# presubmit_snapshot.sh), which must hold HEAD's hash: so a failing or stale run can't be shipped, as a
# background run's wrapper exit code once let one be (#680). The PR's title is the commit's subject;
# its body is the commit's body without its trailers, then the Claude Code line and the session's URL
# (the `Claude-Session:` trailer), as STYLE.md's commit form has them. The merge's subject is the title and `(#N)`.
# One branch, one PR: a stack ships through `gh stack submit` and `gh stack merge`.
# Many PRs at once (handed-off layers, a batch of 6 to 10): tools/typescript/src/merge_queue.ts (FLOW.md).
set -euo pipefail
# One function, read whole before it runs: this script checks out `main` partway, which may rewrite
# this very file (spill 054).
main() {
. "$(dirname "$0")/caller_root.sh"
root=$(caller_root tools/shell/ship.sh)
cd "$root"
merge=yes
[ "${1:-}" = "--no-merge" ] && merge=no
branch=$(git branch --show-current)
[ -n "$branch" ] && [ "$branch" != main ] || { echo "error: ship a branch, not main or a detached HEAD" >&2; exit 2; }
[ -z "$(git status --porcelain)" ] || { echo "error: the working tree has changes that aren't committed" >&2; exit 2; }
sha=$(git rev-parse HEAD)
[ "$(cat build/presubmit.ok 2>/dev/null)" = "$sha" ] || {
  echo "error: presubmit hasn't passed on $(git log -1 --format=%h): run tools/shell/presubmit_snapshot.sh" >&2; exit 1; }
title=$(git log -1 --format=%s)
session=$(git log -1 --format=%B | sed -n 's/^Claude-Session: //p' | tail -1)
body=$(git log -1 --format=%b | grep -v -e '^Co-Authored-By:' -e '^Claude-Session:')
footer="🤖 Generated with [Claude Code](https://claude.com/claude-code)"
[ -n "$session" ] && footer="$footer"$'\n\n'"$session"
git push -q -u origin "$branch"
if existing=$(gh pr view "$branch" --json number --jq .number 2> /dev/null); then
  # Its title and body through REST, not `gh pr edit`: under gh 2.46 (Ubuntu's package) that fails on
  # this repository, on Projects (classic)'s deprecation, and changes nothing (#1108).
  text=$(mktemp)
  printf '%s\n\n%s' "$body" "$footer" > "$text"
  gh api -X PATCH "repos/{owner}/{repo}/pulls/$existing" -f title="$title" -F body=@"$text" > /dev/null
  rm -f "$text"
else
  gh pr create --base main --head "$branch" --title "$title" --body "$body"$'\n\n'"$footer"
fi
n=$(gh pr view "$branch" --json number --jq .number)
echo "PR #$n: $title"
[ "$merge" = yes ] || exit 0
gh pr merge "$n" --squash --subject "$title (#$n)" --delete-branch
git checkout -q main
git pull -q
echo "merged #$n as $(git log -1 --format=%h)"
}
main "$@"
