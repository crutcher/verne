"""Tests for trajectory.py's pure parts: the forecast from schedule.py's room and packing and the
milestones' ETAs, the planning log's steps, the open decisions, the queue state, the bands by day, the
domain view and the coverage map."""

import datetime
import unittest

import trajectory

D = datetime.date


def item(number, layers=(), labels=(), status=None, blockers=()):
    return {"number": number, "layers": [{"done": d} for d in layers], "labels": list(labels), "status": status,
            "blockers": list(blockers)}


class Types(unittest.TestCase):
    def test_upstream_of_reads_the_type_and_the_label_says_which(self):
        self.assertEqual(trajectory.upstream_of({"type": "Upstream report"}, ["upstream-rattle"]), "rattle")
        self.assertEqual(trajectory.upstream_of({"type": "Upstream report"}, []), "julia")
        self.assertIsNone(trajectory.upstream_of({"type": "Task"}, ["upstream-julia"]))
        self.assertEqual(trajectory.upstream_of({"type": None}, ["upstream-julia"]), "julia")
        self.assertIsNone(trajectory.upstream_of({"type": None}, ["bug"]))

    def test_is_log_reads_the_type(self):
        self.assertTrue(trajectory.is_log({"number": 1500, "type": "Log"}))
        self.assertFalse(trajectory.is_log({"number": 246, "type": "Task"}))
        self.assertTrue(trajectory.is_log({"number": 246, "type": None}))


def task(n, milestone=None, h=None, l=None, epic=False, blockers=()):
    """An open row as schedule.py's `scheduled` gives it, with what `derive` reads."""
    return {"number": n, "milestone": milestone, "epic": epic, "blockers": list(blockers), "estimate": h,
            "est_layers": l}


class Forecast(unittest.TestCase):
    def test_queue_places_count_open_layers(self):
        items = [item(1), item(2, layers=(True, False, False)), item(3)]
        trajectory.place_queue(items)
        self.assertEqual([i["queue"] for i in items], [1, 3, 4])

    def test_the_cone_is_derive_at_the_fast_measured_and_slow_room(self):
        cap = {"budget": (4, 100), "default": (1, 1)}
        rows = [task(n, "M1" if n < 5 else "M2", h=1) for n in range(1, 9)] + [task(20, "M2", epic=True)]
        # Days of 1 to 7 hours (and one of 60): the quartiles, 2.5 and 5.5... over the median, 4.
        self.assertEqual(trajectory.spread_of([1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 60.0]), (5.5 / 4, 2.5 / 4))
        factors = (1.5, 0.5)
        etas, ends, clears = trajectory.budget_forecast(rows, cap, factors, D(2026, 12, 25))
        # Measured: 4 an iteration, so #1-#4 today and #5-#8 tomorrow; fast, 6 an iteration; slow, 2.
        self.assertEqual(etas[5], {"from": "2026-12-25", "mid": "2026-12-26", "to": "2026-12-27",
                                   "days_from": 0, "days_mid": 1, "days_to": 2})
        self.assertEqual((ends["M1"]["days_from"], ends["M1"]["days_mid"], ends["M1"]["days_to"]), (0, 0, 1))
        self.assertEqual((ends["M2"]["days_from"], ends["M2"]["days_mid"], ends["M2"]["days_to"]), (1, 1, 3))
        self.assertEqual((clears["days_mid"], clears["days_to"]), (1, 3))
        # A task count for room scales too, never below one.
        self.assertEqual(trajectory.scaled(8, 0.01), 1)
        self.assertEqual(trajectory.spread_of([0, 0, 0]), (1.0, 1.0))
        self.assertEqual(trajectory.spread_of([5.0]), (1.0, 1.0))
        # Days before the record starts don't count; a quiet day inside it does.
        self.assertEqual(trajectory.spread_of([0, 0, 2.0, 0, 4.0, 6.0]), trajectory.spread_of([2.0, 0, 4.0, 6.0]))

    def test_coverage_counts_tasks_not_epics(self):
        rows = [task(1, h=2, l=1), task(2, h=0.5), task(3), task(4, epic=True)]
        self.assertEqual(trajectory.coverage(rows), {"tasks": 3, "hours": 2, "layers": 1})


