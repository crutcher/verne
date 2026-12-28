#!/usr/bin/env python3
"""The forward trajectory of Verne's plan, as one JSON file for the trajectory console (#1327, layer 4).

Everything here is derived from GitHub: the "Verne schedule" project (rank, Kind, Status, its Day
iterations, the estimates and actuals), the issues (milestones, labels, blockers, layer sub-issues,
domains and areas), the "Domain map" issue, the merged pull requests, the planning log (#1340) and the
open `decision` issues. Nothing is stored in the repository (docs/PLANNING.md). A plan step runs this and
republishes the console; between plan steps the console is not refreshed.

The forecast is `schedule.py`'s own: its measured room a day (`capacity`: agent-hours and layers) and
its packing (`derive`), run for the cone's edges at the room the interquartile range of the last
week's days would give (`budget_forecast`). Now, Next and Later are the project's Day iterations: today's,
tomorrow's, and the rest (`bands_by_day`).

    python3 tools/python/trajectory.py build/trajectory/trajectory.json \
        --coverage docs/design/inventory-coverage.json \
        --tests docs/design/julia-tests-coverage.json

`--coverage FILE` adds the coverage map (#2541): the inventory's per-file counts of the statements of
Julia's `base/` and `stdlib/` that lower (`tools/typescript/src/inventory.ts coverage` writes FILE), grouped
for the console's treemap, with the measurement's commit, date and Julia version.

`--tests FILE` (with `--coverage`) sets Julia's own tests beside those counts (#2862): how the last
run of the julia_tests corpus (#2551) fared per area (`bun tools/typescript/src/julia_tests.ts coverage
--json FILE` writes it, from `julia_tests.ts run`'s report). Each group gets its test files' counts
(tests, programs extracted, agree, in the expected-pass set, known differences, differ, timeout,
refused, Julia's errors, skipped) and top refusal blockers; each file of Julia's code a test file is
mostly of, that file's; each root, its totals. `tests_view` says how.
"""

import datetime
import itertools
import json
import os
import re
import statistics
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import schedule  # noqa: E402

OWNER, REPO = schedule.OWNER, schedule.REPO
PLAN_LOG = 1340
# Issue types (#1327 layer 3c): standing issues that are never work are type Log, and reports against
# Julia or Rattle are type Upstream report, whose label says which upstream. The sets below are the
# fallback for an issue whose type isn't set.
LOG_TYPE, UPSTREAM_TYPE = "Log", "Upstream report"
LOGS = {39, 246, PLAN_LOG}
UPSTREAM = {"upstream-julia": "julia", "upstream-rattle": "rattle"}


def type_name(issue):
    """An issue's type name, or None: from GraphQL's `issueType` or `gh --json issueType`."""
    return (issue.get("issueType") or {}).get("name") or issue.get("type")


def is_log(issue):
    """Whether an issue is a log: type Log, or with no type, one of `LOGS`."""
    kind = type_name(issue)
    return kind == LOG_TYPE if kind else issue["number"] in LOGS


def upstream_of(issue, labels):
    """Which upstream an issue reports against ("julia" or "rattle"), or None if it isn't an upstream
    report: type Upstream report, or with no type, an `upstream-*` label. The label says which; a
    report with no such label counts as Julia's."""
    which = [UPSTREAM[l] for l in labels if l in UPSTREAM]
    kind = type_name(issue)
    if kind:
        return (which or ["julia"])[0] if kind == UPSTREAM_TYPE else None
    return which[0] if which else None
SHOWN_LABELS = ("decision", "epic", "bug", "parsimony", "proof-debt", "findability")


def gh_json(*args):
    out = subprocess.run(["gh", *args], capture_output=True, text=True)
    if out.returncode:
        sys.exit(f"trajectory.py: gh {' '.join(args[:3])} failed: {out.stderr.strip()}")
    return json.loads(out.stdout)


def project_items(proj):
    """Every issue in the project, in rank order, with what the console shows."""
    out, after = [], None
    while True:
        data = schedule.graphql("""query($id: ID!, $after: String) { node(id: $id) { ... on ProjectV2 {
          items(first: 100, after: $after, orderBy: {field: POSITION, direction: ASC}) {
            pageInfo { hasNextPage endCursor }
            nodes {
              rank: fieldValueByName(name: "Rank") { ... on ProjectV2ItemFieldNumberValue { number } }
              kind: fieldValueByName(name: "Kind") { ... on ProjectV2ItemFieldSingleSelectValue { name } }
              status: fieldValueByName(name: "Status") { ... on ProjectV2ItemFieldSingleSelectValue { name } }
              content { ... on Issue { number title state url createdAt closedAt issueType { name } milestone { title }
                labels(first: 30) { nodes { name } }
                parent { number }
                subIssues(first: 50) { nodes { number title state url } }
                blockedBy(first: 50) { nodes { number state repository { nameWithOwner } } } } } } } } } }""",
                                  id=proj["id"], **({"after": after} if after else {}))
        page = data["node"]["items"]
        for node in page["nodes"]:
            issue = node.get("content") or {}
            if "number" not in issue:
                continue
            labels = [l["name"] for l in (issue.get("labels") or {}).get("nodes", [])]
            out.append({
                "number": issue["number"], "title": issue["title"], "url": issue["url"], "type": type_name(issue),
                "open": issue["state"] == "OPEN", "created": issue["createdAt"],
                "rank": (node.get("rank") or {}).get("number"),
                "kind": (node.get("kind") or {}).get("name"),
                "status": (node.get("status") or {}).get("name"),
                "milestone": (issue.get("milestone") or {}).get("title"),
                "labels": labels,
                "parent": (issue.get("parent") or {}).get("number"),
                "layers": [{"number": s["number"], "title": s["title"], "url": s["url"], "done": s["state"] != "OPEN"}
                           for s in (issue.get("subIssues") or {}).get("nodes", [])],
                "blockers": sorted(b["number"] for b in (issue.get("blockedBy") or {}).get("nodes", [])
                                   if b["state"] == "OPEN" and b["repository"]["nameWithOwner"] == f"{OWNER}/{REPO}"),
            })
        if not page["pageInfo"]["hasNextPage"]:
            return out
        after = page["pageInfo"]["endCursor"]


