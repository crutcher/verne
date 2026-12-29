# Sourced by tools/shell/presubmit.sh: runs its steps that don't depend on each other at the same time
# (#3565), and reports them as the serial run did.
#
#   overlap_init DIR           the steps' logs go to DIR/N.log (N: the step's row in the table)
#   overlap_step NAME FN [AFTER]
#                              record a step: its row in the caller's table is taken now, in the order
#                              recorded, so build/presubmit.times keeps the serial order. With AFTER (the
#                              NAME of a step of the same batch), it runs after that one, in its job: for a
#                              step that would wait on the other's Bazel server, and hold a second gate slot
#                              while it waited
#   overlap_start              start the steps recorded since the last start: a job for each step with no
#                              AFTER, which then runs the steps after it, in turn, whatever their statuses
#   overlap_wait               wait for every job, printing a line as each step ends; then each step's
#                              `== NAME` and its whole log, in the order recorded; then each failed step's
#                              last OVERLAP_TAIL lines (30) and an `error:` line naming them. Its status is
#                              0, or the first failed step's (in the order recorded), as a serial run's was
#   overlap_stop [WHY]         SIGTERM to every job still running and their processes; each step's log so
#                              far is printed, marked stopped. presubmit.sh's EXIT trap runs it
#
# A step is a shell function, run in a subshell of its own, in the background, so that the `set -e` of the
# script holds inside it (a function run in an `if` or beside `||` loses it), with its output to its log.
# The caller keeps the table: arrays `step_names` and `step_seconds` (a step's seconds, as text, at its
# row), and a function `step_close` that ends the step it has open. Tests: tools/shell/overlap_test.sh.

overlap_dir=
overlap_pending=()  # rows recorded, not yet started
overlap_rows=()     # rows started, not yet reported
overlap_s=          # overlap_status's answer
overlap_pids=()     # the jobs running
declare -A overlap_fn=() overlap_after=()

overlap_init() {
  overlap_dir=$1
  mkdir -p "$overlap_dir"
}

overlap_elapsed() { awk -v a="$1" -v b="$EPOCHREALTIME" 'BEGIN { printf "%.1f", b - a }'; }

