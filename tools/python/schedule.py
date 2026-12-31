#!/usr/bin/env python3
"""The schedule order of Verne's open issues, kept in the GitHub project "Verne schedule".

  schedule.py list               the open issues in schedule order: rank, number, title, iteration
  schedule.py json               the same, as JSON
  schedule.py add N --kind K     adds issue N to the project, last in the order, of kind K
  schedule.py kind N K           sets issue N's kind: Feature, Meta or Introspection
  schedule.py next [--kind K] [--claimable any|maintainer|local] [--count N]
                                 the first Ready issue in the order that can start (its blockers
                                 closed; not an epic; its files clear of every live claim's), of
                                 kind K if given, that a claimer of that kind may take (by the
                                 item's claim:* label, else its Claimable field, else maintainer),
                                 and not labelled waits-on with a "Waits on: #a, #b" body line
                                 naming an open PR or issue; --count N lists the first N
  schedule.py move N [N...] --after M
                                 moves issue N to just after issue M (--first: to the top); several
                                 issues go there in the order given, with one renumbering at the end
  schedule.py sync [--claims] [--fix-order] [--weak-edges [FILE]] [--apply]
                                 renumbers Rank to follow the order dragged in the project, and
                                 derives each open issue's Iteration from that order (not with
                                 --claims); then mirrors the claim comments into Status and Agent,
                                 releases expired leases, and gives Status Handoff to the PRs labelled
                                 `handoff` that have none, or whose Status is older than the label
                                 (handoff.sh's label-only fallback; a contributor's PR that the
                                 project's Auto-add put in Backlog), and
                                 keeps the claim:* labels and the Claimable field in step (the label
                                 wins). Without --apply all of it is a dry run: nothing is written,
                                 and it prints what --apply would change (#1943). The field gains
                                 the iterations the issues need, after its last, keeping the others'
                                 ids. --fix-order first moves each issue ranked ahead of a blocker
                                 to just after its latest one, chains keeping their order.
                                 --weak-edges [FILE] packs the iterations in the two-pass planner's
                                 order (#3382, `schedule.ts plan`): feasible by the blocked-by links,
                                 ranked by the weak edges of FILE (docs/weak_edges.json); Rank keeps
                                 the dragged order, so a second sync gives the same plan
  schedule.py sync --reset-iterations [--apply]
                                 rewrites the Iteration field to one-day iterations from today and
                                 places every open issue in them; without --apply it prints the
                                 measured rate, the issues per iteration and each milestone's last
                                 iteration, before and after, and how many values would change

The verbs on one item (add, kind, claim, review, release, move) read that item alone, in one query
(`item_rows`); only `move` and `add` then read the whole project, once, to renumber. Rank and Iteration
are written twenty values to a request (`set_values`).
  --per-iteration N              (add, move, sync) open tasks per iteration, in place of the measured
                                 room (`capacity`): two budgets, agent-hours and layers, or before
                                 any actuals are recorded, the issues closed a day
  schedule.py actuals [N...] [--closed-days D] [--apply]
                                 records Actual (h) and Actual layers from the claim and hand-off
                                 comments: of issues N (handoff.sh's call), or of the issues closed
                                 in the last D days (7); a dry run without --apply
  schedule.py calibrate [--closed-days D] [--apply]
                                 the half-daily calibration (docs/META_CYCLE.md): records the actuals
                                 of the issues closed in the last D days (7), posts their table on
                                 the planning log (#1340) with the drift since the last calibrate
                                 comment and the issues whose actual ran 4x over or under their
                                 estimate, the open work's estimated hours by Kind against the
                                 10:50:40 budget, and the payback of each item that records Saves
                                 (h/day), then re-packs the iterations at the new room (sync); a
                                 dry run without --apply
  schedule.py estimate --from FILE [--from FILE...] [--apply]
                                 sets Estimate (h) and Layers from TSV files of number, hours, layers
                                 and why (a planning pass's): each value on the scale, else nothing
                                 is written; epics, closed issues and issues outside the project are
                                 skipped; a dry run without --apply
  schedule.py saves N HOURS      sets open issue N's Saves (h/day), the agent-hours a day it would save
                                 once done, as its measurements argue; prints its payback
  schedule.py calibration [--closed-days D]
                                 a Markdown table of the actuals of the issues closed in the last D
                                 days, by Kind and by milestone (quartiles), to estimate from
  schedule.py audit [--strict]   what keeps the schedule and the queue from showing the work
  schedule.py check              resolves the names this tool looks up (exit 1 if one is missing)
  schedule.py setup              creates what is missing of the Agent and Claimable fields and the
                                 claim:* labels; names the Status options still to add
  schedule.py claim N [--agent REF] [--branch B] [--layers TEXT] [--paths P,...] [--env TEXT]
                    [--session URL] [--lease-hours H] [--force] [--comment-only]
                                 claims issue N for an agent (REF: <login>/<ref>, or a ref alone): posts
                                 the claim comment (the session URL from --session or
                                 $CLAUDE_SESSION_URL), waits, re-reads, and settles the race (a loser
                                 posts a release and exits 1); the winner sets Status In progress and
                                 Agent, unless --comment-only. Run in the worktree, after making the
                                 layer's branch: --branch is the current branch, and --agent is
                                 $VERNE_AGENT, else the branch's <login>/<ref>/ prefix (claim_defaults)
  schedule.py heartbeat N --agent REF [--lease-hours H]
                                 extends the lease of REF's live claim on issue N
  schedule.py review N           the claim's PR is up: Status In review
  schedule.py release N [--reason TEXT] [--agent REF]
                                 gives a claim back: Agent cleared, Status Ready (Todo before it exists)
  schedule.py handoff [--add]    the Handoff and Float items, PRs by stack (base, mergeability, age):
                                 the triage input; --add adds their PRs that the project lacks
  schedule.py migrate-status [--apply] [--ready N]
                                 moves claims from the status:* labels onto Status, and marks the top
                                 qualifying items Ready (at most N, 15 by default); a dry run without --apply

The order is a rough plan of what comes next, separate from dependencies, which stay GitHub's
"blocked by" links. Its truth is the project's manual order, which the maintainer changes by
dragging items in the project's table. The Rank field (a number, lower first, spaced by 10) mirrors
it, so that other views and tools can sort by it. Dragging doesn't change Rank: `sync` brings it back
into step, changing as few ranks as it can. `list` and `json` read the dragged order, so they are
right even before a sync.

The Iteration field (one-day iterations, GitHub's shortest, since `sync --reset-iterations`; two-week
ones before) is derived from the order too, by `derive`: rescheduling is dragging, and the iterations
follow on the next sync. The Day iterations are a forecast for modeling, relative cost and
visibility, not a quota or a gate: an agent never stops, waits or holds back because today's items
are done or taken (the maintainer, 2026-12-25; docs/PLANNING.md); `next` and `claim` never read the
Iteration. Tasks are walked in order, and each takes the earliest iteration that has
room and is later than those of its open blockers. The room is measured, not fixed (`capacity`), so the
roadmap stretches as far as the work does at today's pace: two budgets a day, the agent-hours closed
(the `Actual (h)` of the non-epic issues closed over the last three days) and the layers merged (pull
requests, the same days), each clamped, times the iteration's days. A task costs its estimates, and
an iteration takes tasks while neither budget would be passed. Before any actuals are recorded, the
room is the count of issues closed a day. `--per-iteration` overrides it.

Estimates and actuals are four number fields: `Estimate (h)` and `Layers`, on the fixed scale 0.25,
0.5, 1, 2, 4, 8, 16, 32, set by the issue's filer and reviewed at the planning pass, and `Actual (h)`
and `Actual layers`, recorded at hand-off (`actuals`, which `tools/shell/handoff.sh` runs): the
agent-hours from each claim's start to its last `**Handed off**`, summed over claims, and the PRs
handed off, all of them. A claim starts at the earlier of its comment and its first commit (the
earliest authored commit of the PRs it handed off, which a rebase keeps, else of the branch it
names), never before the issue was filed (#2262's calibration: claims were often posted late). Where the
agents' own `Actual: N h` lines on the issue (`STATED_HOURS`, one a comment, each the work since the last)
add up to more, that is the actual: a claim posted after the work, and a rebase after the last hand-off,
which no span holds (#3129). An epic carries none: it sums its sub-issues. A task with no estimate counts as the median
actuals until it has one. `calibration` tables the actuals, to estimate from. An optional fifth,
`Saves (h/day)`, is the agent-hours a day a meta item would save once done, recorded (`saves N HOURS`)
by the planning pass or the agent that claims a payback: its payback is `Estimate (h)` over it, and one within
`PAYBACK_DAYS` (4) may be ranked ahead of the 10:50:40 order (docs/META_CYCLE.md, "Picking by kind");
`list` and `calibrate` show it. The Roadmap view draws by the date field its settings name, which has to be Iteration (set in the
web UI). An
epic (type Epic, or with no type, labelled `epic`) takes no room: it goes in the iteration of its
milestone's last open task, or, if its milestone has none, the first one after its blockers. A
blocker outside the project, or closed, is ignored; one later in the order can't push an issue back,
so the issue lands before its blocker and `sync` names it. When the issues need more iterations than
the field has, `sync` adds them, as long as the last, keeping the existing ones' ids. It writes an issue's iteration only when it changes.

The Kind field (a single select: Feature, Meta or Introspection) says which share of the
introspection:meta:feature budget an issue's work counts in (docs/META_CYCLE.md). The audits read it, and
`next --kind K` picks for a kind that is under its share.

The project is also the agents' work queue (docs/PLANNING.md): its Status field moves Backlog ->
Ready -> In progress -> In review -> Done, and the Agent field (text) holds the short ref of the
session that claimed an item. The Status options are looked up by name, case-insensitively (Todo
stands for Backlog). The maintainer added Ready and In review on 2026-12-24, and the queue moved onto
Status (`migrate-status`, #1327). Before that, the `status:in-progress` and `status:ready-for-review`
labels marked claims and `next` picked by the order; with both options, `claim`, `review` and
`release` remove those labels rather than add them, and `next` takes the first Ready item. Done is
never set on an open issue: the project's Auto-close issue workflow would close it.

Handoff and Float (FLOW.md) hold work by others outside the queue, each as a label and a Status
option that only a person sets: Handoff waits to be triaged into the queue at a plan step (`handoff`
lists it); Float is kept up to date but never merged. `next` never takes either; `claim` takes
another author's PR only in one of them.

Claims are comments (RFC #1459): a structured `**Claimed**` comment on the issue, which anyone with
repository write can post, is a claim's record, and the Status and Agent fields mirror it. Its
siblings are `**Heartbeat**` (extends the lease), `**Released**`, `**Handed off**`, and the
coordinator's `**Redirect**` and `**Revoked**`; the grammar is written out at "Claim comments" below,
with one parser and one emitter. A race is settled by comment order: the earliest unreleased claim
within its lease wins, ties broken by comment id (`settle`). A claim's `paths` (or, with none, the
paths its issue's body names, else its `area:*` label's) are checked against the Ready items, by the
overlap rule (#1991; `overlapping`): only a claim In Progress holds its paths, a handed-off one holds
nothing; a crate takes `CRATE_CAP` (two) claims In Progress at once, and a path outside a crate one;
and where a claim's issue is labelled `claim:exclusive` (it changes a shared table), its crates take
that claim alone. `next` skips the Ready items the rule holds back, and `audit` lists them.

Who may claim a Ready item is its Claimable value (#1459): `any` (any agent, a contributor's included),
`maintainer` (the maintainer's agents, on any machine) or `local` (the coordinator's pool on this
machine). It is a single-select project field mirrored by the labels `claim:any`, `claim:maintainer`
and `claim:local`, which accounts without project access can read and set; the label wins when they
disagree (`sync` mirrors it), and an item with neither reads as `maintainer`. `setup` creates the
field and the labels; `next --claimable` picks by it; `audit` lists the Ready items out of step.

The project, its fields and its items are looked up at run time by the project's title and owner.
"""
import argparse, datetime, functools, json, os, re, statistics, subprocess, sys, tempfile, time

OWNER = "crutcher"
REPO = "verne"
TITLE = "Verne schedule"
RANK, ITERATION, KIND, STATUS, AGENT, CLAIMABLE_FIELD = "Rank", "Iteration", "Kind", "Status", "Agent", "Claimable"
KINDS = ("Feature", "Meta", "Introspection")
# Work estimates and what the work took (number fields; `setup` makes them): agent-hours and layers
# (PRs), each estimated on `SCALE` by the filer and reviewed at the planning pass, and each recorded at
# hand-off (`actuals`). An epic carries none: it sums its sub-issues.
ESTIMATE, EST_LAYERS, ACTUAL, ACTUAL_LAYERS = "Estimate (h)", "Layers", "Actual (h)", "Actual layers"
NUMBER_FIELDS = (ESTIMATE, EST_LAYERS, ACTUAL, ACTUAL_LAYERS)
# An optional number field (`setup` makes it; `check` doesn't ask for it): the agent-hours a day a meta
# item would save once done, recorded by the planning pass that claims a payback (the maintainer,
# 2026-12-25: meta work is an investment in velocity, pulled forward when it pays back within
# `PAYBACK_DAYS`; docs/META_CYCLE.md, "Picking by kind").
SAVES = "Saves (h/day)"
PAYBACK_DAYS = 4
# The kinds' shares of the work, introspection:meta:feature (docs/META_CYCLE.md).
KIND_BUDGET = {"Introspection": 10, "Meta": 50, "Feature": 40}
SCALE = (0.25, 0.5, 1, 2, 4, 8, 16, 32)
# The work queue's states (docs/PLANNING.md), each with the Status option names that mean it, lower
# case, the preferred first: Todo is Backlog until the maintainer renames it.
QUEUE = {"backlog": ("backlog", "todo"), "ready": ("ready",), "progress": ("in progress",),
         "review": ("in review",), "done": ("done",), "handoff": ("handoff",), "float": ("float",)}
# The labels that marked claims before the Status options; kept in step until Ready and In review exist.
CLAIMED, IN_REVIEW = "status:in-progress", "status:ready-for-review"
# Work by others parked outside the queue (FLOW.md): Handoff is done work waiting to be triaged into
# the queue; Float is kept up to date but not merged. Each is a label and a Status option; only a
# person sets either. The label stays as the permission to touch another author's PR after triage.
HANDOFF, FLOAT, MERGEABLE = "handoff", "float", "mergeable"
# A Float PR whose head is older than this while main has moved is due a rebase.
FLOAT_STALE_DAYS = 7
LEASE_HOURS = 48
STEP = 10
# Open tasks per iteration when no rate was measured (and the least a measured day gives).
PER_ITERATION = 8
# Capacity is measured (#2160's roadmap follow-up): the project's non-epic issues closed per day over
# the trailing `RATE_DAYS` days, clamped to [`RATE_MIN`, `RATE_MAX`] a day, times the iteration's days.
RATE_DAYS, RATE_MIN, RATE_MAX = 3, PER_ITERATION, 400
# With actuals recorded, the room is two budgets a day, measured over the same days: the agent-hours of
# the non-epic issues closed (their `Actual (h)`) and the layers merged (pull requests), each clamped to
# its range a day. A task costs its estimates, or the measured median actuals while it has none.
HOURS_RANGE, LAYERS_RANGE = (8, 5000), (8, 1000)
# How far back `actuals` and `calibration` look by default.
ACTUAL_DAYS = 7
# The most one claim span counts, in agent-hours (#2263). A span starts at its first commit when that
# is earlier than the claim, and a branch that sat a day before its claim (#957: 24.3 h) would count
# the wait as work; one such span inflates the hours budget alone, since layers count PRs. On
# 2026-12-25 it changed #957 alone: the next longest actuals were 8.2 h (#744, over several spans,
# none of them past the cap), 4.6 h and 4 h.
ACTUAL_SPAN_CAP = 8
# `sync --reset-iterations` rewrites the Iteration field to iterations of `RESET_DAYS` days from today,
# at least `RESET_MIN` of them, titled `RESET_TITLE` and a number.
RESET_DAYS, RESET_MIN, RESET_TITLE = 1, 14, "Day "
# Seconds to wait after each write, under GitHub's secondary rate limit for mutations.
PAUSE = 1.0
# Seconds between the batched writes of one `set_values` (the rate limit is the account's, shared by
# every agent).
BULK_PAUSE = 3.0


def graphql(query, **variables):
    """Runs a GraphQL query or mutation through `gh`. Tests replace this function."""
    args = ["gh", "api", "graphql", "-f", f"query={query}"]
    for name, value in variables.items():
        args += ["-F" if isinstance(value, int) else "-f", f"{name}={value}"]
    out = subprocess.run(args, capture_output=True, text=True)
    if out.returncode:
        sys.exit(f"schedule.py: gh api graphql failed: {out.stderr.strip() or out.stdout.strip()}")
    if query.lstrip().startswith("mutation"):
        time.sleep(PAUSE)
    return json.loads(out.stdout)["data"]


def rest(method, path, **fields):
    """Runs a REST call through `gh api` (`fields` as `-f` strings); returns its JSON, or None for an
    empty answer. Tests replace this function."""
    args = ["gh", "api", "-X", method, path]
    for name, value in fields.items():
        args += ["-f", f"{name}={value}"]
    out = subprocess.run(args, capture_output=True, text=True)
    if out.returncode:
        sys.exit(f"schedule.py: gh api {method} {path} failed: {out.stderr.strip() or out.stdout.strip()}")
    if method != "GET":
        time.sleep(PAUSE)
    return json.loads(out.stdout) if out.stdout.strip() else None


ITERATIONS = "iterations { id title startDate duration } completedIterations { id title startDate duration }"


def iterations_of(config):
    """The Iteration field's configuration, as {"duration", "active", "completed"}: the iterations
    that are current or to come, which issues are placed in, and those that are over."""
    each = lambda its: [{"id": i["id"], "title": i["title"], "start": i["startDate"], "duration": i["duration"]}
                        for i in sorted(its or [], key=lambda i: i["startDate"])]
    return {"duration": config.get("duration") or 14, "active": each(config.get("iterations")),
            "completed": each(config.get("completedIterations"))}


def find_project():
    """The project titled `TITLE`, with its fields by name, or None."""
    data = graphql("""query($owner: String!, $title: String!) {
      user(login: $owner) { projectsV2(first: 20, query: $title) { nodes {
        id title fields(first: 50) { nodes { ... on ProjectV2FieldCommon { id name }
          ... on ProjectV2SingleSelectField { options { id name } }
          ... on ProjectV2IterationField { configuration { duration %s } } } } } } } }""" % ITERATIONS,
                   owner=OWNER, title=TITLE)
    found = [p for p in data["user"]["projectsV2"]["nodes"] if p["title"] == TITLE]
    if not found:
        return None
    return {"id": found[0]["id"], "fields": {f["name"]: f for f in found[0]["fields"]["nodes"] if f}}


def queue_state(name):
    """The queue state a Status option's name means ("backlog", "ready", "progress", "review" or
    "done"), case-insensitively; None for another name or none."""
    name = (name or "").strip().lower()
    return next((state for state, names in QUEUE.items() if name in names), None)


def queue_options(field):
    """The Status field's option ids by queue state, for the states it has an option for."""
    options = {}
    for o in (field or {}).get("options") or []:
        options.setdefault(o["name"].strip().lower(), o["id"])
    out = {}
    for state, names in QUEUE.items():
        for name in names:
            if name in options:
                out[state] = options[name]
                break
    return out


def project():
    """The project's id, the ids of its Rank, Iteration, Kind, Status, Agent and Claimable fields, the
    Iteration field's iterations, the Kind field's options by name, the Status field's by queue state,
    and the Claimable field's by value (`CLAIMABLE`)."""
    found = find_project()
    if not found:
        sys.exit(f"schedule.py: no project titled {TITLE!r} for {OWNER}")
    fields = found["fields"]
    iteration = fields.get(ITERATION)
    kind = fields.get(KIND)
    status = fields.get(STATUS)
    agent = fields.get(AGENT)
    claimable = fields.get(CLAIMABLE_FIELD)
    return {"id": found["id"], "rank": fields[RANK]["id"], "iteration": iteration and iteration["id"],
            "iterations": iterations_of((iteration or {}).get("configuration") or {}),
            "kind": kind and kind["id"], "kinds": {o["name"]: o["id"] for o in (kind or {}).get("options") or []},
            "status": status and status["id"], "statuses": queue_options(status), "agent": agent and agent["id"],
            "claimable": claimable and claimable["id"],
            "numbers": {name: fields[name]["id"] for name in (*NUMBER_FIELDS, SAVES) if name in fields},
            "claimables": {o["name"].strip().lower(): o["id"] for o in (claimable or {}).get("options") or []
                           if o["name"].strip().lower() in CLAIMABLE}}


def labels_mark_claims(proj):
    """Whether the `status:*` labels still mark claims: until Status has both Ready and In review."""
    return not ("ready" in proj["statuses"] and "review" in proj["statuses"])


def check():
    """The external names this tool looks up, resolved (spill 041: a rename changed `TITLE` while the
    project kept its old one): the repository, the project by its title, its Rank, Iteration, Kind,
    Status, Agent and Claimable fields, the Kind and Claimable fields' options, and the Status options
    that exist today. Gives
    the names that don't resolve; raises `OSError` if GitHub can't be asked."""
    repo = subprocess.run(["gh", "repo", "view", f"{OWNER}/{REPO}", "--json", "name"], capture_output=True, text=True)
    if repo.returncode and ("Could not resolve" in repo.stderr or "not found" in repo.stderr.lower()):
        missing = [f"repository {OWNER}/{REPO}"]
    elif repo.returncode:
        raise OSError(repo.stderr.strip() or "gh repo view failed")
    else:
        missing = []
    found = find_project()
    if not found:
        return missing + [f"project {TITLE!r} of {OWNER}"]
    fields = found["fields"]
    missing += [f"field {name!r} of project {TITLE!r}" for name in (RANK, ITERATION, KIND, STATUS, AGENT,
                                                                    CLAIMABLE_FIELD, *NUMBER_FIELDS)
                if name not in fields]
    if CLAIMABLE_FIELD in fields:
        options = {o["name"].strip().lower() for o in fields[CLAIMABLE_FIELD].get("options") or []}
        missing += [f"option {v!r} of field {CLAIMABLE_FIELD!r}" for v in CLAIMABLE if v not in options]
    if KIND in fields:
        options = {o["name"] for o in fields[KIND].get("options") or []}
        missing += [f"option {k!r} of field {KIND!r}" for k in KINDS if k not in options]
    if STATUS in fields:
        # Ready and In review are added later, in the web UI; these three are there today.
        have = queue_options(fields[STATUS])
        missing += [f"option {' or '.join(repr(n) for n in QUEUE[s])} of field {STATUS!r}"
                    for s in ("backlog", "progress", "done") if s not in have]
    return missing


def is_epic(issue_type, labels):
    """Whether an issue is an epic: its issue type is Epic, or, with no type set, it is labelled `epic`."""
    if issue_type and issue_type.get("name"):
        return issue_type["name"] == "Epic"
    return "epic" in labels