def units(item):
    """How much of the queue an issue is: its open layers, or one if it has none."""
    return max(1, sum(1 for l in item["layers"] if not l["done"]))


def place_queue(items):
    """Each ranked item's place in the queue: the cumulative units (`units`) in rank order."""
    done_before = 0
    for item in items:
        done_before += units(item)
        item["queue"] = done_before


def scaled(cap, factor):
    """`schedule.capacity`'s room times `factor`: each budget, or the task count, at least 1."""
    if isinstance(cap, dict):
        return {**cap, "budget": tuple(max(1, b * factor) for b in cap["budget"])}
    return max(1, round(cap * factor))


# The days whose agent-hours set the cone's width (`spread_of`).
SPREAD_DAYS = 7


def spread_of(days):
    """The cone's factors from the recent days' agent-hours (`schedule.actual_days`, the last
    `SPREAD_DAYS`): their interquartile range over their median, (third quartile, first quartile), so
    the band is the likely range and not the worst day; (1, 1) with no hours. The days before the
    first with any hours are left out: the record hadn't started."""
    days = list(itertools.dropwhile(lambda h: not h, days))
    if len(days) < 2:
        return 1.0, 1.0
    q1, med, q3 = statistics.quantiles(days, n=4, method="inclusive")
    if not med:
        return 1.0, 1.0
    return q3 / med, q1 / med


def budget_forecast(rows, cap, factors, today):
    """Each open issue's ETA and each milestone's, from `schedule.derive` at the room `cap`
    (`schedule.capacity`) and at it times the fast and slow `factors` (`spread_of`): {"from": the fast
    run's day, "mid": the measured run's, "to": the slow run's}, as dates and as days from `today`
    (`days_from`, `days_mid`, `days_to`; day 0 is today's iteration). Returns (ETAs by number, ETAs by
    milestone, the ETA of the last task)."""
    fast, slow = factors
    runs = [schedule.derive(rows, scaled(cap, f)) for f in (fast, 1, slow)]
    at = lambda d: (today + datetime.timedelta(days=d)).isoformat()
    eta = lambda ds: {"from": at(ds[0]), "mid": at(ds[1]), "to": at(ds[2]),
                      "days_from": ds[0], "days_mid": ds[1], "days_to": ds[2]}
    by_number = {r["number"]: eta([run[r["number"]] for run in runs]) for r in rows}
    ends = {}
    for r in rows:
        if r["milestone"]:
            ends[r["milestone"]] = [max(a, run[r["number"]]) for a, run in
                                    zip(ends.get(r["milestone"], [0, 0, 0]), runs)]
    tasks = [r for r in rows if not r["epic"]]
    last = eta([max(run[r["number"]] for r in tasks) for run in runs]) if tasks else None
    return by_number, {m: eta(ds) for m, ds in ends.items()}, last


def coverage(rows):
    """How many open tasks (not epics) carry each estimate."""
    tasks = [r for r in rows if not r["epic"]]
    return {"tasks": len(tasks), "hours": sum(1 for r in tasks if r.get("estimate")),
            "layers": sum(1 for r in tasks if r.get("est_layers"))}


MILESTONE_CODE = re.compile(r"^\s*([A-Za-z]+\d+)\b\s*[:.\-\u2013\u2014]?\s*(.*)$", re.S)
NAME_BREAK = re.compile(r"\s+[\u2013\u2014-]\s+|:\s|;\s|,\s|\s\(")
SHORT_WORDS = 5


def short_name(title, description=""):
    """A milestone's short human name, for the console's labels: its title after the code ("M9
    Parametric types", "M9: Parametric types" -> "Parametric types"), cut at a dash, colon, comma or
    parenthesis when that leaves more than `SHORT_WORDS` words. With no name in the title, the first
    clause of the description, if short enough; else the code (or the whole title, with no code)."""
    m = MILESTONE_CODE.match(title or "")
    code, name = (m.group(1), m.group(2).strip()) if m else ((title or "").strip(), "")
    if not m and code:
        return code
    if not name:
        lead = NAME_BREAK.split((description or "").strip().split("\n")[0], maxsplit=1)[0].strip().rstrip(".")
        name = lead if lead and len(lead.split()) <= SHORT_WORDS else ""
    if len(name.split()) > SHORT_WORDS:
        name = NAME_BREAK.split(name, maxsplit=1)[0].strip()
    return name or code