class MilestoneEtas(unittest.TestCase):
    def test_statuses(self):
        queue = [dict(item(1), milestone="M1"), dict(item(2, layers=(False, False)), milestone="M2"),
                 dict(item(3), milestone="M1"), dict(item(4), milestone="M4")]
        trajectory.place_queue(queue)
        for i, d in zip(queue, (1, 3, 4, None)):
            i["eta"] = d and {"days_mid": d}
        ms = [{"title": t, "open": o, "closed": 1, "due": None}
              for t, o in (("M1", 2), ("M2", 1), ("M3", 0), ("M5", 3), ("M4", 1))]
        queue[3]["eta"] = None  # as if its median trial ran past the horizon
        hist = {"enough": True}
        out = {m["title"]: m for m in trajectory.milestone_etas(ms, queue, hist)}
        self.assertEqual({t: m["status"] for t, m in out.items()},
                         {"M1": "eta", "M2": "eta", "M3": "done", "M5": "unqueued", "M4": "beyond"})
        # M1's ETA is its last item's, #3, behind M2's two layers in rank order.
        self.assertEqual((out["M1"]["last"], out["M1"]["queue"], out["M1"]["left"]), (3, 4, 2))
        self.assertEqual(out["M1"]["eta"]["days_mid"], 4)
        self.assertEqual(out["M2"]["left"], 2)
        self.assertEqual(out["M1"]["short"], "M1")  # no name in the title: the code
        short = {m["title"]: m["status"] for m in trajectory.milestone_etas(ms, queue, {"enough": False})}
        self.assertEqual(short, {"M1": "history", "M2": "history", "M3": "done", "M5": "unqueued", "M4": "history"})
        # With the forecast's milestone ETAs and the project's planned days, those are read instead.
        out = {m["title"]: m for m in trajectory.milestone_etas(
            ms, queue, hist, ends={"M1": {"days_mid": 9}}, planned={"M1": ("2026-12-27", "Day 3")})}
        self.assertEqual((out["M1"]["eta"], out["M1"]["planned"]), ({"days_mid": 9}, {"date": "2026-12-27", "day": "Day 3"}))
        self.assertEqual(out["M2"]["status"], "beyond")


class ShortName(unittest.TestCase):
    def test_the_name_after_the_code(self):
        self.assertEqual(trajectory.short_name("M9 Parametric types"), "Parametric types")
        self.assertEqual(trajectory.short_name("M10: Exceptions and text"), "Exceptions and text")
        self.assertEqual(trajectory.short_name("T6 \u2014 TypeScript tooling"), "TypeScript tooling")
        self.assertEqual(trajectory.short_name("T1 Generative and differential testing"), "Generative and differential testing")

    def test_a_long_name_is_cut_at_a_break(self):
        self.assertEqual(trajectory.short_name("M8 Heap and arrays: vectors, dicts, sets and the GC barrier"), "Heap and arrays")
        # Long, with no break to cut at: kept whole.
        self.assertEqual(trajectory.short_name("M4 one two three four five six"), "one two three four five six")

    def test_falls_back_to_the_description_then_the_code(self):
        self.assertEqual(trajectory.short_name("M3", "Collections: arrays and dicts.\nMore."), "Collections")
        self.assertEqual(trajectory.short_name("M3", "A very long first sentence with no break at all in it"), "M3")
        self.assertEqual(trajectory.short_name("M3"), "M3")
        self.assertEqual(trajectory.short_name("Backlog"), "Backlog")


