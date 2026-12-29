#!/bin/bash
# Makes a git worktree that builds and probes as the checkout does (#794, item 8; spill 012).
#
#   tools/shell/worktree.sh PATH [REV]      (REV defaults to HEAD; the worktree's HEAD is detached)
#
# A worktree needs what git doesn't copy: the checkout's `user.bazelrc` (where Rattle is, and the
# `remote` config ~/.bazelrc asks for), and juliaup's directory override for the reference Julia
# (`tools/reference_julia`), which juliaup sets per directory, so that `julia` there is the reference.
# PATH should be a sibling of the checkout, so that `../rattle` resolves as it does from it. If PATH is
# already a worktree, this only refreshes those two; run from inside a worktree, it copies the main
# checkout's user.bazelrc (`tools/shell/doctor.sh` names this when a worktree lacks it, #2818).
set -euo pipefail
. "$(dirname "$0")/caller_root.sh"
root=$(caller_root tools/shell/worktree.sh)
[ $# -ge 1 ] || { echo "usage: tools/shell/worktree.sh PATH [REV]" >&2; exit 2; }
wt=$1
rev=${2:-HEAD}
if [ ! -e "$wt/.git" ]; then
  git -C "$root" worktree add -q --detach "$wt" "$(git -C "$root" rev-parse --verify "$rev^{commit}")"
fi
main=$(cd "$(git -C "$root" rev-parse --path-format=absolute --git-common-dir)/.." && pwd)
if [ -f "$main/user.bazelrc" ] && [ "$(cd "$wt" && pwd -P)" != "$(cd "$main" && pwd -P)" ]; then
  cp "$main/user.bazelrc" "$wt/user.bazelrc"
fi
if command -v juliaup > /dev/null; then
  juliaup override set --path "$(cd "$wt" && pwd)" "$(cat "$root/tools/reference_julia")" > /dev/null 2>&1
fi
echo "$(cd "$wt" && pwd)"