def milestone_etas(milestones, queue, hist, ends=None, planned=None):
    """Each milestone with its ETA: `ends[title]` (`budget_forecast`'s), else the ETA of its last item
    in the ranked queue. `status` says which: "done" (no open issues), "unqueued" (open issues, none of
    them ranked in the queue), "history" (nothing measured to estimate from), "beyond" (no ETA) or
    "eta". `left` is the units of its queued items, `queue` its last item's place, `short` its short
    name (`short_name`), `planned` its last Day iteration in the project, as (date, title)."""
    last, left = {}, {}
    for i in queue:
        if i.get("milestone"):
            last[i["milestone"]] = i
            left[i["milestone"]] = left.get(i["milestone"], 0) + units(i)
    out = []
    for m in milestones:
        it = last.get(m["title"])
        eta = (ends or {}).get(m["title"]) if ends is not None else it and it.get("eta")
        day = (planned or {}).get(m["title"])
        row = {**m, "short": short_name(m["title"], m.get("description")), "left": left.get(m["title"], 0), "queue": it and it["queue"],
               "last": it and it["number"], "eta": eta if it else None,
               "planned": {"date": day[0], "day": day[1]} if day else None}
        row["status"] = ("done" if not m["open"] else "unqueued" if not it else "history" if not hist["enough"]
                         else "eta" if row["eta"] else "beyond")
        out.append(row)
    return out


STEP = re.compile(r"^##\s*Plan step\s+(\d+)\s*(?:\(([^)]*)\))?\s*:?\s*(.*)$", re.M)


def plan_steps(comments):
    """The planning log's steps, newest first: number, date, title, link and its first paragraph."""
    out = []
    for c in comments:
        m = STEP.search(c["body"])
        if not m:
            continue
        rest = c["body"][m.end():].strip().split("\n\n")[0].strip()
        out.append({"n": int(m.group(1)), "date": m.group(2) or c["createdAt"][:10], "title": m.group(3).strip(),
                    "at": c["createdAt"], "url": c["url"], "lead": rest[:400]})
    return sorted(out, key=lambda s: s["n"], reverse=True)


# A comment that asks the maintainer a question, by its first line: "**Decision for the maintainer: ...**",
# "**Decision needed: ...**", "**Decision: ...**", "... with a question at the end", "**Still open for
# the maintainer ...**". An answer: "**Decision (maintainer, DATE): ...**", "**Maintainer's answer ...**".
ASKS = re.compile(r"\bquestion|\bdecision(?: for the maintainer| needed)?\s*:|still open for the maintainer", re.I)
ANSWERS = re.compile(r"\bdecision\s*\(maintainer|maintainer'?s answer", re.I)


LEAD_CHARS = 240


def first_line(text):
    return next((line for line in (text or "").splitlines() if line.strip()), "")


def lead(text):
    """A post's first line as plain text, for the console: Markdown's emphasis marks dropped, cut at
    `LEAD_CHARS`."""
    line = re.sub(r"\*\*|__", "", first_line(text)).strip()
    return line if len(line) <= LEAD_CHARS else line[:LEAD_CHARS - 1].rstrip() + "…"


def decisions_of(issues):
    """The console's Decisions tab: each open `decision` issue (`gh issue list --json
    number,title,url,body,createdAt,comments`) with `question`, its latest comment that asks (`ASKS`,
    read on the first line; the issue's own body if it asks and no comment does), and `answer`, the
    latest that answers (`ANSWERS`), each as {"url", "at", "lead"} (`lead`) or None. `waiting` is whether the question is
    still open: no answer since it (an issue with no question found waits too, as its label says).
    Waiting issues first, then by the question's time, newest first."""
    out = []
    for i in issues:
        posts = [{"url": i["url"], "at": i.get("createdAt"), "text": i.get("body")}]
        posts += [{"url": c["url"], "at": c["createdAt"], "text": c.get("body")} for c in i.get("comments") or ()]
        line = lambda p: first_line(p["text"])
        asks = [p for p in posts if ASKS.search(line(p)) and not ANSWERS.search(line(p))]
        answers = [p for p in posts if ANSWERS.search(line(p))]
        pick = lambda ps: {"url": ps[-1]["url"], "at": ps[-1]["at"], "lead": lead(ps[-1]["text"])} if ps else None
        question, answer = pick(asks), pick(answers)
        waiting = not answer or bool(question and (question["at"] or "") > (answer["at"] or ""))
        out.append({"number": i["number"], "title": i["title"], "url": i["url"], "question": question,
                    "answer": answer, "waiting": waiting})
    out.sort(key=lambda d: (d["question"] or {}).get("at") or "", reverse=True)
    out.sort(key=lambda d: not d["waiting"])
    return out


