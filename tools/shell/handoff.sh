#!/usr/bin/env bash
# Put pull requests into Handoff (FLOW.md#handoff): the `handoff` label, Status "Handoff" in the Verne
# schedule project, and a `**Handed off** #A, #B` claim comment (RFC #1459) on each open issue the PRs
# close or name in their titles, so that the claim's thread records where the work went. An agent runs
# it on its own PRs before reporting its work done.
#
# Each PR's line says whether GitHub can merge it into its base, and a PR that conflicts gets a warning:
# a PR handed off in conflict waits in Handoff until someone notices (#1845 did, on two table rows).
# The hand-off goes ahead all the same, and the exit status is unchanged.
#
# A rate limit is not a refusal of this account (the agents share one account's limits; a burst of
# writes gets "API rate limit already exceeded" from the GraphQL API while the quota is far from spent).
# When GitHub answers with one, the script does what the REST API still allows (the label; a PR's
# title, state and base, so the comments on the issues its title names), says what it left undone and
# to retry later, and exits 75. A second run repeats nothing and does the rest. What REST can't do: set
# the project's Status, and say which issues a PR closes.
# So, by default, it then waits and runs again, up to 5 waits (#3382's follow-up: a hand-off of four
# PRs stopped halfway on the GraphQL limit). A spent quota (`gh api rate_limit` shows 0 remaining) waits
# for its reset; otherwise the limit is the burst one, which lasted 8 minutes on 2026-12-28 with 3,500
# points left, and it waits 60 s, doubling each time, at most HANDOFF_MAX_WAIT seconds (900). After a
# wait, one cheap GraphQL query asks whether the limit has lifted, and only then does it run again: each
# run's writes would feed a burst limit. A reset further off than HANDOFF_MAX_WAIT isn't waited for: it
# says when and exits 75. Run it in the background: the waits can add up to half an hour.
# HANDOFF_RETRIES=0 stops at the first exit 75, as before.
#
#   tools/shell/handoff.sh [--agent REF] [--policy ID] [--yes] PR [PR...]
#
# ID is the context-spend policy the run worked under (#3448; `policy.ts pick`), default $VERNE_POLICY:
# with one, each PR's body records `policy: ID` (`policy.ts record`), and so does the handoff comment,
# on a second line (a claim is read from the first).
#
# REF is the agent, `<login>/<ref>` or a ref alone (the account's), as for `schedule.py claim`; default
# $VERNE_AGENT. With neither, the comment names no agent, and it ends whichever claim holds the issue.
# An account that can't write project #4 (a contributor's: #1459 gives them no project access) gets
# the label alone, with a note: the coordinator's `schedule.py sync` sets Status Handoff from the label.
# Options are looked up by name, so renaming or reordering the project's Status options is safe.
#
# Before it writes anything, it reads every PR, and stops (exit 1, nothing posted) when one closes an
# issue that its title doesn't name and that isn't a sub-issue of one the title names (#2340). GitHub
# reads a closing keyword with a colon too: a body line "listed to close: #122 #843 …" in #2337 closed
# 11 issues, and the hand-off posted on 15 and rewrote their actuals. It prints the issues; fix the
# body (or name the issue in the title), or give `--yes` when each is meant to close.
#
# It also stops (exit 1, nothing posted), --yes or not, on a closing keyword in prose: "closed #N" in a
# sentence of a PR's body or a commit's message closes N (closing_words.ts); only a line of its own
# (`Closes #N`) or an issue the title names is meant.
# It also stops (exit 1, nothing posted) when a refusal code is named twice across main, the open PRs in
# Handoff and these PRs (`refusals.ts --check-open`): the PR handed off later takes another code.
#
# It works with any `gh` from 2.46 (the version Ubuntu ships) on: a PR's closing issues come from the
# GraphQL API, since `gh pr view --json closingIssuesReferences` needs a newer `gh` (#1526).
#
# With project access, it then records what the work took on those issues, `Actual (h)` (each claim to
# its last hand-off) and `Actual layers` (the PRs handed off, all of them), from their claim and
# hand-off comments: `schedule.py actuals N... --apply`. A failure there is reported and changes nothing
# else, nor the exit status.
#
# Test seams (tools/shell/handoff_test.sh): HANDOFF_FAKE_NO_PROJECT=1 makes every `gh project` call fail
# as it does for an account without project access; HANDOFF_PAUSE is the seconds after each write (1);
# HANDOFF_ACTUALS_CMD is the command that records the actuals (`schedule.py actuals`), the issues and
# `--apply` appended.
# HANDOFF_REFUSALS_CMD is the command that checks the refusal codes (`refusals.ts --check-open --with`),
# the PR numbers appended. HANDOFF_SLEEP_CMD is the command that waits between retries (`sleep`), the
# seconds appended; HANDOFF_BACKOFF is the first burst-limit wait (60 s).
set -euo pipefail
usage() { grep -m1 '^#   tools/shell/handoff.sh' "$0" | sed 's/^#   //' >&2; exit 2; }
REPO=crutcher/verne OWNER=crutcher NUMBER=4
SCHEDULE_DIR="$(cd "$(dirname "$0")/../python" && pwd)"
PAUSE=${HANDOFF_PAUSE:-1}
AGENT=${VERNE_AGENT:-}
POLICY=${VERNE_POLICY:-}
YES=no
while [ $# -gt 0 ]; do
  case "$1" in
    --agent) [ $# -ge 2 ] || usage; AGENT=$2; shift 2 ;;
    --agent=*) AGENT=${1#--agent=}; shift ;;
    --policy) [ $# -ge 2 ] || usage; POLICY=$2; shift 2 ;;
    --policy=*) POLICY=${1#--policy=}; shift ;;
    --yes) YES=yes; shift ;;
    -h|--help) usage ;;
    -*) echo "handoff.sh: unknown option $1" >&2; usage ;;
    *) break ;;
  esac
