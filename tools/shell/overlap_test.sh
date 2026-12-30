#!/usr/bin/env bash
# Tests of tools/shell/overlap.sh (#3565), the runner of presubmit.sh's steps at the same time: they
# overlap; `set -e` holds inside each; a step AFTER another runs after it; a failed step fails the
# whole, with its status, its tail and an `error:` line; the rows keep the order recorded; a stopped
# step is marked so, and its processes end. The presubmit's static checks run it.
#
#   tools/shell/overlap_test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
fails=0
check() {  # NAME, then the condition's command
  local name=$1; shift
  if "$@"; then echo "ok: $name"; else echo "FAIL: $name"; fails=$((fails + 1)); fi
}

# One run of the runner in a fresh shell, with the table presubmit.sh keeps: its output to $WORK/$1.out,
# its status to $WORK/$1.code, the table's rows to $WORK/$1.rows. The rest of the arguments is the
# script that records and starts the steps.
run() {
  local name=$1 body=$2
  bash -c '
    set -euo pipefail
    . "$1/tools/shell/overlap.sh"
    step_names=() step_seconds=()
    step_close() { :; }
    W=$2
    overlap_init "$2/$3.logs"
    trap "overlap_stop interrupted" EXIT
    eval "$4"
    code=0
    overlap_wait || code=$?
    for i in "${!step_names[@]}"; do printf "%s\t%s\n" "${step_seconds[$i]}" "${step_names[$i]}"; done > "$2/$3.rows"
    exit $code
  ' _ "$ROOT" "$WORK" "$name" "$body" > "$WORK/$name.out" 2>&1 && echo 0 > "$WORK/$name.code" || echo $? > "$WORK/$name.code"
}
has() { grep -qF -- "$2" "$WORK/$1.out"; }
code() { [ "$(cat "$WORK/$1.code")" = "$2" ]; }

# Three steps of a second each, at the same time.
started=$EPOCHREALTIME
run pass '
  a() { sleep 1; echo "a ran"; }
  b() { sleep 1; echo "b ran"; }
  c() { sleep 1; echo "c ran"; }
  overlap_step "Step A" a; overlap_step "Step B" b; overlap_step "Step C" c
  overlap_start'
took=$(awk -v a="$started" -v b="$EPOCHREALTIME" 'BEGIN { printf "%d", b - a }')
check "three steps of a second each pass" code pass 0
check "they overlap: under 3 s in all" [ "$took" -lt 3 ]
check "each step's header and log, in the order recorded" \
  bash -c 'grep -E "^== Step|ran$" "$1" | tr "\n" "|" | grep -qx "== Step A|a ran|== Step B|b ran|== Step C|c ran|"' _ "$WORK/pass.out"
check "a line as each ends" has pass "-- ended, exit 0 in"
check "the table's rows, in the order recorded, each about a second" \
  bash -c 'cut -f2 "$1" | tr "\n" "|" | grep -qx "Step A|Step B|Step C|" && awk -F "\t" "\$1 < 0.9 || \$1 > 2.5 { bad = 1 } END { exit bad }" "$1"' _ "$WORK/pass.rows"

# A planted failure in one of them fails the whole, with its status, its tail and an error line; `set -e`
# holds inside a step.
run planted '
  ok() { echo fine; }
  planted() { echo "line one"; echo "error: a planted failure" >&2; exit 7; }
  errexit() { false; echo "after false"; }
  overlap_step "The good step" ok; overlap_step "The planted step" planted; overlap_step "The errexit step" errexit
  overlap_start'
check "a planted failure fails the run with its status" code planted 7
check "the failed step's tail is printed" has planted "   error: a planted failure"
check "the tail names the step and its log" has planted "-- The planted step (exit 7), its last 30 lines"
check "an error line names the failed steps" has planted "error: failed: The planted step; The errexit step"
check "set -e holds inside a step" bash -c '! grep -q "after false" "$1"' _ "$WORK/planted.out"
check "the good step still passes and is printed" has planted "fine"

# The first failed step in the order recorded gives the status, whichever ends first.
run first '
  late() { sleep 1; exit 3; }
  early() { exit 5; }
  overlap_step "Late" late; overlap_step "Early" early
  overlap_start'
check "the first failed step in the order recorded gives the status" code first 3

# A step AFTER another runs after it, in its job, whatever its status; the others don't wait.
run after '
  head() { sleep 1; touch "$W/after.head"; exit 4; }
  tail_() { [ -f "$W/after.head" ] && echo "head was done"; }
  free() { [ ! -f "$W/after.head" ] && echo "free ran first"; }
  overlap_step "Head" head; overlap_step "Free" free; overlap_step "Tail" tail_ "Head"
  overlap_start'
check "a step after another runs after it, even when it failed" has after "head was done"
check "a step not after it doesn't wait" has after "free ran first"
check "its row keeps the order recorded" \
  bash -c 'cut -f2 "$1" | tr "\n" "|" | grep -qx "Head|Free|Tail|"' _ "$WORK/after.rows"
check "AFTER names a step of the batch" bash -c '. "$1/tools/shell/overlap.sh"; step_names=() step_seconds=(); ! overlap_step X x "Nothing" 2> /dev/null' _ "$ROOT"

# A stopped step is marked so, and its processes end.
started=$EPOCHREALTIME
bash -c '
  set -euo pipefail
  . "$1/tools/shell/overlap.sh"
  step_names=() step_seconds=()
  overlap_init "$2/stop.logs"
  long() { echo "long began"; sleep 30 & echo $! > "$0.sleeper"; wait; }
  overlap_step "The long step" long
  overlap_start
  for _ in 1 2 3 4 5 6 7 8 9 10; do [ -f "$0.sleeper" ] && break; sleep 0.2; done
  overlap_stop "the build failed"
' "$WORK/stop" "$ROOT" "$WORK" > "$WORK/stop.out" 2>&1 || true
took=$(awk -v a="$started" -v b="$EPOCHREALTIME" 'BEGIN { printf "%d", b - a }')
check "stopping takes no more than a few seconds" [ "$took" -lt 10 ]
check "a stopped step's log is printed, marked stopped" has stop "(stopped: the build failed)"
check "its log so far is printed" has stop "long began"
check "its processes end" bash -c '! kill -0 "$(cat "$1")" 2> /dev/null' _ "$WORK/stop.sleeper"

echo
if [ $fails -gt 0 ]; then
  echo "$fails failed"
  exit 1
fi
echo "all passed"
