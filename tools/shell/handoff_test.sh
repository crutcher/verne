#!/usr/bin/env bash
# Tests of tools/shell/handoff.sh against a fake `gh` on the PATH, without the network: the label-only
# fallback for an account that can't write the schedule project (#1461), the `**Handed off**` comments,
# a second run posting nothing new, a PR that closes issues its title doesn't name (#2340), each PR's mergeable state with a warning on a conflict, and a gh as old as 2.46, which has no `closingIssuesReferences` in
# `gh pr view --json` (#1526), a refusal code named twice across the open PRs (#2544), a closing keyword in prose, and the retries on a rate limit. The presubmit's static checks run it.
#
#   tools/shell/handoff_test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/bin" "$WORK/comments"

# The fake gh: answers what handoff.sh asks, already filtered as its --jq would be, and logs each call.
# PRs: 1470 closes #1460 and names it; 1471 closes #1461, a sub-issue of #1459, and names #1459 (an
# open issue) and #1470 (a PR), and GitHub doesn't know yet whether it merges; 1472 closes #1461, names
# it and #1300 (closed) and conflicts with its base; 1473 closes #1460, which it names, and #122 and #843,
# which it doesn't (#2337's "close: #122 #843"); 1474 closes #1460 by a line of its own, and #2525 by
# prose in its body and a commit's message. FAKE_GH_EDIT_FAILS=1: `gh project item-edit` fails.
# FAKE_GH_RATE=1: the GraphQL API answers with the burst rate limit as the real one does (`gh api graphql`
# writes the error as JSON on stdout as well; `gh project` says only "unknown owner type"), and REST
# still works. FAKE_GH_RATE=all: REST answers with it too.
# FAKE_GH_OLD=1: gh 2.46.0, whose `gh pr view --json` refuses `closingIssuesReferences` as it does.
# FAKE_GH_RATE may also be the content of $FAKE_GH/rate, which the fake sleep removes (the limit resets
# during the wait). `gh api rate_limit` answers FAKE_GH_RESETS, the resets of the spent quotas.
cat > "$WORK/bin/gh" <<'EOF'
#!/usr/bin/env bash
echo "gh $*" >> "$FAKE_GH/log"
FAKE_GH_RATE=${FAKE_GH_RATE:-$(cat "$FAKE_GH/rate" 2> /dev/null || true)}
info() {  # a PR's number, URL, mergeable state and base, closing issues, and title, as handoff.sh's jq writes them
  case "$1" in
    1470) printf '1470 https://github.com/crutcher/verne/pull/1470 MERGEABLE main\n1460\nschedule.py: claims (#1460)\n' ;;
    1471) printf '1471 https://github.com/crutcher/verne/pull/1471 UNKNOWN crutcher/a/base\n1461\nhandoff.sh (#1459 layer 2, on #1470)\n' ;;
    1472) printf '1472 https://github.com/crutcher/verne/pull/1472 CONFLICTING main\n1461\nmore of #1461 (#1300)\n' ;;
    1473) printf '1473 https://github.com/crutcher/verne/pull/1473 MERGEABLE main\n1460 122 843\nschedule.py sync (#1460)\n' ;;
    1474) printf '1474 https://github.com/crutcher/verne/pull/1474 MERGEABLE main\n1460 2525\nround (#1460)\n' ;;
    *) echo "no PR $1" >&2; exit 1 ;;
  esac
}
words() {  # a PR's title, body and commits' messages, as handoff.sh's jq writes them
  case "$1" in
    1474) printf '%s\n' '{"title":"round (#1460)","body":"Closes #1460\n\nRebased after #2525 closed #2525.","commits":{"nodes":[{"commit":{"message":"round\n\nThis fixed #2525 too."}}]}}' ;;
    *) printf '{"title":"t","body":"Closes #%s","commits":{"nodes":[]}}\n' "$1" ;;
  esac
}
limit() { echo "GraphQL: API rate limit already exceeded for user ID 1." >&2; exit 1; }
case "$1 $2" in
  "project "*) [ -z "${FAKE_GH_RATE:-}" ] || { echo "unknown owner type" >&2; exit 1; } ;;&
  "api graphql")
    if [ -n "${FAKE_GH_RATE:-}" ]; then echo '{"errors":[{"type":"RATE_LIMIT","message":"API rate limit already exceeded for user ID 1."}]}'; limit; fi
    if [[ "$*" == *"viewer { login }"* ]]; then echo '{"data":{"viewer":{"login":"napes"}}}'; exit 0; fi ;;&
  "project view") echo PVT_1 ;;
  "project field-list") echo "F_status OPT_handoff" ;;
  "project item-add") echo PVTI_1 ;;
  "project item-edit")
    if [ "${FAKE_GH_EDIT_FAILS:-}" = 1 ]; then echo "GraphQL: Resource not accessible by user" >&2; exit 1; fi ;;
  "pr view")
    if [[ "$*" == *closingIssuesReferences* ]] && [ "${FAKE_GH_OLD:-}" = 1 ]; then
      echo 'Unknown JSON field: "closingIssuesReferences"' >&2; exit 1
    fi
    n=${3##*/}  # a number, or a URL's last part
    [[ "$*" == *"--json number --jq .number"* ]] || { echo "fake gh: unexpected: $*" >&2; exit 3; }
    info "$n" > /dev/null && echo "$n" ;;
  "api graphql")
    n=$(sed -nE 's/.* -F n=([0-9]+) .*/\1/p' <<< "$*")
    if [[ "$*" == *"parent { number }"* ]]; then [ "$n" != 1461 ] || echo 1459; exit 0; fi
    if [[ "$*" == *"commits(first: 100)"* ]]; then words "$n"; exit 0; fi
    [[ "$*" == *"mergeable baseRefName closingIssuesReferences(first: 50)"* ]] || { echo "fake gh: unexpected query: $*" >&2; exit 3; }
    info "$n" ;;
  *)
    [ "$1" = api ] || { echo "fake gh: unexpected: $*" >&2; exit 3; }
    [ "${FAKE_GH_RATE:-}" != all ] || limit
    shift
    if [ "$1" = -X ]; then  # a write: a label, or a comment (its body after "body=")
      case "$3" in
        */labels) ;;
        */comments) n=$(cut -d/ -f5 <<< "$3"); body=${5#body=}; printf '%s\n' "$body" >> "$FAKE_GH/comments/$n" ;;
        */pulls/*) cat > "$FAKE_GH/pr_body_${3##*/}" ;;  # policy.ts record's PATCH, its JSON on stdin
        *) echo "fake gh: unexpected write: $*" >&2; exit 3 ;;
      esac
    elif [ "$1" = user ]; then echo napes
    elif [ "$1" = rate_limit ]; then printf '%s\n' ${FAKE_GH_RESETS:-}
    elif [ "$1" = --paginate ]; then cat "$FAKE_GH/comments/$(cut -d/ -f5 <<< "$2")" 2> /dev/null || true
    else
      case "$1" in
        */pulls/1471) printf '1471 https://github.com/crutcher/verne/pull/1471 UNKNOWN crutcher/a/base\n\nhandoff.sh (#1459 layer 2, on #1470)\n' ;;
        */1459|*/1460|*/1461) echo open ;;
        */1470) echo pr ;;
        */1300) echo closed ;;
        *) echo "fake gh: unexpected read: $*" >&2; exit 3 ;;
      esac
    fi ;;