class PlanSteps(unittest.TestCase):
    def test_reads_headings_newest_first(self):
        comments = [
            {"body": "## Plan step 1 (2026-12-24): first cleanup\n\nThe cleanup.\n\nMore.", "createdAt": "2026-12-24T16:40:16Z", "url": "u1"},
            {"body": "A note, not a step.", "createdAt": "2026-12-24T17:00:00Z", "url": "u2"},
            {"body": "## Plan step 2: re-rank\n\nMoved M9 up.", "createdAt": "2026-12-25T09:00:00Z", "url": "u3"},
        ]
        steps = trajectory.plan_steps(comments)
        self.assertEqual([(s["n"], s["date"], s["title"], s["lead"]) for s in steps],
                         [(2, "2026-12-25", "re-rank", "Moved M9 up."), (1, "2026-12-24", "first cleanup", "The cleanup.")])


class Decisions(unittest.TestCase):
    URL = "https://github.com/o/r/issues/"

    def issue(self, number, body, *comments):
        return {"number": number, "title": f"t{number}", "url": f"{self.URL}{number}", "body": body,
                "createdAt": "2026-12-20T00:00:00Z",
                "comments": [{"url": f"{self.URL}{number}#c{k}", "createdAt": f"2026-12-2{k}T00:00:00Z", "body": b}
                             for k, b in comments]}

    def test_the_latest_question_and_whether_an_answer_followed(self):
        out = trajectory.decisions_of([
            self.issue(1, "Part of #9.", (1, "**Decision: where state lives**\n\n(A) or (B)?"),
                       (2, "**Decision (maintainer, 2026-12-22): (A).**"), (3, "**Handed off** #5"),
                       (4, "**Decision needed: what `===` says**")),
            self.issue(2, "**Decision for the maintainer: which table?**", (2, "**Maintainer's answer:** the host's")),
            self.issue(3, "A bug.", (1, "**Layer plan.** With a question at the end."), (2, "More cases."))])
        self.assertEqual([(d["number"], d["waiting"]) for d in out], [(1, True), (3, True), (2, False)])
        one, three, two = out
        self.assertEqual((one["question"]["url"], one["answer"]["url"]), (f"{self.URL}1#c4", f"{self.URL}1#c2"))
        self.assertEqual(one["question"]["lead"], "Decision needed: what `===` says")
        self.assertEqual((three["question"]["url"], three["answer"]), (f"{self.URL}3#c1", None))
        # The body asks and a comment answers: the question is the issue itself, and it no longer waits.
        self.assertEqual((two["question"]["url"], two["answer"]["url"]), (f"{self.URL}2", f"{self.URL}2#c2"))

    def test_no_question_found_still_waits(self):
        [d] = trajectory.decisions_of([self.issue(4, "Which one?", (1, "Status."))])
        self.assertEqual((d["question"], d["answer"], d["waiting"]), (None, None, True))

    def test_a_long_lead_is_cut(self):
        self.assertEqual(len(trajectory.lead("**Question** " + "x" * 400)), trajectory.LEAD_CHARS)


class StateOf(unittest.TestCase):
    def test_order_of_precedence(self):
        self.assertEqual(trajectory.state_of(item(1, labels=("decision",), status="In progress")), "decision")
        self.assertEqual(trajectory.state_of(item(1, status="In review")), "review")
        self.assertEqual(trajectory.state_of(item(1, labels=("status:in-progress",))), "progress")
        self.assertEqual(trajectory.state_of(item(1, status="In Progress")), "progress")
        self.assertEqual(trajectory.state_of(item(1, status="In Progress", labels=("status:ready-for-review",))), "review")
        self.assertEqual(trajectory.state_of(item(1, status="Todo", blockers=(4,))), "blocked")
        self.assertEqual(trajectory.state_of(item(1, status="Ready")), "ready")
        self.assertEqual(trajectory.state_of(item(1, status="Todo")), "backlog")


def issue(number, labels=(), open=True, parent=None, subs=(), type="Task", reason=None, closed=None):
    return {"number": number, "title": f"t{number}", "url": f"u{number}", "open": open, "reason": reason,
            "type": type, "labels": list(labels), "parent": parent, "closed": closed,
            "subs": [{"number": n, "title": f"t{n}", "url": f"u{n}", "done": d} for n, d in subs]}