def state_of(item):
    """The queue state the console shows: the project's Status, read with the older label."""
    status = (item["status"] or "").lower()
    if "decision" in item["labels"]:
        return "decision"
    claimed = schedule.claim_state({"queue": schedule.queue_state(status), "labels": item["labels"]})
    if claimed:
        return claimed
    if item["blockers"]:
        return "blocked"
    if status == "ready":
        return "ready"
    return "backlog"


NOW_STATES = ("progress", "review", "decision")


def bands_by_day(items, today):
    """Each queue item's band, from `items`, a list of (number, state, its Day iteration's start date
    or None): "now" (claimed, in review or waiting on a decision, or in today's iteration or an
    earlier one), "next" (tomorrow's), "soon" (the day after) or "later" (after, or in none). The
    console's columns and the domain view's "scheduled in this work" (now, next and soon) both read
    this."""
    out = {}
    for number, state, start in items:
        ahead = (datetime.date.fromisoformat(start) - today).days if start else None
        out[number] = ("now" if state in NOW_STATES or (ahead is not None and ahead <= 0) else
                       "later" if ahead is None or ahead > 2 else ("next", "soon")[ahead - 1])
    return out


HORIZON = ("now", "next", "soon")

# The domain view (#1327): domains are a Julia surface map plus tooling domains, listed with their
# expected size in layers in the "Domain map" issue; each issue carries one `domain:<id>` label.
DOMAIN_MAP_TITLE = "Domain map"
DOMAIN_BLOCK = re.compile(r"^```[ \t]*domains[ \t]*\n(.*?)^```", re.M | re.S)
UNASSIGNED = "unassigned"
NO_AREA = "(no area)"


def domain_map(body):
    """The domains in a Domain map issue's body: the JSON array in its fenced `domains` block, each
    with id, name, group ("julia" or "tooling"), expected (layers), summary and basis. [] if the body
    has no such block."""
    m = DOMAIN_BLOCK.search(body or "")
    if not m:
        return []
    out = []
    for d in json.loads(m.group(1)):
        out.append({"id": str(d["id"]), "name": d.get("name") or d["id"], "group": d.get("group") or "tooling",
                    "expected": int(d.get("expected") or 0), "summary": d.get("summary") or "",
                    "basis": d.get("basis") or ""})
    return out


REF = re.compile(r"(?<![\w/&])#(\d+)\b")
BODY_REF = re.compile(r"\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?|part of|for|of)\s+#(\d+)\b", re.I)


def pr_refs(pr, known):
    """The issues in `known` that a merged PR is a layer of: those its title names (`#N` as a whole
    token); if its title names none, those its body closes, fixes or resolves, or names as "part of",
    "for" or "of" (#1224's "Layer 4a of #1224"). A body's passing mentions ("see #1340") don't count,
    so a PR is not a layer of every issue it cites."""
    title = {int(n) for n in REF.findall(pr.get("title") or "")} & known
    if title:
        return title
    return {int(n) for n in BODY_REF.findall(pr.get("body") or "")} & known


def is_epic(issue):
    return issue.get("type") == "Epic" or "epic" in issue["labels"]


def chunks_of(issues):
    """The chunks, by number, and which chunk each layer sub-issue belongs to. A chunk is one planned
    stack: an issue that is work (not a log or an upstream report), not an epic (a container of
    chunks), not closed as not planned, and not a layer (a sub-issue of a non-epic issue)."""
    by = {i["number"]: i for i in issues}
    chunks, layer_of = {}, {}
    for i in issues:
        if is_log(i) or upstream_of(i, i["labels"]) or is_epic(i) or i.get("reason") in ("NOT_PLANNED", "DUPLICATE"):
            continue
        parent = by.get(i.get("parent"))
        if parent and not is_epic(parent):
            continue
        chunks[i["number"]] = i
    for n, i in chunks.items():
        for s in i["subs"]:
            layer_of[s["number"]] = n
    return chunks, layer_of


def domain_of(issue):
    """An issue's domain id from its `domain:<id>` label, or None."""
    return next((l.split(":", 1)[1] for l in issue["labels"] if l.startswith("domain:")), None)


def areas_of(issue):
    return sorted(l for l in issue["labels"] if l.startswith("area:")) or [NO_AREA]