esac
EOF
chmod +x "$WORK/bin/gh"
# The fake `schedule.py actuals`: logs its arguments, and says what it wrote.
printf '%s\n' '#!/usr/bin/env bash' 'echo "$*" >> "$FAKE_GH/actuals"' 'echo "2 values over 1 issues"' > "$WORK/bin/actuals"
chmod +x "$WORK/bin/actuals"
# The fake `refusals.ts --check-open --with`: logs the PRs; with FAKE_REFUSALS_CLASH set, says it and exits 1.
printf '%s\n' '#!/usr/bin/env bash' 'echo "$*" >> "$FAKE_GH/refusals"' \
  '[ -z "${FAKE_REFUSALS_CLASH:-}" ] || { echo "$FAKE_REFUSALS_CLASH"; exit 1; }' 'echo ok' > "$WORK/bin/refusals"
chmod +x "$WORK/bin/refusals"
# The fake sleep: logs the seconds, and unless FAKE_KEEP_LIMIT is set, ends the limit $FAKE_GH/rate sets.
printf '%s\n' '#!/usr/bin/env bash' 'echo "$1" >> "$FAKE_GH/sleeps"' \
  '[ -n "${FAKE_KEEP_LIMIT:-}" ] || rm -f "$FAKE_GH/rate"' > "$WORK/bin/fakesleep"