def pr(number, title, body="", merged="2026-12-20"):
    return {"number": number, "title": title, "body": body, "url": f"p{number}", "mergedAt": merged}


class Bands(unittest.TestCase):
    def test_by_day(self):
        today = D(2026, 12, 25)
        band = trajectory.bands_by_day([(1, "ready", "2026-12-24"), (2, "ready", "2026-12-25"),
                                        (3, "ready", "2026-12-26"), (4, "backlog", "2026-12-27"),
                                        (5, "blocked", "2026-12-28"), (6, "ready", None)], today)
        self.assertEqual(band, {1: "now", 2: "now", 3: "next", 4: "soon", 5: "later", 6: "later"})

    def test_a_claim_on_a_later_day_is_still_now(self):
        band = trajectory.bands_by_day([(99, "review", "2027-01-03"), (98, "decision", None)], D(2026, 12, 25))
        self.assertEqual(band, {99: "now", 98: "now"})


class QueueOf(unittest.TestCase):
    def item(self, number, parent=None, type="Task", labels=()):
        return {"number": number, "title": f"t{number}", "url": f"u{number}", "type": type, "labels": list(labels),
                "parent": parent, "status": None}

    def test_an_epics_tasks_are_queued_and_a_tasks_layers_are_not(self):
        items = [self.item(1, type="Epic"), self.item(2, parent=1), self.item(3, parent=2),
                 self.item(4, labels=("epic",), type=None), self.item(5, parent=4),
                 self.item(6, parent=99),  # a parent that is closed, or outside the project
                 self.item(7, type="Log"), self.item(8, type="Upstream report", labels=("upstream-rattle",))]
        queue, upstream, parked = trajectory.queue_of(items)
        self.assertEqual([i["number"] for i in queue], [1, 2, 4, 5, 6])
        self.assertEqual([i["number"] for i in upstream["rattle"]], [8])
        self.assertEqual(parked, [])

    def test_handoff_and_float_stay_out_of_the_queue(self):
        items = [dict(self.item(1), status="Handoff"), dict(self.item(2, labels=("float",)), status="Backlog"),
                 dict(self.item(3, labels=("handoff",)), status="Ready"),  # triaged: in the queue
                 dict(self.item(4), status="Float")]
        queue, _, parked = trajectory.queue_of([dict(i, status=i.get("status")) for i in items])
        self.assertEqual([i["number"] for i in queue], [3])
        self.assertEqual([(i["number"], i["parked"]) for i in parked], [(1, "handoff"), (2, "float"), (4, "float")])

    def test_handoff_view_ages_and_keeps_the_stack_order(self):
        pr = lambda n, base, head, parked: {"number": n, "title": f"t{n}", "url": f"p{n}", "author": "napes",
                                            "mergeable": "MERGEABLE", "parked": parked, "created": "2026-12-20T01:00:00Z",
                                            "base": base, "head": head}
        stacks = [{"base": "main", "main": True, "prs": [pr(5, "main", "a", "float"), pr(6, "a", "b", "float")]}]
        view = trajectory.handoff_view([], stacks, D(2026, 12, 24))
        self.assertEqual([(p["number"], p["age"], p["parked"]) for p in view["stacks"][0]["prs"]],
                         [(5, 4, "float"), (6, 4, "float")])

    def test_handoff_and_float_are_counted_apart(self):
        pr = lambda n, parked: {"number": n, "title": f"t{n}", "url": f"p{n}", "parked": parked, "created": None}
        stacks = [{"base": "main", "main": True, "prs": [pr(5, "float"), pr(6, "handoff"), pr(7, None)]},
                  {"base": "main", "main": True, "prs": [pr(8, "float")]}]
        issues = [{"number": 9, "parked": "handoff"}, {"number": 10, "parked": "handoff"}, {"number": 11, "parked": "float"}]
        view = trajectory.handoff_view(issues, stacks, D(2026, 12, 24))
        # #7 is only the base of a parked PR: in neither count.
        self.assertEqual(view["counts"], {"handoff": {"prs": 1, "issues": 2}, "float": {"prs": 2, "issues": 1}})