def items(proj):
    """Every issue in the project, in its manual (dragged) order, with what `derive` needs (its
    milestone, whether it is an epic, and the open issues of this repository that it is blocked by),
    and what the queue needs: its Status and queue state, Agent, Claimable (lower case, or None),
    labels, last update, the pull requests that close it, and its open sub-issues (`subs`)."""
    out, after = [], None
    while True:
        data = graphql("""query($id: ID!, $after: String) { node(id: $id) { ... on ProjectV2 {
          items(first: 100, after: $after, orderBy: {field: POSITION, direction: ASC}) {
            pageInfo { hasNextPage endCursor }
            nodes { id %s content { ... on Issue { %s } } } } } } }""" % (ITEM_FIELDS, ISSUE_FIELDS), id=proj["id"],
                       **({"after": after} if after else {}))
        page = data["node"]["items"]
        for node in page["nodes"]:
            issue = node.get("content") or {}
            if "number" not in issue:
                continue  # a draft or a pull request
            out.append(issue_row(node, issue))
        if not page["pageInfo"]["hasNextPage"]:
            return out
        after = page["pageInfo"]["endCursor"]


# What `items` and `item_row` ask of a project item (its fields' values) and of its issue.
ITEM_FIELDS = """
  rank: fieldValueByName(name: "%s") { ... on ProjectV2ItemFieldNumberValue { number } }
  iteration: fieldValueByName(name: "%s") { ... on ProjectV2ItemFieldIterationValue { title iterationId startDate } }
  kind: fieldValueByName(name: "%s") { ... on ProjectV2ItemFieldSingleSelectValue { name } }
  status: fieldValueByName(name: "%s") { ... on ProjectV2ItemFieldSingleSelectValue { name } }
  agent: fieldValueByName(name: "%s") { ... on ProjectV2ItemFieldTextValue { text } }
  claimable: fieldValueByName(name: "%s") { ... on ProjectV2ItemFieldSingleSelectValue { name } }
  est_h: fieldValueByName(name: "%s") { ... on ProjectV2ItemFieldNumberValue { number } }
  est_l: fieldValueByName(name: "%s") { ... on ProjectV2ItemFieldNumberValue { number } }
  act_h: fieldValueByName(name: "%s") { ... on ProjectV2ItemFieldNumberValue { number } }
  act_l: fieldValueByName(name: "%s") { ... on ProjectV2ItemFieldNumberValue { number } }
  saves: fieldValueByName(name: "%s") { ... on ProjectV2ItemFieldNumberValue { number } }
""" % (RANK, ITERATION, KIND, STATUS, AGENT, CLAIMABLE_FIELD, *NUMBER_FIELDS, SAVES)
ISSUE_FIELDS = """id number title state url updatedAt closedAt issueType { name } milestone { title }
  labels(first: 50) { nodes { name } }
  closedByPullRequestsReferences(first: 10, includeClosedPrs: true) { nodes { number state updatedAt } }
  subIssues(first: 50) { nodes { number state } }
  blockedBy(first: 100) { nodes { number state repository { nameWithOwner } } }"""
PR_FIELDS = """id number title state url createdAt updatedAt mergeable baseRefName headRefName author { login }
  labels(first: 30) { nodes { name } } commits(last: 1) { nodes { commit { committedDate } } }"""


def number_of(value):
    """A number field's value (`{"number": x}`) as an int where it is whole, else a float; None unset."""
    x = (value or {}).get("number")
    return None if x is None else int(x) if x == int(x) else x


# The row keys of the number fields.
NUMBER_KEYS = {ESTIMATE: "estimate", EST_LAYERS: "est_layers", ACTUAL: "actual_h", ACTUAL_LAYERS: "actual_layers",
               SAVES: "saves"}


def issue_row(node, issue):
    """An issue in the project as a row: `node` is its project item (id and field values), `issue` its
    content."""
    rank = (node.get("rank") or {}).get("number")
    iteration = node.get("iteration") or {}
    labels = [l["name"] for l in (issue.get("labels") or {}).get("nodes", [])]
    status = (node.get("status") or {}).get("name")
    return {"item": node["id"], "issue": issue.get("id"), "number": issue["number"], "title": issue["title"],
            "state": issue["state"], "url": issue["url"],
            "rank": None if rank is None else int(rank) if rank == int(rank) else rank,
            "iteration": iteration.get("title"), "iteration_id": iteration.get("iterationId"),
            "iteration_start": iteration.get("startDate"),
            "kind": (node.get("kind") or {}).get("name"),
            "milestone": (issue.get("milestone") or {}).get("title"),
            "type": (issue.get("issueType") or {}).get("name"),
            "epic": is_epic(issue.get("issueType"), labels), "labels": labels,
            "status": status, "queue": queue_state(status),
            "agent": (node.get("agent") or {}).get("text") or None,
            "claimable": ((node.get("claimable") or {}).get("name") or "").strip().lower() or None,
            "updated": issue.get("updatedAt"), "closed": issue.get("closedAt"),
            "estimate": number_of(node.get("est_h")), "est_layers": number_of(node.get("est_l")),
            "actual_h": number_of(node.get("act_h")), "actual_layers": number_of(node.get("act_l")),
            "saves": number_of(node.get("saves")),
            "prs": [{"number": p["number"], "state": p["state"], "updated": p.get("updatedAt")}
                    for p in (issue.get("closedByPullRequestsReferences") or {}).get("nodes", [])],
            "subs": sorted(s["number"] for s in (issue.get("subIssues") or {}).get("nodes", [])
                           if s["state"] == "OPEN"),
            "blockers": sorted(b["number"] for b in (issue.get("blockedBy") or {}).get("nodes", [])
                               if b["state"] == "OPEN"
                               and b["repository"]["nameWithOwner"] == f"{OWNER}/{REPO}")}


def item_rows(proj, numbers):
    """The project's rows for the issues and pull requests `numbers`, as {number: row}, read in one
    query that asks for those items alone (#1943): an issue's row as `items` gives it, a pull
    request's as `project_prs` does. A number that isn't in the project, or doesn't exist, is left
    out. The one-item verbs read through this, where they used to read every item of the project."""
    numbers = list(dict.fromkeys(numbers))
    if not numbers:
        return {}
    parts = " ".join("""n%d: issueOrPullRequest(number: %d) { __typename
        ... on Issue { %s projectItems(first: 20) { nodes { id project { id } %s } } }
        ... on PullRequest { %s projectItems(first: 20) { nodes { id project { id } %s } } } }"""
                     % (n, n, ISSUE_FIELDS, ITEM_FIELDS, PR_FIELDS, ITEM_FIELDS) for n in numbers)
    data = graphql("query($o: String!, $r: String!) { repository(owner: $o, name: $r) { %s } }" % parts,
                   o=OWNER, r=REPO)["repository"]
    out = {}
    for n in numbers:
        content = data.get(f"n{n}") or {}
        node = next((i for i in (content.get("projectItems") or {}).get("nodes", [])
                     if (i.get("project") or {}).get("id") == proj["id"]), None)
        if node is None:
            continue
        if "baseRefName" in content:
            head = (content.get("commits") or {}).get("nodes") or [{}]
            out[n] = pr_row(content, item=node["id"], status=(node.get("status") or {}).get("name"),
                            agent=(node.get("agent") or {}).get("text") or None,
                            head_at=((head[-1] or {}).get("commit") or {}).get("committedDate"))
        else:
            out[n] = issue_row(node, content)
    return out


def item_row(proj, number):
    """The project's row for issue or pull request `number` (`item_rows`), or an exit saying it isn't
    in the project."""
    row = item_rows(proj, [number]).get(number)
    if row is None:
        sys.exit(f"schedule.py: #{number} isn't in the project (schedule.py add {number})")
    return row


def show_one(proj, number):
    """Prints the open issue `number`'s row, read alone, as `list` would print it."""
    row = item_rows(proj, [number]).get(number)
    if row and not row.get("pr") and row["state"] == "OPEN":
        show([row])


def project_prs(proj):
    """Every pull request in the project, in its manual order, as rows like `items`' (with `pr` true,
    no blockers and no type) and their `author`, `base` and `head` branches, `mergeable` (GitHub's
    MERGEABLE, CONFLICTING or UNKNOWN), `created`, and `head_at`, when their head commit was made (a
    rebase renews it), and `status_at`, when its Status was last set."""
    out, after = [], None
    while True:
        data = graphql("""query($id: ID!, $after: String) { node(id: $id) { ... on ProjectV2 {
          items(first: 100, after: $after, orderBy: {field: POSITION, direction: ASC}) {
            pageInfo { hasNextPage endCursor }
            nodes { id
              status: fieldValueByName(name: "%s") { ... on ProjectV2ItemFieldSingleSelectValue { name updatedAt } }
              agent: fieldValueByName(name: "%s") { ... on ProjectV2ItemFieldTextValue { text } }
              content { ... on PullRequest { id number title state url createdAt updatedAt mergeable
                baseRefName headRefName author { login } labels(first: 30) { nodes { name } }
                commits(last: 1) { nodes { commit { committedDate } } } } } } } } } }""" % (STATUS, AGENT),
                       id=proj["id"], **({"after": after} if after else {}))
        page = data["node"]["items"]
        for node in page["nodes"]:
            pr = node.get("content") or {}
            if "baseRefName" not in pr:
                continue  # an issue or a draft
            status = (node.get("status") or {}).get("name")
            head = (pr.get("commits") or {}).get("nodes") or [{}]
            out.append(pr_row(pr, item=node["id"], status=status, agent=(node.get("agent") or {}).get("text") or None,
                              head_at=((head[-1] or {}).get("commit") or {}).get("committedDate"),
                              status_at=(node.get("status") or {}).get("updatedAt")))
        if not page["pageInfo"]["hasNextPage"]:
            return out
        after = page["pageInfo"]["endCursor"]


def pr_row(pr, item=None, status=None, agent=None, head_at=None, status_at=None):
    """A pull request as a row, from GraphQL's fields or `gh pr list --json`'s (whose `id` is the node id)."""
    labels = [l["name"] for l in ((pr.get("labels") or {}).get("nodes", []) if isinstance(pr.get("labels"), dict)
                                  else pr.get("labels") or [])]
    return {"item": item, "issue": pr.get("id"), "number": pr["number"], "title": pr["title"], "state": pr["state"],
            "url": pr["url"], "pr": True, "status": status, "queue": queue_state(status), "agent": agent,
            "labels": labels, "author": (pr.get("author") or {}).get("login"), "base": pr.get("baseRefName"),
            "head": pr.get("headRefName"), "mergeable": pr.get("mergeable"), "created": pr.get("createdAt"),
            "updated": pr.get("updatedAt"), "head_at": head_at, "status_at": status_at, "blockers": [], "type": None, "epic": False,
            "kind": None, "milestone": None, "rank": None, "prs": []}


def gh_read(*args):
    """What `gh ARGS` prints: the repository's lists that GraphQL isn't asked for (`gh pr list`,
    `gh issue list`, `gh api`). Tests replace this function, as they do `graphql` and `rest`, so that
    no test reaches GitHub (#1943: two tests of `sync` listed the real open pull requests)."""
    return subprocess.run(["gh", *args], capture_output=True, text=True, check=True).stdout


def open_prs():
    """The repository's open pull requests, as `pr_row`s outside the project (no item or Status)."""
    out = gh_read("pr", "list", "-R", f"{OWNER}/{REPO}", "--state", "open", "--limit", "1000", "--json",
                  "id,number,title,state,url,createdAt,updatedAt,mergeable,baseRefName,headRefName,author,labels")
    return [pr_row(p) for p in json.loads(out)]


# A pull request's body naming an issue it is for: a closing keyword, or `Part of` (a layer below the
# last, #1897). GitHub records a closing reference only for a PR based on the default branch.
PR_REF = re.compile(r"(?i)\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?|part\s+of)\s*:?\s+#(\d+)\b")


def pr_refs(prs):
    """The issues each open pull request names in its body (`PR_REF`): {issue: [PR numbers]}. `prs` are
    {"number", "body"}."""
    out = {}
    for p in prs:
        for n in sorted({int(m) for m in PR_REF.findall(p.get("body") or "")}):
            out.setdefault(n, []).append(p["number"])
    return out


def open_pr_bodies():
    """The repository's open pull requests' numbers and bodies, for `pr_refs`."""
    return json.loads(gh_read("pr", "list", "-R", f"{OWNER}/{REPO}", "--state", "open", "--limit", "1000", "--json",
                              "number,body"))


def last_handoffs(threads_by_number):
    """Each thread's last `**Handed off** #A, #B` comment's PR numbers, by number, for the threads with
    one: whoever posted it, and whatever claim it closed (#1897)."""
    out = {}
    for n, thread in threads_by_number.items():
        handed = [r for r in claim_records(thread) if r["kind"] == "handed off"]
        if handed:
            out[n] = max(handed, key=lambda r: r["id"])["prs"]
    return out


def has_open_pr(n, rows_by_number, handoffs, refs, live, depth=0):
    """Whether an open pull request is for issue `n`, or for one of its open sub-issues (#1897): one
    that closes it (GitHub's record, its row's `prs`), one its last hand-off names (`handoffs`,
    `last_handoffs`), or one whose body names it (`refs`, `pr_refs`: a stacked layer, or a PR on
    another base). `live` are the repository's open PR numbers. `audit`'s `review_no_pr` and `sync`'s
    release of a merged hand-off (#2016) both ask it."""
    row = rows_by_number.get(n) or {}
    return (any(p["state"] == "OPEN" for p in row.get("prs") or [])
            or any(m in live for m in handoffs.get(n, ()))
            or any(m in live for m in refs.get(n, ()))
            or (depth < 3 and any(has_open_pr(m, rows_by_number, handoffs, refs, live, depth + 1)
                                  for m in row.get("subs") or ())))


def main_moved_at():
    """When main's head commit was made."""
    out = gh_read("api", f"repos/{OWNER}/{REPO}/commits/main", "--jq", ".commit.committer.date")
    return out.strip() or None


def stacks_of(prs, wanted):
    """The stacks of pull requests that hold one of `wanted` (numbers), each as {"base", "main", "prs"}:
    the branch its bottom PR is based on, whether that is main, and its PRs bottom up. A PR sits on
    the open PR whose head branch is its base; `prs` are the open PRs, so a chain is followed through
    PRs outside `wanted` too. Stacks come in the order of their bottom PRs' numbers."""
    by_head = {p["head"]: p for p in prs if p.get("head")}

    def below(p):
        q = by_head.get(p.get("base"))
        return q if q is not None and q is not p else None

    def bottom(p):
        seen = {p["number"]}
        while (q := below(p)) is not None and q["number"] not in seen:
            seen.add(q["number"])
            p = q
        return p

    groups = {}
    for p in prs:
        groups.setdefault(bottom(p)["number"], []).append(p)
    out = []
    for root in sorted(groups):
        members = groups[root]
        if not any(p["number"] in wanted for p in members):
            continue
        depth = {}

        def level(p, seen=()):
            if p["number"] not in depth:
                q = below(p)
                depth[p["number"]] = 0 if q is None or q["number"] in seen else level(q, seen + (p["number"],)) + 1
            return depth[p["number"]]

        members.sort(key=lambda p: (level(p), p["number"]))
        base = members[0].get("base")
        out.append({"base": base, "main": base == "main", "prs": members})
    return out


def scheduled(proj, every=None):
    """The open issues in schedule order, each with its 1-based place in it. The same read measures
    the closing rate (`closed_rate`) and the actuals (`actual_rates`), kept in `proj` for `capacity`.
    `every` is the project's issues (`items`), if the caller has read them."""
    every = items(proj) if every is None else every
    proj["closed"] = closed_rate(every)
    proj["actuals"] = actual_rates(every)
    rows = [r for r in every if r["state"] == "OPEN"]
    for place, row in enumerate(rows, 1):
        row["place"] = place
    return rows


def closed_rate(rows, now=None, days=RATE_DAYS):
    """How many of `rows` (the project's issues) that aren't epics were closed in the `days` days up to
    `now`: (that count, the count a day)."""
    now = now or utcnow()
    since = now - datetime.timedelta(days=days)
    count = sum(1 for r in rows if not r["epic"] and r.get("closed") and since <= parse_time(r["closed"]) <= now)
    return count, count / days


def merged_since(now=None, days=RATE_DAYS):
    """How many pull requests of the repository were merged in the `days` days up to `now` (one `gh`
    list)."""
    now = now or utcnow()
    since = now - datetime.timedelta(days=days)
    out = json.loads(gh_read("pr", "list", "-R", f"{OWNER}/{REPO}", "--state", "merged", "--search",
                             f"merged:>={since.strftime('%Y-%m-%d')}", "--limit", "3000", "--json", "mergedAt") or "[]")
    return sum(1 for p in out if p.get("mergedAt") and since <= parse_time(p["mergedAt"]) <= now)


def actual_rates(rows, now=None, days=RATE_DAYS):
    """What the recorded actuals say of `rows` (the project's issues; epics left out): the median actual
    hours and layers over every closed issue that has them (`median`, a pair; None where there are
    none), and the agent-hours of those closed in the `days` days up to `now` (`hours`), an issue with
    no `Actual (h)` (never claimed or handed off by comment) counted as the median, as an unestimated
    open task is, so that the budget and the costs are in one unit."""
    work = [r for r in rows if not r["epic"] and r["state"] != "OPEN"]
    med = lambda key: statistics.median(v) if (v := [r[key] for r in work if r.get(key)]) else None
    median = (med("actual_h"), med("actual_layers"))
    return {"hours": sum(actual_days(work, median[0], now, days)), "median": median}


def actual_days(rows, median, now=None, days=RATE_DAYS):
    """The agent-hours of the non-epic issues of `rows` closed on each of the `days` days (24-hour
    spans) up to `now`, oldest first: an issue's `Actual (h)`, or `median` where it has none."""
    now = now or utcnow()
    out = [0.0] * days
    for r in rows:
        if r["epic"] or r["state"] == "OPEN" or not r.get("closed"):
            continue
        back = (now - parse_time(r["closed"])).total_seconds() / 86400
        if 0 <= back < days:
            out[days - 1 - int(back)] += r["actual_h"] if r.get("actual_h") is not None else median or 0
    return out


def capacity(proj, per=None, duration=None):
    """An iteration's room. `per` if given (open tasks). Else, with actuals recorded (`proj["actuals"]`,
    from `scheduled`), two budgets: {"budget": (agent-hours, layers), "default": (hours, layers)}, the
    hours closed and the layers merged a day over the last `RATE_DAYS` days, clamped to `HOURS_RANGE`
    and `LAYERS_RANGE`, times the iteration's days (`duration`, by default the Iteration field's), with
    the median actuals as an unestimated task's cost. Else the closing rate a day (`proj["closed"]`),
    rounded and clamped to [`RATE_MIN`, `RATE_MAX`], times the days; `PER_ITERATION` if nothing was
    measured."""
    if per:
        return per
    days = duration or proj["iterations"]["duration"]
    clamp = lambda x, r: min(r[1], max(r[0], round(x)))
    measured = proj.get("actuals")
    if measured and measured["hours"] and all(measured["median"]):
        if "merged" not in proj:
            proj["merged"] = merged_since()
        return {"budget": (clamp(measured["hours"] / RATE_DAYS, HOURS_RANGE) * days,
                           clamp(proj["merged"] / RATE_DAYS, LAYERS_RANGE) * days),
                "default": measured["median"]}
    if not proj.get("closed"):
        return PER_ITERATION
    return clamp(proj["closed"][1], (RATE_MIN, RATE_MAX)) * days


def describe_capacity(proj, cap):
    """One line on what was measured and the room it gives an iteration."""
    count, day = proj.get("closed") or (0, 0.0)
    said = f"measured: {count} non-epic issues closed in the last {RATE_DAYS} days, {day:.1f} a day"
    if isinstance(cap, dict):
        hours, merged = proj["actuals"]["hours"], proj.get("merged", 0)
        return (f"{said}; {hours:g} agent-hours closed and {merged} layers merged, "
                f"{hours / RATE_DAYS:.1f} and {merged / RATE_DAYS:.1f} a day; room per iteration "
                f"{cap['budget'][0]:g} agent-hours and {cap['budget'][1]:g} layers; an unestimated task "
                f"counts as {cap['default'][0]:g} h and {cap['default'][1]:g} layers (the median actuals)")
    return f"{said}; capacity {cap} open tasks per iteration"