chmod +x "$WORK/bin/fakesleep"

FAILED=0
fail() { echo "FAIL: $*" >&2; FAILED=1; }
expect_eq() { [ "$2" = "$3" ] || fail "$1: expected [$3], got [$2]"; }
run() {  # run handoff.sh with the fake gh; stdout and stderr go to $WORK/out and $WORK/err
  : > "$WORK/log"
  : > "$WORK/actuals"
  : > "$WORK/refusals"
  : > "$WORK/sleeps"
  PATH="$WORK/bin:$PATH" FAKE_GH="$WORK" HANDOFF_PAUSE=0 HANDOFF_RETRIES=${HANDOFF_RETRIES:-0} HANDOFF_SLEEP_CMD="$WORK/bin/fakesleep" HANDOFF_ACTUALS_CMD="$WORK/bin/actuals" HANDOFF_REFUSALS_CMD="$WORK/bin/refusals" \
    "$ROOT/tools/shell/handoff.sh" "$@" > "$WORK/out" 2> "$WORK/err"
}
comments() { cat "$WORK/comments/$1" 2> /dev/null || true; }

# 1. An account without project access: the label alone, one clear note, and the comments.
HANDOFF_FAKE_NO_PROJECT=1 run --agent 7f3a21 1470 1471 1472 || fail "the fallback run exits $?"
expect_eq "labels" "$(grep -c 'api -X POST repos/crutcher/verne/issues/147[012]/labels -f labels\[\]=handoff' "$WORK/log")" 3
grep -q '^gh project' "$WORK/log" && fail "the fallback called gh project: $(grep '^gh project' "$WORK/log")"
expect_eq "fallback notes" "$(grep -c "can't write the schedule project" "$WORK/err")" 1
grep -q 'HANDOFF_FAKE_NO_PROJECT=1' "$WORK/err" || fail "the note doesn't give gh's error: $(cat "$WORK/err")"
grep -q 'schedule.py sync' "$WORK/err" || fail "the note doesn't say sync sets the Status: $(cat "$WORK/err")"
expect_eq "outputs" "$(grep -c '(label only)$' "$WORK/out")" 3
# Each PR's line says whether it merges; the one that conflicts is warned about, and still handed off.
expect_eq "mergeable" "$(grep -c '^handoff: https://github.com/crutcher/verne/pull/1470: mergeable into main (label only)$' "$WORK/out")" 1
expect_eq "unknown" "$(grep -c '^handoff: .*/pull/1471: mergeable state not known yet; check `gh pr view 1471 --json mergeable`' "$WORK/out")" 1
expect_eq "conflicting" "$(grep -c '^handoff: .*/pull/1472: CONFLICTING with main' "$WORK/out")" 1
expect_eq "conflict warnings" "$(grep -c '^handoff.sh: warning: #1472 conflicts with its base, main\. Rebase it and push' "$WORK/err")" 1
expect_eq "warnings" "$(grep -c 'warning:' "$WORK/err")" 1
expect_eq "#1460" "$(comments 1460)" '**Handed off** #1470 by `napes/7f3a21`'
expect_eq "#1461" "$(comments 1461)" '**Handed off** #1471, #1472 by `napes/7f3a21`'
expect_eq "#1459" "$(comments 1459)" '**Handed off** #1471 by `napes/7f3a21`'
expect_eq "#1470 (a PR)" "$(comments 1470)" ""
expect_eq "#1300 (closed)" "$(comments 1300)" ""
# The actuals need the project: an account without it records none.
expect_eq "no actuals" "$(cat "$WORK/actuals")" ""
# The comment is schedule.py's form: its parser reads the hand-off of the right PRs, by the right agent.
python3 - "$ROOT/tools/python" "$(comments 1461)" <<'PY' || fail "schedule.py doesn't parse the comment as a hand-off"
import sys
sys.path.insert(0, sys.argv[1])
import schedule
r = schedule.parse_comment(sys.argv[2], "napes", 1, None)
assert (r["kind"], r["agent"], r["prs"]) == ("handed off", "napes/7f3a21", [1471, 1472]), r
PY