class DomainMap(unittest.TestCase):
    def test_reads_the_fenced_block(self):
        body = 'Intro.\n\n```domains\n[{"id": "types", "name": "Types", "group": "julia", "expected": 40,' \
               ' "summary": "s", "basis": "b"}, {"id": "ci", "expected": "5"}]\n```\n\nAfter.'
        self.assertEqual(trajectory.domain_map(body), [
            {"id": "types", "name": "Types", "group": "julia", "expected": 40, "summary": "s", "basis": "b"},
            {"id": "ci", "name": "ci", "group": "tooling", "expected": 5, "summary": "", "basis": ""}])

    def test_no_block(self):
        self.assertEqual(trajectory.domain_map("```json\n[]\n```"), [])
        self.assertEqual(trajectory.domain_map(None), [])


class PrRefs(unittest.TestCase):
    def test_title_tokens(self):
        known = {1224, 22, 1}
        self.assertEqual(trajectory.pr_refs(pr(1, "types: x, #1224 layer 4b-2"), known), {1224})
        self.assertEqual(trajectory.pr_refs(pr(1, "fix #22 and #1"), known), {22, 1})
        self.assertEqual(trajectory.pr_refs(pr(1, "see #12245 and a#22 and x/#1"), known), set())

    def test_body_only_by_keyword_when_the_title_has_none(self):
        known = {1224, 1340, 1264}
        self.assertEqual(trajectory.pr_refs(pr(1, "types bounds", "Layer 4a of #1224.\nSee #1340."), known), {1224})
        self.assertEqual(trajectory.pr_refs(pr(1, "gate", "Closes #1264. For #1224."), known), {1264, 1224})
        self.assertEqual(trajectory.pr_refs(pr(1, "#1224 x", "Closes #1264."), known), {1224})
        self.assertEqual(trajectory.pr_refs(pr(1, "y", None), known), set())