done
[ $# -ge 1 ] || usage

MAX_WAIT=${HANDOFF_MAX_WAIT:-900}
# The seconds of wait $1 after an exit 75: until the latest reset of a spent quota, or else the burst
# limit's back-off, at most MAX_WAIT; empty when a reset is further off than that, with what to say on
# stderr. `gh api rate_limit` doesn't count against the limit.
retry_wait() {
  local wait=$(( ${HANDOFF_BACKOFF:-60} << ($1 - 1) )) now resets r
  [ "$wait" -le "$MAX_WAIT" ] || wait=$MAX_WAIT
  now=$(date +%s)
  resets=$(gh api rate_limit --jq '.resources.graphql, .resources.core | select(.remaining == 0) | .reset' \
             2> /dev/null) || resets=
  for r in $resets; do [ $((r - now + 5)) -le "$wait" ] || wait=$((r - now + 5)); done
  if [ "$wait" -gt "$MAX_WAIT" ]; then
    echo "handoff.sh: the rate limit resets in $wait s, past HANDOFF_MAX_WAIT ($MAX_WAIT s);" \
         "run again then: a second run repeats nothing and does the rest." >&2
    return
  fi
  echo "$wait"
}

# The retries: this script again, each run doing what the last left undone, once a cheap query gets
# through. Each wait counts, whether or not the run follows it.
RETRIES=${HANDOFF_RETRIES:-5}
if [ -z "${HANDOFF_ATTEMPT:-}" ] && [ "$RETRIES" -gt 0 ]; then
  ARGS=()
  [ -z "$AGENT" ] || ARGS+=(--agent "$AGENT")
  [ $YES = no ] || ARGS+=(--yes)
  waits=0
  for ((run = 1; ; run++)); do
    code=0
    HANDOFF_ATTEMPT=$run "$0" "${ARGS[@]}" "$@" || code=$?
    [ $code = 75 ] || exit $code
    while :; do
      waits=$((waits + 1))
      [ $waits -le "$RETRIES" ] || exit 75
      secs=$(retry_wait $waits)
      [ -n "$secs" ] || exit 75
      echo "handoff.sh: waiting $secs s for the rate limit (wait $waits of $RETRIES)" >&2
      ${HANDOFF_SLEEP_CMD:-sleep} "$secs"
      if gh api graphql -f query='{ viewer { login } }' > /dev/null 2>&1; then break; fi
      echo "handoff.sh: still rate limited" >&2
    done
  done
fi

# `gh project`, or with the seam set, the failure an account without project access gets.
project_gh() {
  if [ "${HANDOFF_FAKE_NO_PROJECT:-}" = 1 ]; then
    echo "GraphQL: Resource not accessible by user (updateProjectV2ItemFieldValue) [HANDOFF_FAKE_NO_PROJECT=1]" >&2
    return 1
  fi
  gh project "$@"
}

ERR=$(mktemp)
trap 'rm -f "$ERR"' EXIT
PROJECT_OK=yes
# Whether GitHub's error in file $1 is a rate limit, primary or secondary (burst), and not a refusal.
rate_limited() { grep -qiE 'rate limit.*exceeded|secondary rate limit|submitted too quickly' "$1"; }
# What a rate limit left undone, a line each; any makes the exit status 75.
UNDONE=""
# A REST call that must work: on a rate limit, says to retry and exits 75; on another failure, exits 1.
rest() {
  gh api "$@" 2> "$ERR" && return 0
  if rate_limited "$ERR"; then
    echo "handoff.sh: GitHub answered with a rate limit, not a refusal: $(tr '\n' ' ' < "$ERR")" >&2
    echo "handoff.sh: nothing is wrong with the PR or this account. Retry in a few minutes: a second run" \
         "repeats nothing." >&2
    exit 75
  fi
  cat "$ERR" >&2
  exit 1
}
# Switches to the label alone, once, saying why: `gh project`'s error is in $ERR.
label_only() {
  [ $PROJECT_OK = yes ] || return 0
  PROJECT_OK=no
  # `gh project` can hide a rate limit behind "unknown owner type" (its lookup of the owner is what
  # was refused), so a failure that doesn't name one is checked with the smallest GraphQL query.
  local probe
  probe=$(mktemp)
  if ! rate_limited "$ERR" && ! gh api graphql -f query='{ viewer { login } }' > /dev/null 2> "$probe" \
     && rate_limited "$probe"; then
    cat "$probe" >> "$ERR"
  fi
  rm -f "$probe"
  if rate_limited "$ERR"; then
    echo "handoff.sh: GitHub answered the project call with a rate limit, not a refusal:" \
         "$(tr '\n' ' ' < "$ERR")" >&2
    UNDONE+="Status Handoff in the schedule project (the REST API can't set it)"$'\n'
    return 0
  fi
  echo "handoff.sh: this account can't write the schedule project (#$NUMBER of $OWNER): $(tr '\n' ' ' < "$ERR")" >&2
  echo "handoff.sh: falling back to the \`handoff\` label alone. The coordinator's \`schedule.py sync\` sets" \
       "Status Handoff from the label at the next plan step (RFC #1459)." >&2
}

if PROJECT=$(project_gh view $NUMBER --owner $OWNER --format json --jq .id 2> "$ERR") \
   && FIELDS=$(project_gh field-list $NUMBER --owner $OWNER --format json \
     --jq '.fields[] | select(.name=="Status") | "\(.id) \([.options[] | select(.name|ascii_downcase=="handoff") | .id][0] // "")"' \
     2> "$ERR"); then
  read -r FIELD OPTION <<< "$FIELDS"
  [ -n "${OPTION:-}" ] || { echo "handoff.sh: the project has no Status option named Handoff" >&2; exit 1; }
else
  label_only
fi

# A PR's number, URL, mergeable state and base, closing issues and title, as three lines:
# "N URL STATE BASE" (STATE is GitHub's MERGEABLE, CONFLICTING or UNKNOWN), the issues, the title. A PR is
# given as gh takes it (a number, a URL or a branch); its closing issues come from the GraphQL API, which
# every gh can ask (`gh pr view --json closingIssuesReferences` fails before gh 2.47 or so, #1526).
#
# Under a rate limit on GraphQL it answers from the REST API, with no closing issues (REST doesn't give
# them), and returns 75; with REST limited too it writes nothing, and `rest` has said to retry.
pr_info() {
  local n=${1##*/}  # a number, or a URL's last part, needs no call
  [[ "$n" =~ ^[0-9]+$ ]] || n=$(gh pr view "$1" -R $REPO --json number --jq .number)
  # A refused query writes its error as JSON on stdout too: nothing of it is passed on.
  local got
  if got=$(pr_graphql "$n" 2> "$ERR"); then
    printf '%s\n' "$got"
    return 0
  fi
  rate_limited "$ERR" || { cat "$ERR" >&2; return 1; }
  rest "repos/$REPO/pulls/$n" --jq '"\(.number) \(.html_url) \(if .mergeable == true then "MERGEABLE"
    elif .mergeable == false then "CONFLICTING" else "UNKNOWN" end) \(.base.ref)\n\n\(.title)"'
  return 75
}
pr_graphql() {
  local n=$1
  gh api graphql -F n="$n" -f owner="${REPO%/*}" -f name="${REPO#*/}" \
    -f query='query($owner: String!, $name: String!, $n: Int!) { repository(owner: $owner, name: $name) {
      pullRequest(number: $n) { number url title mergeable baseRefName closingIssuesReferences(first: 50) { nodes { number } } } } }' \
    --jq '.data.repository.pullRequest
      | "\(.number) \(.url) \(.mergeable) \(.baseRefName)\n\([.closingIssuesReferences.nodes[].number] | map(tostring) | join(" "))\n\(.title)"'
}