# 2. Run again: the label again, but no comment twice.
HANDOFF_FAKE_NO_PROJECT=1 run --agent 7f3a21 1470 1471 1472 || fail "the second run exits $?"
expect_eq "#1461 again" "$(comments 1461)" '**Handed off** #1471, #1472 by `napes/7f3a21`'
grep -q 'already says' "$WORK/out" || fail "the second run doesn't say the comments are there"

# 3. With project access: the label and Status Handoff, no note; without an agent, the comment names none.
rm -f "$WORK/comments/"*
run 1470 || fail "the project run exits $?"
expect_eq "item-add" "$(grep -c '^gh project item-add 4 --owner crutcher --url https://github.com/crutcher/verne/pull/1470' "$WORK/log")" 1
grep -q '^gh project item-edit --id PVTI_1 --project-id PVT_1 --field-id F_status --single-select-option-id OPT_handoff' \
  "$WORK/log" || fail "Status isn't set to Handoff: $(grep item-edit "$WORK/log")"
expect_eq "no note" "$(cat "$WORK/err")" ""
expect_eq "#1460, no agent" "$(comments 1460)" '**Handed off** #1470'
# The actuals are recorded once, for the issues handed off, after the comments.
expect_eq "actuals" "$(cat "$WORK/actuals")" "1460 --apply"
grep -qx 'handoff: actuals: 2 values over 1 issues' "$WORK/out" || fail "the actuals aren't reported: $(cat "$WORK/out")"

# 4. The project reads, but the write is refused: the same fallback, from the first refusal on.
rm -f "$WORK/comments/"*
FAKE_GH_EDIT_FAILS=1 run --agent napes/7f3a21 1470 1471 || fail "the refused run exits $?"
expect_eq "refused notes" "$(grep -c "can't write the schedule project" "$WORK/err")" 1
grep -q 'Resource not accessible' "$WORK/err" || fail "the note doesn't give gh's error: $(cat "$WORK/err")"
expect_eq "item-edit tries" "$(grep -c '^gh project item-edit' "$WORK/log")" 1
expect_eq "#1461 after a refusal" "$(comments 1461)" '**Handed off** #1471 by `napes/7f3a21`'

# 5. gh 2.46.0 (#1526), a PR given by its URL: the label, Status Handoff and the comment, as with a
#    current gh; no call asks `gh pr view` for closingIssuesReferences.
rm -f "$WORK/comments/"*
FAKE_GH_OLD=1 run --agent napes/7f3a21 https://github.com/crutcher/verne/pull/1471 || fail "the gh 2.46 run exits $? ($(cat "$WORK/err"))"
grep -q 'pr view.*closingIssuesReferences' "$WORK/log" && fail "asked gh pr view for closingIssuesReferences"
expect_eq "2.46 label" "$(grep -c 'api -X POST repos/crutcher/verne/issues/1471/labels' "$WORK/log")" 1
expect_eq "2.46 item-edit" "$(grep -c '^gh project item-edit' "$WORK/log")" 1
expect_eq "2.46 #1461" "$(comments 1461)" '**Handed off** #1471 by `napes/7f3a21`'
expect_eq "2.46 #1459" "$(comments 1459)" '**Handed off** #1471 by `napes/7f3a21`'
expect_eq "2.46 output" "$(cat "$WORK/out" | head -1)" "handoff: https://github.com/crutcher/verne/pull/1471: mergeable state not known yet; check \`gh pr view 1471 --json mergeable\`"