class Domains(unittest.TestCase):
    DMAP = [{"id": "types", "name": "Types", "group": "julia", "expected": 20, "summary": "", "basis": ""},
            {"id": "ci", "name": "CI", "group": "tooling", "expected": 2, "summary": "", "basis": ""}]

    def run_it(self, issues, prs, band=None, info=None):
        out = trajectory.domains(self.DMAP, issues, prs, band or {}, info or {})
        return {d["id"]: d for d in out}

    def test_done_scheduled_pending_and_unplanned(self):
        issues = [
            issue(1, ("domain:types", "area:types"), open=False, closed="2026-12-20"),
            issue(2, ("domain:types", "area:types"), open=False, closed="2026-12-22"),
            issue(3, ("domain:types", "area:eval"), subs=((30, True), (31, False), (32, False))),
            issue(30, ("domain:types",), open=False, parent=3), issue(31, ("domain:types",), parent=3),
            issue(32, ("domain:types",), parent=3),
            issue(4, ("domain:types", "area:types")),
        ]
        prs = [pr(100, "a, #1"), pr(101, "b, #1"), pr(102, "c, #1"), pr(103, "d", "Closes #30."), pr(104, "e, #2")]
        d = self.run_it(issues, prs, band={3: "next", 4: "later"}, info={3: {"queue": 1, "eta": {"from": "x"}}})["types"]
        # Done: #1's three PRs, #2's one, #3's layer #30. Scheduled: #3's two open layers.
        # Pending: #4, estimated at the mean of the closed chunks' sizes (2) less none done.
        self.assertEqual((d["done"], d["scheduled"], d["pending"], d["unplanned"], d["over"]), (5, 2, 2, 11, False))
        self.assertEqual(d["mean"], 2)
        chunks = {c["number"]: c for a in d["areas"] for c in a["chunks"]}
        self.assertEqual(set(chunks), {1, 2, 3, 4})  # the layers #30-#32 are inside #3, not chunks
        self.assertEqual(chunks[3]["state"], "scheduled")
        self.assertEqual((chunks[3]["layers_done"], chunks[3]["layers_left"], chunks[3]["estimated"]), (1, 2, False))
        self.assertEqual([p["number"] for p in chunks[3]["prs"]], [103])
        self.assertEqual(chunks[3]["eta"], {"from": "x"})
        self.assertEqual((chunks[4]["state"], chunks[4]["layers_left"], chunks[4]["estimated"]), ("pending", 2, True))
        self.assertEqual([a["area"] for a in d["areas"]], ["area:eval", "area:types"])
        # In an area: open chunks by rank, then done ones newest first.
        self.assertEqual([c["number"] for c in d["areas"][1]["chunks"]], [4, 2, 1])

    def test_over_and_a_closed_chunk_with_no_pr_counts_one(self):
        issues = [issue(n, ("domain:ci", "area:testing"), open=False) for n in (1, 2, 3)]
        d = self.run_it(issues, [])["ci"]
        self.assertEqual((d["done"], d["unplanned"], d["over"]), (3, 0, True))

    def test_unassigned_catches_missing_and_unknown_domains(self):
        issues = [issue(1), issue(2, ("domain:nope",)), issue(3, ("domain:ci",))]
        out = trajectory.domains(self.DMAP, issues, [], {}, {})
        self.assertEqual([d["id"] for d in out], ["types", "ci", "unassigned"])
        un = out[-1]
        self.assertEqual((un["group"], un["expected"], un["chunks"]), ("unassigned", 0, 2))
        self.assertEqual(un["areas"][0]["area"], "(no area)")

    def test_logs_upstream_epics_and_not_planned_are_not_chunks(self):
        issues = [issue(1, type="Log"), issue(2, ("upstream-julia",), type=None), issue(3, type="Upstream report"),
                  issue(4, ("epic",), subs=((5, False),)), issue(5, ("domain:ci",), parent=4),
                  issue(6, ("domain:ci",), open=False, reason="NOT_PLANNED")]
        out = trajectory.domains(self.DMAP, issues, [], {}, {})
        self.assertEqual([d["id"] for d in out], ["types", "ci"])  # no Unassigned: nothing lands there
        self.assertEqual([c["number"] for a in out[1]["areas"] for c in a["chunks"]], [5])  # an epic's task is a chunk

    def test_no_closed_chunks_estimates_one(self):
        d = self.run_it([issue(1, ("domain:ci",))], [])["ci"]
        self.assertEqual((d["pending"], d["mean"]), (1, 1))


def cov_file():
    return {"measured": "2026-12-26", "verne": "cef8551ab", "julia": "1.14.0-rc1", "julia_commit": "31c5bbd047",
            "roots": {"base": {"module": "Base"}, "stdlib": {"module": "Main", "not_measured": {"X": "no src/"}}},
            "gaps": [["docstrings", "#2076", "R7"], ["modules", "#1998 (survey)"], ["unclassified", "—"]],
            "files": [["base", "base/", "base/array.jl", 10, 4, [[0, 5], [2, 1]]],
                      ["base", "base/compiler/", "base/compiler/ir.jl", 30, 30, []],
                      ["base", "base/", "base/tuple.jl", 20, 10, [[1, 2]]],
                      ["stdlib", "Dates", "stdlib/Dates/src/types.jl", 8, 2, [[0, 6]]]]}