def domains(dmap, issues, prs, band, queue_info):
    """The domain view: each domain of `dmap` (plus Unassigned, for chunks with no domain label or one
    not in the map) with its layers done, scheduled (open chunks in the horizon: Now, Next and Soon),
    pending (other open chunks) and unplanned (what the expected size leaves), and its chunks by area.

    `issues` are every issue, normalized (number, title, url, open, reason, type, labels, parent,
    subs, closed); `prs` the merged PRs (number, title, body, url, mergedAt); `band` a queue item's
    band by number (`bands`); `queue_info` a queue item's rank position and forecast by number."""
    chunks, layer_of = chunks_of(issues)
    prs_of = {n: [] for n in chunks}
    for pr in sorted(prs, key=lambda p: p.get("mergedAt") or ""):
        for n in {layer_of.get(r, r) for r in pr_refs(pr, set(chunks) | set(layer_of))}:
            prs_of[n].append({"number": pr["number"], "title": pr["title"], "url": pr["url"]})
    ids = [d["id"] for d in dmap]
    dom_of = {n: (domain_of(i) if domain_of(i) in ids else UNASSIGNED) for n, i in chunks.items()}

    def done_layers(i):
        return max(len(prs_of[i["number"]]), sum(1 for s in i["subs"] if s["done"]),
                   0 if i["open"] else 1)

    closed_sizes = {}
    for n, i in chunks.items():
        if not i["open"]:
            closed_sizes.setdefault(dom_of[n], []).append(done_layers(i))
    every = [s for v in closed_sizes.values() for s in v]
    fallback = statistics.mean(every) if every else 1

    def mean_of(d):
        sizes = closed_sizes.get(d)
        return max(1, round(statistics.mean(sizes) if sizes else fallback))

    rows = {}
    for n, i in chunks.items():
        d = dom_of[n]
        done = done_layers(i)
        left = sum(1 for s in i["subs"] if not s["done"]) if i["open"] else 0
        estimated = bool(i["open"] and not left)
        if estimated:
            left = max(1, mean_of(d) - done)
        state = "done" if not i["open"] else "scheduled" if band.get(n) in HORIZON else "pending"
        info = queue_info.get(n) or {}
        rows.setdefault(d, []).append({
            "number": n, "title": i["title"], "url": i["url"], "state": state, "band": band.get(n),
            "layers_done": done, "layers_left": left, "estimated": estimated, "areas": areas_of(i),
            "prs": prs_of[n], "subissues": [{k: s[k] for k in ("number", "title", "url", "done")} for s in i["subs"]],
            "rank": info.get("queue"), "eta": info.get("eta"), "closed": i.get("closed")})
    out = []
    shown = dmap + ([{"id": UNASSIGNED, "name": "Unassigned", "group": "unassigned", "expected": 0,
                      "summary": "Work with no domain label, or one not in the Domain map.", "basis": ""}]
                    if rows.get(UNASSIGNED) else [])
    order = {"scheduled": 0, "pending": 1, "done": 2}
    for d in shown:
        cs = rows.get(d["id"], [])
        # Open chunks by rank (unranked last), then done ones, newest first.
        cs.sort(key=lambda c: c["closed"] or "", reverse=True)
        cs.sort(key=lambda c: (order[c["state"]], c["rank"] if c["rank"] is not None else float("inf")))
        done = sum(c["layers_done"] for c in cs)
        scheduled = sum(c["layers_left"] for c in cs if c["state"] == "scheduled")
        pending = sum(c["layers_left"] for c in cs if c["state"] == "pending")
        areas = {}
        for c in cs:
            areas.setdefault(c["areas"][0], []).append(c)
        out.append({**d, "done": done, "scheduled": scheduled, "pending": pending,
                    "unplanned": max(0, d["expected"] - done - scheduled - pending),
                    "over": done + scheduled + pending > d["expected"],
                    "mean": mean_of(d["id"]), "chunks": len(cs),
                    "areas": [{"area": a, "chunks": areas[a]}
                              for a in sorted(areas, key=lambda a: (a == NO_AREA, a))]})
    return out


def repo_issues():
    """Every issue in the repository, open and closed, normalized for `domains`."""
    out, after = [], None
    while True:
        data = schedule.graphql("""query($owner: String!, $repo: String!, $after: String) {
          repository(owner: $owner, name: $repo) { issues(first: 100, after: $after, states: [OPEN, CLOSED]) {
            pageInfo { hasNextPage endCursor }
            nodes { number title state stateReason url closedAt issueType { name }
              labels(first: 40) { nodes { name } } parent { number }
              subIssues(first: 50) { nodes { number title state url } } } } } }""",
                                owner=OWNER, repo=REPO, **({"after": after} if after else {}))
        page = data["repository"]["issues"]
        for i in page["nodes"]:
            out.append({"number": i["number"], "title": i["title"], "url": i["url"], "open": i["state"] == "OPEN",
                        "reason": i.get("stateReason"), "type": type_name(i), "closed": i.get("closedAt"),
                        "labels": [l["name"] for l in i["labels"]["nodes"]],
                        "parent": (i.get("parent") or {}).get("number"),
                        "subs": [{"number": s["number"], "title": s["title"], "url": s["url"], "done": s["state"] != "OPEN"}
                                 for s in i["subIssues"]["nodes"]]})
        if not page["pageInfo"]["hasNextPage"]:
            return out
        after = page["pageInfo"]["endCursor"]


def fetch_domain_map():
    """The domains from the issue titled exactly "Domain map", or [] if there is none yet."""
    found = gh_json("issue", "list", "-R", f"{OWNER}/{REPO}", "--state", "all", "--search",
                    f'in:title "{DOMAIN_MAP_TITLE}"', "--json", "number,title,body")
    return next((domain_map(i["body"]) for i in found if i["title"].strip() == DOMAIN_MAP_TITLE), [])