# 6. A rate limit on GraphQL is not a refusal: the label goes on through REST, the PR is read through
#    REST, the issue its title names gets its comment, and the run says what is left, to retry, and
#    exits 75. The comment on the issue it closes waits for the retry, which repeats nothing.
rm -f "$WORK/comments/"*
code=0; FAKE_GH_RATE=1 run --agent napes/7f3a21 1471 || code=$?
expect_eq "rate limit exit" "$code" 75
expect_eq "rate limit label" "$(grep -c 'api -X POST repos/crutcher/verne/issues/1471/labels' "$WORK/log")" 1
grep -q "can't write the schedule project" "$WORK/err" && fail "a rate limit is reported as a refusal: $(cat "$WORK/err")"
grep -q 'rate limit, not a refusal: unknown owner type GraphQL: API rate limit already exceeded' "$WORK/err" || fail "no rate limit note: $(cat "$WORK/err")"
grep -q '  - Status Handoff in the schedule project' "$WORK/err" || fail "Status isn't listed as undone: $(cat "$WORK/err")"
grep -q '  - the \*\*Handed off\*\* comment on the issues 1471 closes' "$WORK/err" || fail "the closing issues aren't listed: $(cat "$WORK/err")"
grep -q 'Retry in a few minutes: a second run repeats nothing and does the rest' "$WORK/err" || fail "no retry advice: $(cat "$WORK/err")"
expect_eq "rate limit output" "$(head -1 "$WORK/out")" "handoff: https://github.com/crutcher/verne/pull/1471: mergeable state not known yet; check \`gh pr view 1471 --json mergeable\` (label only)"
expect_eq "rate limit #1459" "$(comments 1459)" '**Handed off** #1471 by `napes/7f3a21`'
expect_eq "rate limit #1461" "$(comments 1461)" ""
run --agent napes/7f3a21 1471 || fail "the retry exits $?"
expect_eq "retry #1459" "$(comments 1459)" '**Handed off** #1471 by `napes/7f3a21`'
expect_eq "retry #1461" "$(comments 1461)" '**Handed off** #1471 by `napes/7f3a21`'
expect_eq "retry item-edit" "$(grep -c '^gh project item-edit' "$WORK/log")" 1
# REST limited too: nothing can be done, and it says so and exits 75.
code=0; FAKE_GH_RATE=all run 1470 || code=$?
expect_eq "all limited exit" "$code" 75
grep -q 'Retry in a few minutes' "$WORK/err" || fail "no retry advice when REST is limited: $(cat "$WORK/err")"
grep -q "can't write the schedule project" "$WORK/err" && fail "a REST rate limit is reported as a refusal"

# 7. No PR: the usage, exit 2.
code=0; run || code=$?
expect_eq "usage exit" "$code" 2
grep -q 'handoff.sh \[--agent REF\] \[--policy ID\] \[--yes\] PR' "$WORK/err" || fail "no usage: $(cat "$WORK/err")"