class Coverage(unittest.TestCase):
    def test_roots_groups_and_files_with_totals(self):
        v = trajectory.coverage_view(cov_file(), D(2026, 12, 28))
        self.assertEqual((v["age_days"], v["verne"], v["julia"]), (2, "cef8551ab", "1.14.0-rc1"))
        self.assertEqual(v["issues_url"], "https://github.com/crutcher/verne/issues/")
        base, std = v["roots"]
        self.assertEqual((base["name"], base["module"], base["statements"], base["lower"]), ("Base", "Base", 60, 44))
        # groups by statements, largest first; files too
        self.assertEqual([(g["name"], g["statements"], g["lower"]) for g in base["groups"]],
                         [("base/", 30, 14), ("base/compiler/", 30, 30)])
        self.assertEqual([f["name"] for f in base["groups"][0]["files"]], ["tuple.jl", "array.jl"])
        self.assertEqual(base["groups"][0]["files"][1]["gaps"], [[0, 5], [2, 1]])
        self.assertEqual((std["name"], std["module"], std["lower"], std["not_measured"]), ("stdlib", "Main", 2, {"X": "no src/"}))

    def test_issue_numbers(self):
        v = trajectory.coverage_view(cov_file(), D(2026, 12, 26))
        self.assertEqual(v["gaps"], [{"name": "docstrings", "issue": 2076, "survey": False, "code": "R7"},
                                     {"name": "modules", "issue": 1998, "survey": True, "code": None},
                                     {"name": "unclassified", "issue": None, "survey": False, "code": None}])

    def test_bad_files_are_refused(self):
        for broken in (lambda c: c.pop("verne"),
                       lambda c: c["files"].append(["other", "x", "x.jl", 1, 1, []]),
                       lambda c: c["files"].append(["base", "base/", "x.jl", 1, 2, []]),
                       lambda c: c["files"].append(["base", "base/", "x.jl", 2, 1, [[9, 1]]])):
            c = cov_file()
            broken(c)
            with self.assertRaises(ValueError):
                trajectory.coverage_view(c, D(2026, 12, 26))


COUNT_KEYS = ["tests", "extracted", "agree", "passing", "known", "differ", "timeout", "refused", "julia_error",
              "no_throw", "skipped"]


def counts(agree=0, known=0, refused=0, julia_error=0, skipped=0, passing=0):
    extracted = agree + known + refused + julia_error
    return {"tests": extracted + skipped, "extracted": extracted, "agree": agree, "passing": passing, "known": known,
            "differ": 0, "timeout": 0, "refused": refused, "julia_error": julia_error, "no_throw": 0,
            "skipped": skipped}


def tests_file():
    """`julia_tests.ts coverage --json`'s export, on `cov_file`'s map: two test files of base/, one of
    Dates, and an area the map has no group for."""
    blk = [{"blocker": "R3001 eval.params.type_var", "programs": 2, "issues": "#2544"}]
    return {"measured": "2026-12-25", "verne": "abc1234567", "julia": "1.14.0-rc1", "julia_commit": "31c5bbd047",
            "counts": COUNT_KEYS,
            "totals": counts(agree=6, known=1, refused=4, julia_error=1, skipped=3, passing=5),
            "roots": {"base": counts(agree=5, known=1, refused=3, skipped=2, passing=4),
                      "stdlib": counts(agree=1, refused=1, julia_error=1, skipped=1, passing=1)},
            "areas": [{"root": "base", "group": "base/", "files": 2, "counts": counts(agree=4, known=1, refused=2,
                                                                                         skipped=2, passing=3),
                       "blockers": blk},
                      {"root": "base", "group": "base/strings/", "files": 1, "counts": counts(agree=1, refused=1,
                                                                                                passing=1),
                       "blockers": []},
                      {"root": "stdlib", "group": "Dates", "files": 1,
                       "counts": counts(agree=1, refused=1, julia_error=1, skipped=1, passing=1), "blockers": []}],
            "files": [{"test": "test/arrayops.jl", "root": "base", "group": "base/", "file": "base/array.jl",
                       "counts": counts(agree=3, refused=2, passing=2), "blockers": blk},
                      {"test": "test/core.jl", "root": "base", "group": "base/", "file": None,
                       "counts": counts(agree=1, known=1, skipped=2, passing=1), "blockers": []},
                      {"test": "test/strings/basic.jl", "root": "base", "group": "base/strings/",
                       "file": "base/strings/basic.jl", "counts": counts(agree=1, refused=1, passing=1),
                       "blockers": []},
                      {"test": "stdlib/Dates/test/types.jl", "root": "stdlib", "group": "Dates",
                       "file": "stdlib/Dates/src/types.jl",
                       "counts": counts(agree=1, refused=1, julia_error=1, skipped=1, passing=1), "blockers": []}],
            "unmapped": ["test/compiler/x.jl"]}