# A PR's title, body and commits' messages, as JSON for closing_words.ts.
pr_words() {
  gh api graphql -F n="$1" -f owner="${REPO%/*}" -f name="${REPO#*/}" \
    -f query='query($owner: String!, $name: String!, $n: Int!) { repository(owner: $owner, name: $name) {
      pullRequest(number: $n) { title body commits(first: 100) { nodes { commit { message } } } } } }' \
    --jq '.data.repository.pullRequest'
}

# An issue's parent (GitHub's sub-issues), or nothing: also when GitHub can't say.
parent_of() {
  gh api graphql -F n="$1" -f owner="${REPO%/*}" -f name="${REPO#*/}" \
    -f query='query($owner: String!, $name: String!, $n: Int!) { repository(owner: $owner, name: $name) {
      issue(number: $n) { parent { number } } } }' \
    --jq '.data.repository.issue.parent.number // empty' 2> /dev/null || true
}
# The issues a title names, one a line.
named_in() { grep -oE '#[0-9]+' <<< "$1" | tr -d '#' || true; }

# Every PR read first; each issue a PR closes that its title doesn't name (nor a parent of it) stops
# the run before any write (#2340).
INFOS=() CODES=() STRAY=""
for PR in "$@"; do
  INFO=$(pr_info "$PR") && CODE=0 || CODE=$?
  if [ $CODE = 75 ] && [ -z "$INFO" ]; then
    exit 75
  elif [ $CODE != 0 ] && [ $CODE != 75 ]; then
    exit $CODE
  fi
  INFOS+=("$INFO") CODES+=("$CODE")
  N=$(sed -n 1p <<< "$INFO" | cut -d' ' -f1)
  NAMED=$(named_in "$(sed -n '3,$p' <<< "$INFO")")
  for I in $(sed -n 2p <<< "$INFO"); do
    grep -qxF "$I" <<< "$NAMED" && continue
    P=$(parent_of "$I")
    [ -n "$P" ] && grep -qxF "$P" <<< "$NAMED" && continue
    STRAY+="#$N closes #$I, which its title doesn't name"$'\n'
  done