def queue_of(open_items):
    """The ranked queue, the upstream reports and the issues in Handoff or Float, from the project's
    open items in rank order. A log is in none of them, and nor is a layer: a sub-issue of an open
    issue that isn't an epic, shown under its parent. A sub-issue of an epic is a task, and is in the
    queue. Handoff and Float issues stay out of the queue and the forecast."""
    by_number = {i["number"]: i for i in open_items}
    upstream = {name: [] for name in UPSTREAM.values()}
    queue, parked = [], []
    for item in open_items:
        which = upstream_of(item, item["labels"])
        parent = by_number.get(item["parent"])
        row = {"queue": schedule.queue_state(item["status"]), "labels": item["labels"]}
        waits = schedule.parked(row) or ("float" if schedule.floating(row) else None)
        if which:
            upstream[which].append({"number": item["number"], "title": item["title"], "url": item["url"]})
        elif waits:
            parked.append({"number": item["number"], "title": item["title"], "url": item["url"], "parked": waits})
        elif is_log(item) or (parent and not is_epic(parent)):
            continue  # a log, or a layer shown under its parent
        else:
            queue.append(item)
    return queue, upstream, parked


def handoff_view(issues, stacks, today):
    """The console's Handoff panel: the stacks of PRs in Handoff or Float (`schedule.stacks_of`, each PR
    with its `parked`), the issues (`queue_of`'s third list), and `counts`: the PRs and issues in
    Handoff and in Float, kept apart (Handoff is mergeable by the agent, Float never; FLOW.md). A PR in
    a stack only as the base of a parked one counts in neither."""
    def age(t):
        return max(0, (today - datetime.date.fromisoformat(t[:10])).days) if t else None

    counts = {k: {"prs": 0, "issues": 0} for k in ("handoff", "float")}
    for st in stacks:
        for p in st["prs"]:
            if p.get("parked") in counts:
                counts[p["parked"]]["prs"] += 1
    for i in issues:
        if i.get("parked") in counts:
            counts[i["parked"]]["issues"] += 1
    return {"counts": counts, "stacks": [{"base": st["base"], "main": st["main"], "prs": [
                {"number": p["number"], "title": p["title"], "url": p["url"], "author": p.get("author"),
                 "mergeable": p.get("mergeable"), "parked": p.get("parked"), "age": age(p.get("created")),
                 "base": p.get("base"), "head": p.get("head")} for p in st["prs"]]} for st in stacks],
            "issues": issues}


def build(today=None):
    today = today or schedule.local_today()
    proj = schedule.project()
    every = project_items(proj)
    open_items = [i for i in every if i["open"]]
    queue, upstream, parked_issues = queue_of(open_items)
    # The forecast, as schedule.py makes it: its rows, its measured room, its packing.
    srows_all = schedule.items(proj)
    srows = schedule.scheduled(proj, srows_all)
    cap = schedule.capacity(proj, duration=1)
    per_day = schedule.actual_days(srows_all, (proj.get("actuals") or {}).get("median", (None,))[0],
                                   days=SPREAD_DAYS)
    factors = spread_of(per_day)
    etas, ends, clears = budget_forecast(srows, cap, factors, today)
    by_row = {r["number"]: r for r in srows}
    place_queue(queue)
    for i in queue:
        i["state"] = state_of(i)
        i["eta"] = etas.get(i["number"])
    hist = {"enough": bool(srows), "measured": isinstance(cap, dict)}
    band = bands_by_day([(i["number"], i["state"], (by_row.get(i["number"]) or {}).get("iteration_start"))
                         for i in queue], today)
    planned = schedule.milestone_ends(srows, lambda r: (r["iteration_start"], r["iteration"]) if r["iteration_start"] else None)
    prs = gh_json("pr", "list", "-R", f"{OWNER}/{REPO}", "--state", "merged", "--limit", "3000",
                  "--json", "number,title,body,url,mergedAt")
    doms = domains(fetch_domain_map(), repo_issues(), prs, band,
                   {i["number"]: {"queue": i["queue"], "eta": i["eta"]} for i in queue})
    log = gh_json("issue", "view", str(PLAN_LOG), "-R", f"{OWNER}/{REPO}", "--json", "comments")
    project_prs = schedule.project_prs(proj)
    waiting = schedule.parked_work([], project_prs, schedule.open_prs())
    asked = gh_json("issue", "list", "-R", f"{OWNER}/{REPO}", "--label", "decision", "--state", "open",
                    "--limit", "200", "--json", "number,title,url,body,createdAt,comments")
    milestones = [{"title": m["title"], "open": m["open_issues"], "closed": m["closed_issues"], "due": m.get("due_on"),
                   "description": (m.get("description") or "")[:300]}
                  for m in gh_json("api", f"repos/{OWNER}/{REPO}/milestones?state=all&per_page=100")]
    return {
        "generated": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes"),
        "today": today.isoformat(),
        "estimate": {**hist, "window": schedule.RATE_DAYS,
                     "budget": list(cap["budget"]) if isinstance(cap, dict) else None,
                     "default": list(cap["default"]) if isinstance(cap, dict) else None,
                     "per_iteration": None if isinstance(cap, dict) else cap,
                     "hours_closed": round((proj.get("actuals") or {}).get("hours", 0), 1),
                     "layers_merged": proj.get("merged"), "days": [round(h, 1) for h in per_day],
                     "factors": [round(f, 2) for f in factors], "clears": clears,
                     "coverage": coverage(srows), "scale": list(schedule.SCALE)},
        "steps": plan_steps(log["comments"]),
        "queue": [{
            "number": i["number"], "title": i["title"], "url": i["url"], "kind": i["kind"],
            "milestone": i["milestone"], "state": i["state"], "band": band[i["number"]], "blockers": i["blockers"],
            "labels": [l for l in i["labels"] if l in SHOWN_LABELS],
            "layers": i["layers"], "queue": i["queue"], "eta": i["eta"],
            "day": (by_row.get(i["number"]) or {}).get("iteration"),
            "date": (by_row.get(i["number"]) or {}).get("iteration_start"),
            "hours": (by_row.get(i["number"]) or {}).get("estimate"),
            "est_layers": (by_row.get(i["number"]) or {}).get("est_layers")} for i in queue],
        "upstream": upstream,
        "handoff": handoff_view(parked_issues, waiting["stacks"], today),
        "domains": doms,
        "milestones": milestone_etas(sorted(milestones, key=lambda m: (m["title"][0], int(re.sub(r"\D", "", m["title"].split()[0]) or 0))),
                                     queue, hist, ends, planned),
        "decisions": decisions_of(asked),
    }