# 8. A PR that closes issues its title doesn't name, nor a parent of (#2340): every PR is read first, the
#    issues are listed, and nothing is written, for any PR of the run; --yes goes on. A closed issue that
#    is a sub-issue of one the title names (1471's #1461, under #1459) passes, as in 1 to 6.
rm -f "$WORK/comments/"*
code=0; run --agent napes/7f3a21 1470 1473 || code=$?
expect_eq "stray exit" "$code" 1
expect_eq "stray lines" "$(grep '^  - ' "$WORK/err")" "$(printf '  - #1473 closes #122, which its title doesn'"'"'t name\n  - #1473 closes #843, which its title doesn'"'"'t name')"
grep -q 'with or without a colon' "$WORK/err" || fail "the stop doesn't say why: $(cat "$WORK/err")"
grep -q 'run again with --yes' "$WORK/err" || fail "the stop doesn't name --yes: $(cat "$WORK/err")"
grep -q -- '-X POST' "$WORK/log" && fail "the stop wrote: $(grep -- '-X POST' "$WORK/log")"
grep -q '^gh project item' "$WORK/log" && fail "the stop set a Status: $(grep '^gh project item' "$WORK/log")"
expect_eq "stray output" "$(cat "$WORK/out")" ""
expect_eq "stray actuals" "$(cat "$WORK/actuals")" ""
run --agent napes/7f3a21 --yes 1473 || fail "the --yes run exits $?"
expect_eq "--yes #1460" "$(comments 1460)" '**Handed off** #1473 by `napes/7f3a21`'
expect_eq "--yes #122" "$(comments 122)" '**Handed off** #1473 by `napes/7f3a21`'
expect_eq "--yes #843" "$(comments 843)" '**Handed off** #1473 by `napes/7f3a21`'
expect_eq "--yes actuals" "$(cat "$WORK/actuals")" "122 843 1460 --apply"

# 9. A closing keyword in prose: the stop names each, in the body and a commit's message, and nothing is
#    written, with --yes too; the line of its own ("Closes #1460") passes.
rm -f "$WORK/comments/"*
code=0; run --agent napes/7f3a21 --yes 1470 1474 || code=$?
expect_eq "prose exit" "$code" 1
expect_eq "prose lines" "$(grep '^  - ' "$WORK/err")" "$(printf '  - #1474: "closed #2525" in the body, line 3, would close #2525\n  - #1474: "fixed #2525" in commit 1'"'"'s message, line 3, would close #2525')"
grep -q 'a line of its own' "$WORK/err" || fail "the prose stop doesn't say what to do: $(cat "$WORK/err")"
grep -q -- '-X POST' "$WORK/log" && fail "the prose stop wrote: $(grep -- '-X POST' "$WORK/log")"
expect_eq "prose output" "$(cat "$WORK/out")" ""

# 10. A refusal code named twice across the open PRs (#2544): the PRs' numbers go to the check, from a URL
#    too; a clash stops the run before any write, and says which PR takes another code.
rm -f "$WORK/comments/"*
code=0; FAKE_REFUSALS_CLASH="R1504 has 2 names: a.b.c (#2623); a.b.d (#1470)" run --agent napes/7f3a21 1470 https://github.com/crutcher/verne/pull/1471 || code=$?
expect_eq "clash exit" "$code" 1
expect_eq "clash PRs" "$(cat "$WORK/refusals")" "1470 1471"
expect_eq "clash line" "$(grep '^  - ' "$WORK/err")" "  - R1504 has 2 names: a.b.c (#2623); a.b.d (#1470)"
grep -q 'the PR handed off later takes another code' "$WORK/err" || fail "the stop doesn't say what to do: $(cat "$WORK/err")"
grep -q -- '-X POST' "$WORK/log" && fail "the clash stop wrote: $(grep -- '-X POST' "$WORK/log")"
expect_eq "clash output" "$(cat "$WORK/out")" ""