class Tests(unittest.TestCase):
    def view(self, tests=None, today=D(2026, 12, 26)):
        return trajectory.tests_view(trajectory.coverage_view(cov_file(), today), tests or tests_file(), today)

    def test_groups_files_and_roots_get_their_tests(self):
        v = self.view()
        base, std = v["roots"]
        group = {g["name"]: g for g in base["groups"]}
        self.assertEqual((group["base/"]["tests"]["agree"], group["base/"]["tests"]["extracted"],
                          group["base/"]["tests"]["files"]), (4, 7, 2))
        self.assertEqual(group["base/"]["tests"]["blockers"], [["R3001 eval.params.type_var", 2, "#2544"]])
        # A group no test area names has no tests: the page shows it as untested.
        self.assertNotIn("tests", group["base/compiler/"])
        array = next(f for f in group["base/"]["files"] if f["path"] == "base/array.jl")
        self.assertEqual((array["tests"]["agree"], array["tests"]["refused"], array["tests"]["of"]),
                         (3, 2, ["test/arrayops.jl"]))
        self.assertNotIn("tests", next(f for f in group["base/"]["files"] if f["path"] == "base/tuple.jl"))
        self.assertEqual(std["groups"][0]["tests"]["julia_error"], 1)
        self.assertEqual((base["tests"]["agree"], std["tests"]["extracted"]), (5, 3))

    def test_measurement_orphans_and_unmapped(self):
        t = self.view()["tests"]
        self.assertEqual((t["measured"], t["age_days"], t["verne"]), ("2026-12-25", 1, "abc1234567"))
        self.assertEqual(t["totals"]["agree"], 6)
        # base/strings/ has tests, but cov_file's map has no such group.
        self.assertEqual(t["orphans"], ["base:base/strings/"])
        self.assertEqual(t["unmapped"], ["test/compiler/x.jl"])

    def test_two_test_files_of_one_file_are_summed(self):
        tests = tests_file()
        tests["files"][1]["file"] = "base/array.jl"
        group = self.view(tests)["roots"][0]["groups"][0]
        array = next(f for f in group["files"] if f["path"] == "base/array.jl")
        self.assertEqual((array["tests"]["agree"], array["tests"]["of"]), (4, ["test/arrayops.jl", "test/core.jl"]))

    def test_a_map_on_another_julia_is_kept_and_marked_stale(self):
        # The inventory's export lags a change of reference (#3292): the map stays, marked with both Julias.
        t = tests_file()
        t.update(julia="1.14.0-rc2", julia_commit="ca0c5c992f")
        cov = self.view(t)
        self.assertEqual(cov["stale"], {"julia": "1.14.0-rc1", "julia_commit": "31c5bbd047", "reference": "1.14.0-rc2",
                                        "reference_commit": "ca0c5c992f"})
        self.assertIn("tests", cov)
        self.assertNotIn("stale", self.view(tests_file()))

    def test_bad_exports_are_refused(self):
        def bump(c):
            c["areas"][0]["counts"]["agree"] += 1

        for broken in (lambda c: c.pop("verne"),
                       bump,
                       lambda c: c["totals"].pop("refused"),
                       lambda c: c["files"][0]["counts"].update(passing=99)):
            t = tests_file()
            broken(t)
            with self.assertRaises(ValueError):
                self.view(t)


if __name__ == "__main__":
    unittest.main()