ROOT_NAMES = {"base": "Base", "stdlib": "stdlib"}


def issue_ref(text):
    """A gap's issue as the inventory writes it ("#2076", "#1998 (survey)", "—", "none filed"): its
    number, or None, and whether it is a needs-survey issue."""
    m = re.match(r"#(\d+)", text or "")
    return (int(m.group(1)) if m else None), "survey" in (text or "")


def coverage_view(cov, today):
    """The coverage map's data from the inventory's export: each root (Base, stdlib), its groups (a
    Base folder, a stdlib package) and their files, each with its statements and the statements that
    lower, the files' top gaps as indices into `gaps`, and the age of the measurement in days."""
    for k in ("measured", "verne", "julia", "roots", "gaps", "files"):
        if k not in cov:
            raise ValueError(f"coverage: no {k!r}")
    roots = {}
    for root, group, path, n, low, gaps in cov["files"]:
        if root not in cov["roots"]:
            raise ValueError(f"coverage: {path}'s root {root!r} isn't in roots")
        if not 0 <= low <= n or any(not 0 <= g < len(cov["gaps"]) for g, _ in gaps):
            raise ValueError(f"coverage: {path}'s counts or gaps are out of range")
        groups = roots.setdefault(root, {})
        groups.setdefault(group, []).append({"path": path, "name": path.rsplit("/", 1)[-1], "statements": n,
                                             "lower": low, "gaps": [list(g) for g in gaps]})

    def total(xs):
        return sum(x["statements"] for x in xs), sum(x["lower"] for x in xs)

    out_roots = []
    for root, meta in cov["roots"].items():
        groups = []
        for name, files in sorted(roots.get(root, {}).items(), key=lambda kv: kv[0].lower()):
            files.sort(key=lambda f: (-f["statements"], f["path"]))
            n, low = total(files)
            groups.append({"name": name, "statements": n, "lower": low, "files": files})
        groups.sort(key=lambda g: (-g["statements"], g["name"]))
        n, low = total(groups)
        out_roots.append({"id": root, "name": ROOT_NAMES.get(root, root), "module": meta.get("module"),
                          "statements": n, "lower": low, "groups": groups,
                          "not_measured": meta.get("not_measured") or {}})
    gaps = []
    for name, issue, *code in cov["gaps"]:  # a third item is the gap's refusal code (#2544), when it has one
        number, survey = issue_ref(issue)
        gaps.append({"name": name, "issue": number, "survey": survey, "code": code[0] if code else None})
    measured = datetime.date.fromisoformat(cov["measured"])
    return {"measured": cov["measured"], "age_days": (today - measured).days, "verne": cov["verne"],
            "julia": cov["julia"], "julia_commit": cov.get("julia_commit"), "gaps": gaps, "roots": out_roots,
            "issues_url": f"https://github.com/{OWNER}/{REPO}/issues/"}


# The verdicts of a program julia_tests.ts extracted: they sum to `extracted`, which with `skipped` is `tests`.
RAN_VERDICTS = ("agree", "known", "differ", "timeout", "refused", "julia_error", "no_throw")
NEEDED_COUNTS = {"tests", "extracted", "skipped", "passing", *RAN_VERDICTS}
TEST_KEYS = ("measured", "verne", "julia", "julia_commit", "counts", "totals", "roots", "areas", "files", "unmapped")