done
if [ -n "$STRAY" ] && [ $YES = no ]; then
  echo "handoff.sh: a PR closes issues that its title doesn't name, nor a parent of them; nothing was posted:" >&2
  sed 's/^/  - /' <<< "${STRAY%$'\n'}" >&2
  echo "handoff.sh: GitHub reads close, closes, closed, fix, fixes, fixed, resolve, resolves or resolved before" \
       "an issue number as closing it, with or without a colon (#2340: \"close: #122\" closed 11 issues). Edit the" \
       "PR body so that it closes only what it means to, or name the issue in the title; or, if each is meant to" \
       "close, run again with --yes." >&2
  exit 1
fi

# A closing keyword in prose (closing_words.ts): GitHub reads "closed #N" in a sentence of a PR's body or
# a commit's message as closing N, and --yes then posted on #2525 and rewrote its actuals. A keyword is
# meant only on a line of its own (`Closes #N`) or naming an issue the title names; any other stops the
# run, --yes or not. A PR read through REST (a rate limit) goes unchecked, with a warning.
WORDS=$(cd "$(dirname "$0")/../typescript" && pwd)/src/closing_words.ts
PROSE=""
for K in "${!INFOS[@]}"; do
  [ "${CODES[$K]}" = 0 ] || continue
  N=$(sed -n 1p <<< "${INFOS[$K]}" | cut -d' ' -f1)
  if GOT=$(pr_words "$N" 2> "$ERR"); then
    SAID=$(bun "$WORDS" <<< "$GOT") || PROSE+=$(sed "s/^/#$N: /" <<< "$SAID")$'\n'
  else
    echo "handoff.sh: warning: #$N's body and commits unread, so their closing keywords unchecked: $(tr '\n' ' ' < "$ERR")" >&2
  fi
