#!/bin/bash
# Runs presubmit on a commit in a worktree of its own, so that the working tree stays free to edit
# while it runs (#794: full runs took 20-25 minutes each, and locked the tree).
#
#   tools/shell/presubmit_snapshot.sh [REV] [-- PRESUBMIT ARGS...]     (REV defaults to HEAD)
#
# The worktree is a sibling of the checkout (PRESUBMIT_WORKTREE, default ../NAME-presubmit), so that
# `../rattle` resolves as it does from the checkout, and it is kept from run to run, so that its Bazel
# output base stays warm: each run moves it to the commit with a detached checkout (a first run builds
# everything once). On creating it, the script gives it the checkout's `user.bazelrc` and juliaup's
# override for the reference Julia (`tools/reference_julia`), which juliaup sets per directory: without
# it, `julia` there would be juliaup's default, not the reference. It checks the commit, not the
# working tree, so uncommitted edits never reach it. On a pass it copies the stamp,
# `build/presubmit.ok`, back to the checkout for `ship.sh` and the pre-push hook on `main`, and the tree's
# coverage map of Julia's tests, `build/presubmit.coverage.json` (#3236). A lock refuses a second run while
# one is going: they would share the worktree.
set -euo pipefail
# The whole script is one function, which bash reads before running any of it: this file sits in the
# checkout, which may change branch while a run goes on (spill 054: a run read a later version of the
# file at an old offset, and failed after its presubmit had passed).
main() {
. "$(dirname "$0")/caller_root.sh"
root=$(caller_root tools/shell/presubmit_snapshot.sh)
rev=HEAD
if [ $# -gt 0 ] && [ "$1" != "--" ]; then
  rev=$1
  shift
fi
[ "${1:-}" = "--" ] && shift
sha=$(git -C "$root" rev-parse --verify "$rev^{commit}")
wt=${PRESUBMIT_WORKTREE:-$(dirname "$root")/$(basename "$root")-presubmit}

mkdir -p "$root/build"
exec 9>"$root/build/presubmit_snapshot.lock"
flock -n 9 || { echo "error: another snapshot presubmit is running (build/presubmit_snapshot.lock)" >&2; exit 1; }

if [ -e "$wt/.git" ]; then
  git -C "$wt" checkout -q --detach --force "$sha"
  git -C "$wt" clean -fdq
fi
# Made, or its user.bazelrc and juliaup override refreshed, as any worktree is (tools/shell/worktree.sh).
"$root/tools/shell/worktree.sh" "$wt" "$sha" > /dev/null

echo "presubmit of $(git -C "$root" log -1 --format='%h %s' "$sha") in $wt"
cd "$wt"
status=0
# fd 9 (the lock) is closed for presubmit: Bazel's server, a daemon, would inherit it and hold the
# lock after the run.
tools/shell/presubmit.sh "$@" 9>&- || status=$?
# Where the run's time went, pass or fail (presubmit.sh's table).
[ -f build/presubmit.times ] && cp build/presubmit.times "$root/build/presubmit.times"
# An early run leaves any old stamp in the snapshot untouched. Never copy it back.
if [ "${1:-}" = --early ]; then return "$status"; fi
# The tree's coverage map (#3236), kept only from a pass: `merge_queue.ts coverage` commits it.
rm -f "$root/build/presubmit.coverage.json"
if [ "$status" -eq 0 ] && [ -f build/presubmit.ok ]; then
  cp build/presubmit.ok "$root/build/presubmit.ok"
  [ -f build/julia_tests/coverage.json ] && cp build/julia_tests/coverage.json "$root/build/presubmit.coverage.json"
fi
return "$status"
}
main "$@"
exit $?
