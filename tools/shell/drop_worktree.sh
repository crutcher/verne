#!/bin/bash
# Drops a git worktree, and its Bazel output base first (the maintainer, 2026-12-27, #3245: "that should
# be part of dropping a worktree"). A base holds 14–40 GB; one left behind by `git worktree remove` stays
# until someone finds it (122 GB of orphans filled the root disk that evening).
#
#   tools/shell/drop_worktree.sh PATH [--force]
#
# If PATH exists: `bazel clean --expunge` in it (when it has a base), then `git worktree remove` (with
# `--force` passed on, for a worktree with changes). If PATH is already gone: the base whose
# DO_NOT_BUILD_HERE names it is removed, and `git worktree prune` forgets it. Never run on a worktree in
# use. The daily `tools/typescript/src/bazel_bases.ts` finds what was dropped without this.
set -euo pipefail
[ $# -ge 1 ] || { echo "usage: tools/shell/drop_worktree.sh PATH [--force]" >&2; exit 2; }
root=$(cd "$(dirname "$0")/../.." && pwd)
wt=${1%/}
force=()
[ "${2:-}" = "--force" ] && force=(--force)
user_root=${BAZEL_OUTPUT_USER_ROOT:-$HOME/.cache/bazel/_bazel_$(id -un)}

# The base whose DO_NOT_BUILD_HERE names this workspace (Bazel's own: the MD5 of the workspace's path).
base_of() {
  local marker
  for marker in "$user_root"/*/DO_NOT_BUILD_HERE; do
    [ -f "$marker" ] || continue
    if [ "$(cat "$marker")" = "$1" ]; then
      dirname "$marker"
      return
    fi
  done
}

if [ -e "$wt" ]; then
  abs=$(cd "$wt" && pwd)
  base=$(base_of "$abs")
  if [ -n "$base" ]; then
    echo "expunging $base ($(du -sh "$base" 2> /dev/null | cut -f1))"
    (cd "$abs" && bazel --max_idle_secs=10 clean --expunge) || {
      echo "error: bazel clean --expunge failed in $abs: the worktree is left as it was" >&2
      exit 1
    }
  fi
  git -C "$root" worktree remove "${force[@]}" "$abs"
  echo "dropped $abs"
else
  abs=$(cd "$(dirname "$wt")" 2> /dev/null && pwd)/$(basename "$wt")
  base=$(base_of "$abs")
  if [ -n "$base" ]; then
    echo "removing $base, the base of $abs, which is gone ($(du -sh "$base" 2> /dev/null | cut -f1))"
    chmod -R u+w -- "$base"
    rm -rf -- "$base"
  fi
  git -C "$root" worktree prune
  echo "pruned $abs"
fi