done
if [ -n "$PROSE" ]; then
  echo "handoff.sh: a closing keyword in prose would close an issue that the PR's title doesn't name; nothing was posted:" >&2
  sed 's/^/  - /' <<< "${PROSE%$'\n'}" >&2
  echo "handoff.sh: reword it (\"#N, now closed\", \"after #N\"), or put it on a line of its own (\"Closes #N\") if it is" \
       "meant to close; a commit's message is fixed by a new commit or a rebase. --yes doesn't pass it." >&2
  exit 1
fi

# A refusal code that another open PR took too (#2544): two PRs that each take the next free code both
# pass `refusals.ts --check` against main, then merge row-wise into one code thrown by two sites (#2623
# and #2669 both took 1504). `refusals.ts --check-open` reads every open Handoff PR's registry and these
# PRs', with one `gh pr list`; a clash stops the run before any write. If GitHub can't be asked, a warning.
REFUSALS_CMD=(bun "$(cd "$(dirname "$0")/../typescript" && pwd)/src/refusals.ts" --check-open --with)
[ -z "${HANDOFF_REFUSALS_CMD:-}" ] || read -ra REFUSALS_CMD <<< "$HANDOFF_REFUSALS_CMD"
NUMS=$(for PR in "$@"; do grep -oE '[0-9]+$' <<< "$PR" || true; done)
# shellcheck disable=SC2086 # the PR numbers are words
SAID=$("${REFUSALS_CMD[@]}" $NUMS 2>&1) && CODE=0 || CODE=$?
if [ $CODE = 1 ]; then
  echo "handoff.sh: a refusal code is named twice across main and the open PRs; nothing was posted:" >&2
  sed 's/^/  - /' <<< "$SAID" >&2
  echo "handoff.sh: the PR handed off later takes another code from its range (tests/refusals/README.md)," \
       "in its .rt, its spec and tests/refusals/registry.tsv; then run again." >&2
  exit 1
elif [ $CODE != 0 ]; then
  echo "handoff.sh: warning: the refusal codes across the open PRs are unchecked: $(tr '\n' ' ' <<< "$SAID")" >&2
fi

# "issue pr" lines: each open issue a PR closes or names in its title, for the comments.
TARGETS=""
for K in "${!INFOS[@]}"; do
  PR=${@:K+1:1} INFO=${INFOS[$K]} CODE=${CODES[$K]}
  if [ $CODE = 75 ]; then
    echo "handoff.sh: GitHub answered the query for $PR with a rate limit; read it through the REST API," \
         "which doesn't say which issues it closes." >&2
    UNDONE+="the **Handed off** comment on the issues $PR closes (its title's issues have theirs)"$'\n'
  fi
  N=$(sed -n 1p <<< "$INFO" | cut -d' ' -f1)
  URL=$(sed -n 1p <<< "$INFO" | cut -d' ' -f2)
  STATE=$(sed -n 1p <<< "$INFO" | cut -d' ' -f3)
  BASE=$(sed -n 1p <<< "$INFO" | cut -d' ' -f4)
  case "$STATE" in
    MERGEABLE) CAN="mergeable into $BASE" ;;
    CONFLICTING)
      CAN="CONFLICTING with $BASE"
      echo "handoff.sh: warning: #$N conflicts with its base, $BASE. Rebase it and push, or it waits in" \
           "Handoff until someone notices." >&2 ;;
    *) CAN="mergeable state not known yet; check \`gh pr view $N --json mergeable\`" ;;
  esac
  CLOSES=$(sed -n 2p <<< "$INFO")
  NAMED=$(named_in "$(sed -n '3,$p' <<< "$INFO")")
  rest -X POST "repos/$REPO/issues/$N/labels" -f 'labels[]=handoff' > /dev/null
  sleep "$PAUSE"
  if [ $PROJECT_OK = yes ]; then
    if ITEM=$(project_gh item-add $NUMBER --owner $OWNER --url "$URL" --format json --jq .id 2> "$ERR") \
       && project_gh item-edit --id "$ITEM" --project-id "$PROJECT" --field-id "$FIELD" \
            --single-select-option-id "$OPTION" > /dev/null 2> "$ERR"; then
      sleep "$PAUSE"
    else
      label_only
    fi
  fi
  for I in $CLOSES; do TARGETS+="$I $N"$'\n'; done
  for I in $NAMED; do
    [ "$I" != "$N" ] || continue
    # A title may name a pull request, or a closed issue: the comment goes on open issues only.
    [ "$(gh api "repos/$REPO/issues/$I" --jq 'if .pull_request then "pr" else .state end' 2> /dev/null)" = open ] \
      && TARGETS+="$I $N"$'\n'
  done
  echo "handoff: $URL: $CAN$([ $PROJECT_OK = yes ] || echo ' (label only)')"