# 11. A policy (#3448): each PR's body records it (policy.ts record's PATCH), and the comment gives it on
#     a second line, which schedule.py's claim parser leaves alone; VERNE_POLICY is the default.
rm -f "$WORK/comments/"*
VERNE_POLICY=c1 run --agent 7f3a21 1470 || fail "the policy run exits $?: $(cat "$WORK/err")"
grep -q '"body":"pr\\n\\npolicy: c1\\n"' "$WORK/pr_body_1470" 2> /dev/null || fail "the PR body doesn't record the policy: $(cat "$WORK/pr_body_1470" 2>&1)"
expect_eq "policy comment" "$(comments 1460)" $'**Handed off** #1470 by `napes/7f3a21`\npolicy: c1'
python3 - "$ROOT/tools/python" "$(comments 1460)" <<'PY' || fail "schedule.py doesn't parse the comment with a policy line as a hand-off"
import sys
sys.path.insert(0, sys.argv[1])
import schedule
r = schedule.parse_comment(sys.argv[2], "napes", 1, None)
assert (r["kind"], r["agent"], r["prs"]) == ("handed off", "napes/7f3a21", [1470]), r
PY
# Run again: nothing new is posted.
VERNE_POLICY=c1 run --agent 7f3a21 1470 || fail "the second policy run exits $?"
expect_eq "policy comment once" "$(comments 1460 | grep -c '^policy: c1$')" 1

# 11. Retries (#3382's follow-up). The burst limit, gone after one wait: it waits 60 s, runs again,
#     and finishes, exit 0, with every comment.
rm -f "$WORK/comments/"*
echo 1 > "$WORK/rate"
HANDOFF_RETRIES=3 run --agent napes/7f3a21 1471 || fail "the retried run exits $? ($(cat "$WORK/err"))"
expect_eq "retry sleeps" "$(cat "$WORK/sleeps")" "60"
grep -q 'waiting 60 s for the rate limit (wait 1 of 3)' "$WORK/err" || fail "no wait note: $(cat "$WORK/err")"
expect_eq "retried #1461" "$(comments 1461)" '**Handed off** #1471 by `napes/7f3a21`'
expect_eq "retried #1459" "$(comments 1459)" '**Handed off** #1471 by `napes/7f3a21`'
expect_eq "retried item-edit" "$(grep -c '^gh project item-edit' "$WORK/log")" 1
# A limit that stays: 60 s, 120 s, then 150 s (HANDOFF_MAX_WAIT), each followed by a cheap query and not
# by a run (its writes would feed the limit), then exit 75 after the last wait.
rm -f "$WORK/comments/"*
echo 1 > "$WORK/rate"
code=0; FAKE_KEEP_LIMIT=1 HANDOFF_RETRIES=3 HANDOFF_MAX_WAIT=150 run 1471 || code=$?
expect_eq "kept limit exit" "$code" 75
expect_eq "kept limit sleeps" "$(tr '\n' ' ' < "$WORK/sleeps")" "60 120 150 "
expect_eq "kept limit runs" "$(grep -c 'api -X POST repos/crutcher/verne/issues/1471/labels' "$WORK/log")" 1
expect_eq "kept limit notes" "$(grep -c 'still rate limited' "$WORK/err")" 3
# A spent quota: it waits for the reset (and 5 s), not the back-off.
code=0; FAKE_GH_RESETS=$(( $(date +%s) + 200 )) HANDOFF_RETRIES=1 run 1471 || code=$?
[ "$(cat "$WORK/sleeps")" -ge 200 ] && [ "$(cat "$WORK/sleeps")" -le 206 ] || fail "the reset wait: $(cat "$WORK/sleeps")"
# A reset past HANDOFF_MAX_WAIT: no wait, exit 75, and when to run again.
echo 1 > "$WORK/rate"
code=0; FAKE_GH_RESETS=$(( $(date +%s) + 5000 )) HANDOFF_MAX_WAIT=100 HANDOFF_RETRIES=3 run 1471 || code=$?
expect_eq "far reset exit" "$code" 75
expect_eq "far reset sleeps" "$(cat "$WORK/sleeps")" ""
grep -q 'past HANDOFF_MAX_WAIT (100 s); run again then' "$WORK/err" || fail "no far-reset note: $(cat "$WORK/err")"
rm -f "$WORK/rate"

[ $FAILED = 0 ] || exit 1
echo "handoff_test.sh: ok"
