# Sourced, not run: `. "$(dirname "$0")/caller_root.sh"`, then `root=$(caller_root NAME)` (#3527).
#
# caller_root NAME prints the Verne checkout the caller stands in: `git rev-parse --show-toplevel`
# from the working directory, not the checkout the script was read from. A tool that works on "the
# repo" (builds it, checks it, reads its files, pushes its branch) means the caller's worktree, also
# when it runs another checkout's copy by an absolute path. On 2026-12-28 an agent in pool-08 ran the
# main checkout's layer_check.sh, which `cd "$(dirname "$0")/../.."` sent to the main checkout: it
# started a Bazel server there and reported 1614 binary_check differences and 1812 julia_tests
# failures, from that checkout's stale binaries.
#
# Outside a git checkout, or in one that isn't Verne's (no tools/reference_julia and MODULE.bazel at
# its top), it says so on stderr, names NAME, and returns 2. A script that only finds its own helpers
# (julia_probe.sh, handoff.sh, quiet.sh) keeps `$(dirname "$0")`: those may run from anywhere.
caller_root() {
  local top
  top=$(git rev-parse --show-toplevel 2> /dev/null) || top=
  if [ -z "$top" ] || [ ! -f "$top/tools/reference_julia" ] || [ ! -f "$top/MODULE.bazel" ]; then
    echo "$1: $(pwd) is not in a Verne checkout: cd into the worktree to work on, and run $1 from there" >&2
    return 2
  fi
  printf '%s\n' "$top"
}