done

# The policy the run worked under, in each PR's body (#3448).
if [ -n "$POLICY" ]; then
  bun "$SCHEDULE_DIR/../typescript/src/policy.ts" record --policy "$POLICY" $NUMS || echo "handoff: policy.ts record failed; the PR bodies may not record policy $POLICY" >&2
fi

# One `**Handed off**` comment per issue, naming its PRs, in layer 1's form (schedule.py's claim_line).
if [ -n "$AGENT" ] && [[ "$AGENT" != */* ]]; then
  AGENT="$(rest user --jq .login)/$AGENT"
fi
for I in $(cut -d' ' -f1 <<< "$TARGETS" | sort -un); do
  PRS=$(awk -v i="$I" '$1 == i { print $2 }' <<< "$TARGETS" | sort -un | tr '\n' ' ')
  # shellcheck disable=SC2086 # the PR numbers are words
  BODY=$(python3 - "$SCHEDULE_DIR" "$AGENT" $PRS <<'EOF'
import sys
sys.path.insert(0, sys.argv[1])
import schedule
agent = schedule.identity(sys.argv[2]) if sys.argv[2] else None
print(schedule.claim_line("handed off", agent, prs=[int(n) for n in sys.argv[3:]]))
EOF
)
  # Run again, it posts nothing new (a pipe into `grep -q` could fail by SIGPIPE under pipefail).
  SAID=$(rest --paginate "repos/$REPO/issues/$I/comments" --jq '.[].body')
  if grep -qxF -- "$BODY" <<< "$SAID"; then
    echo "handoff: #$I already says $BODY"
    continue
  fi
  POST=$BODY
  [ -z "$POLICY" ] || POST="$BODY"$'\n'"policy: $POLICY"
  rest -X POST "repos/$REPO/issues/$I/comments" -f body="$POST" > /dev/null
  sleep "$PAUSE"
  echo "handoff: #$I: $BODY"
done

# What the work took, from the comments just posted (schedule.py's `actuals`).
ISSUES=$(cut -d' ' -f1 <<< "$TARGETS" | sort -un | tr '\n' ' ')
if [ $PROJECT_OK = yes ] && [ -n "${ISSUES// /}" ]; then
  ACTUALS_CMD=(python3 "$SCHEDULE_DIR/schedule.py" actuals)
  [ -z "${HANDOFF_ACTUALS_CMD:-}" ] || read -ra ACTUALS_CMD <<< "$HANDOFF_ACTUALS_CMD"
  # shellcheck disable=SC2086 # the issue numbers are words
  if SAID=$("${ACTUALS_CMD[@]}" $ISSUES --apply 2> "$ERR"); then
    [ -z "$SAID" ] || sed 's/^/handoff: actuals: /' <<< "$SAID"
  else
    echo "handoff.sh: couldn't record the actuals of ${ISSUES% } (schedule.py actuals): $(tr '\n' ' ' < "$ERR")" >&2
  fi
fi

if [ -n "$UNDONE" ]; then
  echo "handoff.sh: a rate limit left this undone:" >&2
  sed 's/^/  - /' <<< "${UNDONE%$'\n'}" >&2
  echo "handoff.sh: nothing is wrong with the PRs or this account. Retry in a few minutes: a second run" \
       "repeats nothing and does the rest." >&2
  exit 75
fi
