#!/bin/bash
# Rewrites the expected output of the conformance tests from the reference Julia.
# Run it from any folder, with the reference Julia installed (`julia`, or juliaup's `julia +VERSION`). The
# tests themselves need no Julia.
#
#     tests/conformance/regenerate.sh                     the reference profile's expectations
#     tests/conformance/regenerate.sh --profile PROFILE   another profile's (profiles/README.md, #1536)
#
# Under another profile it runs that profile's Julia (`profiles.ts command`, which refuses a profile with
# no binary) and records each expectation through `profiles.ts record`: `X.out@PROFILE` is written only
# where it differs from the reference's `X.out`, and deleted where it has come to equal it. The
# reference's own files are never touched.
#
# With CONFORMANCE_REUSE=1 (presubmit sets it, #2253) Julia's runs are remembered: see `jl` below.

set -euo pipefail
cd "$(dirname "$0")"

profiles=(bun ../../tools/typescript/src/profiles.ts)
profile=
if [ "${1:-}" = "--profile" ]; then
  [ $# -eq 2 ] || { echo "usage: regenerate.sh [--profile PROFILE]" >&2; exit 2; }
  # The reference by its name is the reference: no tag, and the files themselves.
  "${profiles[@]}" show "$2" > /dev/null || exit 2
  [ "$("${profiles[@]}" list | awk -F '\t' -v p="$2" '$1 == p { print $2 }')" = reference ] || profile=$2
elif [ $# -ne 0 ]; then
  echo "usage: regenerate.sh [--profile PROFILE]" >&2; exit 2
fi

# The profile's Julia with its command line. The reference's is `julia -O1 --startup-file=no` (ADR 0008,
# `tools/reference_julia_flags`), as tools/shell/julia_probe.sh finds it and checks its version.
reference=$(cat ../../tools/reference_julia)
if [ -n "$profile" ]; then
  command=$("${profiles[@]}" command "$profile") || exit 2
  mapfile -t julia <<< "$command"
else
  mapfile -t julia < <(../../tools/shell/julia_probe.sh --command)
fi
[ ${#julia[@]} -gt 0 ] || exit 1

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# `jl MODE ARGS...`: Julia run on ARGS, a script or a tool and its source. MODE is `split` (its stdout
# and stderr, each on its own) or `merged` (both on stdout, in the order written).
#
# With CONFORMANCE_REUSE=1 a run is remembered (#2253): what Julia writes for a program is a function of
# the program's bytes and of which Julia runs it, so the run's two streams and its status are kept under
# the hash of those, and replayed the next time. The key holds the arguments, the last one's bytes (the
# program), the tools beside it (`tools/*.jl`), Julia's command line, its binary's path, size and time,
# the `JULIA*` environment, and this folder's path, which a program's output can name. Every expectation
# is still compared with what Julia gave, remembered or not. Not remembered: a program that mentions
# reading its surroundings (`$surroundings`: another file, the environment, the clock, chance), and a run
# that ended by a signal or any status but 0 and 1. The store is `build/reuse/julia-runs` beside the
# clone's `.git`, shared by its worktrees (or `VERNE_REUSE_DIR`), as tools/typescript/lib/reuse.ts's is.
remember=${CONFORMANCE_REUSE:-0}
: > "$work/ran"
: > "$work/reused"
# Names, with or without a call, since a name can also be handed on: `"x" |> isfile`, `map(open, files)`.
surroundings='@__DIR__|@__FILE__|@ccall|@time|@elapsed|@threads|@spawn|\b(include|include_string|evalfile|open|read|readline|readlines|readdir|readchomp|readlink|readuntil|readbytes|readavailable|readeach|eachline|countlines|walkdir|stat|lstat|mtime|ctime|filesize|isdir|isfile|islink|ispath|issocket|samefile|run|pipeline|pwd|cd|ccall|getpid|time|time_ns|now|today|rand|randn|randstring|shuffle|Random|gethostname|homedir|tempname|tempdir|mktemp|mktempdir|objectid|pointer|pointer_from_objref|displaysize|nthreads|threadid|ENV|ARGS|PROGRAM_FILE|DEPOT_PATH|LOAD_PATH|Libc|Sys|Threads|Dates)!?\b'
# Whether a program mentions one of them, outside of lines that are a comment. No `grep -q` behind a pipe: it ends
# early, and with pipefail that would count as "no".
reads_surroundings() { grep -vE '^[[:space:]]*#([^=]|$)' "$1" | grep -E "$surroundings" > /dev/null; }
if [ "$remember" = 1 ]; then
  store=${VERNE_REUSE_DIR:-$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/build/reuse}/julia-runs
  binary=$(readlink -f "${julia[0]}")
  which_julia=$({ printf '%s\n' "${julia[@]}" "$binary" "$(pwd)"; stat -c '%s %Y' "$binary"; env | { grep '^JULIA' || true; } | LC_ALL=C sort; sha256sum tools/*.jl; } | sha256sum | cut -d ' ' -f 1)
fi
jl() {
  local mode=$1
  shift
  local source=${!#}
  if [ "$remember" != 1 ] || reads_surroundings "$source"; then
    echo >> "$work/ran"
    if [ "$mode" = merged ]; then "${julia[@]}" "$@" 2>&1; else "${julia[@]}" "$@"; fi
    return
  fi
  local key at code=0
  key=$({ printf '%s\0' "$which_julia" "$mode" "$@"; sha256sum < "$source"; } | sha256sum | cut -d ' ' -f 1)
  at=$store/${key:0:2}/$key
  if [ -f "$at.code" ]; then
    echo >> "$work/reused"
  else
    echo >> "$work/ran"
    mkdir -p "$store/${key:0:2}"
    # Written under other names, then renamed, the status last: a run cut short leaves nothing to replay.
    if [ "$mode" = merged ]; then
      # Through a pipe, as the caller's was: into a file Julia buffers stdout, and the order differs.
      { "${julia[@]}" "$@" 2>&1 || code=$?; echo "$code" > "$at.status.$$"; } | cat > "$at.out.$$"
      code=$(cat "$at.status.$$")
      rm -f "$at.status.$$"
      : > "$at.err.$$"
    else
      "${julia[@]}" "$@" > "$at.out.$$" 2> "$at.err.$$" || code=$?
    fi
    if [ "$code" -gt 1 ]; then
      cat "$at.out.$$"
      cat "$at.err.$$" >&2
      rm -f "$at.out.$$" "$at.err.$$"
      return "$code"
    fi
    mv "$at.out.$$" "$at.out"
    mv "$at.err.$$" "$at.err"
    echo "$code" > "$at.code.$$"
    mv "$at.code.$$" "$at.code"
  fi
  cat "$at.out"
  cat "$at.err" >&2
  return "$(cat "$at.code")"
}

# `write TARGET`: stdin, what this profile's Julia gives for the expectation TARGET. The reference's is
# TARGET; another profile's is `TARGET@PROFILE`, only where it differs.
write() {
  if [ -n "$profile" ]; then
    "${profiles[@]}" record --profile "$profile" "$1"
  else
    cat > "$1"
  fi
}

# The reduction proviso (docs/design/fidelity.md): under `-O1`, float reductions add in source order only
# while the system image compiles none of them. Every expectation below rests on it.
proviso=$("${julia[@]}" ../../tools/julia/reduction_proviso.jl) || { echo "$proviso" >&2; echo "error: the reduction proviso fails" >&2; exit 1; }

# These tools read data. Run each once, outside jl (its key covers only the last source).
# Check success explicitly since drift.sh runs a copy without errexit.
batch() {
  local tool=$1 source target i=1
  shift
  [ "$#" -gt 0 ] || return 0
  "${julia[@]}" "tools/$tool.jl" --batch "$work/$tool" "$@" || return
  for source in "$@"; do
    target=${source%.jl}.$tool
    if [[ $source == fixed/* ]]; then
      # Hand-written answers for Julia bugs (ADR 0001). Only report agreement.
      if cmp -s "$work/$tool/$i" "$target"; then
        echo "note: Julia $reference now agrees on $source: close its ADR 0001 case" >&2
      fi
    else
      write "$target" < "$work/$tool/$i"
    fi
    ((i += 1))
  done
}

batch tokens lex/*.jl fixed/*.jl

# Each parse test has a tree. Only rewrite greens that already exist (#755).
find parse -name '*.jl' -print0 | LC_ALL=C sort -z > "$work/parse"
mapfile -d '' -t trees < "$work/parse"
greens=()
for source in "${trees[@]}"; do
  if [ -f "${source%.jl}.green" ]; then greens+=("$source"); fi
done
batch tree "${trees[@]}"
batch green "${greens[@]}"

# How each program is compared (#1535; docs/design/fidelity.md, "Comparing output"): its `# compare:`
# header, or its folder's default in compare_defaults.txt, names its modes, and
# tools/typescript/src/compare.ts applies them; tools/typescript/src/binary_check.ts applies them to
# verne's side. `normal FILE [--merged]` is a run of FILE's output, normalised by FILE's modes.
compare=(bun ../../tools/typescript/src/compare.ts)
"${compare[@]}" modes run/*.jl syntax_errors/*.jl reports/*.jl broken_pipe/*.jl multi/*/main.jl > "$work/modes"
normal() { "${compare[@]}" normalize "$@"; }
has_mode() { awk -F '\t' -v f="$1" -v m="$2" '$1 == f && (" " $2 " ") ~ (" " m " ") { y = 1 } END { exit !y }' "$work/modes"; }
merged() { has_mode "$1" merged; }

# `record SOURCE TARGET`: stdin, a new expectation for SOURCE, written to TARGET. A `float` program's
# (#1634) is kept as it was where the new one agrees with it by the float relation, so that a profile's
# last-place wobble in a float doesn't rewrite it, and a `structure` program's (#1537) where it agrees
# by the structure relation, so that an order that changes from run to run doesn't; any other change, and every `exact` program's,
# rewrites it. Under another profile the same holds against the reference's TARGET: a `float` program
# that agrees with it by the relation has no file of the profile's, and anything else goes through
# `write`.
record() {
  local source=$1 target=$2
  cat > "$work/new"
  if [ -f "$target" ] && { has_mode "$source" float || has_mode "$source" structure; } && "${compare[@]}" agree "$source" "$target" "$work/new" 2> /dev/null; then
    [ -z "$profile" ] || rm -f "$target@$profile"
    return
  fi
  if [ -n "$profile" ]; then
    write "$target" < "$work/new"
  else
    mv "$work/new" "$target"
  fi
}

# A `merged` program (#957): what one pipe that takes both streams gets, in order, up to the error that
# ends the run, if one does, where that holds more than stdout alone. (Into a file Julia buffers stdout,
# so the order differs there.) A stale `.merged` file is removed. Under another profile, a `.merged`
# file is compared only where the reference has one: a tag can't say that the reference's file should
# be absent, or stand in for one it lacks, so those two cases are reported and left.
record_merged() {
  local source=$1 stdout=$2 target=${source%.jl}.merged
  { jl merged "$source" || true; } | normal --merged "$source" > "$work/merged"
  if [ -n "$profile" ]; then
    if normal "$source" < "$stdout" | cmp -s - "$work/merged"; then
      [ ! -f "$target" ] || echo "note: $source: on $profile the merged stream is stdout alone, and the reference has $target" >&2
    elif [ -f "$target" ]; then
      record "$source" "$target" < "$work/merged"
    else
      echo "note: $source: on $profile the merged stream holds more than stdout, and the reference has no $target" >&2
    fi
    return
  fi
  if normal "$source" < "$stdout" | cmp -s - "$work/merged"; then
    rm -f "$target"
  else
    record "$source" "$target" < "$work/merged"
  fi
}

# Each program's run: its status (`ok`, or Julia's whole `ERROR:` line after `ERROR: LoadError: `, #367)
# on the first line, then lowering's warnings as Julia's console logger renders them (#367), then what
# it printed, as `julia FILE` gives them. (`run/`'s default modes write the file's path FILE: Verne and
# Julia name it by its absolute path, #487.)
for source in run/*.jl; do
  out=$work/out
  err=$work/err
  if jl split "$source" > "$out" 2> "$err"; then
    status=ok
  else
    status=$(sed -n 's/^ERROR: \(LoadError: \)\{0,1\}//p' "$err" | head -1)
  fi
  warnings=$(sed -n -e '/^┌ Warning: /p' -e '/^└ @ /p' "$err")
  { echo "$status"; [ -z "$warnings" ] || echo "$warnings"; cat "$out"; } | normal "$source" | record "$source" "${source%.jl}.out"
  if merged "$source"; then record_merged "$source" "$out"; fi
done

# Programs that end in a syntax error (#533), and programs that end in an error at run time (#642): all
# that `julia FILE` writes to stderr, by their modes (by default, the path written FILE, which
# binary_check.ts puts back, #487; and for `reports/`, the stack trace cut, which Verne doesn't write).
for source in syntax_errors/*.jl reports/*.jl; do
  { jl split "$source" 2>&1 > /dev/null || true; } | normal "$source" | record "$source" "${source%.jl}.err"
  if merged "$source"; then
    { jl split "$source" 2> /dev/null || true; } > "$work/out"
    record_merged "$source" "$work/out"
  fi
done

# Programs whose writes to stdout fail (broken_pipe/README.md, #3371): each runs with stdout a pipe whose
# reader has closed, so that each write to it fails as rc2's does (`IOError("write: broken pipe (EPIPE)",
# -32)`), and its `.err` is all that it writes to stderr, by its modes. The pipe is a FIFO opened both ways,
# then for writing, then closed for reading, so it has no reader before Julia starts. Not through `jl`:
# remembering a run would put a file in the pipe's place.
for source in broken_pipe/*.jl; do
  fifo=$work/fifo
  rm -f "$fifo"
  mkfifo "$fifo"
  exec 3<> "$fifo" 4> "$fifo" 3<&-
  { "${julia[@]}" "$source" 2>&1 >&4 4>&- || true; } | normal "$source" | record "$source" "${source%.jl}.err"
  exec 4>&-
done

# Multi-file programs (multi/README.md, #2355): a folder each, run as `julia main.jl` from inside it. Its
# `main.out` is what the run wrote to stdout and its `main.err` all of stderr, each with the folder's path
# (in full, or with `~` for the home directory) written `DIR`, then normalised by main.jl's modes.
for main in multi/*/main.jl; do
  dir=$(dirname "$main")
  full=$(cd "$dir" && pwd -P)
  contracted=
  home=${HOME%/}
  [ -z "$home" ] || case $full in "$home"/*) contracted="~${full#"$home"}" ;; esac
  # Each path written DIR: the folder's full path first, then the contracted one (a literal match, by awk).
  dirs() { LC_ALL=C awk -v a="$full/" -v b="$contracted/" '{ while ((i = index($0, a)) > 0) $0 = substr($0, 1, i - 1) "DIR/" substr($0, i + length(a)); if (b != "/") while ((i = index($0, b)) > 0) $0 = substr($0, 1, i - 1) "DIR/" substr($0, i + length(b)); print }'; }
  (cd "$dir" && jl split main.jl > "$work/out" 2> "$work/err") || true
  dirs < "$work/out" | normal "$main" | record "$main" "$dir/main.out"
  dirs < "$work/err" | normal "$main" | record "$main" "$dir/main.err"
done

# Programs Verne must refuse (unsupported/README.md): each must be valid Julia, run without error.
for source in unsupported/*.jl; do
  jl split "$source" > /dev/null 2>&1 || { echo "error: Julia doesn't run $source" >&2; exit 1; }
done

# `<:` with type variables (subtype/README.md): Julia's answers to the cases, checked and recorded.
timeout 300 "${julia[@]}" subtype/cases.jl > "$work/subtype" 2> /dev/null ||
  { "${julia[@]}" subtype/cases.jl 2>&1 > /dev/null | grep -v '^Warning: detected a stack overflow' >&2; exit 1; }
write subtype/record.txt < "$work/subtype"

if [ "$remember" = 1 ]; then
  echo "Julia's runs: $(wc -l < "$work/ran") run, $(wc -l < "$work/reused") reused from $store (#2253)"
fi