overlap_step() {
  local name=$1 fn=$2 after=${3:-} row r
  row=${#step_names[@]}
  step_names+=("$name")
  step_seconds[$row]=0.0
  overlap_fn[$row]=$fn
  overlap_after[$row]=
  if [ -n "$after" ]; then
    for r in "${overlap_pending[@]}"; do
      [ "${step_names[$r]}" = "$after" ] && overlap_after[$row]=$r
    done
    [ -n "${overlap_after[$row]}" ] || { echo "overlap_step: no step \"$after\" in this batch" >&2; return 2; }
  fi
  overlap_pending+=("$row")
}

# The rows of the job headed by $1: itself, then each step after one of them, in the order recorded.
overlap_chain() {
  local chain=" $1 " r
  for r in "${overlap_pending[@]}"; do
    [ -n "${overlap_after[$r]}" ] && [[ $chain == *" ${overlap_after[$r]} "* ]] && chain="$chain$r "
  done
  echo $chain
}

overlap_start() {
  declare -F step_close > /dev/null && step_close
  local head rows
  for head in "${overlap_pending[@]}"; do
    [ -z "${overlap_after[$head]}" ] || continue
    read -ra rows <<< "$(overlap_chain "$head")"
    (
      trap - EXIT INT TERM
      for r in "${rows[@]}"; do
        started=$EPOCHREALTIME
        echo "$started" > "$overlap_dir/$r.start"
        ( "${overlap_fn[$r]}" ) > "$overlap_dir/$r.log" 2>&1 < /dev/null &
        wait $! && s=0 || s=$?
        echo "$s $(overlap_elapsed "$started")" > "$overlap_dir/$r.done"
      done
    ) &
    overlap_pids+=($!)
  done
  overlap_rows+=("${overlap_pending[@]}")
  overlap_pending=()
}

# A row's status into overlap_s (`stopped` for one that didn't end), and its seconds into step_seconds.
overlap_status() {
  local t
  if [ -f "$overlap_dir/$1.done" ]; then
    read -r overlap_s t < "$overlap_dir/$1.done"
  elif [ -f "$overlap_dir/$1.start" ]; then
    overlap_s=stopped t=$(overlap_elapsed "$(cat "$overlap_dir/$1.start")")
  else
    overlap_s=stopped t=0.0
  fi
  step_seconds[$1]=$t
}

overlap_print() {
  local r
  for r in "${overlap_rows[@]}"; do
    echo
    echo "== ${step_names[$r]}"
    [ ! -f "$overlap_dir/$r.log" ] || cat "$overlap_dir/$r.log"
    overlap_status "$r"
    [ "$overlap_s" != stopped ] || echo "(stopped${1:+: $1})"
  done
}

overlap_wait() {
  local pending=("${overlap_pids[@]}") seen=" " pid r s t first=0 failed=() names=() p keep joined
  echo
  echo "== ${#overlap_rows[@]} steps at the same time, in ${#overlap_pids[@]} jobs (logs in $overlap_dir)"
  while [ ${#pending[@]} -gt 0 ]; do
    pid=
    wait -n -p pid "${pending[@]}" || true
    keep=()
    for p in "${pending[@]}"; do [ "$p" = "$pid" ] || keep+=("$p"); done
    [ -n "$pid" ] || keep=()  # nothing left to wait for
    pending=("${keep[@]}")
    for r in "${overlap_rows[@]}"; do
      [[ $seen == *" $r "* ]] && continue
      [ -f "$overlap_dir/$r.done" ] || continue
      seen="$seen$r "
      read -r s t < "$overlap_dir/$r.done"
      echo "-- ended, exit $s in $t s: ${step_names[$r]}"
    done
  done
  overlap_pids=()
  overlap_print
  for r in "${overlap_rows[@]}"; do
    overlap_status "$r"
    [ "$overlap_s" = 0 ] && continue
    failed+=("$r")
    names+=("${step_names[$r]}")
    [ "$first" != 0 ] || first=$overlap_s
  done
  if [ ${#failed[@]} -gt 0 ]; then
    echo
    echo "== ${#failed[@]} of the ${#overlap_rows[@]} steps run at the same time failed"
    for r in "${failed[@]}"; do
      overlap_status "$r"
      echo "-- ${step_names[$r]} (exit $overlap_s), its last ${OVERLAP_TAIL:-30} lines ($overlap_dir/$r.log):"
      tail -n "${OVERLAP_TAIL:-30}" "$overlap_dir/$r.log" | sed 's/^/   /'
    done
    printf -v joined '%s; ' "${names[@]}"
    echo "error: failed: ${joined%; }" >&2
  fi
  overlap_rows=()
  [ "$first" = stopped ] && first=143
  return "$first"
}

# A process and its descendants, deepest first.
overlap_tree() {
  local c
  for c in $(ps -o pid= --ppid "$1" 2> /dev/null); do overlap_tree "$c"; done
  echo "$1"
}

overlap_stop() {
  [ ${#overlap_rows[@]} -gt 0 ] || return 0
  local pid all=() more
  for pid in "${overlap_pids[@]}"; do
    kill -0 "$pid" 2> /dev/null && read -ra more <<< "$(overlap_tree "$pid" | tr '\n' ' ')" && all+=("${more[@]}")
  done
  [ ${#all[@]} -eq 0 ] || kill -TERM "${all[@]}" 2> /dev/null || true
  for pid in "${overlap_pids[@]}"; do wait "$pid" 2> /dev/null || true; done
  overlap_pids=()
  overlap_print "${1:-}"
  overlap_rows=()
}