def tests_view(cov, tests, today):
    """Julia's own tests on the coverage map (#2862): `cov` is `coverage_view`'s result, changed in
    place; `tests` is `julia_tests.ts coverage --json`'s export. Each group a test area names gets
    `tests`, its counts with its top blockers (`[blocker, programs, issues]`) and how many test files;
    each file of Julia's code that test files are of, their counts summed; each root, its totals. The
    measurement goes in `cov["tests"]`, with the areas that name no group of the map (`orphans`) and the
    test files no area holds (`unmapped`).

    The tests' map is presubmit's, so it is on the reference Julia; the inventory's export is measured
    by hand and can lag a change of reference (#3292). Measured on another Julia, the map is kept and
    marked stale, `cov["stale"]`: the map's Julia and the tests' (the reference), which the console
    shows beside the map's date. Its files are matched by path, which a new Julia rarely moves."""
    for k in TEST_KEYS:
        if k not in tests:
            raise ValueError(f"tests: no {k!r}")
    if cov.get("julia_commit") and tests["julia_commit"] != cov["julia_commit"]:
        cov["stale"] = {"julia": cov["julia"], "julia_commit": cov["julia_commit"], "reference": tests["julia"],
                        "reference_commit": tests["julia_commit"]}
    keys = list(tests["counts"])

    def counts(c, what):
        if (sorted(c) != sorted(keys) or not NEEDED_COUNTS <= set(keys)
                or any(not isinstance(v, int) or v < 0 for v in c.values())):
            raise ValueError(f"tests: {what}'s counts aren't the export's {keys}")
        if (sum(c[k] for k in RAN_VERDICTS) != c["extracted"] or c["extracted"] + c["skipped"] != c["tests"]
                or c["passing"] > c["tests"]):
            raise ValueError(f"tests: {what}'s counts don't add up")
        return dict(c)

    groups = {(r["id"], g["name"]): g for r in cov["roots"] for g in r["groups"]}
    files = {f["path"]: f for g in groups.values() for f in g["files"]}
    orphans = []
    for a in tests["areas"]:
        c = counts(a["counts"], f"{a['root']}:{a['group']}")
        g = groups.get((a["root"], a["group"]))
        if g is None:
            orphans.append(f"{a['root']}:{a['group']}")
            continue
        g["tests"] = {**c, "files": a["files"],
                      "blockers": [[b["blocker"], b["programs"], b["issues"]] for b in a["blockers"]]}
    for t in tests["files"]:
        c = counts(t["counts"], t["test"])
        f = files.get(t.get("file"))
        if f is None:
            continue
        into = f.setdefault("tests", {**{k: 0 for k in keys}, "of": []})
        for k in keys:
            into[k] += c[k]
        into["of"].append(t["test"])
    for r in cov["roots"]:
        if r["id"] in tests["roots"]:
            r["tests"] = counts(tests["roots"][r["id"]], r["id"])
    measured = datetime.date.fromisoformat(tests["measured"])
    cov["tests"] = {"measured": tests["measured"], "age_days": (today - measured).days, "verne": tests["verne"],
                    "julia": tests["julia"], "totals": counts(tests["totals"], "the totals"),
                    "orphans": sorted(orphans), "unmapped": list(tests["unmapped"])}
    return cov


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    cov_path = None
    if "--coverage" in argv:
        k = argv.index("--coverage")
        cov_path = argv[k + 1]
        argv = argv[:k] + argv[k + 2:]
    tests_path = None
    if "--tests" in argv:
        k = argv.index("--tests")
        tests_path = argv[k + 1]
        argv = argv[:k] + argv[k + 2:]
        if cov_path is None:
            sys.exit("trajectory.py: --tests sets the tests on the coverage map: give --coverage too")
    path = argv[0] if argv else "build/trajectory/trajectory.json"
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    cov = None
    if cov_path:  # read first, so that a bad file stops the build before its GitHub calls
        with open(cov_path) as f:
            cov = coverage_view(json.load(f), schedule.local_today())
        if tests_path:
            with open(tests_path) as f:
                tests_view(cov, json.load(f), schedule.local_today())
    data = build()
    if cov is not None:
        data["coverage"] = cov
    with open(path, "w") as f:
        json.dump(data, f, indent=None, separators=(",", ":"))
    e = data["estimate"]
    room = (f"{e['budget'][0]:g} agent-hours and {e['budget'][1]:g} layers a day" if e["budget"]
            else f"{e['per_iteration']} tasks a day")
    print(f"{path}: {len(data['queue'])} queued, {sum(len(v) for v in data['upstream'].values())} upstream, "
          f"{len(data['steps'])} plan steps, {sum(d['waiting'] for d in data['decisions'])} decisions waiting, room {room}, cone x{e['factors'][1]}..x{e['factors'][0]}, "
          f"queue clears day {e['clears'] and e['clears']['days_mid']}; estimates on "
          f"{e['coverage']['hours']}/{e['coverage']['tasks']} tasks (hours), {e['coverage']['layers']} (layers)")
    if cov is not None:
        print("coverage: " + "; ".join(f"{r['name']} {r['lower']}/{r['statements']} statements lower"
                                       for r in data["coverage"]["roots"])
              + f", measured {data['coverage']['measured']} at {data['coverage']['verne']}")
        if "stale" in cov:
            st = cov["stale"]
            print(f"coverage: stale, measured on Julia {st['julia']} ({st['julia_commit'][:10]}); the reference is "
                  f"{st['reference']} ({st['reference_commit'][:10]}): regenerate it with tools/typescript/src/inventory.ts (#3292)")
    if cov is not None and "tests" in cov:
        t = cov["tests"]["totals"]
        print(f"julia tests: {t['agree']} of {t['extracted']} programs agree ({t['passing']} in the expected-pass set), "
              f"{t['refused']} refused, measured {cov['tests']['measured']} at {cov['tests']['verne']}")


if __name__ == "__main__":
    main()