def resequence(ranks):
    """New ranks for a list in its intended order, so that they rise along it.

    Keeps a longest rising run of the present ranks, and fills the others in between their kept
    neighbours (or by STEP after the last). Only where a gap is too narrow is the whole list
    renumbered by STEP. Returns {index: new rank} for the ranks that change.
    """
    n = len(ranks)
    # The longest strictly rising subsequence of the ranks that are set, by patience sorting.
    tails, back, prev = [], {}, {}
    for i, r in enumerate(ranks):
        if r is None:
            continue
        lo, hi = 0, len(tails)
        while lo < hi:
            mid = (lo + hi) // 2
            if ranks[tails[mid]] < r:
                lo = mid + 1
            else:
                hi = mid
        prev[i] = tails[lo - 1] if lo else None
        if lo == len(tails):
            tails.append(i)
        else:
            tails[lo] = i
    keep, i = set(), tails[-1] if tails else None
    while i is not None:
        keep.add(i)
        i = prev[i]
    new, i = {}, 0
    while i < n:
        if i in keep:
            i += 1
            continue
        j = i
        while j < n and j not in keep:
            j += 1
        low = ranks[i - 1] if i else 0
        if j == n:
            fill = [low + STEP * (k + 1) for k in range(j - i)]
        else:
            high = ranks[j]
            if high - low <= j - i:
                return {k: STEP * (k + 1) for k in range(n) if ranks[k] != STEP * (k + 1)}
            fill = [low + (high - low) * (k + 1) // (j - i + 1) for k in range(j - i)]
        for k, r in zip(range(i, j), fill):
            new[k] = r
        i = j
    return new


def set_kind(proj, item, kind):
    """Sets an item's Kind (one of `KINDS`)."""
    if not proj.get("kind"):
        sys.exit(f"schedule.py: the project has no {KIND!r} field (schedule.py check)")
    if kind not in proj["kinds"]:
        sys.exit(f"schedule.py: {kind!r} isn't an option of {KIND!r}: {', '.join(proj['kinds'])}")
    graphql("""mutation($p: ID!, $i: ID!, $f: ID!, $o: String!) { updateProjectV2ItemFieldValue(input:
      {projectId: $p, itemId: $i, fieldId: $f, value: {singleSelectOptionId: $o}}) { clientMutationId } }""",
            p=proj["id"], i=item, f=proj["kind"], o=proj["kinds"][kind])


def place_after(proj, item, after):
    graphql("""mutation($p: ID!, $i: ID!%s) { updateProjectV2ItemPosition(input:
      {projectId: $p, itemId: $i%s}) { clientMutationId } }""" % (
        (", $a: ID!", ", afterId: $a") if after else ("", "")),
            p=proj["id"], i=item, **({"a": after} if after else {}))


# How many field values one mutation sets (`set_values`).
BATCH = 20


def set_values(proj, values):
    """Sets many items' field values, `BATCH` to a request: `values` is a list of (item id, field id,
    value), the value as GraphQL text (`{number: 30}`, `{iterationId: "…"}`). One request per value,
    with a pause after each, made a re-rank of a hundred items take minutes (#1943)."""
    for k in range(0, len(values), BATCH):
        if k:
            time.sleep(max(0.0, BULK_PAUSE - PAUSE))
        graphql("mutation($p: ID!) { %s }" % " ".join(
            "m%d: updateProjectV2ItemFieldValue(input: {projectId: $p, itemId: %s, fieldId: %s, value: %s}) "
            "{ clientMutationId }" % (j, json.dumps(item), json.dumps(field), value)
            for j, (item, field, value) in enumerate(values[k:k + BATCH])), p=proj["id"])


def sync_ranks(proj, rows, unset=(), apply=True):
    """Makes the open issues' ranks rise along the dragged order; `unset` are issues whose rank to
    disregard (one just moved). Returns the ranks it changed, as {number: rank}. Without `apply` it
    writes nothing: `rows` and the result are then what a run with it would give."""
    changed, values = {}, []
    for k, rank in resequence([None if r["number"] in unset else r["rank"] for r in rows]).items():
        if rows[k]["rank"] != rank:
            values.append((rows[k]["item"], proj["rank"], "{number: %s}" % json.dumps(rank)))
            rows[k]["rank"] = changed[rows[k]["number"]] = rank
    if apply:
        set_values(proj, values)
    return changed


def derive(rows, per=PER_ITERATION):
    """Each open issue's iteration, from the schedule order: {number: index}, 0 for the current
    iteration. An index can pass the field's last iteration; `sync` adds iterations for it.

    `rows` are the open issues in schedule order, each with its `number`, `milestone`, `epic` and
    `blockers`. Tasks are walked in order: each takes the earliest iteration with room that is later
    than those of its blockers placed so far. `per` is the room: a number of tasks, or (`capacity`)
    {"budget": (hours, layers), "default": (hours, layers)}, where a task costs its `estimate` and
    `est_layers` (the default where unset) and an iteration has room while neither budget would be
    passed; an empty iteration takes any one task, so a task larger than a budget still lands. A blocker outside `rows` is ignored,
    and so is one not placed yet (later in the order), so an issue can land before its blocker
    (`conflicts` lists those). An epic takes no room: it goes in the iteration of its milestone's last
    task, or a blocker's outside the milestone if that is later, or, with no task there, the first one
    after its blockers. An epic's tasks are the issues of
    its milestone that aren't epics, as in `tools/typescript/src/dashboard_data.ts`'s progress of an epic.
    """
    inside = {r["number"]: r for r in rows}
    tasks = {}
    for r in rows:
        if not r["epic"] and r["milestone"]:
            tasks.setdefault(r["milestone"], []).append(r["number"])
    place, load = {}, {}

    def epic_place(r, seen):
        mine = tasks.get(r["milestone"]) if r["milestone"] else None
        if mine:
            placed = [place[t] for t in mine if t in place]
            if not placed:
                return None
            # A blocker outside the milestone holds the epic back to its own iteration (#1341):
            # an epic may share its blocker's iteration, as `conflicts` allows.
            at = max(placed)
            for b in r["blockers"]:
                if b not in inside or b in seen or b in mine:
                    continue
                bp = epic_place(inside[b], seen | {b}) if inside[b]["epic"] else place.get(b)
                if bp is not None:
                    at = max(at, bp)
            return at
        return after(r, seen)

    def after(r, seen):
        """The first iteration later than those of `r`'s blockers that are known."""
        low = 0
        for b in r["blockers"]:
            if b not in inside or b in seen:
                continue
            at = epic_place(inside[b], seen | {b}) if inside[b]["epic"] else place.get(b)
            if at is not None:
                low = max(low, at + 1)
        return low

    if isinstance(per, dict):
        budget = per["budget"]
        cost = lambda r: (r.get("estimate") or per["default"][0], r.get("est_layers") or per["default"][1])
    else:
        budget, cost = (per,), lambda r: (1,)
    for r in rows:
        if r["epic"]:
            continue
        at, c = after(r, {r["number"]}), cost(r)
        while at in load and any(l + x > b for l, x, b in zip(load[at], c, budget)):
            at += 1
        place[r["number"]] = at
        load[at] = tuple(l + x for l, x in zip(load.get(at, (0,) * len(c)), c))
    for r in rows:
        if r["epic"]:
            place[r["number"]] = epic_place(r, {r["number"]}) or 0
    return place


def conflicts(rows, place):
    """The (issue, blocker) pairs where an issue is placed before its blocker: in an earlier
    iteration, or for a task, in the same one. (An epic shares its last task's iteration.)"""
    inside = {r["number"]: r for r in rows}
    return [(r["number"], b) for r in rows for b in r["blockers"] if b in inside
            and (place[r["number"]] < place[b] or (place[r["number"]] == place[b] and not r["epic"]))]


def blocker_order(rows):
    """`rows` (open issues in schedule order) reordered so that each comes after its blockers among
    them, moving as little as it can: each issue ranked ahead of a blocker goes to just after its
    latest one, those held behind the same blocker keeping their order (a topological sort that
    always takes the earliest-ranked issue whose blockers are placed; a cycle's members keep their
    order among themselves).
    Returns (the new order, [(issue, the issue it now follows)] for those moved, in the new order)."""
    pos = {r["number"]: k for k, r in enumerate(rows)}
    waits = {r["number"]: {b for b in r["blockers"] if b in pos and b != r["number"]} for r in rows}

    def reach(n):
        seen, todo = set(), [n]
        while todo:
            for b in waits[todo.pop()] - seen:
                seen.add(b)
                todo.append(b)
        return seen
    # A blocker that waits, through others, on the issue itself is a cycle: its members keep their order.
    reaches = {n: reach(n) for n in waits}
    waits = {n: {b for b in bs if n not in reaches[b]} for n, bs in waits.items()}
    pending, done, out, moved, furthest = list(rows), set(), [], [], -1
    while pending:
        r = next((r for r in pending if waits[r["number"]] <= done), pending[0])
        pending.remove(r)
        if pos[r["number"]] < furthest:
            moved.append((r["number"], out[-1]["number"]))
        furthest = max(furthest, pos[r["number"]])
        done.add(r["number"])
        out.append(r)
    return out, moved


def fix_order(proj, rows, apply=True):
    """Moves each issue ranked ahead of a blocker to just after its latest one (`blocker_order`):
    with `apply`, in the project, an item at a time. Returns (the rows in the new order, the moves);
    pass both to `sync` (the moved issues as `unset`) to renumber once."""
    order, moved = blocker_order(rows)
    if apply:
        item = {r["number"]: r["item"] for r in rows}
        for n, after in moved:
            place_after(proj, item[n], item[after])
    return order, moved


def next_iterations(its, count):
    """`count` iterations after those in `its` (the field's iterations, all of them, by start),
    continuing their titles' numbering and dates."""
    last = its[-1]
    start = datetime.date.fromisoformat(last["start"])
    duration = last["duration"]
    m = re.fullmatch(r"(.*?)(\d+)", last["title"])
    prefix, number = (m.group(1), int(m.group(2))) if m else ("Iteration ", len(its))
    out = []
    for k in range(1, count + 1):
        start += datetime.timedelta(days=duration)
        out.append({"title": f"{prefix}{number + k}", "start": start.isoformat(), "duration": duration})
    return out


def add_iterations(proj, count):
    """Adds `count` iterations to the end of the Iteration field. The update replaces the field's
    whole configuration, so it sends every existing iteration with its id, which keeps the issues
    placed in it. Returns False, and changes nothing, if GitHub refuses."""
    its = proj["iterations"]
    every = sorted(its["completed"] + its["active"], key=lambda i: i["start"])
    new = next_iterations(every, count)
    literal = lambda i: "{%s}" % ", ".join(
        ([f"id: {json.dumps(i['id'])}"] if "id" in i else [])
        + [f"title: {json.dumps(i['title'])}", f"startDate: {json.dumps(i['start'])}", f"duration: {i['duration']}"])
    try:
        data = graphql("""mutation($f: ID!) { updateProjectV2Field(input: {fieldId: $f, iterationConfiguration: {
          startDate: %s, duration: %d, iterations: [%s]}}) { projectV2Field {
            ... on ProjectV2IterationField { configuration { duration %s } } } } }""" % (
            json.dumps(every[0]["start"]), its["duration"], ", ".join(literal(i) for i in every + new), ITERATIONS),
                       f=proj["iteration"])
    except SystemExit as e:
        print(f"schedule.py: couldn't add iterations: {e}", file=sys.stderr)
        return False
    proj["iterations"] = iterations_of(data["updateProjectV2Field"]["projectV2Field"]["configuration"])
    kept = {i["id"] for i in proj["iterations"]["active"] + proj["iterations"]["completed"]}
    lost = [i["title"] for i in every if i["id"] not in kept]
    if lost:
        print(f"schedule.py: GitHub gave new ids to {', '.join(lost)}; their issues lost them", file=sys.stderr)
    return True


def sync_iterations(proj, rows, per=None, apply=True):
    """Sets each open issue's Iteration to the one `derive` gives, adding iterations to the field if
    it needs more, or putting the overflow in the last one if GitHub won't add them. Writes only the
    issues whose iteration changes. Returns ({number: title} changed, the conflicts, the overflow).
    Without `apply` it writes nothing, and adds no iteration: the ones it would add are planned
    (`next_iterations`, kept in `proj["planned_iterations"]`) and the issues placed in them, so the
    dry run shows what a run with it would give; the overflow is only what GitHub refuses."""
    if not proj["iteration"]:
        sys.exit(f"schedule.py: the project has no {ITERATION!r} field")
    place = derive(rows, capacity(proj, per))
    needed = max(place.values(), default=-1) + 1
    overflow, planned = [], []
    if needed > len(proj["iterations"]["active"]) and proj["iterations"]["active"] and not apply:
        its = proj["iterations"]
        planned = [{**i, "id": None} for i in next_iterations(
            sorted(its["completed"] + its["active"], key=lambda i: i["start"]), needed - len(its["active"]))]
    elif needed > len(proj["iterations"]["active"]):
        if not proj["iterations"]["active"] or not (apply and add_iterations(proj, needed - len(proj["iterations"]["active"]))):
            last = len(proj["iterations"]["active"]) - 1
            if last < 0:
                sys.exit(f"schedule.py: the {ITERATION!r} field has no current or future iteration")
            overflow = sorted(n for n, at in place.items() if at > last)
            place = {n: min(at, last) for n, at in place.items()}
    proj["planned_iterations"] = planned
    active = proj["iterations"]["active"] + planned
    changed, values = {}, []
    for r in rows:
        it = active[place[r["number"]]]
        if it["id"] is None or r["iteration_id"] != it["id"]:  # None: a planned iteration
            values.append((r["item"], proj["iteration"], "{iterationId: %s}" % json.dumps(it["id"])))
            r.update(iteration=it["title"], iteration_id=it["id"], iteration_start=it["start"])
            changed[r["number"]] = it["title"]
    if apply:
        set_values(proj, values)
    return changed, conflicts(rows, place), overflow


def sync(proj, unset=(), per=None, apply=True, rows=None, order=None):
    """Brings Rank into step with the dragged order (`sync_ranks`), then derives the iterations from
    it (`sync_iterations`). Returns the ranks changed, as {number: rank}, then what
    `sync_iterations` returns. Without `apply` it writes nothing, and the result is the plan. `rows`
    are the open issues in schedule order, if the caller has read them; they are brought up to date.
    `order` (`weak_edge_order`'s), the same rows in the two-pass planner's order: the iterations are
    packed in it, and Rank still follows the dragged order."""
    rows = scheduled(proj) if rows is None else rows
    return (sync_ranks(proj, rows, unset, apply), *sync_iterations(proj, rows if order is None else order, per, apply))


WEAK_EDGES = "docs/weak_edges.json"
PLAN_TS = "tools/typescript/src/schedule.ts"
PLAN_KEYS = ("number", "title", "labels", "epic", "blockers", "estimate", "saves", "subs")


def weak_edge_order(proj, rows, edges=WEAK_EDGES, run=subprocess.run, spills="scratch/spill"):
    """The two-pass planner's order of `rows` (#3382; docs/PLANNING.md, "Two passes"): `schedule.ts
    plan --rows` on the rows read already, with `edges` the weak edges' file and `spills` the spill log
    whose `cross-conflict` entries add collisions (relative to the checkout; None for none). Returns (the rows,
    tasks by planned place and then the epics, which `derive` places by their milestone; the plan,
    `lib/plan.ts`'s `Planned` records by place). The order is idempotent: each item's key starts from
    its place in the dragged order, so a second sync gives the same order. Exits if the planner fails."""
    median = ((proj.get("actuals") or {}).get("median") or [None])[0]
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    with tempfile.TemporaryDirectory() as d:
        src, out = os.path.join(d, "rows.json"), os.path.join(d, "plan.json")
        with open(src, "w") as f:
            json.dump({"default_hours": median or 1, "rows": [{k: r.get(k) for k in PLAN_KEYS} for r in rows]}, f)
        spill_args = ["--spills", os.path.join(root, spills)] if spills else []
        done = run(["bun", os.path.join(root, PLAN_TS), "plan", "--rows", src, "--edges", os.path.join(root, edges),
                    *spill_args, "--json", out], capture_output=True, text=True)
        if done.returncode != 0:
            sys.exit(f"schedule.py: {PLAN_TS} plan failed: {(done.stderr or done.stdout).strip()}")
        with open(out) as f:
            planned = json.load(f)["plan"]
    place = {p["number"]: p["place"] for p in planned}
    order = sorted((r for r in rows if not r["epic"]), key=lambda r: place.get(r["number"], len(rows) + 1))
    return order + [r for r in rows if r["epic"]], planned


def describe_weak_edges(planned, far=5):
    """The lines `sync --weak-edges` prints: each task pass 2 moved `far` places or more from pass 1's
    order, with its reasons, then a count."""
    lines, moved = [], [p for p in planned if abs(p["place"] - p["first"]) >= far]
    for p in moved:
        arrow = f"up {p['first'] - p['place']}" if p["place"] < p["first"] else f"down {p['place'] - p['first']}"
        why = "; ".join(f"{a['kind']} {'+' if a['hours'] > 0 else ''}{a['hours']} h" for a in p["adjustments"])
        lines.append(f"#{p['number']}: packed at {p['place']}, {arrow} from pass 1 ({why or 'others moved'})")
    lines.append(f"weak edges: {sum(1 for p in planned if p['adjustments'])} tasks carry one; {len(moved)} moved "
                 f"{far} places or more; the iterations are packed in this order, Rank keeps the dragged one")
    return lines


def reset_plan(proj, rows, per=None, today=None):
    """What `sync --reset-iterations` would make of the Iteration field: (the new iterations, each
    issue's index among them, the capacity used). They are `RESET_DAYS` days each from `today`,
    titled `RESET_TITLE` and a number, as many as `derive` needs and at least `RESET_MIN`; they
    have no ids until GitHub makes them."""
    today = today or local_today()
    per = capacity(proj, per, RESET_DAYS)
    place = derive(rows, per)
    count = max(RESET_MIN, max(place.values(), default=-1) + 1)
    its = [{"title": f"{RESET_TITLE}{k + 1}", "start": (today + datetime.timedelta(days=RESET_DAYS * k)).isoformat(),
            "duration": RESET_DAYS} for k in range(count)]
    return its, place, per


def reset_iterations(proj, its):
    """Replaces the Iteration field's configuration with `its` (sent without ids, so GitHub makes new
    ones: every issue's old value goes, and the next `sync_iterations` writes them all). Returns
    False, and changes nothing, if GitHub refuses."""
    literal = lambda i: "{title: %s, startDate: %s, duration: %d}" % (
        json.dumps(i["title"]), json.dumps(i["start"]), i["duration"])
    try:
        data = graphql("""mutation($f: ID!) { updateProjectV2Field(input: {fieldId: $f, iterationConfiguration: {
          startDate: %s, duration: %d, iterations: [%s]}}) { projectV2Field {
            ... on ProjectV2IterationField { configuration { duration %s } } } } }""" % (
            json.dumps(its[0]["start"]), its[0]["duration"], ", ".join(literal(i) for i in its), ITERATIONS),
                       f=proj["iteration"])
    except SystemExit as e:
        print(f"schedule.py: couldn't rewrite the iterations: {e}", file=sys.stderr)
        return False
    proj["iterations"] = iterations_of(data["updateProjectV2Field"]["projectV2Field"]["configuration"])
    return True


def milestone_ends(rows, at):
    """Each milestone's last iteration over its open issues: {milestone: (start, title)}, where
    `at(row)` is a row's (start, title), or None when it has none."""
    out = {}
    for r in rows:
        if r["milestone"] and at(r):
            out[r["milestone"]] = max(out.get(r["milestone"], at(r)), at(r))
    return out


def report_reset(proj, rows, its, place, per):
    """Prints `sync --reset-iterations`'s plan: the measured rate, the open issues per iteration
    before and after, each milestone's last iteration before and after, and how many item values
    change."""
    print(describe_capacity(proj, per) + f" ({RESET_DAYS}-day iterations)")
    if isinstance(per, dict):
        unset = [r for r in rows if not r["epic"]]
        print(f"estimates: {sum(1 for r in unset if r.get('estimate'))} of {len(unset)} open tasks have "
              f"{ESTIMATE!r}, {sum(1 for r in unset if r.get('est_layers'))} have {EST_LAYERS!r}; "
              "the rest count as the medians")
    before = {}
    for r in rows:
        key = (r["iteration_start"] or "", r["iteration"] or "(none)")
        before[key] = before.get(key, 0) + 1
    print(f"before: {len(rows)} open issues in {len([k for k in before if k[0]])} iterations")
    for (start, title), n in sorted(before.items()):
        print(f"  {title} ({start or '-'}): {n}")
    after = {}
    for r in rows:
        after[place[r["number"]]] = after.get(place[r["number"]], 0) + 1
    print(f"after: {len(its)} iterations of {RESET_DAYS} day(s), {its[0]['start']} to {its[-1]['start']}")
    for k, it in enumerate(its):
        print(f"  {it['title']} ({it['start']}): {after.get(k, 0)}")
    old = milestone_ends(rows, lambda r: (r["iteration_start"], r["iteration"]) if r["iteration_start"] else None)
    new = milestone_ends(rows, lambda r: (its[place[r["number"]]]["start"], its[place[r["number"]]]["title"]))
    print("milestones' last iterations, before -> after:")
    for m in sorted(new, key=lambda m: (new[m], m)):
        was = f"{old[m][1]} ({old[m][0]})" if m in old else "-"
        print(f"  {m}: {was} -> {new[m][1]} ({new[m][0]})")
    print(f"{len(rows)} item values would change (every open issue: the old iterations' ids go)")


# ---- Actuals: what the work took, from the claim comments

def actuals(records, first_commit=None, created=None):
    """What an issue's work took, from its claim records (`parse_comment`, any order): {"hours": the
    agent-hours from each claim's start to its last hand-off, summed over the claims that were handed
    off (None if none was), "layers": how many pull requests its hand-offs named, all of them, once
    each (None if none)}. Claims are followed by `settle`'s rule: a claim that loses a race counts
    nothing; a release or revocation ends a claim, and a new claim begins a new span.

    A claim's span starts at the earlier of its comment and its first commit (agents often claim
    after much of the work): `first_commit(prs, branch)` gives that, the earliest authored commit of
    the PRs the claim handed off, else of the branch the claim names, or None. The start is clamped
    to no earlier than `created` (when the issue was filed, a datetime) and than the last span's end.
    Each span counts at most `ACTUAL_SPAN_CAP` hours."""
    hours, prs = 0.0, set()
    holder, spans, floor = None, 0, created

    def close():
        nonlocal hours, spans, floor
        if holder and holder["last"]:
            start = holder["at"]
            if first_commit:
                first = first_commit(sorted(holder["prs"]), holder["branch"])
                if first and first < start:
                    start = first
            if floor and start < floor:
                start = floor
            hours += min(ACTUAL_SPAN_CAP, max(0.0, (holder["last"] - start).total_seconds() / 3600))
            spans += 1
            floor = max(floor, holder["last"]) if floor else holder["last"]

    for r in sorted((r for r in records if r), key=lambda r: r["id"]):
        t, kind = r["at"], r["kind"]
        live = holder is not None and (holder["handed"] or holder["lease"] >= t)
        if kind == "claimed":
            if live and holder["agent"] != r["agent"]:
                continue
            if live and holder["agent"] == r["agent"] and not holder["handed"]:
                holder["lease"] = max(holder["lease"], r["lease"])  # a renewal, the same span
                continue
            close()
            holder = {"agent": r["agent"], "at": t, "lease": r["lease"], "handed": False, "last": None,
                      "prs": set(), "branch": r.get("branch")}
        elif kind == "heartbeat":
            if live and not holder["handed"] and holder["agent"] == r["agent"]:
                holder["lease"] = max(holder["lease"], r["lease"])
        elif kind in ("released", "revoked"):
            if holder is not None and r["agent"] in (None, holder["agent"]):
                close()
                holder = None
        elif kind == "handed off":
            prs.update(r["prs"])
            if live and r["agent"] in (None, holder["agent"]):
                holder["handed"], holder["last"] = True, t
                holder["prs"].update(r["prs"])
    close()
    return {"hours": round(hours, 1) if spans else None, "layers": len(prs) or None}


# An agent's own account of its hours, a line of a comment on the issue (#3129): `Actual: about 1 h against
# the 2 h estimate`, `**Actual hours (a469d9):** about 0.6 h more on #2913's rebase`. Each such line counts
# the work since the agent's last one: what the claim spans miss, a claim posted after the work (one
# squashed commit reads as minutes) and a rebase after the last hand-off.
# `Actual (h): 1.5` and `Actual hours: 1.5` need no unit; `Actual layers: 2` isn't hours.
STATED_HOURS = re.compile(r"^[\W_]*actual(?![^:\n]*layer)(?:(?P<unit> hours\b| \(h\))|\b)[^:\n]{0,40}:[\W_]*(?:about|roughly|~|≈)?\s*"
                          r"(?P<n>\d+(?:\.\d+)?)(?:\s*(?:h|hours?)\b|(?(unit)|(?!)))", re.I | re.M)


def stated_hours(thread):
    """The hours a thread's comments state (`STATED_HOURS`), the first such line of each comment, summed;
    None if none states any."""
    found = [float(m.group("n")) for c in (thread.get("comments") or ()) for m in [STATED_HOURS.search(c.get("body") or "")] if m]
    return round(sum(found), 1) if found else None


def pr_first_commits(numbers, batch=20):
    """Each pull request's earliest authored commit (a datetime), by number: its own commits, those
    not in its base, so a rebase or a merge of main brings in none of main's; the authored date
    survives a rebase. Batched, `READ_PAUSE` apart; a PR with no commits read is left out, and so is a
    number that names an issue (a comment that hands off "#N" may cite one), which `issueOrPullRequest`
    answers without the error `pullRequest` would raise for the whole batch."""
    out = {}
    numbers = sorted(set(numbers))
    for k in range(0, len(numbers), batch):
        if k:
            time.sleep(READ_PAUSE)
        part = numbers[k:k + batch]
        fields = " ".join(f"p{n}: issueOrPullRequest(number: {n}) {{ ... on PullRequest {{ commits(first: 100) {{ nodes {{ commit {{ authoredDate }} }} }} }} }}"
                          for n in part)
        data = graphql("query($o: String!, $r: String!) { repository(owner: $o, name: $r) { %s } }" % fields,
                       o=OWNER, r=REPO)["repository"]
        for n in part:
            dates = [parse_time(c["commit"]["authoredDate"])
                     for c in ((data.get(f"p{n}") or {}).get("commits") or {}).get("nodes", [])
                     if (c.get("commit") or {}).get("authoredDate")]
            if dates:
                out[n] = min(dates)
    return out


def branch_first_commit(branch):
    """The earliest authored commit on `branch` that main doesn't have (GitHub's compare), or None if
    the branch is gone or has none."""
    try:
        said = gh_read("api", f"repos/{OWNER}/{REPO}/compare/main...{branch}", "--jq",
                       "[.commits[].commit.author.date] | min // empty")
    except subprocess.CalledProcessError:
        return None
    time.sleep(READ_PAUSE)
    return parse_time(said.strip()) if said.strip() else None


def first_commit_finder(pr_first):
    """`actuals`' `first_commit`: the earliest of the PRs' first commits (`pr_first`, by number), else,
    for a claim whose PRs have none read, its branch's (`branch_first_commit`, asked once each)."""
    branches = {}

    def first(prs, branch):
        dates = [pr_first[n] for n in prs if n in pr_first]
        if dates:
            return min(dates)
        if not branch:
            return None
        if branch not in branches:
            branches[branch] = branch_first_commit(branch)
        return branches[branch]
    return first


def plan_actuals(rows, thread_of, first_commit=None):
    """The actuals to write: [(row, field name, value)] where `actuals` of a row's thread
    (`thread_of[number]`, with the issue's creation time), with `first_commit`, differs from its
    recorded value."""
    out = []
    for r in rows:
        thread = thread_of.get(r["number"]) or {}
        got = actuals(claim_records(thread), first_commit, parse_time(thread.get("created")))
        # The larger of the claims' spans and what the agents say they spent, so that rework after a
        # hand-off doesn't read as an over-estimate (#3129).
        said = stated_hours(thread)
        if said is not None and (got["hours"] is None or said > got["hours"]):
            got["hours"] = said
        for name, key, value in ((ACTUAL, "actual_h", got["hours"]), (ACTUAL_LAYERS, "actual_layers", got["layers"])):
            if value is not None and r.get(key) != value:
                out.append((r, name, value))
    return out


def closed_within(rows, days, now=None):
    """The non-epic issues of `rows` closed in the `days` days up to `now`."""
    now = now or utcnow()
    since = now - datetime.timedelta(days=days)
    return [r for r in rows if not r["epic"] and r["state"] != "OPEN" and r.get("closed")
            and since <= parse_time(r["closed"]) <= now]


def record_actuals(proj, rows, apply=False):
    """Computes `Actual (h)` and `Actual layers` for `rows` from their threads (read `threads`' batch
    at a time) and their PRs' first commits (`pr_first_commits`, a batch at a time; a claim's branch
    by REST where its PRs give none) and, with `apply`, writes those that change (`set_values`,
    paced). Returns the plan."""
    missing = [n for n in (ACTUAL, ACTUAL_LAYERS) if n not in proj["numbers"]]
    if missing:
        sys.exit(f"schedule.py: the project has no {' or '.join(map(repr, missing))} field (schedule.py setup)")
    thread_of = threads([r["number"] for r in rows]) if rows else {}
    handed = {n for t in thread_of.values() for rec in claim_records(t) if rec["kind"] == "handed off"
              for n in rec["prs"]}
    plan = plan_actuals(rows, thread_of, first_commit_finder(pr_first_commits(handed) if handed else {}))
    if apply:
        set_values(proj, [(r["item"], proj["numbers"][name], "{number: %s}" % json.dumps(value))
                          for r, name, value in plan])
        for r, name, value in plan:
            r[NUMBER_KEYS[name]] = value
    return plan


def spread(values):
    """(count, first quartile, median, third quartile) of a list of numbers; Nones for an empty list."""
    if not values:
        return 0, None, None, None
    if len(values) == 1:
        return 1, values[0], values[0], values[0]
    q1, q2, q3 = statistics.quantiles(values, n=4, method="inclusive")
    return len(values), q1, q2, q3


def calibration(rows):
    """A Markdown table of the actuals of `rows` (closed issues with them) by Kind and by milestone:
    for each group, how many, and the quartiles of hours and of layers."""
    fmt = lambda x: "-" if x is None else f"{x:.1f}".rstrip("0").rstrip(".")
    def group(title, key):
        out = [f"| {title} | issues | hours q1 | hours median | hours q3 | layers q1 | layers median | layers q3 |",
               "|---|---:|---:|---:|---:|---:|---:|---:|"]
        names = sorted({key(r) for r in rows}, key=lambda k: (k == "(none)", k))
        for name in names + ["all"]:
            mine = rows if name == "all" else [r for r in rows if key(r) == name]
            n, *h = spread([r["actual_h"] for r in mine if r.get("actual_h") is not None])
            _, *l = spread([r["actual_layers"] for r in mine if r.get("actual_layers") is not None])
            out.append(f"| {'**all**' if name == 'all' else name} | {len(mine)} | "
                       + " | ".join(fmt(x) for x in h + l) + " |")
        return out
    return "\n".join(group("Kind", lambda r: r.get("kind") or "(none)") + [""]
                     + group("Milestone", lambda r: r.get("milestone") or "(none)"))


# ---- Calibration: the half-daily cycle (docs/META_CYCLE.md)

# The planning log, where `calibrate` posts its table.
PLAN_LOG = 1340
# An issue whose actual ran more than this many times over its estimate, or under it, is flagged.
CALIBRATION_FLAG = 4
# Only a mark that starts a line counts: prose that quotes one in backticks is not a mark.
CALIBRATION_MARK = re.compile(r"^<!-- calibration (\{.*?\}) -->", re.M)


def calibration_summary(rows):
    """The medians `calibrate` compares between runs: {"issues", "hours", "layers", "kinds": {kind:
    [hours, layers]}} over `rows` (closed issues with actuals)."""
    med = lambda rs, key: (round(statistics.median(v), 2) if (v := [r[key] for r in rs if r.get(key) is not None])
                           else None)
    kinds = sorted({r.get("kind") or "(none)" for r in rows})
    return {"issues": len(rows), "hours": med(rows, "actual_h"), "layers": med(rows, "actual_layers"),
            "kinds": {k: [med(mine, "actual_h"), med(mine, "actual_layers")]
                      for k in kinds for mine in [[r for r in rows if (r.get("kind") or "(none)") == k]]}}


def last_calibration(comments):
    """The newest `calibrate` comment's summary and when it was posted, from a thread's comments
    (oldest first): ({...}, at), or (None, None) if none carries the mark."""
    for c in reversed(comments):
        for m in CALIBRATION_MARK.finditer(c["body"] or ""):
            try:
                summary = json.loads(m.group(1))
            except ValueError:
                continue
            if isinstance(summary, dict):
                return summary, c["at"]
    return None, None


def drift(old, new):
    """Lines saying how each median moved since `old` (a `calibration_summary`), or that there is no
    earlier one."""
    if not old:
        return ["No earlier calibration to compare with."]
    def move(name, a, b):
        if a is None or b is None:
            return f"{name}: {a if a is not None else '-'} -> {b if b is not None else '-'}"
        return f"{name}: {a:g} -> {b:g}" + (f" ({(b - a) / a:+.0%})" if a else "")
    out = [move("median hours", old.get("hours"), new["hours"]), move("median layers", old.get("layers"), new["layers"])]
    for k in sorted(set(new["kinds"]) | set(old.get("kinds") or {})):
        a, b = (old.get("kinds") or {}).get(k, [None, None]), new["kinds"].get(k, [None, None])
        if a != b:
            out.append(move(f"{k} median hours", a[0], b[0]) + "; " + move("layers", a[1], b[1]))
    return out


def misestimated(rows, factor=CALIBRATION_FLAG):
    """The issues of `rows` whose actual ran more than `factor` times over or under their estimate,
    in hours or in layers: [(number, "hours"|"layers", estimate, actual)]."""
    out = []
    for r in rows:
        for what, est, act in (("hours", "estimate", "actual_h"), ("layers", "est_layers", "actual_layers")):
            e, a = r.get(est), r.get(act)
            if e and a is not None and (a > factor * e or a * factor < e):
                out.append((r["number"], what, e, a))
    return out


def payback(row):
    """A row's payback in days, `Estimate (h)` over `Saves (h/day)`; None without both."""
    return row["estimate"] / row["saves"] if row.get("estimate") and row.get("saves") else None


def set_saves(proj, row, value):
    """Sets an open issue's `Saves (h/day)` (#2304): the agent-hours a day that the item, a meta one
    as a rule, would save once done, as the issue's measurements argue. Its payback is then
    `Estimate (h)` over it (`payback`). Returns the line to print."""
    if SAVES not in proj["numbers"]:
        sys.exit(f"schedule.py: the project has no {SAVES!r} field (schedule.py setup)")
    if value <= 0:
        sys.exit(f"schedule.py: {SAVES!r} is hours a day saved, above 0: not {value:g}")
    if row.get("pr") or row["state"] != "OPEN" or row["epic"]:
        sys.exit(f"schedule.py: #{row['number']} is " + ("a pull request" if row.get("pr") else "closed"
                 if row["state"] != "OPEN" else "an epic, which carries none") + f": no {SAVES!r}")
    set_values(proj, [(row["item"], proj["numbers"][SAVES], "{number: %s}" % json.dumps(value))])
    row["saves"] = value
    days = payback(row)
    return (f"#{row['number']}: {SAVES} {value:g}" + (f" (was {row['saves_was']:g})" if row.get("saves_was") is not None else "")
            + (f"; payback {days:.1f} days" + (f", within {PAYBACK_DAYS}: pull forward" if days <= PAYBACK_DAYS else "")
               if days is not None else f"; no payback until it has an {ESTIMATE!r}"))


def paybacks(rows):
    """Lines for the open items of `rows` with a payback (`payback`), soonest first, those within
    `PAYBACK_DAYS` marked to pull forward."""
    out = []
    for r in sorted((r for r in rows if payback(r) is not None), key=payback):
        d = payback(r)
        out.append(f"#{r['number']} ({r.get('kind') or 'no kind'}): {r['estimate']:g} h / {r['saves']:g} h a day "
                   f"saved = {d:.1f} days" + (f", pays back within {PAYBACK_DAYS}: pull forward" if d <= PAYBACK_DAYS else ""))
    return out


def kind_budget(rows):
    """A Markdown table of the estimated hours of the open tasks of `rows` by Kind, against the
    introspection:meta:feature budget (`KIND_BUDGET`)."""
    tasks = [r for r in rows if not r["epic"] and r["state"] == "OPEN"]
    hours = {k: sum(r.get("estimate") or 0 for r in tasks if r.get("kind") == k) for k in KIND_BUDGET}
    hours["(none)"] = sum(r.get("estimate") or 0 for r in tasks if r.get("kind") not in KIND_BUDGET)
    total = sum(hours.values()) or 1
    out = ["| Kind | open tasks | estimated hours | share | budget |", "|---|---:|---:|---:|---:|"]
    for k, h in hours.items():
        n = sum(1 for r in tasks if (r.get("kind") if r.get("kind") in KIND_BUDGET else "(none)") == k)
        out.append(f"| {k} | {n} | {h:g} | {h / total:.0%} | {str(KIND_BUDGET[k]) + '%' if k in KIND_BUDGET else '-'} |")
    return "\n".join(out)


def calibration_comment(rows, summary, old, old_at, flags, days, open_rows=()):
    """The `calibrate` comment for the planning log: the drift since `old` (posted at `old_at`), the
    flagged issues, the table (`calibration`), and the summary as a hidden mark for the next run."""
    since = f" since the last one ({old_at})" if old_at else ""
    lines = [f"**Calibration** (`schedule.py calibrate`): the actuals of the {len(rows)} issues closed in the "
             f"last {days:g} days.", "", f"Drift{since}:", ""] + [f"- {l}" for l in drift(old, summary)] + [""]
    if flags:
        lines += [f"Actual more than {CALIBRATION_FLAG}x over or under the estimate:", ""]
        lines += [f"- #{n}: {what} estimated {e:g}, actual {a:g}" for n, what, e, a in flags] + [""]
    else:
        lines += [f"No issue's actual ran more than {CALIBRATION_FLAG}x over or under its estimate.", ""]
    lines += [calibration(rows), ""]
    if open_rows:
        lines += ["Open work by Kind, against the 10:50:40 budget:", "", kind_budget(open_rows), ""]
        pay = paybacks(open_rows)
        lines += ([f"Payback (`{SAVES}`; pull forward within {PAYBACK_DAYS} days):", ""] + [f"- {l}" for l in pay] + [""]
                  if pay else [f"No open item records `{SAVES}` yet.", ""])
    lines += [f"<!-- calibration {json.dumps(summary, sort_keys=True)} -->"]
    return "\n".join(lines)


def calibrate(proj, days=ACTUAL_DAYS, apply=False):
    """The half-daily calibration (docs/META_CYCLE.md): records the actuals of the issues closed in the
    last `days` days (`record_actuals`), posts their table on the planning log with the drift since
    the last calibration and the issues whose actual ran `CALIBRATION_FLAG` times over or under their
    estimate, then re-packs the iterations at the new room (`sync`). Without `apply` it writes
    nothing and returns the comment it would post. Returns (the comment, the sync's result)."""
    recent = closed_within(items(proj), days)
    record_actuals(proj, recent, apply)
    measured = [r for r in recent if r.get("actual_h") is not None or r.get("actual_layers") is not None]
    log = threads([PLAN_LOG]).get(PLAN_LOG)
    if not log or not log["issue"]:
        sys.exit(f"schedule.py: can't read the planning log #{PLAN_LOG}")
    old, old_at = last_calibration(log["comments"])
    rows = scheduled(proj)
    body = calibration_comment(measured, calibration_summary(measured), old, old_at, misestimated(measured), days, rows)
    if apply:
        comment(log, body)
    return body, sync(proj, apply=apply, rows=rows)


# ---- Estimates, from a planning pass's table

def read_estimates(lines):
    """Estimates from TSV lines, `number<TAB>hours<TAB>layers<TAB>why` (blank lines, `#` comments and
    a `number` header skipped): ([(line number, issue, hours, layers, why)], [errors]). Each value
    must be on `SCALE`; an issue given twice must be given the same values."""
    out, errors, seen = [], [], {}
    for k, line in enumerate(lines, 1):
        line = line.rstrip("\n")
        if not line.strip() or line.lstrip().startswith("#") or line.split("\t")[0].strip().lower() == "number":
            continue
        cells = line.split("\t")
        if len(cells) < 3:
            errors.append(f"line {k}: want number, hours, layers and why, tab-separated: {line!r}")
            continue
        try:
            n = int(cells[0].strip().lstrip("#"))
            h, l = float(cells[1]), float(cells[2])
        except ValueError:
            errors.append(f"line {k}: not numbers: {line!r}")
            continue
        bad = [f"{name} {x:g}" for name, x in (("hours", h), ("layers", l)) if x not in SCALE]
        if bad:
            errors.append(f"line {k}: #{n}: {', '.join(bad)} not on the scale {', '.join(f'{x:g}' for x in SCALE)}")
            continue
        h, l = (int(x) if x == int(x) else x for x in (h, l))
        if n in seen and seen[n] != (h, l):
            errors.append(f"line {k}: #{n} given again with other values ({seen[n][0]:g} h, {seen[n][1]:g} layers before)")
            continue
        seen[n] = (h, l)
        out.append((k, n, h, l, "\t".join(cells[3:]).strip()))
    return out, errors


def plan_estimates(rows, estimates):
    """The values to write: [(row, field name, value)] where an estimate differs from the row's, and
    the problems: issues not in the project, closed, or epics (which carry none)."""
    by = {r["number"]: r for r in rows}
    out, problems, done = [], [], set()
    for k, n, h, l, _ in estimates:
        r = by.get(n)
        if r is None or r["state"] != "OPEN" or r["epic"]:
            problems.append(f"#{n}: " + ("not in the project" if r is None else "closed" if r["state"] != "OPEN"
                                         else "an epic, which carries no estimate"))
            continue
        if n in done:
            continue
        done.add(n)
        for name, key, value in ((ESTIMATE, "estimate", h), (EST_LAYERS, "est_layers", l)):
            if r.get(key) != value:
                out.append((r, name, value))
    return out, problems


def write_estimates(proj, plan):
    """Writes the planned estimates, `BATCH` to a request, paced (`set_values`)."""
    missing = [n for n in (ESTIMATE, EST_LAYERS) if n not in proj["numbers"]]
    if missing:
        sys.exit(f"schedule.py: the project has no {' or '.join(map(repr, missing))} field (schedule.py setup)")
    set_values(proj, [(r["item"], proj["numbers"][name], "{number: %s}" % json.dumps(value)) for r, name, value in plan])
    for r, name, value in plan:
        r[NUMBER_KEYS[name]] = value


def find(rows, number):
    for row in rows:
        if row["number"] == number:
            return row
    sys.exit(f"schedule.py: #{number} isn't in the project (schedule.py add {number})")


def last_item(proj):
    """The id of the project's last item in its manual order, or None if it has none."""
    nodes = graphql("""query($id: ID!) { node(id: $id) { ... on ProjectV2 {
      items(last: 1, orderBy: {field: POSITION, direction: ASC}) { nodes { id } } } } }""",
                    id=proj["id"])["node"]["items"]["nodes"]
    return nodes[0]["id"] if nodes else None


def add(proj, number, per=None, kind=None):
    known = item_rows(proj, [number]).get(number)
    if known:
        print(f"#{number} is already in the project")
        if kind:
            set_kind(proj, known["item"], kind)
        return None
    last = last_item(proj)
    issue = graphql("""query($o: String!, $r: String!, $n: Int!) { repository(owner: $o, name: $r) {
      issue(number: $n) { id } } }""", o=OWNER, r=REPO, n=number)["repository"]["issue"]
    item = graphql("""mutation($p: ID!, $c: ID!) { addProjectV2ItemById(input: {projectId: $p, contentId: $c})
      { item { id } } }""", p=proj["id"], c=issue["id"])["addProjectV2ItemById"]["item"]["id"]
    if last:
        place_after(proj, item, last)
    if kind:
        set_kind(proj, item, kind)
    return sync(proj, unset={number}, per=per)


def claim_state(row):
    """"review", "progress" or None: whether an issue is claimed, by its Status or by the older labels
    (which a migrated issue no longer carries). `row` has `labels`, and `queue` if it is in the project."""
    labels = row.get("labels") or ()
    if row.get("queue") == "review" or IN_REVIEW in labels:
        return "review"
    if row.get("queue") == "progress" or CLAIMED in labels:
        return "progress"
    return None


# Issue types that are never queue work (docs/PLANNING.md): reports against Julia, Rattle or our
# repaired build of Julia, kept in their own view, and standing logs. With no type set, the labels say
# the same.
NOT_WORK_TYPES = ("Upstream report", "Log")
UPSTREAM_LABELS = ("upstream-julia", "upstream-rattle", "patched-julia")


def not_work(row):
    """Whether an issue is never taken from the queue: type Upstream report or Log, or, with no type,
    an upstream label."""
    if row.get("type"):
        return row["type"] in NOT_WORK_TYPES
    return any(l in UPSTREAM_LABELS for l in row.get("labels") or ())


def parked(row):
    """"handoff", "float" or None: whether an item waits outside the queue. Its Status says so; or,
    with no Status at all (before the project gave it one), its `handoff` label (which wins) or
    `float` label. The labels are a lasting permission and Status the queue state, so a labelled item
    that triage put in Backlog (or anywhere else) stays there."""
    queue, labels = row.get("queue"), row.get("labels") or ()
    if queue in ("handoff", "float"):
        return queue
    if queue is None:
        if HANDOFF in labels:
            return "handoff"
        if FLOAT in labels:
            return "float"
    return None


def floating(row):
    """Whether an item is in Float: its Status, or its `float` label without `handoff` (the label
    outlasts a claim, whose Status is In Progress)."""
    labels = row.get("labels") or ()
    return row.get("queue") == "float" or (FLOAT in labels and HANDOFF not in labels and row.get("queue") != "handoff")


# An issue that waits on pull requests no blocked-by link can name (an open PR stack it builds on)
# carries the `waits-on` label and a body line "Waits on: #a, #b" (docs/PLANNING.md): `next` passes
# it over while any of them is open, and `sync` says so. The label keeps the bodies out of the
# whole-project read: only the labelled issues' bodies are read.
WAITS_ON = "waits-on"
WAITS_LINE = re.compile(r"(?im)^\s*\**waits on:?\**:?\s*(.*)$")


def waits_on_prs(body):
    """The numbers a body's "Waits on:" lines name."""
    return sorted({int(n) for line in WAITS_LINE.findall(body or "") for n in re.findall(r"#(\d+)", line)})


def waiting(rows):
    """The open issues of `rows` labelled `WAITS_ON` whose "Waits on:" line names an open pull request
    or issue: {number: [the open ones]}. Reads those issues' threads and the named items' states."""
    marked = [r["number"] for r in rows if r["state"] == "OPEN" and WAITS_ON in (r.get("labels") or ())]
    if not marked:
        return {}
    named = {n: waits_on_prs(t["body"]) for n, t in threads(marked).items()}
    states = threads(sorted({m for ms in named.values() for m in ms})) if any(named.values()) else {}
    out = {n: [m for m in ms if (states.get(m) or {}).get("state") == "OPEN"] for n, ms in named.items()}
    return {n: ms for n, ms in out.items() if ms}


def next_item(rows, kind=None, ready=False, skip=(), claimable=None):
    """The first open issue in schedule order that can start, of `kind` if given (META_CYCLE's Pick:
    a kind under its share takes its first item); or None. One that can start has its blockers closed,
    isn't an epic, isn't claimed, is work (`not_work`), and isn't in Handoff or Float (`parked`,
    `floating`). With `ready` (once the Status field has a
    Ready option), it must also be Ready and carry no `decision`. Issues in `skip` (those whose files
    overlap a live claim's, `overlapping`) are passed over, and with `claimable`, those a claimer of
    that kind may not take (`claimable_by`)."""
    for r in rows:
        if r["state"] != "OPEN" or r["epic"] or r["blockers"] or (kind is not None and r.get("kind") != kind):
            continue
        if r["number"] in skip or (claimable and not claimable_by(r, claimable)):
            continue
        if claim_state(r) or not_work(r) or parked(r) or floating(r):
            continue
        if ready and (r.get("queue") != "ready" or "decision" in (r.get("labels") or ())):
            continue
        return r
    return None


def next_items(rows, count, **options):
    """The first `count` issues `next_item` would offer, in schedule order (`options` as its)."""
    out, skip = [], set(options.pop("skip", ()))
    while len(out) < count:
        r = next_item(rows, skip=skip, **options)
        if r is None:
            break
        out.append(r)
        skip.add(r["number"])
    return out


# ---- The work queue: claims (docs/PLANNING.md, "The work queue")

def set_status(proj, item, state, closed=False):
    """Sets an item's Status to the option for queue state `state`. Done only with `closed`, for an
    issue that is already closed: the project's *Auto-close issue* workflow closes an open issue set
    to Done (the maintainer, 2026-12-24), and its *Item closed* workflow sets Done on its own."""
    if state == "done" and not closed:
        sys.exit("schedule.py: Done is set only on a closed issue (Auto-close issue would close an open one)")
    if not proj.get("status") or state not in proj["statuses"]:
        sys.exit(f"schedule.py: the project's {STATUS!r} field has no option for {' or '.join(QUEUE[state])}")
    graphql("""mutation($p: ID!, $i: ID!, $f: ID!, $o: String!) { updateProjectV2ItemFieldValue(input:
      {projectId: $p, itemId: $i, fieldId: $f, value: {singleSelectOptionId: $o}}) { clientMutationId } }""",
            p=proj["id"], i=item, f=proj["status"], o=proj["statuses"][state])


def set_agent(proj, item, agent):
    """Sets an item's Agent field to `agent`, or clears it if `agent` is empty."""
    if not proj.get("agent"):
        sys.exit(f"schedule.py: the project has no {AGENT!r} field (schedule.py setup creates it)")
    if agent:
        graphql("""mutation($p: ID!, $i: ID!, $f: ID!, $v: String!) { updateProjectV2ItemFieldValue(input:
          {projectId: $p, itemId: $i, fieldId: $f, value: {text: $v}}) { clientMutationId } }""",
                p=proj["id"], i=item, f=proj["agent"], v=agent)
    else:
        graphql("""mutation($p: ID!, $i: ID!, $f: ID!) { clearProjectV2ItemFieldValue(input:
          {projectId: $p, itemId: $i, fieldId: $f}) { clientMutationId } }""", p=proj["id"], i=item, f=proj["agent"])


LABEL_IDS = {}


def label_id(name):
    if name in LABEL_IDS:
        return LABEL_IDS[name]
    found = graphql("""query($o: String!, $r: String!, $l: String!) { repository(owner: $o, name: $r) {
      label(name: $l) { id } } }""", o=OWNER, r=REPO, l=name)["repository"]["label"]
    if not found:
        sys.exit(f"schedule.py: {OWNER}/{REPO} has no label {name!r}")
    LABEL_IDS[name] = found["id"]
    return found["id"]


def relabel(row, add=(), remove=()):
    """Adds the labels in `add` that `row`'s issue lacks, and removes those in `remove` it has."""
    labels = row.get("labels") or []
    for names, verb in (([n for n in add if n not in labels], "add"), ([n for n in remove if n in labels], "remove")):
        if not names:
            continue
        mutation = "addLabelsToLabelable" if verb == "add" else "removeLabelsFromLabelable"
        # `graphql` passes strings only, so the label ids go into the text.
        graphql("""mutation($s: ID!) { %s(input: {labelableId: $s, labelIds: %s}) { clientMutationId } }"""
                % (mutation, json.dumps([label_id(n) for n in names])), s=row["issue"])
        row["labels"] = [l for l in labels if l not in names] if verb == "remove" else labels + names
        labels = row["labels"]


def comment(row, body):
    """Posts `body` on `row`'s issue or pull request (its node id, `issue`); returns the comment's id."""
    data = graphql("""mutation($s: ID!, $b: String!) { addComment(input: {subjectId: $s, body: $b}) {
      commentEdge { node { databaseId } } } }""", s=row["issue"], b=body)
    return ((((data or {}).get("addComment") or {}).get("commentEdge") or {}).get("node") or {}).get("databaseId")


def open_row(proj, number):
    """The open issue or pull request `number` in the project."""
    row = item_row(proj, number)
    if row["state"] != "OPEN":
        sys.exit(f"schedule.py: #{number} is closed")
    return row


def claim_defaults(agent, branch, env=os.environ, current=None):
    """The agent and branch a claim names when the command line leaves them out (#3448: the claim-first
    rule as one call): the branch is the worktree's current branch, and the agent `$VERNE_AGENT`, else
    the `<login>/<ref>` of a branch named `<login>/<ref>/<name>`. Raises ValueError when neither can be
    told: on main, detached, or a branch of another shape."""
    if branch is None:
        branch = current() if current else subprocess.run(
            ["git", "branch", "--show-current"], capture_output=True, text=True).stdout.strip()
        if not branch or branch in ("main", "master"):
            raise ValueError("no --branch, and the worktree is on " + (branch or "a detached HEAD")
                             + ": make the layer's branch first (git switch -c <login>/<ref>/<name>)")
    if agent is None:
        agent = env.get("VERNE_AGENT") or None
        parts = branch.split("/")
        if agent is None and len(parts) >= 3 and all(parts[:3]):
            agent = "/".join(parts[:2])
        if agent is None:
            raise ValueError(f"no --agent: set VERNE_AGENT, or name the branch <login>/<ref>/<name> (it is {branch})")
    return agent, branch


def claim(proj, number, agent, branch, layers=None, session=None, force=False, paths=(), env=None,
          lease_hours=LEASE_HOURS, comment_only=False):
    """Claims issue `number` for the agent `agent` (`<login>/<ref>`, or a ref alone, taken as the
    account's), by the claim protocol (RFC #1459; docs/PLANNING.md "The work queue"):
      1. posts the claim comment (`claimed_comment`: the agent, a lease of `lease_hours`, the session
         URL, the branch, the planned layers, the `paths` it expects to change, the `env`);
      2. waits `CLAIM_WAIT` seconds and re-reads the issue's comments;
      3. settles the race (`settle`): if an earlier claim within its lease holds the issue, posts
         `**Released** (lost the race to ...)` and exits nonzero;
      4. having won, sets Status In progress and the Agent field, and removes the old claim labels
         (adds `status:in-progress` while labels mark claims), as far as the account can write the
         project: the claim comment is the record, and `sync` mirrors it.
    With `comment_only` (`proj` may be None) it skips the project: an account without project access
    claims by the comment alone. Refuses an issue another agent holds (by the comments, or by the
    Agent field) unless `force`, which first posts a `**Released**` for the holder. Warns (on stderr)
    if it isn't Ready, is blocked, or carries a `decision`. Returns the claim comment."""
    session = session or os.environ.get("CLAUDE_SESSION_URL")
    if not session:
        sys.exit("schedule.py claim: give the session URL (--session URL, --session none, or $CLAUDE_SESSION_URL)")
    me = identity(agent, None if "/" in agent else viewer_login())
    thread = threads([number])[number]
    if comment_only:
        row = thread
        handed, float_note = False, False
    else:
        if not proj.get("agent"):
            sys.exit(f"schedule.py: the project has no {AGENT!r} field (schedule.py setup creates it)")
        if "progress" not in proj["statuses"]:
            sys.exit(f"schedule.py: the project's {STATUS!r} field has no 'In progress' option")
        row = open_row(proj, number)
        labels = row["labels"]
        handed = row.get("queue") == "handoff" or HANDOFF in labels
        if row.get("pr") and row.get("author") != OWNER and not (handed or floating(row)):
            sys.exit(f"schedule.py claim: #{number} is {row.get('author')}'s pull request: an agent takes another "
                     "author's PR only in Handoff or Float (FLOW.md)")
        float_note = floating(row) and not handed
        if float_note:
            print(f"schedule.py claim: #{number} is in Float: keep it up to date (rebase, push), but never merge it, "
                  f"close it or add `{MERGEABLE}` (FLOW.md)", file=sys.stderr)
        holder = row["agent"] or ("another session" if claim_state(row) else None)
        if claim_state(row) and not same_agent(row["agent"], me) and not force:
            sys.exit(f"schedule.py claim: #{number} is claimed by {holder} ({row['status'] or CLAIMED}); "
                     "--force to take it over")
        if "ready" in proj["statuses"] and row["queue"] not in ("ready", "progress") and not (handed or floating(row)):
            print(f"schedule.py claim: #{number} isn't Ready (it is {row['status'] or 'without a Status'})",
                  file=sys.stderr)
        if row["blockers"]:
            print(f"schedule.py claim: #{number} is blocked by {' '.join(f'#{b}' for b in row['blockers'])}",
                  file=sys.stderr)
    if row.get("state", "OPEN") != "OPEN":
        sys.exit(f"schedule.py: #{number} is closed")
    if me.split("/")[0] != OWNER.lower() and claimable_of(row) != "any":
        print(f"schedule.py claim: #{number} isn't labelled `{CLAIM_ANY}` (it reads as {claimable_of(row)}): "
              "contributors' agents claim only those (#1459)", file=sys.stderr)
    if "decision" in row["labels"]:
        print(f"schedule.py claim: #{number} has an open `decision`", file=sys.stderr)
    before = settle(claim_records(thread), utcnow())["holder"]
    if before and before["agent"] != me:
        if not force:
            sys.exit(f"schedule.py claim: #{number} is claimed by `{before['agent']}` (its claim comment, lease until "
                     f"{'its hand-off' if before['handed'] else format_time(before['lease'])}); --force to take it over")
        comment(row, claim_line("released", before["agent"], reason=f"taken over by `{me}`"))
    now = utcnow()
    notes = (["- Float: kept up to date, not merged (FLOW.md)"] if float_note else []) + [
        f"A claim goes back to the queue when its lease ends with no commit or PR activity for {LEASE_HOURS} "
        "hours; `schedule.py heartbeat N` extends it (docs/PLANNING.md)."]
    body = claimed_comment(me, now + datetime.timedelta(hours=lease_hours), session, branch, layers, paths, env, notes)
    mine = comment(row, body)
    time.sleep(CLAIM_WAIT)
    records = claim_records(threads([number])[number])
    if mine is None or not any(r["id"] == mine for r in records):
        records.append(parse_comment(body, me.split("/")[0], mine if mine is not None else float("inf"), now))
    won = settle(records, utcnow())["holder"]
    if not won or won["agent"] != me or (mine is not None and won["id"] != mine):
        winner = won["agent"] if won else "an earlier claim"
        comment(row, claim_line("released", me, reason=f"lost the race to `{winner}`"))
        sys.exit(f"schedule.py claim: #{number}: lost the race to {winner}; pick again (schedule.py next)")
    if not comment_only:
        try:
            set_status(proj, row["item"], "progress")
            set_agent(proj, row["item"], agent_field(me))
            if labels_mark_claims(proj):
                relabel(row, add=[CLAIMED], remove=[IN_REVIEW])
            else:
                relabel(row, remove=[CLAIMED, IN_REVIEW])
        except SystemExit as e:
            print(f"schedule.py claim: claimed by comment, but couldn't set the project's fields ({e}); "
                  "the coordinator's `schedule.py sync` mirrors the claim", file=sys.stderr)
    return body


def heartbeat(number, agent, lease_hours=LEASE_HOURS):
    """Extends `agent`'s live claim on issue `number` by posting a `**Heartbeat**` with a lease of
    `lease_hours` from now. Refuses if the agent doesn't hold the issue: its claim was released or
    revoked, another agent's is earlier, or its lease is over (claim it again). Returns the comment."""
    me = identity(agent, None if "/" in agent else viewer_login())
    thread = threads([number])[number]
    if thread["state"] != "OPEN":
        sys.exit(f"schedule.py: #{number} is closed")
    held = settle(claim_records(thread), utcnow())
    holder = held["holder"]
    if not holder or holder["agent"] != me:
        why = (f"its lease ended {format_time(held['expired']['lease'])}" if held["expired"]
               and held["expired"]["agent"] == me else f"held by `{holder['agent']}`" if holder else "not claimed")
        sys.exit(f"schedule.py heartbeat: #{number} isn't held by `{me}` ({why}): claim it again")
    if holder["handed"]:
        sys.exit(f"schedule.py heartbeat: #{number} is handed off; its claim has no lease to extend")
    body = claim_line("heartbeat", me, lease=utcnow() + datetime.timedelta(hours=lease_hours))
    comment(thread, body)
    return body


def review(proj, number):
    """Marks a claimed issue's PR as up: Status In review once that option exists, and while labels
    mark claims, `status:ready-for-review` in place of `status:in-progress` (once they don't, both
    are removed)."""
    row = open_row(proj, number)
    if "review" in proj["statuses"]:
        set_status(proj, row["item"], "review")
    if labels_mark_claims(proj):
        relabel(row, add=[IN_REVIEW], remove=[CLAIMED])
    else:
        relabel(row, remove=[CLAIMED, IN_REVIEW])


def release(proj, number, reason=None, agent=None, requeue=False):
    """Gives a claim back: Agent cleared, the claim labels removed, and a `**Released**` comment naming
    the agent (`agent`, else the Agent field's), with `reason` if given. Work not yet reviewed goes
    back to the queue: Status Ready (Backlog, today's Todo, before Ready exists; Float for an item in
    Float, so that it doesn't become Ready to merge). An item that is In review or Done keeps its
    Status: its work is up, and letting go of the claim doesn't offer it to the next agent. `requeue`
    sends an In review item back to the queue all the same, for work whose PR was abandoned."""
    row = open_row(proj, number)
    back = "ready" if "ready" in proj["statuses"] else "backlog"
    if floating(row) and "float" in proj["statuses"]:
        back = "float"
    if row.get("queue") == "done" or (row.get("queue") == "review" and not requeue):
        back = None
    if back:
        set_status(proj, row["item"], back)
    if proj.get("agent") and row["agent"]:
        set_agent(proj, row["item"], None)
    relabel(row, remove=[CLAIMED, IN_REVIEW])
    who = agent or row["agent"]
    comment(row, claim_line("released", identity(who) if who else None, reason=reason))


# ---- Claim comments: the claim record every participant can write (RFC #1459; docs/PLANNING.md)
#
# A claim's truth is a structured comment on the issue, which anyone with repository write can post;
# the project's Status and Agent fields mirror the comments (`sync`). The forms, one parser and one
# emitter for each (`parse_comment`; `claimed_comment`, `claim_line`):
#
#   **Claimed** by `<login>/<ref>` · lease until 2026-12-26T18:00Z
#   - session: <session URL, or none>
#   - branch: <branch>
#   - layers: <the planned layers>
#   - paths: <files or directories it expects to change, comma-separated>
#   - env: <where it runs>
#   **Heartbeat** by `<login>/<ref>` · lease until <time>      the holder's lease, extended
#   **Released** `<login>/<ref>` (<reason>)                    the claim is given back
#   **Handed off** #A, #B by `<login>/<ref>`                   the work is in those PRs
#   **Redirect** to `<login>/<ref>`: <what to change>          the coordinator's, read at layer boundaries
#   **Revoked** `<login>/<ref>` (<reason>)                     the coordinator ends the claim
#
# The claims posted before #1459 still parse: "**Claimed** by agent `a469d9`: <URL>" (with "- Branch:"
# and "- Layers:" lines), the hand-written "**Claimed by an agent** of session a469d9", and
# "**Released**: the claim by agent `a469d9` ...". Their agent is the comment author's login and the
# ref, and a claim with no lease line has the default, `LEASE_HOURS` from its posting.

# Seconds `claim` waits after posting before it re-reads the comments to settle a race.
CLAIM_WAIT = 5.0
# Seconds between the batches of a bulk read (`threads`), under GitHub's rate limits.
READ_PAUSE = 1.0
# Who may claim a Ready item (#1459): the project's single-select Claimable field, mirrored as a label
# so that accounts without project access can read and set it. `any`: any agent, a contributor's
# included; `maintainer`: the maintainer's agents, on any machine; `local`: the coordinator's pool on
# this machine. An item with neither reads as `maintainer` (GitHub's fields have no default).
CLAIMABLE = ("any", "maintainer", "local")
CLAIMABLE_DEFAULT = "maintainer"
CLAIM_LABELS = {v: f"claim:{v}" for v in CLAIMABLE}
CLAIM_ANY = CLAIM_LABELS["any"]
# What `setup` creates: each value's label (color, description: GitHub allows 100 characters) and its
# field option (color, description).
CLAIMABLE_SPEC = {
    "any": ("0e8a16", "Any agent may claim it, a contributor's included (RFC #1459)", "GREEN"),
    "maintainer": ("fbca04", "Only the maintainer's agents may claim it, on any machine (the default; RFC #1459)",
                   "YELLOW"),
    "local": ("d93f0b", "Only the coordinator's own agents, on the maintainer's machine, may claim it (RFC #1459)",
              "RED"),
}
CLAIM_HEAD = re.compile(r"^\s*\*\*(Claimed|Heartbeat|Released|Handed off|Redirect|Revoked)\b", re.I)
# An agent's identity in backticks: `<login>/<ref>` (a branch, with two slashes, isn't one).
IDENTITY = re.compile(r"`([A-Za-z0-9][A-Za-z0-9-]*)/([A-Za-z0-9][A-Za-z0-9._-]*)`")
LEASE_TEXT = re.compile(r"\blease until\s+(\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d))")
FIELD_LINE = re.compile(r"^\s*[-*]\s*(session|branch|layers|paths|env)\s*:\s*(.*?)\s*$", re.I)
URL = re.compile(r"https?://[^\s)>]+")


def local_today():
    """Today's date where this runs (the maintainer's day, not UTC's). Tests replace this function."""
    return datetime.date.today()


def utcnow():
    """The time now, in UTC. Tests replace this function."""
    return datetime.datetime.now(datetime.timezone.utc)


def parse_time(text):
    return datetime.datetime.fromisoformat(text.replace("Z", "+00:00")) if text else None


def format_time(t):
    """A time as a claim comment writes it: UTC, to the minute."""
    return t.astimezone(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%MZ")


VIEWER = {}


def viewer_login():
    """The login of the account `gh` runs as."""
    if "login" not in VIEWER:
        VIEWER["login"] = graphql("query { viewer { login } }")["viewer"]["login"]
    return VIEWER["login"]


def identity(agent, login=None):
    """An agent's identity, `<login>/<ref>` in lower case, from a whole identity or a ref alone, which
    is `login`'s (by default the project owner's: the Agent field holds the owner's agents' refs
    alone)."""
    agent = agent.strip().strip("`")
    return (agent if "/" in agent else f"{login or OWNER}/{agent}").lower()


def agent_field(ident):
    """The Agent field's value for an identity: the ref alone for the owner's agents (as before #1459),
    the whole identity for anyone else's."""
    login, _, ref = ident.partition("/")
    return ref if login == OWNER.lower() and ref else ident


def same_agent(field, ident):
    """Whether an Agent field's value names the agent `ident`."""
    return bool(field) and bool(ident) and identity(field) == ident


def unquote(text):
    text = text.strip()
    return text[1:-1].strip() if len(text) > 1 and text[0] == text[-1] == "`" and text.count("`") == 2 else text


def flat(text):
    return " ".join(str(text).split())


def parse_comment(body, author=None, id=None, at=None):
    """A claim comment as a record, or None for any other comment. `author` is the comment's author's
    login, `id` its id (which orders comments) and `at` when it was posted (a datetime). The record:
      kind     "claimed", "heartbeat", "released", "handed off", "redirect" or "revoked";
      agent    the identity it is about (`identity`); for an old form, the author's login and the ref
               it names; None for a release or revocation that names none (it ends whatever claim
               holds the issue), the author alone for a claim that names none;
      lease    a claim's or heartbeat's lease end (a datetime): the one written, or `LEASE_HOURS`
               after `at`;
      session, branch, layers, env   a claim's lines (session None for "none"); paths a list;
      prs      a hand-off's PR numbers; reason a release's or revocation's; text a redirect's;
      id, at, author                 as given."""
    head = CLAIM_HEAD.match(body or "")
    if not head:
        return None
    kind = head.group(1).lower()
    lines = body.strip().splitlines()
    first = lines[0]
    found = IDENTITY.search(first)
    if found:
        agent, rest = f"{found.group(1)}/{found.group(2)}".lower(), first[found.end():]
    else:
        old = CLAIM_REF.search(first)
        agent = identity(old.group(1), author) if old else (author.lower() if author and kind == "claimed" else None)
        rest = first[head.end():]
    lease = LEASE_TEXT.search(first)
    rec = {"kind": kind, "agent": agent, "id": id, "at": at, "author": author,
           "lease": parse_time(lease.group(1)) if lease else None, "session": None, "branch": None,
           "layers": None, "paths": [], "env": None, "prs": [], "reason": None, "text": None}
    if kind in ("claimed", "heartbeat") and rec["lease"] is None and at is not None:
        rec["lease"] = at + datetime.timedelta(hours=LEASE_HOURS)
    if kind == "claimed":
        said_session = False
        for line in lines[1:]:
            field = FIELD_LINE.match(line)
            if not field:
                continue
            key, value = field.group(1).lower(), unquote(field.group(2))
            said_session |= key == "session"
            if key == "paths":
                rec["paths"] = [p for p in (unquote(q) for q in re.split(r"[,\s]+", value)) if p]
            elif key == "session":
                rec["session"] = None if value.lower() in ("", "none") else value
            else:
                rec[key] = value or None
        if not said_session:  # an old claim: the URL is on its first line
            url = URL.search(first)
            rec["session"] = url.group(0).rstrip(".,;:") if url else None
    elif kind in ("released", "revoked"):
        reason = re.match(r"\s*\((.*)\)", rest) if found else None
        rec["reason"] = reason.group(1) if reason else None
    elif kind == "handed off":
        rec["prs"] = [int(n) for n in re.findall(r"#(\d+)", first)]
    elif kind == "redirect":
        rec["text"] = "\n".join([rest.lstrip(" :")] + lines[1:]).strip() or None
    return rec


def claimed_comment(agent, lease, session=None, branch=None, layers=None, paths=(), env=None, notes=()):
    """The `**Claimed**` comment of `agent` (an identity) with its lease end (a datetime) and lines;
    `notes` are lines for people, after a blank line, which the parser ignores."""
    lines = [f"**Claimed** by `{agent}` · lease until {format_time(lease)}", f"- session: {session or 'none'}"]
    if branch:
        lines.append(f"- branch: {branch}")
    if layers:
        lines.append(f"- layers: {flat(layers)}")
    if paths:
        lines.append(f"- paths: {', '.join(paths)}")
    if env:
        lines.append(f"- env: {flat(env)}")
    return "\n".join(lines + ([""] + list(notes) if notes else []))


def claim_line(kind, agent, lease=None, reason=None, prs=(), text=None):
    """A one-line claim comment: "heartbeat" (with its `lease` end), "released" or "revoked" (with a
    `reason`, if any; a release of no agent ends whatever claim holds the issue), "handed off" (its
    `prs`; with no agent, it hands off whatever claim holds the issue: `tools/shell/handoff.sh` without
    an agent) or "redirect" (its `text`, which may run on to more lines)."""
    if kind == "heartbeat":
        return f"**Heartbeat** by `{agent}` · lease until {format_time(lease)}"
    if kind in ("released", "revoked"):
        return (f"**{kind.capitalize()}**" + (f" `{agent}`" if agent else "")
                + (f" ({flat(reason)})" if reason else ""))
    if kind == "handed off":
        return f"**Handed off** {', '.join(f'#{n}' for n in prs)}" + (f" by `{agent}`" if agent else "")
    if kind == "redirect":
        return f"**Redirect** to `{agent}`: {text.strip()}"
    raise ValueError(kind)


def settle(records, now):
    """Who holds an issue, from its claim records (`parse_comment`, any order), at `now`, by the race
    rule: the earliest unreleased claim within its lease wins, ties broken by comment id. Read in id
    order, a claim posted while another agent's is live (within its lease, or handed off) loses for
    good; a claim by the holder itself renews it; a heartbeat by the holder while its claim is live
    extends the lease; a release or revocation naming the holder (or naming no one) ends it; a hand-off
    by the holder makes it lease-free until it is released. Every claimer runs the same rule on the
    same comments, so no lock is needed. Returns:
      holder     the live claim (its record, with `handed` and its `prs`), or None;
      expired    the claim that would hold it but whose lease is over at `now`, or None;
      ended      the release or revocation that ended the last claim (with `of`, the agent), or None;
      losers     the claims that lost a race;
      redirects  the redirects addressed to the holder since its claim."""
    holder, ended, losers, redirects = None, None, [], []
    for r in sorted((r for r in records if r), key=lambda r: r["id"]):
        t, kind = r["at"], r["kind"]
        live = holder is not None and (holder["handed"] or holder["lease"] >= t)
        if kind == "claimed":
            if live and holder["agent"] != r["agent"]:
                losers.append(r)
                continue
            holder, ended, redirects = dict(r, handed=False, prs=[]), None, []
        elif kind == "heartbeat":
            if live and not holder["handed"] and holder["agent"] == r["agent"]:
                holder["lease"] = max(holder["lease"], r["lease"])
        elif kind in ("released", "revoked"):
            if holder is not None and r["agent"] in (None, holder["agent"]):
                holder, ended = None, dict(r, of=holder["agent"])
        elif kind == "handed off":
            if live and r["agent"] in (None, holder["agent"]):
                holder["handed"], holder["prs"] = True, r["prs"]
        elif kind == "redirect" and holder is not None and r["agent"] == holder["agent"]:
            redirects.append(r)
    if holder is not None and not holder["handed"] and holder["lease"] < now:
        return {"holder": None, "expired": holder, "ended": None, "losers": losers, "redirects": redirects}
    return {"holder": holder, "expired": None, "ended": ended, "losers": losers, "redirects": redirects}


def claim_records(thread):
    """The claim records of a thread's comments (`threads`)."""
    out = []
    for c in thread.get("comments") or ():
        r = parse_comment(c["body"], c.get("author"), c["id"], parse_time(c["at"]))
        if r:
            out.append(r)
    return out


# Paths a claim or an issue names: under the repository's top-level directories, or its top-level
# files. A path inside a URL isn't taken (it follows a slash).
PATH_TEXT = re.compile(r"(?<![\w./-])((?:crates|tools|docs|tests|adr|strategies|variants|bazel|build)/[\w./*-]*[\w*]"
                       r"|(?:AGENTS|CLAUDE|CONTRIBUTING|FLOW|README|STYLE)\.md|MODULE\.bazel(?:\.lock)?"
                       r"|BUILD\.bazel)(?![\w/-])")
# The files an `area:*` label stands for, for an issue that names none: broad, so that a guess errs
# toward an overlap (docs/PLANNING.md#domains has the areas). Crates go by name (`crate_dirs` finds
# them, #778), and the other paths as they are.
AREA_CRATES = {
    "area:syntax": ("lexer", "syntax", "ast"), "area:types": ("types",), "area:eval": ("eval", "dispatch"),
    "area:heap": ("eval", "types"), "area:lower": ("lower", "ir"), "area:base": ("base",), "area:cli": ("cli",),
    "area:testing": ("check", "expect", "testkit", "testfiles", "corpus", "bench"),
    "area:math": ("nat", "bigint", "bigfloat"), "area:proofs": ("prove", "facts"),
    "area:rattle-libs": ("facts", "check", "prove", "show", "expect", "testkit", "testfiles", "corpus", "bench",
                         "normalize", "numtext", "utf8"),
}
AREA_DIRS = {
    "area:testing": ("tests",), "area:proofs": ("tools/python", "tests/mutants"),
    # Tracked paths only (#1529): `build/` and `MODULE.bazel.lock` are git-ignored, so no handed-over change
    # touches them, and a checkout that Bazel hasn't built has neither.
    "area:tools": ("tools", "bazel", "BUILD.bazel", "MODULE.bazel"),
    "area:docs": ("docs", "adr", "strategies", "AGENTS.md", "CONTRIBUTING.md", "FLOW.md", "README.md", "STYLE.md"),
}


@functools.lru_cache(maxsize=None)
def crate_scopes():
    """Every crate's directory, longest first."""
    import crate_dirs
    return tuple(sorted((str(p) for p in crate_dirs.crate_dirs().values()), key=len, reverse=True))


def area_paths(label):
    """The paths an `area:*` label stands for: its crates' directories and its other paths."""
    import crate_dirs
    return [str(crate_dirs.crate_path(n)) for n in AREA_CRATES.get(label, ())] + list(AREA_DIRS.get(label, ()))


def scope_of(path):
    """What a path stands for when overlaps are checked: the directory of the crate it is in, else the
    path itself, cut before any glob."""
    parts = [p for p in path.strip().strip("`").strip("/").split("/") if p]
    for k, p in enumerate(parts):
        if "*" in p:
            parts = parts[:k]
            break
    path = "/".join(parts)
    return next((d for d in crate_scopes() if path == d or path.startswith(d + "/")), path)


def footprint(paths):
    """The scopes (`scope_of`) of some paths, as a set."""
    return {s for s in map(scope_of, paths) if s}


def item_footprint(body, labels):
    """An issue's footprint: the paths its body names, or if it names none, those of its `area:*`
    labels (`area_paths`); empty if it has neither, and then it overlaps nothing."""
    paths = PATH_TEXT.findall(body or "")
    return footprint(paths or [p for label in labels or () for p in area_paths(label)])


def overlap(a, b):
    """Whether two footprints share a scope, or one holds the other's."""
    return any(x == y or x.startswith(y + "/") or y.startswith(x + "/") for x in a for y in b)


# The overlap rule (#1991, adopted provisionally on 2026-12-25). Judging by whole crate and every live
# claim left 1 of 20 Ready items startable while 51 of 64 claims were stacks waiting to merge, and
# wasn't being followed; two days without it cost about 7% of agent-hours in conflict repair.
CRATE_CAP = 2
EXCLUSIVE = "claim:exclusive"


def live_claims(threads_by_number, now):
    """Each thread's settled claims (`settle`), by number, for the threads with a claim comment, with
    `scope`: the footprint of its live (or expired) claim, from the claim's `paths`, or if it gives
    none, the issue's own (`item_footprint`); and `exclusive`: whether its issue is labelled
    `claim:exclusive`."""
    out = {}
    for n, thread in threads_by_number.items():
        records = claim_records(thread)
        if not records:
            continue
        s = settle(records, now)
        held = s["holder"] or s["expired"]
        s["scope"] = ((footprint(held["paths"]) if held else set())
                      or item_footprint(thread.get("body"), thread.get("labels")))
        s["exclusive"] = EXCLUSIVE in (thread.get("labels") or ())
        out[n] = s
    return out


def holding(claims):
    """The claims of `live_claims` that hold their paths: those In Progress. A handed-off claim holds
    nothing: its work waits to merge, keeping others out makes it conflict no less, and whoever
    builds beside it rebases when it lands, as at every merge."""
    return {n: s for n, s in claims.items() if s["holder"] and not s["holder"].get("handed")}


def overlapping(scopes, claims, exclusive=()):
    """The issues of `scopes` ({number: footprint}) that the overlap rule holds back, each with the
    other issues whose claims In Progress (`holding`, of `claims` from `live_claims`) do so:
    {number: [claimed numbers]}. A scope that is a crate is full with `CRATE_CAP` such claims; any
    other path (a file or directory outside the crates) with one; and a crate with one where that
    claim is exclusive, or where the issue itself is (its number is in `exclusive`)."""
    held, crates = holding(claims), set(crate_scopes())
    out = {}
    for n, scope in scopes.items():
        hits = set()
        for x in scope:
            on = [m for m, s in held.items() if m != n and overlap({x}, s["scope"])]
            alone = n in exclusive or any(held[m].get("exclusive") for m in on)
            if len(on) >= (CRATE_CAP if x in crates and not alone else 1):
                hits.update(on)
        if hits:
            out[n] = sorted(hits)
    return out


def overlap_pairs(scopes, claims, exclusive=()):
    """The pairs (a, b) for `audit`: a Ready issue of `scopes` that the overlap rule holds back and a
    claim In Progress that does so (`overlapping`), or a claim In Progress with another where they
    are more than the rule allows together (a third in a crate, a second on a path outside one or
    beside an exclusive claim; a < b)."""
    pairs = {(n, m) for n, ms in overlapping(scopes, claims, exclusive).items() for m in ms}
    held = holding(claims)
    among = overlapping({n: s["scope"] for n, s in held.items()}, claims,
                        {n for n, s in held.items() if s.get("exclusive")})
    pairs |= {(min(a, b), max(a, b)) for a, bs in among.items() for b in bs}
    return sorted(pairs)


def claim_labels(row):
    """The Claimable values that `row`'s `claim:*` labels give, in `CLAIMABLE`'s order."""
    labels = row.get("labels") or ()
    return [v for v in CLAIMABLE if CLAIM_LABELS[v] in labels]


def claimable_of(row):
    """Who may claim an item (`CLAIMABLE`; #1459): its `claim:*` label, which wins, since contributors
    can set labels but not the project's fields; else its Claimable field; else `CLAIMABLE_DEFAULT`.
    With more than one label, the narrowest (`local` before `maintainer` before `any`)."""
    labels = claim_labels(row)
    if labels:
        return labels[-1]
    return row.get("claimable") if row.get("claimable") in CLAIMABLE else CLAIMABLE_DEFAULT


def claimable_by(row, who):
    """Whether an item may be taken by a claimer of kind `who` (`CLAIMABLE`; #1459), by its value
    (`claimable_of`: the label, else the field, else `maintainer`): "any" (anyone's agent, a
    contributor's included) takes only `any` items; "maintainer" (the maintainer's agents, on any
    machine) anything but `local` ones; "local" (the coordinator's pool) anything."""
    value = claimable_of(row)
    if who == "any":
        return value == "any"
    if who == "maintainer":
        return value != "local"
    return True


def claimable_drift(row):
    """How an item's `claim:*` label and Claimable field are out of step, or None: "labels" (more than
    one label), "differ" (a label and a field that disagree), "no field" (a label, no field), "no
    label" (a field, no label), or "neither"."""
    labels, field = claim_labels(row), row.get("claimable") if row.get("claimable") in CLAIMABLE else None
    if len(labels) > 1:
        return "labels"
    if labels and field:
        return None if labels[0] == field else "differ"
    if labels:
        return "no field"
    return "no label" if field else "neither"


def plan_claimable_sync(rows):
    """What `sync` changes to keep the `claim:*` labels and the Claimable field in step, without
    changing it. The label wins when they disagree, since contributors can set labels but not the
    project's fields; a field with no label gets its label, so that accounts without project access
    see it. An item with neither is left alone (it reads as `maintainer`: a plan step sets it), and so
    is one with two labels (`audit` lists it). `rows` are the project's issues (`items`). Returns
    [{number, item, issue, field, add, why}]: the field value to set (or None), the label to add (or
    None)."""
    out = []
    for r in rows:
        if r.get("state", "OPEN") != "OPEN" or not r.get("item") or r.get("pr"):
            continue
        drift = claimable_drift(r)
        if drift in ("differ", "no field"):
            label = claim_labels(r)[0]
            out.append({"number": r["number"], "item": r["item"], "issue": r.get("issue"), "field": label,
                        "add": None, "why": f"labelled {CLAIM_LABELS[label]}"})
        elif drift == "no label":
            out.append({"number": r["number"], "item": r["item"], "issue": r.get("issue"), "field": None,
                        "add": CLAIM_LABELS[r["claimable"]], "why": f"{CLAIMABLE_FIELD} {r['claimable']}"})
    return out


def set_claimable(proj, item, value):
    """Sets an item's Claimable field to `value` (`CLAIMABLE`)."""
    if not proj.get("claimable") or value not in proj["claimables"]:
        sys.exit(f"schedule.py: the project's {CLAIMABLE_FIELD!r} field has no option {value!r} "
                 "(schedule.py setup creates it)")
    graphql("""mutation($p: ID!, $i: ID!, $f: ID!, $o: String!) { updateProjectV2ItemFieldValue(input:
      {projectId: $p, itemId: $i, fieldId: $f, value: {singleSelectOptionId: $o}}) { clientMutationId } }""",
            p=proj["id"], i=item, f=proj["claimable"], o=proj["claimables"][value])


def sync_claimable(proj, apply=False, rows=None):
    """Keeps the `claim:*` labels and the Claimable field in step (`plan_claimable_sync`): prints the
    changes, and with `apply` makes them. Returns the plan."""
    if not proj.get("claimable"):
        print(f"   -  no {CLAIMABLE_FIELD!r} field: schedule.py setup creates it and the claim:* labels")
        return []
    rows = items(proj) if rows is None else rows
    plan = plan_claimable_sync(rows)
    by_number = {r["number"]: r for r in rows}
    for c in plan:
        r = by_number[c["number"]]
        print(f"#{c['number']}: " + (f"{CLAIMABLE_FIELD} {r.get('claimable') or '(none)'} -> {c['field']}"
                                     if c["field"] else f"add label {c['add']}") + f"  ({c['why']})")
    print(f"{len(plan):4}  claimable changes" + ("" if apply else " (a dry run: --apply makes them)"))
    if apply:
        for c in plan:
            if c["field"]:
                set_claimable(proj, c["item"], c["field"])
            if c["add"]:
                relabel(by_number[c["number"]], add=[c["add"]])
    return plan


THREAD = ("id number state createdAt body labels(first: 50) { nodes { name } } "
          "comments(last: 100) { nodes { databaseId createdAt author { login } body } }")


def threads(numbers, batch=20):
    """Each issue's or pull request's thread, by number: {"issue" (node id), "number", "state",
    "body", "labels", "comments": [{"id", "at", "author", "body"}], oldest first, the last 100}.
    Batched, `READ_PAUSE` apart."""
    out = {}
    numbers = sorted(set(numbers))
    for k in range(0, len(numbers), batch):
        if k:
            time.sleep(READ_PAUSE)
        part = numbers[k:k + batch]
        fields = " ".join(f"i{n}: issueOrPullRequest(number: {n}) {{ ... on Issue {{ {THREAD} }} "
                          f"... on PullRequest {{ {THREAD} }} }}" for n in part)
        data = graphql("query($o: String!, $r: String!) { repository(owner: $o, name: $r) { %s } }" % fields,
                       o=OWNER, r=REPO)["repository"]
        for n in part:
            node = data.get(f"i{n}") or {}
            out[n] = {"issue": node.get("id"), "number": n, "state": node.get("state"), "body": node.get("body") or "",
                      "created": node.get("createdAt"),
                      "labels": [l["name"] for l in (node.get("labels") or {}).get("nodes", [])],
                      "comments": [{"id": c["databaseId"], "at": c["createdAt"],
                                    "author": (c.get("author") or {}).get("login"), "body": c["body"] or ""}
                                   for c in (node.get("comments") or {}).get("nodes", [])]}
    return out


def search_claimed():
    """The open issues and pull requests with "Claimed" in a comment, by GitHub's search: where a
    claim comment may be that the project's fields don't show yet."""
    out, after = set(), None
    while True:
        data = graphql("""query($q: String!, $after: String) { search(query: $q, type: ISSUE, first: 100, after: $after) {
          pageInfo { hasNextPage endCursor } nodes { ... on Issue { number } ... on PullRequest { number } } } }""",
                       q=f"repo:{OWNER}/{REPO} is:open Claimed in:comments", **({"after": after} if after else {}))
        page = data["search"]
        out |= {n["number"] for n in page["nodes"] if n and "number" in n}
        if not page["pageInfo"]["hasNextPage"]:
            return out
        after = page["pageInfo"]["endCursor"]


def claim_threads(rows, extra=()):
    """The threads (`threads`) of the open items of `rows` that may hold a claim (In progress or In
    review, or with an Agent), of those GitHub's search finds a claim comment on (`search_claimed`),
    and of `extra`."""
    numbers = {r["number"] for r in rows if r.get("state", "OPEN") == "OPEN"
               and (r.get("queue") in ("progress", "review") or r.get("agent"))}
    return threads(numbers | search_claimed() | set(extra))


def idle(row, now, hours=LEASE_HOURS):
    """Whether an item has had no activity, on it or on a PR that closes it, for `hours`."""
    times = [parse_time(t) for t in [row.get("updated")] + [p.get("updated") for p in row.get("prs") or []] if t]
    return bool(times) and max(times) < now - datetime.timedelta(hours=hours)


def plan_claim_sync(rows, claims, now, has_pr=None):
    """What `sync` changes to mirror the claim comments into Status and Agent, without changing it.

    `rows` are the project's open items (`items`, `project_prs`); `claims` their settled claims
    (`live_claims`); `has_pr(number)` whether an open PR is for an issue (`has_open_pr`), or None to
    leave handed-off claims as they are. Returns {"changes", "active", "outside", "close"}:
      changes  [{number, item, issue, status, agent, comment, why}]: the queue state to set (or None),
               the Agent value to set ("" clears it; None leaves it), a comment to post (or None);
               - a live claim: Agent its agent; Status In progress from Backlog or Ready, or for a
                 handed-off claim In review from those or In progress;
               - a handed-off claim that no open PR is for any more (`has_pr`: its PRs, and its
                 open sub-issues' PRs, have merged or closed; #2016): `**Released** (hand-off
                 merged)`, Agent cleared, and, if the issue has open sub-issues, Status Backlog
                 with them listed, since a parent whose layers are sub-issues is not an item to
                 pick; with none, it is listed in `close`;
               - a claim past its lease that the fields still show (In progress, or an Agent), on an
                 item idle for `LEASE_HOURS` (`idle`): `**Released** (lease expired)`, Status Ready
                 (Float for a Float item) from In progress, Agent cleared;
               - a claim ended by a comment while the Agent field still names its agent: Status
                 Ready from In progress, Agent cleared;
      active   items whose claim is past its lease but that are active, left alone;
      outside  claimed items the project doesn't hold;
      close    items whose merged hand-off is released here and that have no open sub-issue: their
               work is in, so close them, or say on them what is left."""
    changes, active, close = [], [], []
    by_number = {r["number"]: r for r in rows}
    for r in rows:
        s = claims.get(r["number"])
        if not s or not r.get("item") or r.get("state", "OPEN") != "OPEN":
            continue
        q, status, agent, note, why = r.get("queue"), None, None, None, ""
        back = "float" if floating(r) else "ready"
        if s["holder"]:
            h = s["holder"]
            if "/" in h["agent"] and not same_agent(r.get("agent"), h["agent"]):
                agent = agent_field(h["agent"])
            if h["handed"] and has_pr is not None and not has_pr(r["number"]):
                subs, agent = r.get("subs") or [], "" if r.get("agent") else None
                note = claim_line("released", h["agent"], reason="hand-off merged")
                if subs:
                    status = "backlog" if q != "backlog" else None
                    note += (f"\n\nNo open pull request is for it any more. Its open sub-issues "
                             f"{', '.join(f'#{m}' for m in subs)} are the items to pick; it waits in Backlog "
                             "until they close.")
                else:
                    close.append(r["number"])
                why = f"`{h['agent']}`'s hand-off has merged"
            elif h["handed"]:
                status = "review" if q in (None, "backlog", "ready", "progress") else None
                why = f"handed off by `{h['agent']}`"
            else:
                status = "progress" if q in (None, "backlog", "ready") else None
                why = f"claimed by `{h['agent']}`, lease until {format_time(h['lease'])}"
        elif s["expired"]:
            e = s["expired"]
            if q in ("review", "handoff", "float", "done") or not (q == "progress" or r.get("agent")):
                continue
            if not idle(r, now):
                active.append(r["number"])
                continue
            status = back if q == "progress" else None
            agent = "" if r.get("agent") else None
            note = claim_line("released", e["agent"], reason="lease expired")
            why = f"`{e['agent']}`'s lease ended {format_time(e['lease'])}"
        elif s["ended"] and r.get("agent") and same_agent(r["agent"], s["ended"]["of"]):
            status = back if q == "progress" else None
            agent = ""
            why = f"`{s['ended']['of']}`'s claim was {s['ended']['kind']}"
        if status or agent is not None or note:
            changes.append({"number": r["number"], "item": r["item"], "issue": r.get("issue"), "status": status,
                            "agent": agent, "comment": note, "why": why})
    outside = sorted(n for n, s in claims.items() if s["holder"] and n not in by_number)
    return {"changes": changes, "active": active, "outside": outside, "close": sorted(close)}


def describe_claim_change(change, rows_by_number):
    """One line saying what a claim-sync change does."""
    row = rows_by_number.get(change["number"]) or {}
    parts = []
    if change["comment"]:
        parts.append(f"post {change['comment']!r}")
    if change["status"]:
        parts.append(f"Status {row.get('status') or '(none)'} -> {STATE_NAMES[change['status']]}")
    if change["agent"] is not None:
        parts.append(f"Agent {row.get('agent') or '(none)'} -> {change['agent'] or '(cleared)'}")
    return f"#{change['number']}: " + "; ".join(parts) + f"  ({change['why']})"


def sync_claims(proj, apply=False, now=None):
    """Mirrors the claim comments into Status and Agent (`plan_claim_sync`): prints the changes, and
    with `apply` makes them, one write a second. Returns the plan."""
    now = now or utcnow()
    rows = [r for r in items(proj) + project_prs(proj) if r["state"] == "OPEN"]
    by_number = {r["number"]: r for r in rows}
    # The open sub-issues of the items in review, whose hand-offs count for their parents (#1897), as
    # `audit` reads them.
    claimed = claim_threads(rows, {m for r in rows if r.get("queue") == "review" for m in r.get("subs") or ()})
    bodies = open_pr_bodies()
    handoffs, refs, live = last_handoffs(claimed), pr_refs(bodies), {b["number"] for b in bodies}
    plan = plan_claim_sync(rows, live_claims(claimed, now), now,
                           has_pr=lambda n: has_open_pr(n, by_number, handoffs, refs, live))
    for c in plan["changes"]:
        print(describe_claim_change(c, by_number))
    for key, name in (("active", "past their lease, but active: left claimed"),
                      ("outside", "claimed, but not in the project (schedule.py add N)"),
                      ("close", "handed off, all merged, no open sub-issue: close each, or say what is left")):
        print(f"{len(plan[key]):4}  {name}" + (": " + " ".join(f"#{n}" for n in plan[key]) if plan[key] else ""))
    print(f"{len(plan['changes']):4}  claim changes" + ("" if apply else " (a dry run: --apply makes them)"))
    if apply:
        for c in plan["changes"]:
            if c["comment"]:
                comment(c, c["comment"])
            if c["status"]:
                state = c["status"]
                if state == "ready" and "ready" not in proj["statuses"]:
                    state = "backlog"
                set_status(proj, c["item"], state)
            if c["agent"] is not None:
                set_agent(proj, c["item"], c["agent"] or None)
    return plan


def plan_handoff_sync(project_prs, repo_prs, labelled_at=None):
    """The open PRs labelled `handoff` whose Status `sync` sets to Handoff, without changing it: those
    the project lacks, those it holds with no Status, and those whose Status was set before their
    `handoff` label was last put on. `tools/shell/handoff.sh`, run by an account that can't write the
    project (RFC #1459), sets the label alone; and the project's Auto-add workflow puts a contributor's
    PR in Backlog the moment a label is put on it (#3182: `float`, then `handoff` three hours later), so
    such a PR always has a Status, older than its label. A Status set after the label (triage moving
    handed-off work to Backlog for rework, say) is left alone, as `parked` reads it. `project_prs` are
    `project_prs`' rows, `repo_prs` `open_prs`'; `labelled_at(numbers)` gives {number: when the `handoff`
    label was last put on}, for the PRs whose Status needs the comparison (`handoff_labelled_at`).
    Returns [{number, issue, item}] (`item` None for a PR to add), with `was`, the Status replaced."""
    held = {p["number"]: p for p in project_prs}
    out, older = [], []
    for p in repo_prs:
        if p.get("state", "OPEN") != "OPEN" or HANDOFF not in (p.get("labels") or ()):
            continue
        q = held.get(p["number"])
        if q is None or not q.get("status"):
            out.append({"number": p["number"], "issue": p.get("issue"), "item": q and q.get("item")})
        elif q.get("queue") != "handoff":
            older.append((p, q))
    if older:
        at = (labelled_at or handoff_labelled_at)([p["number"] for p, _ in older])
        for p, q in older:
            label, status = at.get(p["number"]), q.get("status_at")
            if label and status and parse_time(label) > parse_time(status):
                out.append({"number": p["number"], "issue": p.get("issue"), "item": q.get("item"),
                            "was": q.get("status")})
        out.sort(key=lambda c: c["number"])
    return out


def handoff_labelled_at(numbers):
    """When the `handoff` label was last put on each pull request in `numbers`: {number: ISO time}, one
    query for them all (its last 100 label events each); a PR with no such event is left out."""
    if not numbers:
        return {}
    parts = " ".join(f"""p{n}: pullRequest(number: {n}) {{ timelineItems(itemTypes: [LABELED_EVENT], last: 100) {{
      nodes {{ ... on LabeledEvent {{ createdAt label {{ name }} }} }} }} }}""" for n in numbers)
    data = graphql(f"""query {{ repository(owner: "{OWNER}", name: "{REPO}") {{ {parts} }} }}""")["repository"]
    out = {}
    for n in numbers:
        times = [e["createdAt"] for e in ((data.get(f"p{n}") or {}).get("timelineItems") or {}).get("nodes") or []
                 if e and (e.get("label") or {}).get("name") == HANDOFF]
        if times:
            out[n] = max(times, key=parse_time)
    return out


def sync_handoff(proj, apply=False, project_rows=None, repo_prs=None, labelled_at=None):
    """Gives the PRs that `plan_handoff_sync` finds Status Handoff, adding them to the project first:
    prints them, and with `apply` makes the changes. Returns the plan."""
    plan = plan_handoff_sync(project_prs(proj) if project_rows is None else project_rows,
                             open_prs() if repo_prs is None else repo_prs, labelled_at)
    if plan and "handoff" not in proj["statuses"]:
        print(f"{len(plan):4}  labelled handoff, but the {STATUS!r} field has no Handoff option: left alone")
        return plan
    for c in plan:
        print(f"#{c['number']}: " + ("add to the project; " if not c["item"] else "")
              + (f"Status {c['was']} -> Handoff  (labelled handoff after it)" if c.get("was")
                 else "Status -> Handoff  (labelled handoff)"))
    print(f"{len(plan):4}  handoff labels to mirror" + ("" if apply else " (a dry run: --apply makes them)"))
    if apply:
        for c in plan:
            item = c["item"] or graphql("""mutation($p: ID!, $c: ID!) { addProjectV2ItemById(input:
              {projectId: $p, contentId: $c}) { item { id } } }""", p=proj["id"], c=c["issue"])[
                "addProjectV2ItemById"]["item"]["id"]
            set_status(proj, item, "handoff")
    return plan


def setup(found=None):
    """Makes what the queue needs, where it is missing, and changes nothing that is there: the Agent
    field; the number fields of the estimates and actuals (`NUMBER_FIELDS`); the Claimable field (a single select of `CLAIMABLE`, #1459); and the `claim:*` labels, with
    their descriptions (`CLAIMABLE_SPEC`; a label whose description or color differs is updated).
    Returns lines saying what it did, and which queue states the Status field has an option for (Ready
    and In review are added in the web UI), and which Claimable options an existing field lacks
    (added in the web UI too: replacing a field's options through the API would clear its values)."""
    found = found or find_project()
    if not found:
        sys.exit(f"schedule.py: no project titled {TITLE!r} for {OWNER}")
    lines = []
    if AGENT in found["fields"]:
        lines.append(f"field {AGENT!r}: present")
    else:
        graphql("""mutation($p: ID!, $n: String!) { createProjectV2Field(input: {projectId: $p, dataType: TEXT,
          name: $n}) { projectV2Field { ... on ProjectV2Field { id name } } } }""", p=found["id"], n=AGENT)
        lines.append(f"field {AGENT!r}: created")
    for name in (*NUMBER_FIELDS, SAVES):
        if name in found["fields"]:
            lines.append(f"field {name!r}: present")
        else:
            graphql("""mutation($p: ID!, $n: String!) { createProjectV2Field(input: {projectId: $p, dataType: NUMBER,
              name: $n}) { projectV2Field { ... on ProjectV2Field { id name } } } }""", p=found["id"], n=name)
            lines.append(f"field {name!r}: created")
    have = queue_options(found["fields"].get(STATUS))
    names = {o["id"]: o["name"] for o in (found["fields"].get(STATUS) or {}).get("options") or []}
    for state, wanted in QUEUE.items():
        lines.append(f"{STATUS} for {state}: " + (repr(names[have[state]]) if state in have
                                                  else f"missing; add {wanted[0].capitalize()!r} in the web UI"))
    field = found["fields"].get(CLAIMABLE_FIELD)
    if field:
        options = {o["name"].strip().lower() for o in field.get("options") or []}
        absent = [v for v in CLAIMABLE if v not in options]
        lines.append(f"field {CLAIMABLE_FIELD!r}: present" + (
            f"; missing options {', '.join(map(repr, absent))}: add them in the web UI" if absent else ""))
    else:
        # `graphql` passes strings only, so the options go into the text; json.dumps quotes as GraphQL does.
        options = ", ".join(f"{{name: {json.dumps(v)}, color: {spec[2]}, description: {json.dumps(spec[1])}}}"
                            for v, spec in CLAIMABLE_SPEC.items())
        graphql("""mutation($p: ID!, $n: String!) { createProjectV2Field(input: {projectId: $p,
          dataType: SINGLE_SELECT, name: $n, singleSelectOptions: [%s]}) {
          projectV2Field { ... on ProjectV2SingleSelectField { id name } } } }""" % options,
                p=found["id"], n=CLAIMABLE_FIELD)
        lines.append(f"field {CLAIMABLE_FIELD!r}: created, options {', '.join(CLAIMABLE)} "
                     f"(an item with none reads as {CLAIMABLE_DEFAULT!r})")
    labels = graphql("""query($o: String!, $r: String!) { repository(owner: $o, name: $r) {
      labels(first: 100, query: "claim:") { nodes { name color description } } } }""",
                     o=OWNER, r=REPO)["repository"]["labels"]["nodes"]
    labels = {l["name"]: l for l in labels}
    for v, (color, description, _) in CLAIMABLE_SPEC.items():
        name, label = CLAIM_LABELS[v], labels.get(CLAIM_LABELS[v])
        if label is None:
            rest("POST", f"repos/{OWNER}/{REPO}/labels", name=name, color=color, description=description)
            lines.append(f"label {name!r}: created")
        elif (label.get("description") or "") != description or (label.get("color") or "").lower() != color:
            rest("PATCH", f"repos/{OWNER}/{REPO}/labels/{name.replace(':', '%3A')}", color=color,
                 description=description)
            lines.append(f"label {name!r}: description and color updated")
        else:
            lines.append(f"label {name!r}: present")
    return lines


# ---- Moving the queue from the `status:*` labels onto Status (#1327; docs/PLANNING.md)

# The session ref in a claim comment's first line: "agent `a469d9`" (schedule.py's own) or "session
# a469d9" (the hand-written ones). A ref is 6 to 12 lower-case hex digits; "session_01..." in a URL isn't.
CLAIM_REF = re.compile(r"\b(?:agent|session)\s+`?([0-9a-f]{6,12})`?(?![0-9A-Za-z_])")
# Issue types a Ready item can have: the rest (Epic, RFC, Upstream report, Log) are never queue work.
READY_TYPES = ("Task", "Bug", "Enhancement")
# How many items `migrate-status` leaves Ready at most: the top of the order, conservatively.
READY_LIMIT = 15
# A plan on the issue (its body or a comment): a plan, layers, steps, scope or acceptance heading, a
# "Layer N" line, or a task list.
PLAN = re.compile(r"(?im)^\s*#{1,6}[^\n]*\b(?:plan|layers?|steps|scope|acceptance)\b"
                  r"|^\s*(?:[-*]\s*|\d+\.\s*)?\**(?:layer|L)\s*\d+\b|^\s*[-*]\s*\[[ xX]\]")
# A design document named: a page under docs/design/, or an RFC.
DESIGN_DOC = re.compile(r"docs/design/[\w.-]+\.md|\bRFC\s*\d+")


def claim_ref(comments):
    """The session ref of the latest claim comment (one starting "**Claimed"), or None if there is none,
    a "**Released" comment follows it, or it names no ref. `comments` are bodies, oldest first."""
    for body in reversed(comments):
        text = body.lstrip()
        if text.startswith("**Released"):
            return None
        if text.startswith("**Claimed"):
            found = CLAIM_REF.search(text.splitlines()[0])
            return found.group(1) if found else None
    return None


def has_plan(row, detail):
    """Whether an issue meets the Ready bar's planning part as far as its text shows: layer
    sub-issues, a plan or layer list in its body or a comment, or, for Kind Feature, a design
    document named."""
    texts = [detail.get("body") or ""] + list(detail.get("comments") or [])
    if detail.get("subs") or any(PLAN.search(t) for t in texts):
        return True
    return row.get("kind") == "Feature" and any(DESIGN_DOC.search(t) for t in texts)


def is_layer(detail):
    """Whether an issue is a layer: a sub-issue of an open issue that isn't an epic. (A sub-issue of an
    epic is a task.)"""
    parent = detail.get("parent")
    if not parent or parent.get("state") != "OPEN":
        return False
    return not is_epic({"name": parent["type"]} if parent.get("type") else None, parent.get("labels") or [])


def plan_migration(rows, labelled, details, limit=READY_LIMIT, options=()):
    """What `migrate-status` changes, without changing it.

    `rows` are the project's issues in schedule order (`items`); `labelled` the repository's issues
    with a `status:*` label, each with its `number`, `issue` (node id), `state` and `labels`;
    `details` the open issues' text by number (`issue_details`). Returns:
      changes         [{number, item, issue, status, agent, remove}]: the Status to set (a queue state,
                      or None to leave it), the Agent to set (or None), the labels to remove. An issue
                      outside the project has no item and only loses its labels;
      no_agent        open issues labelled in progress whose claim comment names no session ref;
      comment_claims  open issues claimed by a comment only (no label, no Status), left out of Ready;
      ready           the issues it makes Ready (with those already Ready, at most `limit`);
      outside         open labelled issues the project doesn't hold (`add` them; left alone).
    The labelled states map: `status:ready-for-review` is In review, `status:in-progress` In progress
    (Agent from the latest claim comment, when it names one); a closed issue is Done; an open issue
    with no Status is Backlog; one labelled `handoff` or `float` with no Status (`parked`; a Backlog one stays)
    goes to Handoff or Float, if `options` (the queue states Status has options for) holds it. Ready is for open Backlog issues of a type in `READY_TYPES`, in order:
    unblocked, no `decision`, not claimed, not a layer (`is_layer`), with Kind, a milestone and a Rank
    set, and a plan (`has_plan`)."""
    changes, no_agent, comment_claims, ready, outside = [], [], [], [], []
    in_project = {r["number"] for r in rows}
    have_ready = sum(1 for r in rows if r["state"] == "OPEN" and r.get("queue") == "ready")
    for r in rows:
        labels = r.get("labels") or []
        remove = [l for l in (CLAIMED, IN_REVIEW) if l in labels]
        detail = details.get(r["number"]) or {}
        status, agent = None, None
        if r["state"] != "OPEN":
            status = "done" if r.get("queue") != "done" else None
        elif IN_REVIEW in labels:
            status = "review" if r.get("queue") != "review" else None
        elif CLAIMED in labels:
            status = "progress" if r.get("queue") != "progress" else None
            if not r.get("agent"):
                agent = claim_ref(detail.get("comments") or [])
                if not agent:
                    no_agent.append(r["number"])
        elif parked(r) and parked(r) != r.get("queue"):
            if parked(r) in options:
                status = parked(r)
            elif r.get("queue") is None:
                status = "backlog"
        else:
            if r.get("queue") is None:
                status = "backlog"
            if (r.get("queue") in (None, "backlog") and not r.get("agent") and not parked(r) and not floating(r)
                    and HANDOFF not in labels):
                if claim_ref(detail.get("comments") or []):
                    comment_claims.append(r["number"])
                elif (have_ready + len(ready) < limit and r.get("type") in READY_TYPES and not r["blockers"]
                      and "decision" not in labels and not is_layer(detail) and r.get("kind") and r.get("milestone")
                      and r.get("rank") is not None and has_plan(r, detail)):
                    status = "ready"
                    ready.append(r["number"])
        if status or agent or remove:
            changes.append({"number": r["number"], "item": r["item"], "issue": r.get("issue"), "status": status,
                            "agent": agent, "remove": remove})
    for i in labelled:
        if i["number"] in in_project:
            continue
        if i["state"] == "OPEN":
            outside.append(i["number"])
            continue
        remove = [l for l in (CLAIMED, IN_REVIEW) if l in i["labels"]]
        if remove:
            changes.append({"number": i["number"], "item": None, "issue": i["issue"], "status": None, "agent": None,
                            "remove": remove})
    return {"changes": changes, "no_agent": no_agent, "comment_claims": comment_claims, "ready": ready,
            "outside": sorted(outside)}


STATE_NAMES = {"backlog": "Backlog", "ready": "Ready", "progress": "In Progress", "review": "In Review", "done": "Done",
               "handoff": "Handoff", "float": "Float"}


def describe(change, rows_by_number):
    """One line saying what a migration change does."""
    row = rows_by_number.get(change["number"]) or {}
    parts = []
    if change["status"]:
        parts.append(f"Status {row.get('status') or '(none)'} -> {STATE_NAMES[change['status']]}")
    if change["agent"]:
        parts.append(f"Agent {change['agent']}")
    if change["remove"]:
        parts.append("remove " + ", ".join(change["remove"]))
    if not change["item"]:
        parts.append("(not in the project)")
    return f"#{change['number']}: " + "; ".join(parts)


def issue_details(numbers, batch=20):
    """Each issue's body, layer sub-issue count, parent (number, state, type, labels) and last 50
    comments' bodies, by number, for `plan_migration`."""
    out = {}
    numbers = sorted(set(numbers))
    for k in range(0, len(numbers), batch):
        part = numbers[k:k + batch]
        fields = " ".join(f"""i{n}: issue(number: {n}) {{ number body subIssues(first: 1) {{ totalCount }}
          parent {{ number state issueType {{ name }} labels(first: 20) {{ nodes {{ name }} }} }}
          comments(last: 50) {{ nodes {{ body }} }} }}""" for n in part)
        data = graphql("query($o: String!, $r: String!) { repository(owner: $o, name: $r) { %s } }" % fields,
                       o=OWNER, r=REPO)["repository"]
        for n in part:
            i = data.get(f"i{n}") or {}
            parent = i.get("parent")
            out[n] = {"body": i.get("body") or "", "subs": (i.get("subIssues") or {}).get("totalCount", 0),
                      "parent": parent and {"number": parent["number"], "state": parent["state"],
                                            "type": (parent.get("issueType") or {}).get("name"),
                                            "labels": [l["name"] for l in (parent.get("labels") or {}).get("nodes", [])]},
                      "comments": [c["body"] for c in (i.get("comments") or {}).get("nodes", [])]}
    return out


def labelled_issues():
    """The repository's issues, open or closed, with a `status:*` claim label."""
    out = {}
    for label in (CLAIMED, IN_REVIEW):
        got = gh_read("issue", "list", "-R", f"{OWNER}/{REPO}", "--label", label, "--state", "all",
                      "--limit", "1000", "--json", "id,number,state,labels")
        for i in json.loads(got):
            out[i["number"]] = {"number": i["number"], "issue": i["id"], "state": i["state"],
                                "labels": [l["name"] for l in i["labels"]]}
    return [out[n] for n in sorted(out)]


def migrate_status(proj, rows, plan, apply=False):
    """Prints `plan`'s changes and, with `apply`, makes them (one write a second). Returns the lines."""
    by_number = {r["number"]: r for r in rows}
    lines = [describe(c, by_number) for c in plan["changes"]]
    for line in lines:
        print(line)
    if not apply:
        return lines
    for c in plan["changes"]:
        if c["status"]:
            closed = (by_number.get(c["number"]) or {}).get("state") not in (None, "OPEN")
            set_status(proj, c["item"], c["status"], closed=closed)
        if c["agent"]:
            set_agent(proj, c["item"], c["agent"])
        if c["remove"]:
            relabel({"issue": c["issue"], "labels": list(c["remove"])}, remove=c["remove"])
    return lines


def move(proj, number, after, per=None):
    """Moves issue `number`, or each of a list of them in the order given, to just after issue
    `after` (None: to the top), then brings the ranks and iterations into step once (`sync`). The
    items are read alone (`item_rows`); the one whole-project read is the sync's."""
    numbers = [number] if isinstance(number, int) else list(number)
    if after in numbers:
        sys.exit(f"schedule.py move: #{after} can't be moved after itself")
    rows = item_rows(proj, numbers + ([after] if after else []))
    for n in numbers + ([after] if after else []):
        if n not in rows:
            sys.exit(f"schedule.py: #{n} isn't in the project (schedule.py add {n})")
    at = rows[after]["item"] if after else None
    for n in numbers:
        place_after(proj, rows[n]["item"], at)
        at = rows[n]["item"]
    return sync(proj, unset=set(numbers), per=per)


def show(rows):
    for r in rows:
        rank = "-" if r["rank"] is None else r["rank"]
        kind = f"  ({r['kind']})" if r.get("kind") else ""
        held = f"  <{r.get('status') or CLAIMED}: {r['agent']}>" if r.get("agent") else ""
        d = payback(r)
        pay = "" if d is None else f"  (payback {d:.1f} d{', pull forward' if d <= PAYBACK_DAYS else ''})"
        print(f"{rank:>6}  #{r['number']:<5} {r['title']}" + (f"  [{r['iteration']}]" if r["iteration"] else "")
              + kind + held + pay)


def report(proj, result, verbose, rows=None):
    """Prints the issues placed before a blocker and the overflow; if `verbose`, also what a sync
    changed and how many open issues each iteration holds (counted over `rows`, the synced rows, if
    given, in place of another read of the project)."""
    ranks, iterations, clashes, overflow = result
    if verbose:
        for number, rank in ranks.items():
            print(f"#{number}: rank {rank}")
        for number, title in iterations.items():
            print(f"#{number}: {title}")
    for number, blocker in clashes:
        print(f"#{number} is placed before its blocker #{blocker}, which is later in the order")
    if overflow:
        print(f"no room in the field for {' '.join(f'#{n}' for n in overflow)}: put in the last iteration")
    planned = proj.get("planned_iterations") or []
    if planned:
        print(f"would add {', '.join(i['title'] for i in planned)} to the field, keeping the others' ids")
    if not verbose:
        return
    counts = {}
    for r in scheduled(proj) if rows is None else rows:
        counts[r["iteration"]] = counts.get(r["iteration"], 0) + 1
    for it in proj["iterations"]["active"] + planned:
        print(f"{it['title']} ({it['start']}): {counts.get(it['title'], 0)} open issues"
              + (" (new)" if it.get("id") is None else ""))


def parked_work(issues, prs, every_open_pr):
    """The work waiting outside the queue, for `handoff` and the console: {"issues", "prs", "stacks"}.
    `issues` and `prs` are the project's (`items`, `project_prs`); `every_open_pr` the repository's
    open PRs (`open_prs`). Each open issue or PR in Handoff or Float (`parked`, or `floating`) is
    listed, with `parked` set to "handoff" or "float"; a PR the project doesn't hold has no `item`.
    `stacks` are the stacks those PRs are in (`stacks_of`), every PR of them with its `parked`."""
    in_project = {p["number"]: p for p in prs}
    merged = []
    for p in every_open_pr:
        q = dict(in_project.get(p["number"]) or p)
        for k in ("base", "head", "mergeable", "created", "author"):
            q[k] = q.get(k) or p.get(k)
        merged.append(q)

    def mark(r):
        r["parked"] = parked(r) or ("float" if floating(r) else None)
        return r

    merged = [mark(p) for p in merged]
    waiting = [p for p in merged if p["parked"]]
    return {"issues": [r for r in map(lambda r: mark(dict(r)), issues) if r["state"] == "OPEN" and r["parked"]],
            "prs": waiting, "stacks": stacks_of(merged, {p["number"] for p in waiting})}


def audit(rows, repo_open, now, stale_hours=LEASE_HOURS, prs=(), main_at=None, claims=None, scopes=None,
          handoffs=None, refs=None, open_numbers=None, exclusive=()):
    """What keeps the schedule and the queue from showing the work: a read-only check, for a plan step.

    `rows` are the project's issues in schedule order (`items`; `scheduled` gives only the open ones,
    and then the closed issues' checks find nothing); `repo_open` the repository's open issues, each
    with its `number`, `labels` (names) and `updatedAt` (ISO 8601); `now` a datetime. Gives lists of
    issue numbers, and pairs for `conflicts`:
      missing          open issues of the repository that the project doesn't hold (`add` them);
      no_kind          open project issues with no Kind;
      no_task          epics whose milestone has no open task in the project;
      conflicts        (issue, blocker) pairs placed out of order (`conflicts`);
      stale            claimed issues (In progress, or labelled status:in-progress) with no activity
                       on the issue or a PR that closes it for `stale_hours`: the lease is over;
      ready_blocked    Ready issues with an open blocker or a `decision`;
      review_no_pr     In review issues (or labelled status:ready-for-review) that no open PR is
                       for (#1897): none closes them (GitHub's record, `prs`), none is named by
                       their last hand-off (`handoffs`, {issue: [PRs]}, `last_handoffs`), none names
                       them in its body as `Closes` or `Part of` (`refs`, `pr_refs`: a stacked
                       layer, or a PR on another base), and none is so for one of their open
                       sub-issues (`subs`); `open_numbers` are the repository's open PR numbers
                       (by default, those of `prs`). What is left is waiting on nothing: release the
                       claim, or close the issue;
      closed_not_done  closed project issues whose Status isn't Done;
      open_done        open project issues whose Status is Done: the Auto-close issue workflow closes
                       an issue when it is set to Done, so one here is about to be closed, or was
                       reopened;
      pr_no_handoff    open PRs of `prs` (the project's, `project_prs`) by another author that are
                       claimed (In Progress or In Review) but neither in Handoff nor Float (FLOW.md);
      float_mergeable  Float PRs labelled `mergeable`: a Float PR is never merged;
      float_stale      Float PRs whose head commit is older than `FLOAT_STALE_DAYS` while main has
                       moved since (`main_at`, when main's head commit was made): due a rebase;
      overlaps         (a, b) pairs: a Ready issue the overlap rule holds back and a claim In Progress
                       on b that does so, or two claims In Progress beyond what the rule allows
                       together (`overlap_pairs`; `claims` from `live_claims`, `scopes` the Ready
                       issues' footprints by number, `exclusive` those labelled `claim:exclusive`);
      lease_expired    issues In progress (or with an Agent) whose claim comment's lease is over
                       (`claims`): `sync --apply` releases those idle for `LEASE_HOURS`;
      claimable_drift  Ready issues whose `claim:*` label and Claimable field disagree, or with only
                       one of them, or with two labels (`claimable_drift`): `sync --apply` mirrors the
                       label (#1459);
      claimable_unset  Ready issues with neither: they read as `maintainer` until a plan step sets one.
    """
    claims, scopes = claims or {}, scopes or {}
    open_rows = [r for r in rows if r.get("state", "OPEN") == "OPEN"]
    open_prs = [p for p in prs if p.get("state", "OPEN") == "OPEN"]
    closed_rows = [r for r in rows if r.get("state", "OPEN") != "OPEN"]
    inside = {r["number"] for r in open_rows}
    milestones = {r["milestone"] for r in open_rows if not r["epic"] and r["milestone"]}
    old = now - datetime.timedelta(hours=stale_hours)

    def at(t):
        return datetime.datetime.fromisoformat(t.replace("Z", "+00:00"))

    # Claims and activity, from the project and the repository's issues together.
    seen = {}
    for i in repo_open:
        seen[i["number"]] = {"labels": list(i["labels"]), "times": [i["updatedAt"]]}
    for r in open_rows:
        s = seen.setdefault(r["number"], {"labels": [], "times": []})
        s["labels"] += r.get("labels") or []
        s["queue"] = r.get("queue")
        s["times"] += [r.get("updated")] + [p.get("updated") for p in r.get("prs") or []]
    by_row = {r["number"]: r for r in open_rows}

    def idle(s):
        times = [at(t) for t in s["times"] if t]
        return bool(times) and max(times) < old

    handoffs, refs = handoffs or {}, refs or {}
    live = set(open_numbers) if open_numbers is not None else {p["number"] for p in open_prs}

    return {
        "missing": sorted(i["number"] for i in repo_open if i["number"] not in inside),
        "no_kind": [r["number"] for r in open_rows if not r.get("kind")],
        "no_task": [r["number"] for r in open_rows if r["epic"] and r["milestone"] not in milestones],
        "conflicts": conflicts(open_rows, derive(open_rows)),
        "stale": sorted(n for n, s in seen.items() if claim_state(s) == "progress" and idle(s)),
        "ready_blocked": [r["number"] for r in open_rows
                          if r.get("queue") == "ready" and (r["blockers"] or "decision" in (r.get("labels") or ()))],
        "review_no_pr": sorted(n for n, s in seen.items() if n in by_row and claim_state(s) == "review"
                               and not has_open_pr(n, by_row, handoffs, refs, live)),
        "closed_not_done": [r["number"] for r in closed_rows if r.get("queue") != "done"],
        "open_done": [r["number"] for r in open_rows if r.get("queue") == "done"],
        "pr_no_handoff": sorted(p["number"] for p in open_prs if p.get("author") and p["author"] != OWNER
                                and claim_state(p) and not (parked(p) or floating(p)
                                                            or HANDOFF in (p.get("labels") or ()))),
        "float_mergeable": sorted(p["number"] for p in open_prs if floating(p) and MERGEABLE in (p.get("labels") or ())),
        "float_stale": sorted(p["number"] for p in open_prs if floating(p) and p.get("head_at") and main_at
                              and at(p["head_at"]) < now - datetime.timedelta(days=FLOAT_STALE_DAYS)
                              and at(main_at) > at(p["head_at"])),
        "overlaps": overlap_pairs(scopes, claims, exclusive),
        "lease_expired": sorted(n for n, s in claims.items() if s["expired"] and n in by_row
                                and (by_row[n].get("queue") == "progress" or by_row[n].get("agent"))),
        "claimable_drift": [r["number"] for r in open_rows if r.get("queue") == "ready"
                            and claimable_drift(r) not in (None, "neither")],
        "claimable_unset": [r["number"] for r in open_rows if r.get("queue") == "ready"
                            and claimable_drift(r) == "neither"],
    }


def show_parked(work, now):
    """Prints `parked_work`'s stacks (each PR: its state, author, mergeability, age and branches) and
    issues."""
    def age(t):
        return f"{max(0, (now - datetime.datetime.fromisoformat(t.replace('Z', '+00:00'))).days)}d" if t else "?"

    for st in work["stacks"]:
        print(f"stack on {st['base']}" + ("" if st["main"] else " (not main)") + f": {len(st['prs'])} PR" + ("" if len(st["prs"]) == 1 else "s"))
        for p in st["prs"]:
            where = "" if p.get("item") else "  (not in the project)"
            print(f"  #{p['number']:<5} {(p['parked'] or '-').capitalize():8} {p.get('author') or '?':10} "
                  f"{(p.get('mergeable') or '?').lower():11} {age(p.get('created')):>5}  {p['base']} <- {p['head']}  "
                  f"{p['title']}{where}")
    for r in work["issues"]:
        print(f"issue #{r['number']:<5} {r['parked'].capitalize():8} {r.get('status') or '(no Status)':12} {r['title']}")
    print(f"{len(work['prs'])} PRs and {len(work['issues'])} issues in Handoff or Float")


def repo_open_issues():
    """The repository's open issues, for `audit`."""
    got = json.loads(gh_read("issue", "list", "-R", f"{OWNER}/{REPO}", "--state", "open", "--limit", "5000",
                             "--json", "number,labels,updatedAt"))
    if len(got) >= 5000:
        sys.exit("schedule.py audit: 5000 open issues, at gh's --limit; raise it")
    return [{"number": i["number"], "labels": [l["name"] for l in i["labels"]], "updatedAt": i["updatedAt"]}
            for i in got]


AUDIT_NAMES = {"missing": "open issues not in the project", "no_kind": "project issues with no Kind",
               "no_task": "epics with no open task in the project", "conflicts": "issues placed before a blocker",
               "stale": f"claimed, with no activity for {LEASE_HOURS} hours",
               "ready_blocked": "Ready, but blocked or awaiting a decision",
               "review_no_pr": "In review, but no open PR is for it (none closes it, its last hand-off "
                               "names none, none says Closes or Part of it, nor so for a sub-issue): release "
                               "the claim, or close the issue",
               "closed_not_done": "closed, but Status isn't Done",
               "open_done": "open, but Status is Done, which closes the issue (Auto-close issue)",
               "pr_no_handoff": "another author's PR claimed outside Handoff or Float",
               "float_mergeable": "Float PRs labelled mergeable (a Float PR is never merged)",
               "float_stale": f"Float PRs not rebased for {FLOAT_STALE_DAYS} days while main moved",
               "overlaps": "Ready or claimed items held back by claims in progress (two a crate, one a file, one if exclusive)",
               "lease_expired": "claim comments past their lease (sync --apply releases the idle ones)",
               "claimable_drift": "Ready, its claim:* label and Claimable field out of step (sync --apply "
                                  "mirrors the label)",
               "claimable_unset": "Ready, with no claim:* label or Claimable field (read as maintainer)"}


def split_paths(text):
    return [p for p in re.split(r"[,\s]+", text or "") if p]


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("list")
    sub.add_parser("json")
    sub.add_parser("check", help="resolve the repository, project and fields this tool names: exit 1 if one "
                                 "is missing, 2 if GitHub can't be asked")
    s = sub.add_parser("sync", help="renumber Rank and derive Iteration; mirror the claim comments into Status and "
                                     "Agent, release expired leases, and give `handoff`-labelled PRs Status "
                                     "Handoff. Without --apply it writes nothing, and prints what it would change")
    s.add_argument("--apply", action="store_true", help="make the changes: the ranks and iterations, then the "
                                                        "claim mirror")
    s.add_argument("--claims", action="store_true", help="only the claim mirror: leave Rank and Iteration alone")
    s.add_argument("--weak-edges", nargs="?", const=WEAK_EDGES, default=None, metavar="FILE",
                   help="pack the iterations in the two-pass planner's order (#3382): feasible by the blocked-by "
                        f"links, ranked by the weak edges of FILE ({WEAK_EDGES}); Rank keeps the dragged order")
    a = sub.add_parser("add")
    a.add_argument("number", type=int)
    a.add_argument("--kind", choices=KINDS, help="the share of the budget its work counts in")
    k = sub.add_parser("kind")
    k.add_argument("number", type=int)
    k.add_argument("kind", choices=KINDS)
    au = sub.add_parser("audit", help="list what keeps the schedule from showing the work (changes nothing)")
    au.add_argument("--strict", action="store_true", help="exit 1 if anything is listed")
    nx = sub.add_parser("next", help="the first item that can start: the first Ready one once Status has Ready")
    nx.add_argument("--kind", choices=KINDS)
    nx.add_argument("--count", type=int, default=1, metavar="N", help="list the first N that can start (default 1)")
    nx.add_argument("--claimable", choices=CLAIMABLE,
                    help="who is picking: any (anyone's agent: Claimable any only), maintainer (not local), "
                         "or local (anything)")
    sub.add_parser("setup", help=f"create what is missing of the {AGENT!r} and {CLAIMABLE_FIELD!r} fields and "
                                 "the claim:* labels, and name the Status options")
    cl = sub.add_parser("claim", help="claim an issue: the claim comment, the race rule, then Status In progress "
                                      "and Agent")
    cl.add_argument("number", type=int)
    cl.add_argument("--agent", metavar="REF",
                    help="the agent: <login>/<ref>, or the session's short ref alone (the account's login); "
                         "default $VERNE_AGENT, else the current branch's <login>/<ref>")
    cl.add_argument("--branch", help="the branch; <login>/<ref>/<name> is preferred; default the current branch")
    cl.add_argument("--layers", metavar="TEXT", help="the planned layers")
    cl.add_argument("--paths", metavar="P,...", default="",
                    help="the files or directories it expects to change, comma-separated")
    cl.add_argument("--env", metavar="TEXT", help="where it runs (a TOOLCHAIN.md profile)")
    cl.add_argument("--lease-hours", type=float, default=LEASE_HOURS, metavar="H",
                    help=f"the lease (default {LEASE_HOURS}); heartbeat extends it")
    cl.add_argument("--session", metavar="URL", help="the session URL, or none (default: $CLAUDE_SESSION_URL)")
    cl.add_argument("--force", action="store_true", help="take over a claim another agent holds")
    cl.add_argument("--comment-only", action="store_true",
                    help="claim by the comment alone: don't read or write the project")
    hb = sub.add_parser("heartbeat", help="extend the lease of your live claim on an issue")
    hb.add_argument("number", type=int)
    hb.add_argument("--agent", required=True, metavar="REF", help="as for claim")
    hb.add_argument("--lease-hours", type=float, default=LEASE_HOURS, metavar="H",
                    help=f"the new lease, from now (default {LEASE_HOURS})")
    rv = sub.add_parser("review", help="the claim's PR is up: Status In review")
    rv.add_argument("number", type=int)
    rl = sub.add_parser("release", help="give a claim back: Agent cleared, Status Ready (or Todo); In review and Done stay")
    rl.add_argument("number", type=int)
    rl.add_argument("--reason", metavar="TEXT", help="said in the release comment")
    rl.add_argument("--agent", metavar="REF", help="the agent whose claim it is (default: the Agent field's)")
    rl.add_argument("--requeue", action="store_true",
                    help="send an In review item back to Ready too (its PR was abandoned)")
    ho = sub.add_parser("handoff", help="list the Handoff and Float items, PRs by stack: the plan step's triage input")
    ho.add_argument("--add", action="store_true", help="add their PRs that the project lacks to it")
    mg = sub.add_parser("migrate-status", help="move claims from the status:* labels onto Status, and mark "
                                               "the top qualifying items Ready (a dry run without --apply)")
    mg.add_argument("--apply", action="store_true", help="make the changes (one write a second)")
    mg.add_argument("--ready", type=int, default=READY_LIMIT, metavar="N",
                    help=f"leave at most N items Ready (default {READY_LIMIT})")
    m = sub.add_parser("move", help="move one issue, or several in the order given, to just after another")
    m.add_argument("number", type=int, nargs="+")
    where = m.add_mutually_exclusive_group(required=True)
    where.add_argument("--after", type=int)
    where.add_argument("--first", action="store_true")
    for p in (s, a, m):
        p.add_argument("--per-iteration", type=int, default=None, metavar="N",
                       help=f"open tasks per iteration (default: measured, the non-epic issues closed a day over "
                            f"the last {RATE_DAYS} days, clamped to {RATE_MIN}..{RATE_MAX}, times the iteration's days)")
    ac = sub.add_parser("actuals", help="record Actual (h) and Actual layers from the claim and hand-off comments: of "
                                        "the issues given, or of those closed in the last --closed-days days")
    ac.add_argument("number", type=int, nargs="*")
    ac.add_argument("--closed-days", type=float, default=ACTUAL_DAYS, metavar="D")
    ac.add_argument("--apply", action="store_true", help="write them (a dry run without)")
    sv = sub.add_parser("saves", help=f"set an open issue's {SAVES!r}: the agent-hours a day it would save once "
                                      "done, which gives its payback (a meta item's, as its measurements argue)")
    sv.add_argument("number", type=int)
    sv.add_argument("value", type=float, metavar="HOURS_A_DAY")
    es = sub.add_parser("estimate", help="set Estimate (h) and Layers from TSV files of number, hours, layers and "
                                         "why (a planning pass's); a dry run without --apply")
    es.add_argument("--from", dest="files", action="append", required=True, metavar="FILE")
    es.add_argument("--apply", action="store_true", help="write them, 20 to a request, paced")
    cb = sub.add_parser("calibrate", help="the half-daily calibration: record the recent actuals, post their "
                                          "table on the planning log with the drift and the misestimates, re-pack")
    cb.add_argument("--closed-days", type=float, default=ACTUAL_DAYS, metavar="D")
    cb.add_argument("--apply", action="store_true", help="write, post and re-pack (a dry run without)")
    ca = sub.add_parser("calibration", help="a Markdown table of the actuals of the issues closed in the last "
                                            "--closed-days days, by Kind and by milestone")
    ca.add_argument("--closed-days", type=float, default=ACTUAL_DAYS, metavar="D")
    s.add_argument("--fix-order", action="store_true",
                   help="first move each issue ranked ahead of a blocker to just after its latest one")
    s.add_argument("--reset-iterations", action="store_true",
                   help=f"rewrite the Iteration field to {RESET_DAYS}-day iterations from today, then place every "
                        "open issue in them; without --apply, print the before and after")
    args = parser.parse_args(argv)
    if (getattr(args, "per_iteration", 1) or 1) < 1:
        parser.error("--per-iteration must be at least 1")
    if args.command == "check":
        try:
            missing = check()
        except (OSError, SystemExit) as e:
            print(f"schedule.py check: GitHub can't be asked: {e}", file=sys.stderr)
            return 2
        for name in missing:
            print(f"schedule.py check: no {name}", file=sys.stderr)
        return 1 if missing else 0
    if args.command == "setup":
        for line in setup():
            print(line)
        return 0
    if args.command == "heartbeat":
        print(heartbeat(args.number, args.agent, args.lease_hours))
        return 0
    if args.command == "claim":
        try:
            args.agent, args.branch = claim_defaults(args.agent, args.branch)
        except ValueError as e:
            print(f"schedule.py claim: {e}", file=sys.stderr)
            return 2
    if args.command == "claim" and args.comment_only:
        print(claim(None, args.number, args.agent, args.branch, args.layers, args.session, args.force,
                    split_paths(args.paths), args.env, args.lease_hours, comment_only=True))
        return 0
    proj = project()
    if args.command == "list":
        show(scheduled(proj))
    elif args.command == "json":
        json.dump([{k: r[k] for k in ("place", "rank", "number", "title", "iteration", "iteration_start", "kind",
                                      "status", "agent", "url")}
                   for r in scheduled(proj)], sys.stdout, indent=1)
        print()
    elif args.command == "audit":
        now = utcnow()
        rows, prs = items(proj), project_prs(proj)
        ready = [r["number"] for r in rows if r["state"] == "OPEN" and r.get("queue") == "ready"]
        # The open sub-issues of the items in review, whose hand-offs count for their parents (#1897).
        subs = {m for r in rows if r["state"] == "OPEN" and r.get("queue") == "review" for m in r.get("subs") or ()}
        claimed = claim_threads(rows + prs, set(ready) | subs)
        bodies = open_pr_bodies()
        found = audit(rows, repo_open_issues(), now, prs=prs, main_at=main_moved_at(),
                      claims=live_claims(claimed, now),
                      scopes={n: item_footprint(claimed[n]["body"], claimed[n]["labels"]) for n in ready},
                      handoffs=last_handoffs(claimed), refs=pr_refs(bodies),
                      open_numbers={p["number"] for p in bodies},
                      exclusive={n for n in ready if EXCLUSIVE in (claimed[n]["labels"] or ())})
        for key, name in AUDIT_NAMES.items():
            got = found[key]
            shown = (", ".join(f"#{a} before #{b}" for a, b in got) if key == "conflicts"
                     else ", ".join(f"#{a} with #{b}" for a, b in got) if key == "overlaps"
                     else " ".join(f"#{a}" for a in got))
            print(f"{len(got):4}  {name}" + (f": {shown}" if got else ""))
        if args.strict and any(found.values()):
            return 1
    elif args.command == "actuals":
        if args.number:
            found = item_rows(proj, args.number)
            rows = [found[n] for n in args.number if found.get(n)]
        else:
            rows = closed_within(items(proj), args.closed_days)
        plan = record_actuals(proj, rows, args.apply)
        for r, name, value in plan:
            print(f"#{r['number']}: {name} {value:g}" + ("" if r.get(NUMBER_KEYS[name]) is None or args.apply
                                                          else f" (was {r[NUMBER_KEYS[name]]:g})"))
        print(f"{len(plan)} values over {len(rows)} issues" + ("" if args.apply else " (a dry run: --apply writes them)"))
    elif args.command == "estimate":
        estimates, errors = [], []
        for path in args.files:
            with open(path) as f:
                got, bad = read_estimates(f)
            estimates += got
            errors += [f"{path}: {e}" for e in bad]
        if errors:
            print("\n".join(errors), file=sys.stderr)
            print(f"schedule.py estimate: {len(errors)} errors; nothing written", file=sys.stderr)
            return 1
        rows = items(proj)
        plan, problems = plan_estimates(rows, estimates)
        for line in problems:
            print(f"skipped {line}")
        if args.apply:
            write_estimates(proj, plan)
        open_tasks = [r for r in rows if r["state"] == "OPEN" and not r["epic"]]
        print(f"{len(plan)} values to write for {len({r['number'] for r, _, _ in plan})} issues, from "
              f"{len(estimates)} lines; {len(problems)} skipped"
              + ("" if args.apply else " (a dry run: --apply writes them)"))
        given = {r["number"] for r, name, _ in plan if name == ESTIMATE}
        print(f"coverage after: {sum(1 for r in open_tasks if r.get('estimate') or r['number'] in given)} of "
              f"{len(open_tasks)} open tasks have an {ESTIMATE!r}")
    elif args.command == "calibrate":
        body, result = calibrate(proj, args.closed_days, args.apply)
        print(body)
        print()
        print(describe_capacity(proj, capacity(proj)))
        report(proj, result, False)
        if not args.apply:
            print("a dry run: --apply records the actuals, posts this on #%d and re-packs" % PLAN_LOG)
    elif args.command == "calibration":
        rows = [r for r in closed_within(items(proj), args.closed_days)
                if r.get("actual_h") is not None or r.get("actual_layers") is not None]
        print(calibration(rows))
    elif args.command == "sync" and args.reset_iterations:
        rows = scheduled(proj)
        its, place, per = reset_plan(proj, rows, args.per_iteration)
        report_reset(proj, rows, its, place, per)
        if not args.apply:
            print("a dry run: --apply rewrites the field and places every open issue")
            return 0
        if not reset_iterations(proj, its):
            return 1
        report(proj, sync(proj, per=per, apply=True, rows=rows), False)
    elif args.command == "sync":
        if not args.claims:
            rows, unset = scheduled(proj), set()
            print(describe_capacity(proj, capacity(proj, args.per_iteration)))
            if args.fix_order:
                rows, moved = fix_order(proj, rows, args.apply)
                unset = {n for n, _ in moved}
                for n, after in moved:
                    print(f"#{n}: moved to just after its blocker #{after}" if after in
                          next(r for r in rows if r["number"] == n)["blockers"] else
                          f"#{n}: moved to just after #{after}, behind its blockers")
                print(f"{len(moved)} issues moved behind their blockers"
                      + ("" if args.apply else " (a dry run: --apply moves them)"))
            order = None
            if args.weak_edges:
                order, planned = weak_edge_order(proj, rows, args.weak_edges)
                print("\n".join(describe_weak_edges(planned)))
            report(proj, sync(proj, unset, per=args.per_iteration, apply=args.apply, rows=rows, order=order), True, rows)
            for n, prs in waiting(rows).items():
                print(f"#{n} waits on {' '.join(f'#{m}' for m in prs)}, still open: next passes it over")
            if not args.apply:
                print("the ranks and iterations above are a dry run: --apply makes them")
        sync_claims(proj, args.apply)
        sync_handoff(proj, args.apply)
        sync_claimable(proj, args.apply)
    elif args.command == "kind":
        set_kind(proj, item_row(proj, args.number)["item"], args.kind)
        show_one(proj, args.number)
    elif args.command == "saves":
        row = item_row(proj, args.number)
        row["saves_was"] = row.get("saves")
        print(set_saves(proj, row, args.value))
    elif args.command == "next":
        rows, ready = scheduled(proj), "ready" in proj["statuses"]
        candidates = [r["number"] for r in rows if ready and r.get("queue") == "ready"]
        claimed = claim_threads(rows, candidates)
        claims = live_claims(claimed, utcnow())
        busy = overlapping({n: item_footprint(claimed[n]["body"], claimed[n]["labels"]) for n in candidates}, claims,
                           {n for n in candidates if EXCLUSIVE in (claimed[n]["labels"] or ())})
        held = {n for n, s in claims.items() if s["holder"]}  # claimed by comment, not yet mirrored
        waits = waiting(rows)
        picked = next_items(rows, args.count, kind=args.kind, ready=ready, skip=set(busy) | held | set(waits),
                            claimable=args.claimable)
        row = picked[-1] if picked else None
        place = {r["number"]: k for k, r in enumerate(rows)}
        for n, held in busy.items():
            if row is None or place[n] < place[row["number"]]:
                print(f"skipped #{n}: its files are held by the claims in progress on "
                      f"{' '.join(f'#{m}' for m in held)} (two a crate, one a file, one if exclusive)",
                      file=sys.stderr)
        for n, prs in waits.items():
            if row is None or place.get(n, -1) < place[row["number"]]:
                print(f"skipped #{n}: waits on {' '.join(f'#{m}' for m in prs)}, still open", file=sys.stderr)
        if not picked:
            print("nothing can start" + (f" of kind {args.kind}" if args.kind else ""))
            return 1
        show(picked)
    elif args.command == "add":
        result = add(proj, args.number, args.per_iteration, args.kind)
        if result:
            report(proj, result, False)
        show_one(proj, args.number)
    elif args.command == "claim":
        print(claim(proj, args.number, args.agent, args.branch, args.layers, args.session, args.force,
                    split_paths(args.paths), args.env, args.lease_hours))
    elif args.command == "review":
        review(proj, args.number)
        show_one(proj, args.number)
    elif args.command == "release":
        release(proj, args.number, args.reason, args.agent, args.requeue)
        show_one(proj, args.number)
    elif args.command == "handoff":
        now = datetime.datetime.now(datetime.timezone.utc)
        work = parked_work(items(proj), project_prs(proj), open_prs())
        show_parked(work, now)
        if args.add:
            for p in work["prs"]:
                if not p.get("item"):
                    graphql("""mutation($p: ID!, $c: ID!) { addProjectV2ItemById(input: {projectId: $p, contentId: $c})
                      { item { id } } }""", p=proj["id"], c=p["issue"])
                    print(f"#{p['number']}: added to the project")
    elif args.command == "migrate-status":
        if labels_mark_claims(proj):
            sys.exit(f"schedule.py migrate-status: the {STATUS!r} field needs its Ready and In review options first")
        issues = items(proj)
        rows = issues + project_prs(proj)
        plan = plan_migration(rows, labelled_issues(),
                              issue_details([r["number"] for r in issues if r["state"] == "OPEN"]), args.ready,
                              options=set(proj["statuses"]))
        migrate_status(proj, rows, plan, args.apply)
        for key, name in (("ready", "made Ready"), ("no_agent", "in progress, no session ref in a claim comment"),
                          ("comment_claims", "claimed by a comment only, left out of Ready"),
                          ("outside", "labelled, but not in the project")):
            print(f"{len(plan[key]):4}  {name}" + (": " + " ".join(f"#{n}" for n in plan[key]) if plan[key] else ""))
        print(f"{len(plan['changes']):4}  changes" + ("" if args.apply else " (a dry run: --apply makes them)"))
    elif args.command == "move":
        report(proj, move(proj, args.number, None if args.first else args.after, args.per_iteration), False)
        shown = item_rows(proj, args.number)
        show([shown[n] for n in args.number if n in shown and shown[n]["state"] == "OPEN"])


if __name__ == "__main__":
    sys.exit(main())
