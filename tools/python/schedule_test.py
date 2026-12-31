"""Tests of tools/python/schedule.py against a project kept in memory, without the network.

    python3 -m unittest discover -s tools/python -p '*_test.py'
"""

import contextlib
import io
import json
import re
import unittest

import schedule

# Claims settle at once here: no wait before the re-read, no pause between reads.
schedule.CLAIM_WAIT = 0
schedule.READ_PAUSE = 0
schedule.BULK_PAUSE = 0


def no_github(*args):
    raise AssertionError(f"a test reached GitHub with no fake project: gh {' '.join(args)}")


# No test runs `gh`: a FakeProject answers its lists, and without one a call is a failure.
schedule.gh_read = no_github


class FakeProject:
    """Answers schedule.py's GraphQL calls from a list of items in their manual order."""

    TODAY = ("Todo", "In Progress", "Done")
    QUEUE = ("Backlog", "Ready", "In progress", "In review", "Done")

    # The number fields' ids, and the row keys `issue_node` reads them from.
    NUMBERS = {"F7": "estimate", "F8": "est_layers", "F9": "actual_h", "F10": "actual_layers"}

    def __init__(self, rows, iterations=3, refuse_new_iterations=False, statuses=TODAY, agent_field=True, prs=(),
                 claimable_field=False, number_fields=True, merged=(), saves_field=True):
        # rows: (number, rank, state), or (number, rank, state, {milestone, epic, blockers, iteration,
        # kind, status, agent, claimable, labels, updated, prs, type, subs}). `epic` is the label; `type`
        # the issue type; `claimable` the Claimable field's option name; `subs` its sub-issues' numbers.
        self.items = []
        for n, r, s, *more in rows:
            more = more[0] if more else {}
            self.items.append({"id": f"I{n}", "number": n, "rank": r, "state": s,
                               "milestone": more.get("milestone"), "epic": more.get("epic", False),
                               "blockers": more.get("blockers", []), "iteration": more.get("iteration"),
                               "kind": more.get("kind"), "status": more.get("status"), "agent": more.get("agent"),
                               "claimable": more.get("claimable"),
                               "labels": list(more.get("labels", [])), "updated": more.get("updated"),
                               "prs": more.get("prs", []), "type": more.get("type"), "closed": more.get("closed"),
                               **{k: more.get(k) for k in self.NUMBERS.values()}, "saves": more.get("saves"),
                               "subs": list(more.get("subs", []))})
        # prs: (number, author, status, labels, base, head) pull request items, kept apart from the issues.
        self.prs = [{"id": f"I{n}", "number": n, "author": a, "status": st, "agent": None, "labels": list(ls),
                     "base": b, "head": h, "state": "OPEN"} for n, a, st, ls, b, h in prs]
        self.statuses = {f"s{k}": name for k, name in enumerate(statuses)}
        # Whether the four number fields exist (`setup` makes them); when PRs were merged (mergedAt).
        self.number_fields, self.merged = number_fields, list(merged)
        self.saves_field = saves_field and number_fields  # the optional Saves (h/day), F11
        # Each PR's commits' authored dates, each branch's first commit not in main (compare), and
        # when each issue was filed: `actuals`' first commits.
        self.pr_commits, self.branch_first, self.created = {}, {}, {}
        self.agent_field = agent_field
        # The Claimable field's option names, or None without the field; the repository's labels by name
        # (the status:* ones are taken as there), as {"name", "color", "description"}.
        self.claimable_options = list(schedule.CLAIMABLE) if claimable_field else None
        self.repo_labels = {}
        self.comments = []
        self.iterations = [{"id": f"it{k}", "title": f"Iteration {k}", "startDate": f"2027-01-{7 * k:02d}",
                            "duration": 14} for k in range(1, iterations + 1)]
        self.refuse = refuse_new_iterations
        self.duration = 14  # the field's duration, which new iterations take
        # `writes`: the values and other changes written; `requests`: the mutations sent (a batch of
        # values is one); `whole_reads`: the reads of every item of the project.
        self.writes = self.requests = self.whole_reads = 0
        # Each issue's comments, as `threads` gives them, and its body; the account `gh` runs as.
        self.thread, self.bodies, self.login, self.next_id = {}, {}, "crutcher", 1000
        self.after_comment = None  # called after each posted comment: another agent's claim, say
        schedule.VIEWER.clear()
        # A fake project answers `gh`'s lists too, from the moment it is made.
        schedule.gh_read = self.gh_read

    def pr_node(self, p):
        """A pull request's project item, with its content, as the queries ask for it."""
        return {"id": p["id"], "status": {"name": p["status"], "updatedAt": p.get("status_at")} if p["status"] else None,
                "agent": {"text": p["agent"]} if p["agent"] else None,
                "content": {"id": f"C{p['number']}", "number": p["number"], "title": f"PR {p['number']}",
                            "state": p["state"], "url": f"p/{p['number']}", "createdAt": "2027-01-01T00:00:00Z",
                            "updatedAt": None, "mergeable": "MERGEABLE", "baseRefName": p["base"],
                            "headRefName": p["head"], "author": {"login": p["author"]},
                            "labels": {"nodes": [{"name": l} for l in p["labels"]]},
                            "commits": {"nodes": [{"commit": {"committedDate": "2027-01-01T00:00:00Z"}}]}}}

    def issue_node(self, i):
        """An issue's project item, with its content, as the queries ask for it."""
        by_number = {j["number"]: j for j in self.items}
        it = next((it for it in self.iterations if it["id"] == i["iteration"]), None)
        return {"id": i["id"], "rank": None if i["rank"] is None else {"number": float(i["rank"])},
                "iteration": {"title": it["title"], "iterationId": it["id"], "startDate": it["startDate"]} if it else {},
                "kind": {"name": i["kind"]} if i["kind"] else None,
                "status": {"name": i["status"]} if i["status"] else None,
                "agent": {"text": i["agent"]} if i["agent"] and self.agent_field else None,
                "claimable": ({"name": i.get("claimable")} if i.get("claimable") and self.claimable_options is not None
                              else None),
                **{alias: ({"number": float(i[key])} if i.get(key) is not None and self.number_fields else None)
                   for alias, key in zip(("est_h", "est_l", "act_h", "act_l"), self.NUMBERS.values())},
                "saves": {"number": float(i["saves"])} if i.get("saves") is not None and self.saves_field else None,
                "content": {"id": f"C{i['number']}", "number": i["number"], "title": f"Issue {i['number']}",
                            "state": i["state"], "url": f"u/{i['number']}", "updatedAt": i["updated"],
                            "closedAt": i.get("closed"),
                            "issueType": {"name": i["type"]} if i["type"] else None,
                            "milestone": {"title": i["milestone"]} if i["milestone"] else None,
                            "labels": {"nodes": [{"name": l} for l in
                                                 (["epic"] if i["epic"] else ["bug"]) + i["labels"]]},
                            "closedByPullRequestsReferences": {"nodes": [
                                {"number": n, "state": st, "updatedAt": t} for n, st, t in i["prs"]]},
                            "subIssues": {"nodes": [
                                {"number": m, "state": by_number[m]["state"] if m in by_number else "OPEN"}
                                for m in i.get("subs", [])]},
                            "blockedBy": {"nodes": [
                                {"number": b, "state": by_number[b]["state"] if b in by_number else "OPEN",
                                 "repository": {"nameWithOwner": f"{schedule.OWNER}/{schedule.REPO}"}}
                                for b in i["blockers"]]}}}

    def post(self, number, body, author=None, at=None):
        """Adds a comment to issue `number`'s thread; returns its id."""
        self.next_id += 1
        at = at or schedule.utcnow()
        self.thread.setdefault(number, []).append({"databaseId": self.next_id, "body": body,
                                                   "author": {"login": author or self.login},
                                                   "createdAt": at.strftime("%Y-%m-%dT%H:%M:%SZ")})
        return self.next_id

    def node(self, n):
        """Issue or PR `n` as `threads` asks for it."""
        known = next((i for i in self.items + self.prs if i["number"] == n), None)
        labels = (known or {}).get("labels") or []
        return {"id": f"C{n}", "number": n, "state": (known or {}).get("state", "OPEN"), "body": self.bodies.get(n, ""),
                "createdAt": self.created.get(n),
                "labels": {"nodes": [{"name": l} for l in labels]}, "comments": {"nodes": list(self.thread.get(n, []))}}

    def config(self):
        return {"duration": self.duration, "iterations": self.iterations, "completedIterations": []}

    def __call__(self, query, **v):
        if "LabeledEvent" in query:  # handoff_labelled_at: self.labelled is {number: [(label, at)]}
            return {"repository": {f"p{n}": {"timelineItems": {"nodes": [
                {"createdAt": at, "label": {"name": name}} for name, at in getattr(self, "labelled", {}).get(int(n), [])]}}
                for n in re.findall(r"\bp(\d+): pullRequest", query)}}
        if "projectsV2" in query:
            return {"user": {"projectsV2": {"nodes": [
                {"id": "P", "title": "Another project", "fields": {"nodes": []}},
                {"id": "P1", "title": schedule.TITLE, "fields": {"nodes": [
                    {"id": "F1", "name": schedule.RANK},
                    {"id": "F2", "name": schedule.ITERATION, "configuration": self.config()},
                    {"id": "F3", "name": schedule.KIND, "options": [{"id": f"o{k}", "name": k} for k in schedule.KINDS]},
                    {"id": "F4", "name": schedule.STATUS,
                     "options": [{"id": i, "name": name} for i, name in self.statuses.items()]},
                    *([{"id": "F5", "name": schedule.AGENT}] if self.agent_field else []),
                    *([{"id": f, "name": name} for f, name in zip(self.NUMBERS, schedule.NUMBER_FIELDS)]
                      if self.number_fields else []),
                    *([{"id": "F11", "name": schedule.SAVES}] if self.saves_field else []),
                    *([{"id": "F6", "name": schedule.CLAIMABLE_FIELD,
                        "options": [{"id": f"c:{o}", "name": o} for o in self.claimable_options]}]
                      if self.claimable_options is not None else []),
                    {}]}}]}}}
        if "items(first" in query and "on PullRequest" in query:
            self.whole_reads += 1
            return {"node": {"items": {"pageInfo": {"hasNextPage": False, "endCursor": None},
                                       "nodes": [self.pr_node(p) for p in self.prs]}}}
        if "items(last: 1" in query:
            return {"node": {"items": {"nodes": [{"id": self.items[-1]["id"]}] if self.items else []}}}
        if "items(first" in query:
            self.whole_reads += 1
            return {"node": {"items": {"pageInfo": {"hasNextPage": False, "endCursor": None},
                                       "nodes": [self.issue_node(i) for i in self.items]}}}
        if "projectItems(first" in query:
            # `item_rows`: the items asked for, each with its content's fields and its project item.
            out = {}
            for n in map(int, re.findall(r"\bn(\d+): issueOrPullRequest", query)):
                issue = next((i for i in self.items if i["number"] == n), None)
                pr = next((p for p in self.prs if p["number"] == n), None)
                node = self.issue_node(issue) if issue else self.pr_node(pr) if pr else None
                if node is None:
                    # An issue that exists outside the project, as one just filed.
                    out[f"n{n}"] = {"id": f"C{n}", "number": n, "title": f"Issue {n}", "state": "OPEN", "url": f"u/{n}",
                                    "projectItems": {"nodes": [{"id": "X", "project": {"id": "P"}}]}}
                    continue
                content = node.pop("content")
                out[f"n{n}"] = {**content, "projectItems": {"nodes": [
                    {"id": "X", "project": {"id": "P"}}, {**node, "project": {"id": "P1"}}]}}
            return {"repository": out}
        if "viewer" in query:
            return {"viewer": {"login": self.login}}
        if "search(" in query:
            return {"search": {"pageInfo": {"hasNextPage": False, "endCursor": None},
                               "nodes": [{"number": n} for n in sorted(self.thread)]}}
        if re.search(r"\bp\d+: issueOrPullRequest", query):
            return {"repository": {f"p{n}": {"commits": {"nodes": [
                {"commit": {"authoredDate": d}} for d in self.pr_commits.get(int(n), [])]}}
                if int(n) in self.pr_commits else {}
                for n in re.findall(r"\bp(\d+): issueOrPullRequest", query)}}
        if "issueOrPullRequest" in query:
            return {"repository": {f"i{n}": self.node(int(n)) for n in re.findall(r"\bi(\d+): issueOrPullRequest", query)}}
        if "label(name" in query:
            known = v["l"].startswith("status:") or v["l"] in self.repo_labels
            return {"repository": {"label": {"id": f"L:{v['l']}"} if known else None}}
        if "labels(first" in query:
            return {"repository": {"labels": {"nodes": [dict(l) for l in self.repo_labels.values()]}}}
        if "repository(" in query:
            return {"repository": {"issue": {"id": f"C{v['n']}"}}}
        self.requests += 1
        batch = re.findall(r'm\d+: updateProjectV2ItemFieldValue\(input: \{projectId: \$p, itemId: "([^"]*)", '
                           r'fieldId: "([^"]*)", value: \{(number|iterationId): ("[^"]*"|[-0-9.]+)\}\}\)', query)
        if batch:
            assert len(batch) == query.count("updateProjectV2ItemFieldValue") <= schedule.BATCH, query
            for item_id, field, kind, value in batch:
                self.writes += 1
                item = next(i for i in self.items if i["id"] == item_id)
                if kind == "number":
                    assert field == "F1" or (field in self.NUMBERS and self.number_fields) or (field == "F11" and self.saves_field), field
                    key = "rank" if field == "F1" else "saves" if field == "F11" else self.NUMBERS[field]
                    item[key] = float(value) if "." in value else int(value)
                else:
                    assert field == "F2" and any(it["id"] == value.strip('"') for it in self.iterations), value
                    item["iteration"] = value.strip('"')
            return {}
        self.writes += 1
        if "createProjectV2Field" in query and "SINGLE_SELECT" in query:
            assert v["n"] == schedule.CLAIMABLE_FIELD and self.claimable_options is None
            self.claimable_options = re.findall(r'name: "([^"]*)", color: [A-Z]+, description: "[^"]*"', query)
            return {}
        if "createProjectV2Field" in query and "dataType: NUMBER" in query and v["n"] == schedule.SAVES:
            assert not self.saves_field
            self.saves_field = True
            return {}
        if "createProjectV2Field" in query and "dataType: NUMBER" in query:
            assert v["n"] in schedule.NUMBER_FIELDS and not self.number_fields
            self.created_numbers = getattr(self, "created_numbers", []) + [v["n"]]
            self.number_fields = len(self.created_numbers) == len(schedule.NUMBER_FIELDS)
            return {}
        if "createProjectV2Field" in query:
            assert "dataType: TEXT" in query and v["n"] == schedule.AGENT
            self.agent_field = True
            return {}
        if "LabelsToLabelable" in query or "LabelsFromLabelable" in query:
            item = self.by_content(v["s"])
            names = [l[2:] for l in re.findall(r'"([^"]*)"', query.split("labelIds:")[1])]
            if "addLabels" in query:
                item["labels"] += [n for n in names if n not in item["labels"]]
            else:
                assert all(n in item["labels"] for n in names), (names, item["labels"])
                item["labels"] = [l for l in item["labels"] if l not in names]
            return {}
        if "addComment" in query:
            number = int(v["s"][1:])
            self.comments.append((number, v["b"]))
            posted = self.post(number, v["b"])
            if self.after_comment:
                self.after_comment(number, v["b"])
            return {"addComment": {"commentEdge": {"node": {"databaseId": posted}}}}
        if "clearProjectV2ItemFieldValue" in query:
            assert v["f"] == "F5"
            next(i for i in self.items + self.prs if i["id"] == v["i"])["agent"] = None
            return {}
        if "addProjectV2ItemById" in query:
            n = int(v["c"][1:])
            self.items.append({"id": f"I{n}", "number": n, "rank": None, "state": "OPEN", "milestone": None,
                               "epic": False, "blockers": [], "iteration": None, "kind": None, "status": "Todo",
                               "agent": None, "labels": [], "updated": None, "prs": [], "type": None})
            return {"addProjectV2ItemById": {"item": {"id": f"I{n}"}}}
        if "updateProjectV2ItemPosition" in query:
            item = next(i for i in self.items if i["id"] == v["i"])
            self.items.remove(item)
            at = 0 if "a" not in v else self.items.index(next(i for i in self.items if i["id"] == v["a"])) + 1
            self.items.insert(at, item)
            return {}
        if "updateProjectV2ItemFieldValue" in query:
            item = next(i for i in self.items + self.prs if i["id"] == v["i"])
            if v["f"] == "F1":
                item["rank"] = v["v"]
            elif v["f"] == "F3":
                item["kind"] = v["o"][1:]
            elif v["f"] == "F4":
                item["status"] = self.statuses[v["o"]]
            elif v["f"] == "F5":
                assert self.agent_field
                item["agent"] = v["v"]
            elif v["f"] == "F6":
                assert v["o"][2:] in self.claimable_options
                item["claimable"] = v["o"][2:]
            else:
                assert v["f"] == "F2" and any(it["id"] == v["v"] for it in self.iterations), v
                item["iteration"] = v["v"]
            return {}
        if "updateProjectV2Field(" in query:
            assert v["f"] == "F2"
            if self.refuse:
                raise SystemExit("refused")
            # GitHub replaces the whole configuration: an iteration sent without its id gets a new one.
            given = re.findall(r'\{(?:id: "([^"]*)", )?title: "([^"]*)", startDate: "([^"]*)", duration: (\d+)\}', query)
            self.duration = int(re.search(r"duration: (\d+), iterations:", query).group(1))
            fresh = iter(range(100, 200))
            self.iterations = [{"id": i or f"it{next(fresh)}", "title": t, "startDate": d, "duration": int(n)}
                               for i, t, d, n in given]
            return {"updateProjectV2Field": {"projectV2Field": {"configuration": self.config()}}}
        raise AssertionError(query)

    def gh_read(self, *args):
        """Answers schedule.py's `gh` lists from the same items: the open pull requests, the open issues,
        the issues with a label, and when main moved."""
        labels = lambda names: [{"name": l} for l in names]
        if args[:2] == ("pr", "list") and "merged" in args:
            return json.dumps([{"mergedAt": t} for t in self.merged])
        if args[:2] == ("pr", "list"):
            return json.dumps([{"id": f"C{p['number']}", "number": p["number"], "title": f"PR {p['number']}",
                                "state": p["state"], "url": f"p/{p['number']}", "createdAt": "2027-01-01T00:00:00Z",
                                "updatedAt": None, "mergeable": "MERGEABLE", "baseRefName": p["base"],
                                "headRefName": p["head"], "author": {"login": p["author"]}, "labels": labels(p["labels"])}
                               for p in self.prs if p["state"] == "OPEN"])
        if args[:2] == ("issue", "list"):
            wanted = args[args.index("--label") + 1] if "--label" in args else None
            every = "all" in args
            return json.dumps([{"id": f"C{i['number']}", "number": i["number"], "state": i["state"],
                                "labels": labels(i["labels"]), "updatedAt": i["updated"]}
                               for i in self.items
                               if (every or i["state"] == "OPEN") and (wanted is None or wanted in i["labels"])])
        if args[0] == "api" and "/compare/main..." in args[1]:
            branch = args[1].split("...", 1)[1]
            if branch not in self.branch_first:
                raise schedule.subprocess.CalledProcessError(1, ["gh", *args])
            return (self.branch_first[branch] or "") + "\n"
        if args[0] == "api" and args[1].endswith("/commits/main"):
            return "2027-01-01T00:00:00Z\n"
        raise AssertionError(args)

    def rest(self, method, path, **fields):
        """Answers schedule.py's REST calls: the labels' creation and update."""
        self.writes += 1
        if method == "POST" and path == f"repos/{schedule.OWNER}/{schedule.REPO}/labels":
            assert fields["name"] not in self.repo_labels
            self.repo_labels[fields["name"]] = dict(fields)
            return dict(fields)
        prefix = f"repos/{schedule.OWNER}/{schedule.REPO}/labels/"
        if method == "PATCH" and path.startswith(prefix):
            name = path[len(prefix):].replace("%3A", ":")
            self.repo_labels[name].update(fields)
            return dict(self.repo_labels[name])
        raise AssertionError((method, path, fields))

    def by_content(self, content):
        return next(i for i in self.items + self.prs if f"C{i['number']}" == content)

    def item(self, number):
        return next(i for i in self.items if i["number"] == number)

    def order(self):
        return [(i["number"], i["rank"]) for i in self.items if i["state"] == "OPEN"]

    def placed(self):
        """Each open issue's iteration, by title."""
        titles = {it["id"]: it["title"] for it in self.iterations}
        return {i["number"]: titles.get(i["iteration"]) for i in self.items if i["state"] == "OPEN"}


class ScheduleTest(unittest.TestCase):
    def setUp(self):
        self.saved = schedule.graphql, schedule.rest

    def tearDown(self):
        schedule.graphql, schedule.rest = self.saved

    def use(self, rows, **options):
        schedule.graphql = fake = FakeProject(rows, **options)
        schedule.rest = fake.rest
        return fake, schedule.project()

    def test_resequence_keeps_a_rising_run_and_fills_between(self):
        self.assertEqual(schedule.resequence([10, 20, 30]), {})
        self.assertEqual(schedule.resequence([10, None, 20]), {1: 15})
        self.assertEqual(schedule.resequence([10, 20, None, None]), {2: 30, 3: 40})
        # One item dragged up: only it changes.
        self.assertEqual(schedule.resequence([10, 40, 20, 30]), {1: 15})
        self.assertEqual(schedule.resequence([40, 10, 20, 30]), {0: 5})
        # Equal ranks aren't an order: one of them moves.
        ranks = [10, 10, 20]
        for k, r in schedule.resequence(ranks).items():
            ranks[k] = r
        self.assertEqual(ranks, sorted(set(ranks)))
        # No room between 10 and 11: everything is renumbered.
        self.assertEqual(schedule.resequence([10, None, 11]), {1: 20, 2: 30})

    def test_list_reads_the_dragged_order_and_skips_closed_issues(self):
        fake, proj = self.use([(5, 10, "OPEN"), (9, 20, "CLOSED"), (7, 30, "OPEN", {"iteration": "it1"}),
                               (3, None, "OPEN")])
        rows = schedule.scheduled(proj)
        self.assertEqual([(r["place"], r["number"], r["rank"]) for r in rows], [(1, 5, 10), (2, 7, 30), (3, 3, None)])
        self.assertEqual(rows[1]["iteration"], "Iteration 1")

    def test_move_after_takes_the_gap_and_changes_nothing_else(self):
        fake, proj = self.use([(5, 10, "OPEN"), (6, 20, "OPEN"), (7, 30, "OPEN"), (8, 40, "OPEN")])
        schedule.move(proj, 8, 5)
        self.assertEqual(fake.order(), [(5, 10), (8, 15), (6, 20), (7, 30)])
        schedule.move(proj, 7, None)
        self.assertEqual(fake.order()[0], (7, 5))

    def test_a_moved_issue_takes_the_new_rank_not_its_neighbour(self):
        fake, proj = self.use([(5, 10, "OPEN"), (6, 20, "OPEN"), (7, 30, "OPEN")])
        schedule.move(proj, 5, 6)
        self.assertEqual(fake.order(), [(6, 20), (5, 25), (7, 30)])

    def test_add_puts_a_new_issue_last(self):
        fake, proj = self.use([(5, 10, "OPEN"), (6, 20, "OPEN")])
        schedule.add(proj, 12)
        self.assertEqual(fake.order(), [(5, 10), (6, 20), (12, 30)])
        writes, said = fake.writes, io.StringIO()
        with contextlib.redirect_stdout(said):
            schedule.add(proj, 12)
        self.assertEqual(fake.writes, writes)
        self.assertIn("already", said.getvalue())

    def test_sync_follows_a_drag_in_the_project(self):
        fake, proj = self.use([(5, 10, "OPEN"), (7, 30, "OPEN"), (6, 20, "OPEN"), (8, 40, "OPEN")])
        self.assertEqual(schedule.sync(proj)[0], {7: 15})
        self.assertEqual(schedule.sync(proj)[0], {})

    # ---- One item's verbs read one item, and a sync without --apply writes nothing (#1943)

    QUEUE_ROWS = [(n, 10 * n, "OPEN", {"status": "In progress", "agent": "a1"}) for n in range(1, 8)]

    def run_main(self, *argv):
        with contextlib.redirect_stdout(io.StringIO()) as out:
            schedule.main(list(argv))
        return out.getvalue()

    def test_item_rows_reads_the_items_asked_for_as_the_whole_read_gives_them(self):
        prs = [(50, "napes", "Handoff", ["handoff"], "main", "napes/x")]
        fake, proj = self.use([(5, 10, "OPEN", {"kind": "Meta", "status": "Ready", "blockers": [6], "iteration": "it2",
                                                "labels": ["claim:any"], "prs": [(9, "OPEN", None)]}),
                               (6, 20, "CLOSED")], statuses=FakeProject.QUEUE, prs=prs)
        whole = {r["number"]: r for r in schedule.items(proj)}
        whole_prs = {r["number"]: r for r in schedule.project_prs(proj)}
        reads = fake.whole_reads
        got = schedule.item_rows(proj, [5, 6, 50, 77, 5])
        self.assertEqual(fake.whole_reads, reads)
        # An issue's row, a closed issue's, a pull request's; an issue outside the project is left out.
        self.assertEqual(got, {5: whole[5], 6: whole[6], 50: whole_prs[50]})
        self.assertEqual(schedule.item_rows(proj, []), {})
        with self.assertRaises(SystemExit) as e:
            schedule.item_row(proj, 77)
        self.assertIn("#77 isn't in the project", str(e.exception))

    def test_review_release_and_kind_never_read_the_whole_project(self):
        fake, proj = self.use(self.QUEUE_ROWS, statuses=FakeProject.QUEUE)
        said = self.run_main("review", "3")
        self.assertEqual(fake.item(3)["status"], "In review")
        self.assertIn("#3 ", said)
        self.assertIn("In review", said)
        said = self.run_main("kind", "4", "Meta")
        self.assertEqual(fake.item(4)["kind"], "Meta")
        self.assertIn("(Meta)", said)
        said = self.run_main("release", "5", "--reason", "done elsewhere")
        self.assertEqual((fake.item(5)["status"], fake.item(5)["agent"]), ("Ready", None))
        self.assertIn("#5 ", said)
        self.assertEqual(fake.whole_reads, 0)
        # An issue that isn't in the project is refused as before.
        with self.assertRaises(SystemExit) as e:
            self.run_main("review", "99")
        self.assertIn("#99 isn't in the project (schedule.py add 99)", str(e.exception))
        self.assertEqual(fake.whole_reads, 0)

    def test_claim_defaults_come_from_the_worktree(self):
        cur = lambda: "crutcher/a469d9/restack"
        self.assertEqual(schedule.claim_defaults(None, None, {}, cur), ("crutcher/a469d9", "crutcher/a469d9/restack"))
        self.assertEqual(schedule.claim_defaults(None, None, {"VERNE_AGENT": "a469d9/tool-1"}, cur),
                         ("a469d9/tool-1", "crutcher/a469d9/restack"))
        self.assertEqual(schedule.claim_defaults("x", "b", {}, cur), ("x", "b"))
        for branch in ("main", ""):
            with self.assertRaisesRegex(ValueError, "make the layer's branch first"):
                schedule.claim_defaults(None, None, {}, lambda: branch)
        with self.assertRaisesRegex(ValueError, "no --agent"):
            schedule.claim_defaults(None, None, {}, lambda: "feature")

    def test_claim_reads_its_issue_alone(self):
        fake, proj = self.use([(n, 10 * n, "OPEN", {"status": "Ready"}) for n in range(1, 8)], statuses=FakeProject.QUEUE)
        wait, schedule.CLAIM_WAIT = schedule.CLAIM_WAIT, 0
        try:
            self.run_main("claim", "3", "--agent", "a1", "--branch", "crutcher/a1/x", "--session", "none")
        finally:
            schedule.CLAIM_WAIT = wait
        self.assertEqual((fake.item(3)["status"], fake.item(3)["agent"]), ("In progress", "a1"))
        self.assertEqual(fake.whole_reads, 0)

    def test_add_and_move_read_the_whole_project_once(self):
        fake, proj = self.use([(n, 10 * n, "OPEN") for n in range(1, 8)])
        self.run_main("move", "6", "--after", "2")
        self.assertEqual([n for n, _ in fake.order()], [1, 2, 6, 3, 4, 5, 7])
        self.assertEqual(fake.whole_reads, 1)
        self.run_main("add", "12", "--kind", "Meta")
        self.assertEqual(fake.order()[-1][0], 12)
        self.assertEqual(fake.whole_reads, 2)
        # Already there: its kind is set, with no read of the project at all.
        self.run_main("add", "12", "--kind", "Feature")
        self.assertEqual(fake.item(12)["kind"], "Feature")
        self.assertEqual(fake.whole_reads, 2)

    def test_move_takes_several_issues_in_the_order_given_with_one_sync(self):
        fake, proj = self.use([(n, 10 * n, "OPEN") for n in range(1, 9)])
        said = self.run_main("move", "7", "3", "8", "--after", "1")
        self.assertEqual([n for n, _ in fake.order()], [1, 7, 3, 8, 2, 4, 5, 6])
        ranks = [r for _, r in fake.order()]
        self.assertEqual(ranks, sorted(set(ranks)))
        self.assertEqual(fake.whole_reads, 1)
        # Each moved issue's row is printed, in the order given.
        self.assertEqual(re.findall(r"#(\d+)", said), ["7", "3", "8"])
        self.run_main("move", "5", "6", "--first")
        self.assertEqual([n for n, _ in fake.order()][:3], [5, 6, 1])
        # The same as one at a time.
        one, proj1 = self.use([(n, 10 * n, "OPEN") for n in range(1, 9)])
        schedule.move(proj1, 7, 1)
        schedule.move(proj1, 3, 7)
        schedule.move(proj1, 8, 3)
        self.assertEqual([n for n, _ in one.order()], [1, 7, 3, 8, 2, 4, 5, 6])
        for bad, why in ((["move", "3", "--after", "3"], "can't be moved after itself"),
                         (["move", "3", "99", "--after", "1"], "#99 isn't in the project"),
                         (["move", "3", "--after", "99"], "#99 isn't in the project")):
            before = one.order()
            with self.assertRaises(SystemExit) as e:
                self.run_main(*bad)
            self.assertIn(why, str(e.exception))
            self.assertEqual(one.order(), before)

    def test_ranks_and_iterations_are_written_a_batch_to_a_request(self):
        fake, proj = self.use([(n, None, "OPEN") for n in range(1, 51)], iterations=8)
        schedule.sync(proj)
        # 50 ranks and 50 iterations: 100 values, in 3 + 3 requests of at most BATCH.
        self.assertEqual(fake.writes, 100)
        self.assertEqual(fake.requests, 6)
        self.assertEqual([r for _, r in fake.order()], [10 * n for n in range(1, 51)])
        self.assertEqual(sum(1 for t in fake.placed().values() if t), 50)
        schedule.sync(proj)
        self.assertEqual(fake.requests, 6)

    def test_sync_without_apply_writes_nothing_and_prints_the_plan(self):
        rows = [(5, 10, "OPEN"), (7, 30, "OPEN"), (6, 20, "OPEN"), (8, None, "OPEN")]
        fake, proj = self.use(rows, statuses=FakeProject.QUEUE)
        before = (fake.order(), fake.placed())
        said = self.run_main("sync")
        self.assertEqual((fake.writes, fake.requests), (0, 0))
        self.assertEqual((fake.order(), fake.placed()), before)
        # The plan is what --apply then does.
        self.assertIn("#7: rank 15", said)
        self.assertIn("#8: rank 30", said)
        self.assertIn("#5: Iteration 1", said)
        self.assertIn("a dry run: --apply makes them", said)
        applied = self.run_main("sync", "--apply")
        self.assertEqual(fake.order(), [(5, 10), (7, 15), (6, 20), (8, 30)])
        self.assertEqual(set(fake.placed().values()), {"Iteration 1"})
        plan = [l for l in said.splitlines() if re.match(r"#\d+: ", l)]
        self.assertEqual(plan, [l for l in applied.splitlines() if re.match(r"#\d+: ", l)])
        # In step: neither says anything to change.
        self.assertNotRegex(self.run_main("sync"), r"(?m)^#\d+: ")

    def test_a_dry_sync_adds_no_iteration_but_shows_those_it_would(self):
        fake, proj = self.use([(n, 10 * n, "OPEN") for n in range(1, 31)], iterations=2)
        said = self.run_main("sync", "--per-iteration", "8")
        self.assertEqual((fake.writes, fake.requests, len(fake.iterations)), (0, 0, 2))
        self.assertNotIn("no room in the field", said)
        self.assertIn("would add Iteration 3, Iteration 4 to the field, keeping the others' ids", said)
        self.assertIn("#17: Iteration 3", said)
        self.assertIn("#30: Iteration 4", said)
        self.assertRegex(said, r"Iteration 4 \(\S+\): 6 open issues \(new\)")
        plan = [l for l in said.splitlines() if re.match(r"#\d+: ", l)]
        applied = self.run_main("sync", "--apply", "--per-iteration", "8")
        self.assertEqual(len(fake.iterations), 4)
        self.assertEqual({i["id"] for i in fake.iterations[:2]}, {"it1", "it2"})
        self.assertEqual(plan, [l for l in applied.splitlines() if re.match(r"#\d+: ", l)])

    def test_fix_order_moves_each_issue_behind_its_latest_blocker_keeping_chains(self):
        # #1 waits on #4; #2 waits on #1 and #5; #3 is free; a cycle #6 <-> #7 keeps its order.
        rows = [{"number": n, "blockers": b, "item": f"I{n}"} for n, b in
                ((1, [4]), (2, [1, 5]), (3, []), (4, []), (5, []), (6, [7]), (7, [6]), (8, [99]))]
        order, moved = schedule.blocker_order(rows)
        self.assertEqual([r["number"] for r in order], [3, 4, 1, 5, 2, 6, 7, 8])
        self.assertEqual(moved, [(1, 4), (2, 5)])
        self.assertEqual(schedule.blocker_order(order)[1], [])  # in order: nothing moves
        # Through sync: a dry run moves nothing; --apply moves #1 behind #3 and renumbers once.
        fake, proj = self.use([(1, 10, "OPEN", {"blockers": [3]}), (2, 20, "OPEN"), (3, 30, "OPEN")])
        said = self.run_main("sync", "--fix-order", "--per-iteration", "8")
        self.assertIn("#1: moved to just after its blocker #3", said)
        self.assertEqual([n for n, _ in fake.order()], [1, 2, 3])
        self.run_main("sync", "--fix-order", "--apply", "--per-iteration", "8")
        self.assertEqual([n for n, _ in fake.order()], [2, 3, 1])
        ranks = [r for _, r in fake.order()]
        self.assertEqual(ranks, sorted(ranks))
        self.assertNotIn("placed before its blocker", self.run_main("sync", "--per-iteration", "8"))

    # ---- Iterations, derived from the order

    def sync(self, rows, per, **options):
        """Syncs a project of `rows` with `per` tasks an iteration; returns the fake, its iterations
        by issue, the conflicts and the overflow."""
        fake, proj = self.use(rows, **options)
        _, _, clashes, overflow = schedule.sync(proj, per=per)
        return fake, fake.placed(), clashes, overflow

    def test_tasks_fill_each_iteration_up_to_its_capacity_in_order(self):
        rows = [(n, 10 * n, "OPEN") for n in range(1, 8)]
        fake, placed, clashes, _ = self.sync(rows, per=3)
        self.assertEqual(placed, {1: "Iteration 1", 2: "Iteration 1", 3: "Iteration 1", 4: "Iteration 2",
                                  5: "Iteration 2", 6: "Iteration 2", 7: "Iteration 3"})
        self.assertEqual(clashes, [])
        # A closed issue takes no room.
        _, placed, _, _ = self.sync([(1, 10, "OPEN"), (2, 20, "CLOSED"), (3, 30, "OPEN")], per=2)
        self.assertEqual(placed, {1: "Iteration 1", 3: "Iteration 1"})

    def test_a_blocker_pushes_an_issue_past_its_iteration(self):
        rows = [(1, 10, "OPEN"), (2, 20, "OPEN", {"blockers": [1]}), (3, 30, "OPEN", {"blockers": [2]}),
                (4, 40, "OPEN")]
        _, placed, clashes, _ = self.sync(rows, per=8)
        self.assertEqual(placed, {1: "Iteration 1", 2: "Iteration 2", 3: "Iteration 3", 4: "Iteration 1"})
        self.assertEqual(clashes, [])
        # A full iteration pushes it further.
        rows = [(1, 10, "OPEN"), (5, 15, "OPEN"), (6, 16, "OPEN"), (2, 20, "OPEN", {"blockers": [1]})]
        _, placed, _, _ = self.sync(rows, per=2)
        self.assertEqual(placed[2], "Iteration 2")
        self.assertEqual(placed[6], "Iteration 2")

    def test_a_blocker_that_is_closed_or_outside_the_project_is_ignored(self):
        rows = [(1, 10, "CLOSED"), (2, 20, "OPEN", {"blockers": [1, 99]})]
        _, placed, clashes, _ = self.sync(rows, per=8)
        self.assertEqual(placed, {2: "Iteration 1"})
        self.assertEqual(clashes, [])

    def test_an_issue_ranked_above_its_blocker_is_placed_before_it_and_named(self):
        rows = [(2, 10, "OPEN", {"blockers": [1]}), (3, 20, "OPEN"), (1, 30, "OPEN")]
        _, placed, clashes, _ = self.sync(rows, per=2)
        self.assertEqual(placed, {2: "Iteration 1", 3: "Iteration 1", 1: "Iteration 2"})
        self.assertEqual(clashes, [(2, 1)])

    def test_an_epic_follows_its_milestones_last_task_and_takes_no_room(self):
        m, n = {"milestone": "M1"}, {"milestone": "M2"}
        rows = [(10, 10, "OPEN", {"milestone": "M1", "epic": True, "blockers": [1, 2, 3]}),
                (1, 20, "OPEN", m), (2, 30, "OPEN", m), (4, 40, "OPEN", n), (3, 50, "OPEN", m),
                # M2's epic goes with its task, #4, into its blocker's iteration.
                (20, 60, "OPEN", {"milestone": "M2", "epic": True, "blockers": [10]}),
                # An epic with no open task in its milestone (or with no milestone): the iteration
                # after its blockers, epics among them.
                (30, 70, "OPEN", {"milestone": "M3", "epic": True, "blockers": [3]}),
                (40, 80, "OPEN", {"epic": True, "blockers": [30]}),
                (50, 90, "OPEN", {"milestone": "M5", "epic": True})]
        _, placed, clashes, _ = self.sync(rows, per=2)
        self.assertEqual(placed, {10: "Iteration 2", 1: "Iteration 1", 2: "Iteration 1", 4: "Iteration 2",
                                  3: "Iteration 2", 20: "Iteration 2", 30: "Iteration 3", 40: "Iteration 4",
                                  50: "Iteration 1"})
        # An epic sharing its blocker's iteration isn't before it; a task sharing one is.
        self.assertEqual(clashes, [])
        self.assertEqual(schedule.conflicts(
            [{"number": 1, "epic": False, "blockers": []}, {"number": 2, "epic": False, "blockers": [1]}],
            {1: 0, 2: 0}), [(2, 1)])

    def test_an_epic_blocking_a_task_holds_it_after_its_milestones_tasks(self):
        rows = [(1, 10, "OPEN", {"milestone": "M1"}), (10, 20, "OPEN", {"milestone": "M1", "epic": True}),
                (2, 30, "OPEN", {"milestone": "M2", "blockers": [10]})]
        _, placed, _, _ = self.sync(rows, per=8)
        self.assertEqual(placed, {1: "Iteration 1", 10: "Iteration 1", 2: "Iteration 2"})

    def test_an_epic_waits_for_a_blocker_outside_its_milestone(self):
        # #1341: M1's last task is in iteration 1, but the epic's blocker #5, of M2, is in iteration 2.
        rows = [(1, 10, "OPEN", {"milestone": "M1"}), (4, 20, "OPEN", {"milestone": "M2"}),
                (5, 30, "OPEN", {"milestone": "M2"}),
                (10, 40, "OPEN", {"milestone": "M1", "epic": True, "blockers": [1, 5]})]
        _, placed, clashes, _ = self.sync(rows, per=2)
        self.assertEqual(placed, {1: "Iteration 1", 4: "Iteration 1", 5: "Iteration 2", 10: "Iteration 2"})
        self.assertEqual(clashes, [])

    def test_more_iterations_are_added_keeping_the_old_ones(self):
        fake, proj = self.use([(n, 10 * n, "OPEN", {"iteration": "it2"}) for n in range(1, 6)], iterations=2)
        _, _, _, overflow = schedule.sync(proj, per=1)
        self.assertEqual(overflow, [])
        self.assertEqual([(it["title"], it["startDate"]) for it in fake.iterations],
                         [("Iteration 1", "2027-01-07"), ("Iteration 2", "2027-01-14"), ("Iteration 3", "2027-01-28"),
                          ("Iteration 4", "2027-02-11"), ("Iteration 5", "2027-02-25")])
        # The old iterations keep their ids, so the issues in them keep their places.
        self.assertEqual([it["id"] for it in fake.iterations[:2]], ["it1", "it2"])
        self.assertEqual(fake.placed(), {n: f"Iteration {n}" for n in range(1, 6)})
        # #2 was already in Iteration 2: only the other four are written, besides the field.
        self.assertEqual(fake.writes, 1 + 4)

    def test_when_github_refuses_more_iterations_the_overflow_goes_in_the_last(self):
        rows = [(n, 10 * n, "OPEN") for n in range(1, 6)]
        with contextlib.redirect_stderr(io.StringIO()) as said:
            fake, placed, _, overflow = self.sync(rows, per=2, iterations=2, refuse_new_iterations=True)
        self.assertIn("couldn't add iterations", said.getvalue())
        self.assertEqual(len(fake.iterations), 2)
        self.assertEqual(overflow, [5])
        self.assertEqual(placed, {1: "Iteration 1", 2: "Iteration 1", 3: "Iteration 2", 4: "Iteration 2",
                                  5: "Iteration 2"})

    def test_sync_writes_an_iteration_only_when_it_changes(self):
        rows = [(n, 10 * n, "OPEN") for n in range(1, 6)]
        fake, proj = self.use(rows)
        _, changed, _, _ = schedule.sync(proj, per=2)
        self.assertEqual(len(changed), 5)
        writes = fake.writes
        self.assertEqual(schedule.sync(proj, per=2)[1], {})
        self.assertEqual(fake.writes, writes)
        # A drag moves only the issues whose iteration it changes.
        schedule.move(proj, 5, None, per=2)
        self.assertEqual(fake.placed(), {5: "Iteration 1", 1: "Iteration 1", 2: "Iteration 2", 3: "Iteration 2",
                                         4: "Iteration 3"})

    # ---- Capacity, measured; one-day iterations

    def closed_ago(self, hours):
        return (schedule.utcnow() - schedule.datetime.timedelta(hours=hours)).strftime("%Y-%m-%dT%H:%M:%SZ")

    def test_capacity_is_the_closing_rate_clamped_times_the_iterations_days(self):
        # 60 tasks closed in the last three days, one epic and one older close that don't count.
        rows = [(n, None, "CLOSED", {"closed": self.closed_ago(n)}) for n in range(1, 61)]
        rows += [(100, None, "CLOSED", {"closed": self.closed_ago(1), "epic": True}),
                 (101, None, "CLOSED", {"closed": self.closed_ago(24 * 4)}), (102, 10, "OPEN")]
        fake, proj = self.use(rows)
        schedule.scheduled(proj)
        self.assertEqual(proj["closed"], (60, 20.0))
        self.assertEqual(schedule.capacity(proj, duration=1), 20)
        self.assertEqual(schedule.capacity(proj), 20 * 14)
        self.assertEqual(schedule.capacity(proj, per=3), 3)
        # Clamped: a slow stretch still gives RATE_MIN a day, a burst no more than RATE_MAX.
        self.assertEqual(schedule.capacity({"closed": (0, 0.0), "iterations": {"duration": 1}}), schedule.RATE_MIN)
        self.assertEqual(schedule.capacity({"closed": (9000, 3000.0), "iterations": {"duration": 1}}),
                         schedule.RATE_MAX)
        # Nothing read yet: the old constant.
        self.assertEqual(schedule.capacity({"iterations": {"duration": 14}}), schedule.PER_ITERATION)

    def test_reset_iterations_dry_run_writes_nothing_and_shows_before_and_after(self):
        closes = [(n, None, "CLOSED", {"closed": self.closed_ago(n - 99)}) for n in range(100, 130)]  # 10 a day
        m = lambda name: {"milestone": name, "iteration": "it2"}
        opens = [(n, 10 * n, "OPEN", m("M1") if n <= 12 else m("M2")) for n in range(1, 26)]
        fake, proj = self.use(closes + opens)
        saved = schedule.local_today
        schedule.local_today = lambda: schedule.datetime.date(2026, 12, 25)
        try:
            said = self.run_main("sync", "--reset-iterations")
            self.assertEqual((fake.writes, fake.requests, len(fake.iterations)), (0, 0, 3))
            self.assertIn("30 non-epic issues closed in the last 3 days, 10.0 a day; capacity 10", said)
            self.assertIn("  Iteration 2 (2027-01-14): 25", said)
            self.assertIn("  Day 1 (2026-12-25): 10", said)
            self.assertIn("  Day 3 (2026-12-27): 5", said)
            self.assertIn("  Day 14 (2027-01-07): 0", said)
            self.assertIn("  M1: Iteration 2 (2027-01-14) -> Day 2 (2026-12-26)", said)
            self.assertIn("  M2: Iteration 2 (2027-01-14) -> Day 3 (2026-12-27)", said)
            self.assertIn("25 item values would change", said)
            self.assertIn("a dry run", said)
            self.run_main("sync", "--reset-iterations", "--apply")
        finally:
            schedule.local_today = saved
        # The field is RESET_MIN one-day iterations from today, with new ids, and every open issue is in one.
        self.assertEqual(len(fake.iterations), schedule.RESET_MIN)
        self.assertEqual({it["duration"] for it in fake.iterations}, {1})
        self.assertEqual(fake.iterations[0]["startDate"], "2026-12-25")
        self.assertNotIn("it2", {it["id"] for it in fake.iterations})
        placed = fake.placed()
        self.assertEqual([placed[n] for n in (1, 10, 11, 20, 21, 25)],
                         ["Day 1", "Day 1", "Day 2", "Day 2", "Day 3", "Day 3"])
        # A later sync measures the same rate a day and changes nothing.
        self.assertNotRegex(self.run_main("sync"), r"(?m)^#\d+: Day")

    # ---- Estimates and actuals

    def test_saves_is_optional_and_gives_each_meta_item_its_payback(self):
        # Without the field, check doesn't ask for it, rows read None, and setup makes it once.
        fake, proj = self.use([(1, 10, "OPEN", {"kind": "Meta", "estimate": 4})], saves_field=False)
        self.assertNotIn(schedule.SAVES, proj["numbers"])
        self.assertIsNone(schedule.scheduled(proj)[0]["saves"])
        self.assertIn(f"field {schedule.SAVES!r}: created", schedule.setup())
        self.assertIn(f"field {schedule.SAVES!r}: present", schedule.setup())
        rows = [(1, 10, "OPEN", {"kind": "Meta", "estimate": 4, "saves": 2}),      # 2 days: pull forward
                (2, 20, "OPEN", {"kind": "Meta", "estimate": 16, "saves": 1}),     # 16 days
                (3, 30, "OPEN", {"kind": "Feature", "estimate": 8}),               # no claim of a payback
                (4, 40, "OPEN", {"kind": "Introspection", "estimate": 2, "saves": 0.5}),  # exactly 4 days
                (5, 50, "OPEN", {"epic": True, "kind": "Meta"})]
        fake, proj = self.use(rows)
        got = schedule.scheduled(proj)
        self.assertEqual([schedule.payback(r) for r in got[:4]], [2, 16, None, 4])
        self.assertEqual(schedule.paybacks(got), [
            "#1 (Meta): 4 h / 2 h a day saved = 2.0 days, pays back within 4: pull forward",
            "#4 (Introspection): 2 h / 0.5 h a day saved = 4.0 days, pays back within 4: pull forward",
            "#2 (Meta): 16 h / 1 h a day saved = 16.0 days"])
        listed = self.run_main("list")
        self.assertIn("(payback 2.0 d, pull forward)", listed)
        self.assertIn("(payback 16.0 d)", listed)
        table = schedule.kind_budget(got)
        self.assertIn("| Meta | 2 | 20 | 67% | 50% |", table)
        self.assertIn("| Feature | 1 | 8 | 27% | 40% |", table)
        self.assertIn("| Introspection | 1 | 2 | 7% | 10% |", table)
        self.assertIn("| (none) | 0 | 0 | 0% | - |", table)

    def test_saves_sets_one_open_issues_value_and_says_its_payback(self):
        fake, _ = self.use([(1, 10, "OPEN", {"kind": "Meta", "estimate": 4}), (2, 20, "OPEN", {"kind": "Meta"}),
                            (3, 30, "OPEN", {"epic": True}), (4, 40, "CLOSED")])
        said = self.run_main("saves", "1", "2")
        self.assertIn("#1: Saves (h/day) 2; payback 2.0 days, within 4: pull forward", said)
        self.assertEqual((fake.item(1)["saves"], fake.writes), (2, 1))
        said = self.run_main("saves", "1", "0.5")
        self.assertIn("#1: Saves (h/day) 0.5 (was 2); payback 8.0 days", said)
        self.assertNotIn("pull forward", said)
        self.assertIn("no payback until it has an 'Estimate (h)'", self.run_main("saves", "2", "1"))
        # An epic, a closed issue, or a value of 0 or less: refused, nothing written.
        for args in (("3", "1"), ("4", "1"), ("2", "0")):
            with self.assertRaises(SystemExit):
                schedule.main(["saves", *args])
        self.assertEqual(fake.writes, 3)
        # Without the field: refused, naming setup.
        self.use([(1, 10, "OPEN")], saves_field=False)
        with self.assertRaises(SystemExit) as e:
            schedule.main(["saves", "1", "1"])
        self.assertIn("schedule.py setup", str(e.exception))

    def test_setup_makes_the_number_fields_once(self):
        fake, _ = self.use([(7, 10, "OPEN")], number_fields=False)
        lines = schedule.setup()
        for name in schedule.NUMBER_FIELDS:
            self.assertIn(f"field {name!r}: created", lines)
        self.assertTrue(fake.number_fields)
        writes = fake.writes
        self.assertIn("field 'Actual layers': present", schedule.setup())
        self.assertEqual(fake.writes, writes)

    def record(self, id, hours, body):
        """A claim record posted `hours` after a fixed start."""
        at = schedule.datetime.datetime(2026, 12, 20, tzinfo=schedule.datetime.timezone.utc) \
            + schedule.datetime.timedelta(hours=hours)
        return schedule.parse_comment(body, "crutcher", id, at)

    def claimed(self, ref):
        # The lease runs 30 days past now: a fixed date (it was 2026-12-30) let the hand-offs that
        # tests place a day or so before now fall after it, once the clock passed it.
        return schedule.claimed_comment(f"crutcher/{ref}", schedule.utcnow() + schedule.datetime.timedelta(days=30))

    def test_actuals_sum_each_claim_to_its_last_hand_off(self):
        a, b = self.claimed("aaaaaa"), self.claimed("bbbbbb")
        hand = lambda *prs, ref="aaaaaa": schedule.claim_line("handed off", f"crutcher/{ref}", prs=prs)
        # One claim, handed off twice: 5 hours to the last hand-off, three layers.
        recs = [self.record(1, 0, a), self.record(2, 3, hand(10, 11)), self.record(3, 5, hand(11, 12))]
        self.assertEqual(schedule.actuals(recs), {"hours": 5.0, "layers": 3})
        # A loser's claim counts nothing; a released claim with no hand-off counts nothing; a new claim
        # after a release is a new span.
        recs = [self.record(1, 0, a), self.record(2, 1, b), self.record(3, 2, hand(10)),
                self.record(4, 4, schedule.claim_line("released", "crutcher/aaaaaa")),
                self.record(5, 10, b), self.record(6, 11.5, hand(20, ref="bbbbbb"))]
        self.assertEqual(schedule.actuals(recs), {"hours": 3.5, "layers": 2})
        # Never handed off: nothing known.
        self.assertEqual(schedule.actuals([self.record(1, 0, a)]), {"hours": None, "layers": None})

    def test_a_claim_starts_at_its_first_commit_if_earlier_never_before_the_issue(self):
        a = schedule.claimed_comment("crutcher/aaaaaa", schedule.datetime.datetime(
            2026, 12, 30, tzinfo=schedule.datetime.timezone.utc), branch="crutcher/aaaaaa/x")
        hand = lambda *prs: schedule.claim_line("handed off", "crutcher/aaaaaa", prs=prs)
        at = lambda h: schedule.datetime.datetime(2026, 12, 20, tzinfo=schedule.datetime.timezone.utc) \
            + schedule.datetime.timedelta(hours=h)
        recs = [self.record(1, 0, a), self.record(2, 1, hand(10))]
        # The PR's first commit, two hours before the claim: three hours in all.
        self.assertEqual(schedule.actuals(recs, lambda prs, b: at(-2) if prs == [10] else None)["hours"], 3.0)
        # A commit after the claim changes nothing; nor does none.
        self.assertEqual(schedule.actuals(recs, lambda prs, b: at(0.5))["hours"], 1.0)
        self.assertEqual(schedule.actuals(recs, lambda prs, b: None)["hours"], 1.0)
        # Never before the issue was filed.
        self.assertEqual(schedule.actuals(recs, lambda prs, b: at(-10), created=at(-1))["hours"], 2.0)
        # A day-old first commit counts at most ACTUAL_SPAN_CAP hours for the span.
        self.assertEqual(schedule.actuals(recs, lambda prs, b: at(-23.3))["hours"], schedule.ACTUAL_SPAN_CAP)
        # The branch is asked for when the PRs give nothing.
        finder, saved = schedule.first_commit_finder({}), schedule.gh_read
        schedule.gh_read = lambda *args: "2026-12-19T22:00:00Z\n" if args[1].endswith("...crutcher/aaaaaa/x") else ""
        try:
            self.assertEqual(schedule.actuals(recs, finder)["hours"], 3.0)
        finally:
            schedule.gh_read = saved
        # A second claim's span starts no earlier than the first one's end.
        b = schedule.claimed_comment("crutcher/bbbbbb", schedule.datetime.datetime(
            2026, 12, 30, tzinfo=schedule.datetime.timezone.utc))
        recs += [self.record(3, 2, schedule.claim_line("released", "crutcher/aaaaaa")), self.record(4, 3, b),
                 self.record(5, 4, schedule.claim_line("handed off", "crutcher/bbbbbb", prs=[11]))]
        self.assertEqual(schedule.actuals(recs, lambda prs, b: at(-2))["hours"], 3.0 + 3.0)
        # The cap is per span: each of two long spans counts it.
        self.assertEqual(schedule.actuals(recs, lambda prs, b: at(-30))["hours"], schedule.ACTUAL_SPAN_CAP + 3.0)

    def test_stated_hours_add_the_agents_own_lines_one_a_comment(self):
        t = {"comments": [{"body": "Actual: about 1 h against the 2 h estimate (PR #2913)."},
                          {"body": "**Actual hours (a469d9):** about 0.6 h more on #2913's rebase onto B87"},
                          {"body": "<!-- verne-state -->\nState\n- Actual (h): 1.5\n- Actual (h): 9"},
                          {"body": "Actual layers: 2"}, {"body": "Actually: 5 h"}, {"body": "Estimate: 2 h"}]}
        # One a comment (the first), and never layers or other words.
        self.assertEqual(schedule.stated_hours(t), 3.1)
        self.assertIsNone(schedule.stated_hours({"comments": [{"body": "Handed off #1"}]}))

    def test_actuals_take_the_stated_hours_when_they_are_more(self):
        start = schedule.datetime.datetime(2026, 12, 27, 10, tzinfo=schedule.datetime.timezone.utc)
        hand = schedule.claim_line("handed off", "crutcher/aaaaaa", prs=[7])
        comments = [{"id": 1, "at": start.strftime("%Y-%m-%dT%H:%M:%SZ"), "author": "crutcher", "body": self.claimed("aaaaaa")},
                    {"id": 2, "at": (start + schedule.datetime.timedelta(hours=0.2)).strftime("%Y-%m-%dT%H:%M:%SZ"),
                     "author": "crutcher", "body": hand}]
        row = {"number": 5, "actual_h": None, "actual_layers": None}
        # A late claim: the span reads 0.2 h.
        plan = schedule.plan_actuals([row], {5: {"comments": comments}})
        self.assertIn((row, schedule.ACTUAL, 0.2), plan)
        # The agent said 1 h, and 0.6 h more for a rebase after the hand-off (#3129).
        said = comments + [{"id": 3, "at": comments[1]["at"], "author": "crutcher", "body": "Actual: about 1 h"},
                           {"id": 4, "at": comments[1]["at"], "author": "crutcher", "body": "**Actual hours:** 0.6 h more"}]
        self.assertIn((row, schedule.ACTUAL, 1.6), schedule.plan_actuals([row], {5: {"comments": said}}))
        # A span longer than what is said stays.
        self.assertIn((row, schedule.ACTUAL, 0.2), schedule.plan_actuals([row], {5: {"comments": comments + [
            {"id": 3, "at": comments[1]["at"], "author": "crutcher", "body": "Actual: 0.1 h"}]}}))

    def test_actuals_backfill_the_closed_issues_and_write_only_what_changes(self):
        recent = self.closed_ago(24)
        rows = [(1, None, "CLOSED", {"closed": recent}), (2, None, "CLOSED", {"closed": self.closed_ago(24 * 9)}),
                (3, None, "CLOSED", {"closed": recent, "epic": True}), (4, 10, "OPEN")]
        fake, proj = self.use(rows)
        start = schedule.utcnow() - schedule.datetime.timedelta(hours=30)
        for n in (1, 2, 3, 4):
            fake.post(n, self.claimed("aaaaaa"), at=start)
            fake.post(n, schedule.claim_line("handed off", "crutcher/aaaaaa", prs=[100 + n]),
                      at=start + schedule.datetime.timedelta(hours=2))
        # #1's PR has a commit an hour before its claim, and one from main before #1 was filed, which a
        # rebase can't bring in (a PR's commits are its own) but the clamp would stop anyway.
        fake.created[1] = (start - schedule.datetime.timedelta(hours=1.5)).strftime("%Y-%m-%dT%H:%M:%SZ")
        fake.pr_commits[101] = [(start - schedule.datetime.timedelta(hours=h)).strftime("%Y-%m-%dT%H:%M:%SZ")
                                for h in (1, 5)]
        said = self.run_main("actuals")
        self.assertEqual((fake.writes, fake.requests), (0, 0))
        # Only #1: #2 closed too long ago, #3 is an epic, #4 is open. From the issue's filing, 1.5 h
        # before the claim, to the hand-off 2 h after it.
        self.assertIn("#1: Actual (h) 3.5", said)
        self.assertIn("#1: Actual layers 1", said)
        self.assertIn("2 values over 1 issues (a dry run", said)
        self.run_main("actuals", "--apply")
        self.assertEqual((fake.item(1)["actual_h"], fake.item(1)["actual_layers"]), (3.5, 1))
        self.assertEqual(fake.requests, 1)
        self.assertIn("0 values over 1 issues", self.run_main("actuals"))
        # Given issues, those alone, open or closed (handoff.sh's call).
        self.assertIn("#4: Actual (h) 2", self.run_main("actuals", "4", "--apply"))
        self.assertEqual(fake.item(4)["actual_layers"], 1)

    def test_calibrate_posts_the_drift_and_the_misestimates_then_re_packs(self):
        recent = self.closed_ago(24)
        meta = {"closed": recent, "kind": "Meta"}
        rows = [(1, None, "CLOSED", {**meta, "estimate": 1, "est_layers": 1, "actual_h": 6, "actual_layers": 1}),
                (2, None, "CLOSED", {**meta, "estimate": 2, "est_layers": 8, "actual_h": 2, "actual_layers": 1}),
                (3, None, "CLOSED", {"closed": self.closed_ago(24 * 9), "actual_h": 30}),
                (4, 10, "OPEN"), (5, 20, "OPEN")]
        fake, proj = self.use(rows)
        old = {"issues": 3, "hours": 1, "layers": 1, "kinds": {"Meta": [1, 1]}}
        fake.post(schedule.PLAN_LOG, "an older note")
        fake.post(schedule.PLAN_LOG, "**Calibration** ...\n<!-- calibration %s -->" % schedule.json.dumps(old))
        fake.post(schedule.PLAN_LOG, "a plan step")
        said = self.run_main("calibrate")
        self.assertEqual((fake.writes, fake.requests), (0, 0))
        # The two closed in the window; #3 is too old.
        self.assertIn("the actuals of the 2 issues closed in the last 7 days", said)
        self.assertIn("- median hours: 1 -> 4 (+300%)", said)
        self.assertIn("- Meta median hours: 1 -> 4 (+300%); layers: 1 -> 1 (+0%)", said)
        self.assertIn("- #1: hours estimated 1, actual 6", said)
        self.assertIn("- #2: layers estimated 8, actual 1", said)
        self.assertNotIn("#2: hours", said)
        self.assertIn("a dry run: --apply records the actuals, posts this on #1340 and re-packs", said)
        self.assertIn("Open work by Kind, against the 10:50:40 budget:", said)
        self.assertIn("No open item records `Saves (h/day)` yet.", said)
        self.run_main("calibrate", "--apply")
        posted = [b for n, b in fake.comments if n == schedule.PLAN_LOG]
        self.assertEqual(len(posted), 1)
        self.assertIn("| **all** | 2 |", posted[0])
        self.assertEqual(schedule.last_calibration([{"body": posted[0], "at": "t"}])[0]["hours"], 4)
        # A later comment that quotes the mark in prose is skipped for the older real one.
        quoted = {"body": "The mark is `<!-- calibration {...} -->`.\n<!-- calibration {...} -->", "at": "u"}
        self.assertEqual(schedule.last_calibration([{"body": posted[0], "at": "t"}, quoted]),
                         (schedule.last_calibration([{"body": posted[0], "at": "t"}])[0], "t"))
        self.assertEqual(schedule.last_calibration([quoted]), (None, None))
        self.assertEqual(set(fake.placed().values()) - {None}, {"Iteration 1"})
        # The next run compares with this one.
        self.assertIn("- median hours: 4 -> 4 (+0%)", self.run_main("calibrate"))
        self.assertEqual(schedule.drift(None, {}), ["No earlier calibration to compare with."])

    def test_the_room_is_two_budgets_from_the_actuals_and_derive_packs_by_estimate(self):
        recent = self.closed_ago(5)
        closed = [(n, None, "CLOSED", {"closed": recent, "actual_h": 10, "actual_layers": 2}) for n in range(100, 106)]
        merged = [self.closed_ago(h) for h in range(1, 31)]  # 30 layers in 3 days
        # Two more closed with no actuals count as the median, 10 h each.
        closed += [(106, None, "CLOSED", {"closed": recent}), (107, None, "CLOSED", {"closed": recent})]
        closed[0][3]["actual_h"] = 0  # a recorded zero stays zero
        closed[1][3]["actual_h"] = 20
        fake, proj = self.use(closed + [(1, 10, "OPEN")], merged=merged)
        schedule.scheduled(proj)
        cap = schedule.capacity(proj, duration=1)
        # 0 + 20 + 4 * 10 + 2 * 10 = 80 hours, rounded to 27 a day; 30 layers in 3 days, 10 a day; an
        # unestimated task costs the medians, 10 h and 2 layers.
        self.assertEqual(cap, {"budget": (27, 10), "default": (10, 2)})
        self.assertIn("80 agent-hours closed and 30 layers merged", schedule.describe_capacity(proj, cap))
        cap = {"budget": (20, 10), "default": (10, 2)}
        self.assertEqual(schedule.capacity(proj, per=5), 5)
        task = lambda n, h=None, l=None, **more: {"number": n, "milestone": None, "epic": False, "blockers": [],
                                                  "estimate": h, "est_layers": l, **more}
        # Hours fill day 0 (8 + 8 + 4 = 20). Day 1 takes five one-layer tasks; #9's six layers would pass
        # its layer budget, so it goes to day 2, and the unestimated #10 (10 h, 2 layers) still fits day 1.
        rows = [task(1, 8, 1), task(2, 8, 1), task(3, 4, 1), task(4, 2, 1), task(5, 1, 1), task(6, 1, 1),
                task(7, 1, 1), task(8, 1, 1), task(9, 1, 6), task(10)]
        place = schedule.derive(rows, cap)
        self.assertEqual(place, {1: 0, 2: 0, 3: 0, 4: 1, 5: 1, 6: 1, 7: 1, 8: 1, 9: 2, 10: 1})
        # A task over both budgets still lands, alone, in the first empty iteration.
        self.assertEqual(schedule.derive([task(1, 32, 1), task(2, 32, 20)], cap), {1: 0, 2: 1})

    def test_estimates_from_a_table_are_checked_then_written_in_batches(self):
        lines = ["number\thours\tlayers\twhy", "", "# a comment", "1\t0.25\t1\tsmall", "2\t4\t2\tbigger",
                 "3\t2\t1\tan epic", "4\t1\t1\tclosed", "99\t1\t1\tnot in the project", "1\t0.25\t1\tagain, the same"]
        got, errors = schedule.read_estimates(lines)
        self.assertEqual(errors, [])
        self.assertEqual([(n, h, l) for _, n, h, l, _ in got], [(1, 0.25, 1), (2, 4, 2), (3, 2, 1), (4, 1, 1), (99, 1, 1), (1, 0.25, 1)])
        # Off the scale, not numbers, too few cells, or an issue given two ways: errors, by line.
        _, errors = schedule.read_estimates(["5\t3\t1\tx", "6\tlots\t1\tx", "7\t1", "8\t1\t1\tx", "8\t2\t1\ty"])
        self.assertEqual([e.split(":")[0] for e in errors], ["line 1", "line 2", "line 3", "line 5"])
        self.assertIn("hours 3 not on the scale 0.25, 0.5, 1, 2, 4, 8, 16, 32", errors[0])
        fake, proj = self.use([(1, 10, "OPEN"), (2, 20, "OPEN", {"estimate": 4}), (3, 30, "OPEN", {"epic": True}),
                               (4, 40, "CLOSED")] + [(n, 100 + n, "OPEN") for n in range(10, 40)])
        path = self.tmp_file("\n".join(lines + [f"{n}\t0.5\t1\tmore" for n in range(10, 40)]) + "\n")
        said = self.run_main("estimate", "--from", path)
        self.assertEqual((fake.writes, fake.requests), (0, 0))
        self.assertIn("skipped #3: an epic", said)
        self.assertIn("skipped #4: closed", said)
        self.assertIn("skipped #99: not in the project", said)
        # #2's hours are already 4: 2 + 1 + 60 values.
        self.assertIn("63 values to write for 32 issues", said)
        self.assertIn("coverage after: 32 of 32 open tasks", said)
        self.run_main("estimate", "--from", path, "--apply")
        self.assertEqual((fake.writes, fake.requests), (63, 4))
        self.assertEqual((fake.item(1)["estimate"], fake.item(1)["est_layers"], fake.item(2)["est_layers"]), (0.25, 1, 2))
        self.assertIn("0 values to write", self.run_main("estimate", "--from", path))
        # A file with an error writes nothing.
        bad = self.tmp_file("1\t3\t1\tx\n")
        with contextlib.redirect_stderr(io.StringIO()) as err:
            self.assertEqual(schedule.main(["estimate", "--from", bad, "--apply"]), 1)
        self.assertIn("nothing written", err.getvalue())

    def tmp_file(self, text):
        import tempfile
        f = tempfile.NamedTemporaryFile("w", suffix=".tsv", delete=False)
        f.write(text)
        f.close()
        self.addCleanup(lambda: __import__("os").unlink(f.name))
        return f.name

    def test_calibration_tables_by_kind_and_milestone(self):
        rows = [{"kind": "Meta", "milestone": "T5", "actual_h": h, "actual_layers": l}
                for h, l in ((1, 1), (2, 1), (3, 2), (10, 4))] + [{"kind": None, "milestone": None,
                                                                  "actual_h": 5, "actual_layers": None}]
        table = schedule.calibration(rows).splitlines()
        self.assertIn("| Meta | 4 | 1.8 | 2.5 | 4.8 | 1 | 1.5 | 2.5 |", table)
        self.assertIn("| (none) | 1 | 5 | 5 | 5 | - | - | - |", table)
        self.assertIn("| T5 | 4 | 1.8 | 2.5 | 4.8 | 1 | 1.5 | 2.5 |", table)
        self.assertEqual(sum(1 for l in table if l.startswith("| **all** | 5 |")), 2)

    # ---- Kinds (the introspection:meta:feature budget)

    def test_add_sets_the_kind_and_list_reads_it(self):
        fake, proj = self.use([(1, 10, "OPEN")])
        with contextlib.redirect_stdout(io.StringIO()):
            schedule.add(proj, 2, kind="Meta")
        self.assertEqual([(r["number"], r["kind"]) for r in schedule.scheduled(proj)], [(1, None), (2, "Meta")])
        schedule.set_kind(proj, "I1", "Feature")
        self.assertEqual(schedule.scheduled(proj)[0]["kind"], "Feature")

    def test_next_takes_the_first_that_can_start_of_the_kind(self):
        fake, proj = self.use([(1, 10, "OPEN", {"kind": "Feature", "blockers": [3]}),
                               (2, 20, "OPEN", {"kind": "Meta", "epic": True}),
                               (3, 30, "OPEN", {"kind": "Feature"}),
                               (4, 40, "OPEN", {"kind": "Meta"}),
                               (5, 50, "CLOSED", {"kind": "Introspection"})])
        rows = schedule.scheduled(proj)
        self.assertEqual(schedule.next_item(rows)["number"], 3)          # #1 waits on #3
        self.assertEqual(schedule.next_item(rows, "Meta")["number"], 4)  # #2 is an epic
        self.assertIsNone(schedule.next_item(rows, "Introspection"))     # #5 is closed

    def test_next_counts_and_passes_over_an_issue_waiting_on_open_prs(self):
        fake, proj = self.use([(1, 10, "OPEN", {"labels": [schedule.WAITS_ON]}),
                               (2, 20, "OPEN", {"labels": [schedule.WAITS_ON]}),
                               (3, 30, "OPEN"), (4, 40, "OPEN"), (9, 90, "CLOSED")])
        # #1 waits on #50, an open PR, and #9, closed; #2's only one, #9, is closed: it can start.
        fake.bodies[1] = "Build on the stack.\n\n**Waits on:** #50, #9\n"
        fake.bodies[2] = "Waits on: #9"
        self.assertEqual(schedule.waits_on_prs(fake.bodies[1]), [9, 50])
        self.assertEqual(schedule.waiting(schedule.scheduled(proj)), {1: [50]})
        with contextlib.redirect_stderr(io.StringIO()) as err:
            said = self.run_main("next", "--count", "2")
        self.assertEqual(re.findall(r"#(\d+)", said), ["2", "3"])
        self.assertIn("skipped #1: waits on #50, still open", err.getvalue())
        self.assertEqual(re.findall(r"#(\d+) ", self.run_main("next")), ["2"])
        self.assertEqual(len(re.findall(r"(?m)^ +\d+  #", self.run_main("next", "--count", "9"))), 3)
        self.assertIn("#1 waits on #50, still open: next passes it over", self.run_main("sync"))

    def test_next_takes_a_later_day_when_today_is_all_claimed(self):
        # The Day iterations are a forecast, not a gate (the maintainer, 2026-12-25): with today's
        # items all claimed or in review, the next item is the first that can start, whatever its day.
        fake, proj = self.use([(1, 10, "OPEN", {"status": "In progress", "iteration": "it1"}),
                               (2, 20, "OPEN", {"status": "In review", "iteration": "it1"}),
                               (3, 30, "OPEN", {"status": "Ready", "iteration": "it2"}),
                               (4, 40, "OPEN", {"status": "Ready", "iteration": None})],
                              iterations=2, statuses=FakeProject.QUEUE)
        rows = schedule.scheduled(proj)
        self.assertEqual([r["iteration"] for r in rows], ["Iteration 1", "Iteration 1", "Iteration 2", None])
        self.assertEqual(schedule.next_item(rows, ready=True)["number"], 3)
        rows[2]["queue"] = "progress"
        self.assertEqual(schedule.next_item(rows, ready=True)["number"], 4)  # no day at all: still next

    def test_an_unknown_kind_is_refused(self):
        fake, proj = self.use([(1, 10, "OPEN")])
        with self.assertRaises(SystemExit):
            schedule.set_kind(proj, "I1", "Chore")

    # ---- Issue types

    def test_an_epic_is_read_from_the_issue_type_then_the_label(self):
        fake, proj = self.use([(1, 10, "OPEN", {"type": "Epic"}), (2, 20, "OPEN", {"epic": True}),
                               (3, 30, "OPEN", {"epic": True, "type": "Task"}), (4, 40, "OPEN", {"type": "Task"})])
        self.assertEqual({r["number"]: r["epic"] for r in schedule.scheduled(proj)},
                         {1: True, 2: True, 3: False, 4: False})

    def test_next_skips_upstream_reports_and_logs(self):
        fake, proj = self.use([(1, 10, "OPEN", {"type": "Upstream report", "labels": ["upstream-julia"]}),
                               (2, 20, "OPEN", {"labels": ["upstream-rattle"]}),
                               (3, 30, "OPEN", {"type": "Log"}),
                               (4, 40, "OPEN", {"labels": ["patched-julia", "repair:ready"]}),
                               (5, 50, "OPEN", {"type": "Bug", "labels": ["upstream-julia", "claim:any"]})])
        self.assertEqual(schedule.next_item(schedule.scheduled(proj))["number"], 5)

    # ---- The work queue

    def test_status_options_are_read_by_name_and_todo_is_backlog(self):
        fake, proj = self.use([(1, 10, "OPEN")])
        self.assertEqual(set(proj["statuses"]), {"backlog", "progress", "done"})
        self.assertTrue(schedule.labels_mark_claims(proj))
        fake, proj = self.use([(1, 10, "OPEN")], statuses=("Todo",) + FakeProject.QUEUE)
        self.assertEqual(proj["statuses"]["backlog"], "s1")  # Backlog, not Todo
        self.assertFalse(schedule.labels_mark_claims(proj))
        self.assertEqual(schedule.queue_state("IN PROGRESS"), "progress")
        self.assertIsNone(schedule.queue_state("Blocked"))

    def test_next_skips_claims_and_takes_ready_once_it_exists(self):
        rows = [(1, 10, "OPEN", {"labels": ["status:in-progress"]}), (2, 20, "OPEN", {"status": "In Progress"}),
                (3, 30, "OPEN", {"status": "Todo"}), (4, 40, "OPEN", {"status": "Ready", "labels": ["decision"]}),
                (5, 50, "OPEN", {"status": "Ready", "kind": "Meta"}), (6, 60, "OPEN", {"status": "Ready"})]
        fake, proj = self.use(rows)
        self.assertEqual(schedule.next_item(schedule.scheduled(proj))["number"], 3)
        ready = schedule.scheduled(proj)
        self.assertEqual(schedule.next_item(ready, ready=True)["number"], 5)
        self.assertEqual(schedule.next_item(ready, "Feature", ready=True), None)
        self.assertEqual(schedule.next_item(ready, "Meta", ready=True)["number"], 5)

    def claim(self, proj, number, agent="a469d9", **more):
        with contextlib.redirect_stderr(io.StringIO()) as said:
            body = schedule.claim(proj, number, agent, f"crutcher/{agent}/work", session="https://s/1", **more)
        return body, said.getvalue()

    def test_claim_review_release_with_todays_options(self):
        fake, proj = self.use([(7, 10, "OPEN", {"status": "Todo"})])
        body, warned = self.claim(proj, 7, layers="1: the field; 2: the command")
        item = fake.item(7)
        self.assertEqual((item["status"], item["agent"], item["labels"]), ("In Progress", "a469d9", ["status:in-progress"]))
        self.assertEqual(fake.comments, [(7, body)])
        for part in ("`crutcher/a469d9`", "- session: https://s/1", "- branch: crutcher/a469d9/work",
                     "- layers: 1: the field; 2: the command"):
            self.assertIn(part, body)
        self.assertEqual(warned, "")  # no Ready option to be missing
        # No In review option yet: the label says it.
        schedule.review(proj, 7)
        self.assertEqual((item["status"], item["labels"]), ("In Progress", ["status:ready-for-review"]))
        schedule.release(proj, 7, reason="Superseded.")
        self.assertEqual((item["status"], item["agent"], item["labels"]), ("Todo", None, []))
        self.assertEqual(fake.comments[-1][1], "**Released** `crutcher/a469d9` (Superseded.)")

    def test_claim_review_release_with_the_queue_options(self):
        fake, proj = self.use([(7, 10, "OPEN", {"status": "Ready"}), (8, 20, "OPEN", {"status": "Backlog", "blockers": [7]})],
                              statuses=FakeProject.QUEUE)
        self.claim(proj, 7)
        item = fake.item(7)
        self.assertEqual((item["status"], item["agent"], item["labels"]), ("In progress", "a469d9", []))
        schedule.review(proj, 7)
        self.assertEqual((item["status"], item["labels"]), ("In review", []))
        # Reviewed work stays In review when its claim is let go: it isn't offered to the next agent.
        schedule.release(proj, 7)
        self.assertEqual((item["status"], item["agent"]), ("In review", None))
        self.assertEqual(fake.comments[-1][1], "**Released** `crutcher/a469d9`")
        # Unless it is sent back by name.
        schedule.release(proj, 7, requeue=True)
        self.assertEqual((item["status"], item["agent"]), ("Ready", None))
        # Claiming a Backlog item that is blocked goes ahead, with warnings.
        _, warned = self.claim(proj, 8)
        self.assertIn("isn't Ready", warned)
        self.assertIn("blocked by #7", warned)

    def test_release_keeps_done_and_requeues_work_in_progress(self):
        fake, proj = self.use([(7, 10, "OPEN", {"status": "Done", "agent": "a469d9"}),
                               (8, 20, "OPEN", {"status": "In progress", "agent": "a469d9"})],
                              statuses=FakeProject.QUEUE)
        schedule.release(proj, 7)
        schedule.release(proj, 7, requeue=True)
        self.assertEqual((fake.item(7)["status"], fake.item(7)["agent"]), ("Done", None))
        schedule.release(proj, 8)
        self.assertEqual((fake.item(8)["status"], fake.item(8)["agent"]), ("Ready", None))

    def test_with_the_queue_options_claim_and_review_remove_the_old_labels(self):
        fake, proj = self.use([(7, 10, "OPEN", {"status": "Ready", "labels": ["status:ready-for-review"]}),
                               (8, 20, "OPEN", {"status": "Ready", "labels": ["status:in-progress"]})],
                              statuses=FakeProject.QUEUE)
        self.claim(proj, 7, force=True)
        self.assertEqual(fake.item(7)["labels"], [])
        schedule.review(proj, 8)
        self.assertEqual((fake.item(8)["status"], fake.item(8)["labels"]), ("In review", []))

    def test_done_is_never_set_on_an_open_issue(self):
        fake, proj = self.use([(7, 10, "OPEN", {"status": "Ready"})], statuses=FakeProject.QUEUE)
        with self.assertRaises(SystemExit):
            schedule.set_status(proj, "I7", "done")
        self.assertEqual(fake.item(7)["status"], "Ready")
        schedule.set_status(proj, "I7", "done", closed=True)  # for a closed issue only
        self.assertEqual(fake.item(7)["status"], "Done")

    def test_status_names_match_whatever_their_case(self):
        fake, proj = self.use([(1, 10, "OPEN")], statuses=("Backlog", "Ready", "In Progress", "In Review", "Done"))
        self.assertEqual(set(proj["statuses"]), {"backlog", "ready", "progress", "review", "done"})
        self.assertFalse(schedule.labels_mark_claims(proj))
        self.claim(proj, 1)
        self.assertEqual(fake.item(1)["status"], "In Progress")
        schedule.review(proj, 1)
        self.assertEqual(fake.item(1)["status"], "In Review")

    def test_claim_refuses_a_held_item_and_a_missing_session_or_field(self):
        fake, proj = self.use([(7, 10, "OPEN", {"status": "In Progress", "agent": "bbbbbb"}),
                               (8, 20, "OPEN", {"labels": ["status:in-progress"]}), (9, 30, "CLOSED")])
        with self.assertRaises(SystemExit):
            self.claim(proj, 7)
        with self.assertRaises(SystemExit):
            self.claim(proj, 8)
        with self.assertRaises(SystemExit):
            self.claim(proj, 9)
        self.assertEqual(fake.comments, [])
        self.claim(proj, 7, agent="bbbbbb")  # its own claim, again
        self.claim(proj, 8, force=True)
        self.assertEqual(fake.item(8)["agent"], "a469d9")
        saved = schedule.os.environ.pop("CLAUDE_SESSION_URL", None)
        try:
            with self.assertRaises(SystemExit):
                schedule.claim(proj, 7, "bbbbbb", "b")
            schedule.os.environ["CLAUDE_SESSION_URL"] = "https://s/env"
            with contextlib.redirect_stderr(io.StringIO()):
                self.assertIn("https://s/env", schedule.claim(proj, 7, "bbbbbb", "b"))
        finally:
            schedule.os.environ.pop("CLAUDE_SESSION_URL", None)
            if saved is not None:
                schedule.os.environ["CLAUDE_SESSION_URL"] = saved
        fake, proj = self.use([(7, 10, "OPEN")], agent_field=False)
        with self.assertRaises(SystemExit):
            self.claim(proj, 7)

    def test_setup_creates_the_agent_field_once_and_names_the_status_options(self):
        fake, _ = self.use([(7, 10, "OPEN")], agent_field=False)
        lines = schedule.setup()
        self.assertIn("field 'Agent': created", lines)
        self.assertIn("Status for backlog: 'Todo'", lines)
        self.assertIn("Status for ready: missing; add 'Ready' in the web UI", lines)
        self.assertTrue(fake.agent_field)
        writes = fake.writes
        self.assertIn("field 'Agent': present", schedule.setup())
        self.assertEqual(fake.writes, writes)

    def test_setup_makes_the_claimable_field_and_labels_once(self):
        fake, _ = self.use([(7, 10, "OPEN")])
        fake.repo_labels["claim:any"] = {"name": "claim:any", "color": "0e8a16", "description": "old words"}
        lines = schedule.setup()
        self.assertIn("field 'Claimable': created, options any, maintainer, local (an item with none reads as "
                      "'maintainer')", lines)
        self.assertEqual(fake.claimable_options, ["any", "maintainer", "local"])
        self.assertIn("label 'claim:any': description and color updated", lines)
        self.assertIn("label 'claim:maintainer': created", lines)
        self.assertIn("label 'claim:local': created", lines)
        self.assertEqual(sorted(fake.repo_labels), ["claim:any", "claim:local", "claim:maintainer"])
        for name, label in fake.repo_labels.items():
            self.assertLessEqual(len(label["description"]), 100, name)  # GitHub's limit
            self.assertEqual(label["description"], schedule.CLAIMABLE_SPEC[name[6:]][1])
        # Again, it changes nothing.
        writes = fake.writes
        again = schedule.setup()
        self.assertEqual(fake.writes, writes)
        self.assertIn("field 'Claimable': present", again)
        self.assertEqual([l for l in again if l.startswith("label")],
                         [f"label 'claim:{v}': present" for v in schedule.CLAIMABLE])
        # A field that lacks an option is reported, not rewritten (that would clear its values).
        fake.claimable_options = ["any", "maintainer"]
        self.assertIn("field 'Claimable': present; missing options 'local': add them in the web UI", schedule.setup())
        self.assertEqual(fake.writes, writes)

    def test_next_iterations_continue_the_titles_and_dates(self):
        its = [{"title": "Sprint 9", "start": "2026-12-28", "duration": 7}]
        self.assertEqual(schedule.next_iterations(its, 2),
                         [{"title": "Sprint 10", "start": "2027-01-04", "duration": 7},
                          {"title": "Sprint 11", "start": "2027-01-11", "duration": 7}])


if __name__ == "__main__":
    unittest.main()


class WeakEdgesTest(unittest.TestCase):
    """`sync --weak-edges` (#3382, layer b): the iterations packed in `schedule.ts plan`'s order."""

    EDGES = {"radii": [], "lowering": {"prefixes": ["lower"], "labels": [], "pull_hours": {"high": 10, "low": 0, "unknown": 10}},
             "payback": {"horizon_days": 4}, "collisions": []}

    def rows(self):
        row = lambda n, title, **more: {"number": n, "title": title, "labels": [], "epic": False, "blockers": [],
                                        "estimate": 4, "saves": None, "subs": [], "milestone": None, **more}
        return [row(1, "eval: a"), row(2, "eval: b"), row(3, "lower: c"), row(4, "lower: d", blockers=[2]),
                row(9, "an epic", epic=True)]

    def plan(self, edges):
        import tempfile, os
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "edges.json")
            with open(path, "w") as f:
                json.dump(edges, f)
            return schedule.weak_edge_order({}, self.rows(), path, spills=None)

    def test_a_pulled_item_is_packed_early_but_never_before_its_blocker(self):
        order, planned = self.plan(self.EDGES)
        # Each lowering task is pulled 10 h, two and a half tasks' worth. #4 waits on #2, which inherits
        # #4's pull (#3412) and goes first; then #3, and #4 still after #1.
        self.assertEqual([r["number"] for r in order], [2, 3, 1, 4, 9])
        by = {p["number"]: p for p in planned}
        self.assertEqual((by[3]["first"], by[3]["place"]), (3, 2))
        self.assertEqual((by[4]["first"], by[4]["place"]), (4, 4))
        self.assertEqual(by[3]["adjustments"][0]["kind"], "lowering")
        self.assertEqual(by[2]["adjustments"][0]["why"].split(":")[0], "inherited from #4")
        lines = schedule.describe_weak_edges(planned, far=1)
        self.assertIn("#2: packed at 1, up 1 from pass 1 (inherited -10 h)", lines)
        self.assertIn("#3: packed at 2, up 1 from pass 1 (lowering -10 h)", lines)
        self.assertIn("#1: packed at 3, down 2 from pass 1 (others moved)", lines)
        self.assertIn("3 tasks carry one", lines[-1])

    def test_derive_packs_in_the_given_order(self):
        order, _ = self.plan(self.EDGES)
        place = schedule.derive(order, 1)
        self.assertEqual([place[n] for n in (2, 3, 1, 4)], [0, 1, 2, 3])

    def test_a_bad_edges_file_stops_the_sync(self):
        with self.assertRaises(SystemExit) as e:
            self.plan({**self.EDGES, "lowering": {}})
        self.assertIn("pull_hours", str(e.exception))


class CheckTest(unittest.TestCase):
    """`check` resolves the names schedule.py looks up (spill 041)."""

    def setUp(self):
        self.saved = (schedule.graphql, schedule.subprocess.run)
        schedule.subprocess.run = lambda *a, **k: subprocess_result(0, "", "")

    def tearDown(self):
        schedule.graphql, schedule.subprocess.run = self.saved

    def projects(self, nodes):
        schedule.graphql = lambda query, **v: {"user": {"projectsV2": {"nodes": nodes}}}

    KIND = {"id": "k", "name": "Kind", "options": [{"id": "a", "name": "Feature"}, {"id": "b", "name": "Meta"},
                                                   {"id": "c", "name": "Introspection"}]}
    STATUS = {"id": "s", "name": "Status", "options": [{"id": "t", "name": "Todo"}, {"id": "p", "name": "In Progress"},
                                                       {"id": "d", "name": "Done"}]}
    AGENT = {"id": "g", "name": "Agent"}
    CLAIMABLE = {"id": "c", "name": "Claimable", "options": [{"id": "x", "name": "any"},
                                                              {"id": "y", "name": "maintainer"},
                                                              {"id": "z", "name": "local"}]}

    NUMBERS = [{"id": f"n{k}", "name": name} for k, name in enumerate(schedule.NUMBER_FIELDS)]

    def fields(self, *nodes, numbers=NUMBERS):
        return [{"id": "P", "title": schedule.TITLE, "fields": {"nodes": [
            {"id": "r", "name": "Rank"}, {"id": "i", "name": "Iteration"}, *nodes, *numbers]}}]

    def test_a_missing_estimate_field(self):
        self.projects(self.fields(self.KIND, self.STATUS, self.AGENT, self.CLAIMABLE, numbers=self.NUMBERS[1:]))
        self.assertEqual(schedule.check(), [f"field 'Estimate (h)' of project {schedule.TITLE!r}"])

    def test_all_resolve(self):
        self.projects(self.fields(self.KIND, self.STATUS, self.AGENT, self.CLAIMABLE))
        self.assertEqual(schedule.check(), [])
        # The queue's own option names resolve too, in any case.
        self.projects(self.fields(self.KIND, self.AGENT, self.CLAIMABLE, {"id": "s", "name": "Status", "options": [
            {"id": "b", "name": "BACKLOG"}, {"id": "r", "name": "Ready"}, {"id": "p", "name": "In progress"},
            {"id": "v", "name": "In review"}, {"id": "d", "name": "Done"}]}))
        self.assertEqual(schedule.check(), [])

    def test_a_missing_status_option_or_agent_field(self):
        self.projects(self.fields(self.KIND, {"id": "s", "name": "Status", "options": [{"id": "t", "name": "Todo"}]}))
        self.assertEqual(schedule.check(), [f"field 'Agent' of project {schedule.TITLE!r}",
                                            f"field 'Claimable' of project {schedule.TITLE!r}",
                                            "option 'in progress' of field 'Status'", "option 'done' of field 'Status'"])

    def test_a_missing_claimable_option(self):
        self.projects(self.fields(self.KIND, self.STATUS, self.AGENT, {"id": "c", "name": "Claimable", "options": [
            {"id": "x", "name": "Any"}, {"id": "y", "name": "maintainer"}]}))
        self.assertEqual(schedule.check(), ["option 'local' of field 'Claimable'"])

    def test_a_missing_kind_option(self):
        self.projects(self.fields({"id": "k", "name": "Kind", "options": [{"id": "a", "name": "Feature"},
                                                                          {"id": "b", "name": "Meta"}]},
                                  self.STATUS, self.AGENT, self.CLAIMABLE))
        self.assertEqual(schedule.check(), ["option 'Introspection' of field 'Kind'"])

    def test_a_renamed_project_is_missing(self):
        self.projects([{"id": "P", "title": "Old schedule", "fields": {"nodes": []}}])
        self.assertEqual(schedule.check(), [f"project {schedule.TITLE!r} of {schedule.OWNER}"])

    def test_a_missing_field(self):
        self.projects([{"id": "P", "title": schedule.TITLE, "fields": {"nodes": [{"id": "r", "name": "Rank"}]}}])
        self.assertEqual(schedule.check(), [f"field {name!r} of project {schedule.TITLE!r}"
                                            for name in ("Iteration", "Kind", "Status", "Agent", "Claimable",
                                                         *schedule.NUMBER_FIELDS)])

    def test_a_missing_repository(self):
        schedule.subprocess.run = lambda *a, **k: subprocess_result(1, "", "GraphQL: Could not resolve to a Repository")
        self.projects(self.fields(self.KIND, self.STATUS, self.AGENT, self.CLAIMABLE))
        self.assertEqual(schedule.check(), [f"repository {schedule.OWNER}/{schedule.REPO}"])

    def test_no_network_is_an_error_not_a_missing_name(self):
        schedule.subprocess.run = lambda *a, **k: subprocess_result(1, "", "error connecting to api.github.com")
        with self.assertRaises(OSError):
            schedule.check()


def subprocess_result(code, out, err):
    import types
    return types.SimpleNamespace(returncode=code, stdout=out, stderr=err)


class AuditTest(unittest.TestCase):
    """`audit` lists what keeps the schedule from showing the work."""

    NOW = schedule.datetime.datetime(2027, 1, 10, tzinfo=schedule.datetime.timezone.utc)

    def row(self, n, **more):
        r = {"number": n, "milestone": None, "epic": False, "blockers": [], "kind": "Feature"}
        r.update(more)
        return r

    def issue(self, n, labels=(), updated="2027-01-10T00:00:00Z"):
        return {"number": n, "labels": list(labels), "updatedAt": updated}

    def test_a_clean_schedule_lists_nothing(self):
        rows = [self.row(1, milestone="M1"), self.row(2, milestone="M1", epic=True)]
        found = schedule.audit(rows, [self.issue(1), self.issue(2)], self.NOW)
        self.assertEqual(found, {k: [] for k in schedule.AUDIT_NAMES})

    def test_an_issue_outside_the_project_is_missing(self):
        found = schedule.audit([self.row(1)], [self.issue(1), self.issue(7), self.issue(3)], self.NOW)
        self.assertEqual(found["missing"], [3, 7])

    def test_no_kind(self):
        found = schedule.audit([self.row(1), self.row(2, kind=None)], [], self.NOW)
        self.assertEqual(found["no_kind"], [2])

    def test_an_epic_whose_tasks_are_all_done(self):
        rows = [self.row(5, milestone="M2", epic=True), self.row(6, milestone="M3"), self.row(7, milestone="M3", epic=True)]
        self.assertEqual(schedule.audit(rows, [], self.NOW)["no_task"], [5])

    def test_an_issue_before_its_blocker(self):
        rows = [self.row(1, blockers=[2]), self.row(2)]
        self.assertEqual(schedule.audit(rows, [], self.NOW)["conflicts"], [(1, 2)])

    def test_stale_in_progress(self):
        repo = [self.issue(1, ["status:in-progress"], "2027-01-07T00:00:00Z"),
                self.issue(2, ["status:in-progress"], "2027-01-09T12:00:00Z"),
                self.issue(3, [], "2027-01-01T00:00:00Z")]
        self.assertEqual(schedule.audit([], repo, self.NOW)["stale"], [1])

    def test_stale_claims_by_status_count_pr_activity(self):
        old, new = "2027-01-07T00:00:00Z", "2027-01-09T12:00:00Z"
        rows = [self.row(1, queue="progress", updated=old, prs=[]),
                self.row(2, queue="progress", updated=old, prs=[{"number": 9, "state": "OPEN", "updated": new}]),
                self.row(3, queue="review", updated=old, prs=[]),
                self.row(4, queue="backlog", updated=old)]
        found = schedule.audit(rows, [self.issue(n, [], old) for n in (1, 2, 3, 4)], self.NOW)
        self.assertEqual(found["stale"], [1])  # #3 waits on review, not on its agent

    def test_queue_checks(self):
        pr = lambda state: [{"number": 90, "state": state, "updated": None}]
        rows = [self.row(1, queue="ready", blockers=[2]), self.row(2, queue="ready", labels=["decision"]),
                self.row(3, queue="ready"),
                self.row(4, queue="review", prs=pr("MERGED")), self.row(5, queue="review", prs=pr("OPEN")),
                self.row(6, queue="progress", labels=["status:ready-for-review"], prs=[]),
                self.row(7, queue="done"),
                self.row(8, state="CLOSED", queue="progress"), self.row(9, state="CLOSED", queue="done"),
                self.row(10, state="CLOSED", queue=None)]
        found = schedule.audit(rows, [], self.NOW)
        self.assertEqual(found["ready_blocked"], [1, 2])
        self.assertEqual(found["review_no_pr"], [4, 6])
        self.assertEqual(found["open_done"], [7])
        self.assertEqual(found["closed_not_done"], [8, 10])
        # A closed issue is in none of the open issues' checks.
        self.assertNotIn(8, found["no_kind"] + [a for a, _ in found["conflicts"]])

    def test_review_counts_hand_offs_stacked_layers_and_sub_issues(self):
        """The shapes of the 2026-12-25 audit (#1897), with their real numbers: 27 listed, 3 real."""
        none = []
        rows = [
            # A stacked layer: GitHub records no closing PR, as its base isn't main; its hand-off
            # names the open PR (#1880, handed off #1887).
            self.row(1880, queue="review", prs=none),
            # A parent whose sub-issue's PR is up: #1785's PR #1787 closes it, not #1236.
            self.row(1236, queue="review", prs=none, subs=[1722, 1785]),
            self.row(1785, queue="review", prs=[{"number": 1787, "state": "OPEN", "updated": None}]),
            self.row(1722, queue="backlog", prs=none),
            # A grandparent, by a sub-issue whose hand-off names an open PR: #1237 > #1702 (#1863).
            self.row(1237, queue="review", prs=none, subs=[1702, 1703]),
            self.row(1702, queue="review", prs=none),
            # A layer below the last says `Part of`, on another base: #1641 on rfc/base, for #1635.
            self.row(1635, queue="review", prs=none),
            # The real case: the hand-off's PR merged (#1688, handed off #1849), and the issue is open.
            self.row(1688, queue="review", prs=[{"number": 1849, "state": "MERGED", "updated": None}]),
            # And one with neither a hand-off nor a PR (#1231's sub-issues have no PRs either).
            self.row(1231, queue="review", prs=none, subs=[1626]),
            self.row(1626, queue="backlog", prs=none),
        ]
        handoffs = {1880: [1887], 1702: [1863], 1688: [1849], 1231: [1525]}
        refs = schedule.pr_refs([{"number": 1641, "body": "Part of #1635. Stacked on rfc/base.\n\nRFC 13."},
                                 {"number": 1887, "body": "Closes #1880."}])
        found = schedule.audit(rows, [], self.NOW, handoffs=handoffs, refs=refs,
                               open_numbers={1641, 1787, 1863, 1887})
        self.assertEqual(found["review_no_pr"], [1231, 1688])
        # Without the hand-offs and the bodies, as before #1897, every one of them was listed.
        found = schedule.audit(rows, [], self.NOW, open_numbers={1641, 1787, 1863, 1887})
        self.assertEqual(found["review_no_pr"], [1231, 1237, 1635, 1688, 1702, 1880])
        self.assertIn("release the claim, or close the issue", schedule.AUDIT_NAMES["review_no_pr"])

    def test_pr_refs_reads_closing_keywords_and_part_of(self):
        prs = [{"number": 1907, "body": "Closes #1890. Stacked on #1898. It needs `lib/pyrepr.ts` (#1857)."},
               {"number": 1882, "body": "Part of #1820. Stacked on #1857."},
               {"number": 5, "body": "Fixes: #7, resolves #8 and part  of #9; mentions #10"},
               {"number": 6, "body": None}]
        self.assertEqual(schedule.pr_refs(prs), {1890: [1907], 1820: [1882], 7: [5], 8: [5], 9: [5]})

    def test_last_handoffs_take_each_thread_last_one(self):
        def c(i, body):
            return {"id": i, "at": "2026-12-25T10:00:00Z", "author": "crutcher", "body": body}
        threads = {1820: {"comments": [c(1, "**Handed off** #1882 by `crutcher/a469d9`"),
                                       c(2, "**Handed off** #1882, #1886 by `crutcher/a469d9`"),
                                       c(3, "Looks good.")]},
                   1890: {"comments": [c(4, "**Claimed** by `crutcher/a469d9` · lease until 2026-12-27T05:00Z")]}}
        self.assertEqual(schedule.last_handoffs(threads), {1820: [1882, 1886]})


class MigrateTest(unittest.TestCase):
    """`migrate-status`: claims move from the `status:*` labels onto Status, and the top qualifying
    items become Ready."""

    PLANNED = {"body": "## Layers\n1. the first\n2. the second", "subs": 0, "parent": None, "comments": []}

    def setUp(self):
        self.saved = schedule.graphql

    def tearDown(self):
        schedule.graphql = self.saved

    def use(self, rows):
        schedule.graphql = fake = FakeProject(rows, statuses=("Backlog", "Ready", "In Progress", "In Review", "Done"))
        proj = schedule.project()
        return fake, proj, schedule.items(proj)

    def ok(self, **more):
        """An item that qualifies for Ready."""
        d = {"status": "Backlog", "type": "Task", "kind": "Feature", "milestone": "M9"}
        d.update(more)
        return d

    def test_claim_ref_reads_the_latest_claim_unless_released(self):
        own = "**Claimed** by agent `a469d9`: https://claude.ai/code/session_01CPMi\n- Branch: `b`"
        by_hand = "**Claimed by an agent** of session 0b12cd (the coordinator): https://claude.ai/code/session_01X."
        self.assertEqual(schedule.claim_ref([own]), "a469d9")
        self.assertEqual(schedule.claim_ref([own, "a note", by_hand]), "0b12cd")
        self.assertIsNone(schedule.claim_ref([own, "**Released**: the claim is given back."]))
        self.assertIsNone(schedule.claim_ref(["**Claimed** by https://claude.ai/code/session_01CPMi"]))
        self.assertIsNone(schedule.claim_ref(["I claimed this, agent `a469d9`"]))  # not a claim comment
        self.assertIsNone(schedule.claim_ref([]))

    def test_has_plan_and_is_layer(self):
        row = {"kind": "Meta"}
        self.assertTrue(schedule.has_plan(row, self.PLANNED))
        self.assertTrue(schedule.has_plan(row, {"body": "- [ ] a\n- [x] b"}))
        self.assertTrue(schedule.has_plan(row, {"body": "", "comments": ["**Layer 1 (#5):** the checks"]}))
        self.assertTrue(schedule.has_plan(row, {"body": "", "subs": 2}))
        self.assertFalse(schedule.has_plan(row, {"body": "Task 10 of docs/design/parametric.md"}))
        self.assertTrue(schedule.has_plan({"kind": "Feature"}, {"body": "Task 10 of docs/design/parametric.md"}))
        self.assertFalse(schedule.has_plan({"kind": "Feature"}, {"body": "Do the thing."}))
        epic = {"number": 1, "state": "OPEN", "type": "Epic", "labels": []}
        self.assertFalse(schedule.is_layer({"parent": epic}))
        self.assertFalse(schedule.is_layer({"parent": dict(epic, type=None, labels=["epic"])}))
        self.assertTrue(schedule.is_layer({"parent": dict(epic, type="Task")}))
        self.assertFalse(schedule.is_layer({"parent": dict(epic, type="Task", state="CLOSED")}))
        self.assertFalse(schedule.is_layer({"parent": None}))

    def test_labels_become_status_and_closed_become_done(self):
        fake, proj, rows = self.use([
            (1, 10, "OPEN", {"status": "Backlog", "labels": ["status:in-progress"]}),
            (2, 20, "OPEN", {"status": "In Progress", "agent": "aaaaaa", "labels": ["status:in-progress"]}),
            (3, 30, "OPEN", {"status": "Backlog", "labels": ["status:ready-for-review", "status:in-progress"]}),
            (4, 40, "OPEN", {"status": "Backlog", "labels": ["status:in-progress"]}),
            (5, 50, "CLOSED", {"status": "In Progress", "labels": ["status:in-progress"]}),
            (6, 60, "CLOSED", {"status": "Done"}),
            (7, 70, "OPEN", {"status": None})])
        details = {1: {"comments": ["**Claimed** by agent `0b12cd`: https://s"]}, 4: {"comments": []}}
        labelled = [{"number": 9, "issue": "C9", "state": "CLOSED", "labels": ["status:ready-for-review"]},
                    {"number": 11, "issue": "C11", "state": "OPEN", "labels": ["status:in-progress"]},
                    {"number": 1, "issue": "C1", "state": "OPEN", "labels": ["status:in-progress"]}]
        plan = schedule.plan_migration(rows, labelled, details)
        got = {c["number"]: (c["status"], c["agent"], c["remove"]) for c in plan["changes"]}
        self.assertEqual(got, {
            1: ("progress", "0b12cd", ["status:in-progress"]),
            2: (None, None, ["status:in-progress"]),  # its Status and Agent stand
            3: ("review", None, ["status:in-progress", "status:ready-for-review"]),
            4: ("progress", None, ["status:in-progress"]),
            5: ("done", None, ["status:in-progress"]),
            7: ("backlog", None, []),
            9: (None, None, ["status:ready-for-review"])})  # outside the project: only its labels
        self.assertEqual((plan["no_agent"], plan["outside"], plan["ready"]), ([4], [11], []))
        plan["changes"] = [c for c in plan["changes"] if c["item"]]  # the fake holds project issues only
        with contextlib.redirect_stdout(io.StringIO()) as out:
            schedule.migrate_status(proj, rows, plan)
        self.assertEqual(fake.writes, 0)  # a dry run
        self.assertIn("#1: Status Backlog -> In Progress; Agent 0b12cd; remove status:in-progress", out.getvalue())
        with contextlib.redirect_stdout(io.StringIO()):
            schedule.migrate_status(proj, rows, plan, apply=True)
        self.assertEqual([(i["number"], i["status"], i["agent"], i["labels"]) for i in fake.items], [
            (1, "In Progress", "0b12cd", []), (2, "In Progress", "aaaaaa", []), (3, "In Review", None, []),
            (4, "In Progress", None, []), (5, "Done", None, []), (6, "Done", None, []), (7, "Backlog", None, [])])
        # Again, it changes nothing.
        again = schedule.plan_migration(schedule.items(proj), [], details)
        self.assertEqual(again["changes"], [])

    def test_ready_takes_the_top_items_that_clearly_qualify(self):
        epic = {"number": 1, "state": "OPEN", "type": "Epic", "labels": []}
        task = dict(epic, number=2, type="Task")
        rows = [(1, 10, "OPEN", self.ok(type="Epic")),
                (2, 20, "OPEN", self.ok()),                                   # Ready
                (3, 30, "OPEN", self.ok()),                                   # an epic's task: Ready
                (4, 40, "OPEN", self.ok()),                                   # a layer of #2
                (5, 50, "OPEN", self.ok(blockers=[2])),
                (6, 60, "OPEN", self.ok(labels=["decision"])),
                (7, 70, "OPEN", self.ok(type="RFC")),
                (8, 80, "OPEN", self.ok(milestone=None)),
                (9, 90, "OPEN", self.ok(kind=None)),
                (10, 100, "OPEN", self.ok()),                                 # no plan
                (11, 110, "OPEN", self.ok()),                                 # claimed by a comment
                (12, 120, "OPEN", self.ok(status="In Progress")),
                (13, 130, "OPEN", self.ok(type="Bug")),                       # Ready
                (14, 140, "OPEN", self.ok(type="Enhancement")),               # past the limit
                (15, 150, "OPEN", self.ok(status="Ready"))]                   # already Ready: counts
        fake, proj, rows = self.use(rows)
        details = {n: self.PLANNED for n in range(1, 16)}
        details[3] = dict(self.PLANNED, parent=epic)
        details[4] = dict(self.PLANNED, parent=task)
        details[10] = {"body": "Do the thing.", "comments": []}
        details[11] = dict(self.PLANNED, comments=["**Claimed** by agent `0b12cd`: https://s"])
        plan = schedule.plan_migration(rows, [], details, limit=4)
        self.assertEqual(plan["ready"], [2, 3, 13])
        self.assertEqual(plan["comment_claims"], [11])
        self.assertEqual({c["number"]: c["status"] for c in plan["changes"]}, {2: "ready", 3: "ready", 13: "ready"})


class HandoffTest(unittest.TestCase):
    """Handoff and Float (FLOW.md): work by others, parked outside the queue."""

    STATUSES = ("Backlog", "Ready", "In Progress", "In Review", "Done", "Handoff", "Float")

    def setUp(self):
        self.saved = schedule.graphql

    def tearDown(self):
        schedule.graphql = self.saved

    def use(self, rows, prs=()):
        schedule.graphql = fake = FakeProject(rows, statuses=self.STATUSES, prs=prs)
        return fake, schedule.project()

    def claim(self, proj, number):
        with contextlib.redirect_stderr(io.StringIO()) as said:
            body = schedule.claim(proj, number, "a469d9", "crutcher/a469d9/w", session="https://s/1")
        return body, said.getvalue()

    def test_parked_and_floating(self):
        self.assertEqual(schedule.parked({"queue": "handoff", "labels": []}), "handoff")
        self.assertEqual(schedule.parked({"queue": "float", "labels": []}), "float")
        self.assertEqual(schedule.parked({"queue": None, "labels": ["float", "handoff"]}), "handoff")
        self.assertEqual(schedule.parked({"queue": None, "labels": ["float"]}), "float")
        self.assertIsNone(schedule.parked({"queue": "backlog", "labels": ["handoff"]}))  # triaged to Backlog
        self.assertIsNone(schedule.parked({"queue": "ready", "labels": ["handoff"]}))  # triaged
        self.assertTrue(schedule.floating({"queue": "progress", "labels": ["float"]}))  # claimed, still Float
        self.assertFalse(schedule.floating({"queue": "progress", "labels": ["float", "handoff"]}))
        self.assertEqual(set(self.use([(1, 10, "OPEN")])[1]["statuses"]),
                         {"backlog", "ready", "progress", "review", "done", "handoff", "float"})

    def test_next_never_takes_handoff_or_float(self):
        fake, proj = self.use([(1, 10, "OPEN", {"status": "Handoff"}), (2, 20, "OPEN", {"status": "Float"}),
                               (3, 30, "OPEN", {"status": "Ready", "labels": ["float"]}),
                               (4, 40, "OPEN", {"status": "Ready", "labels": ["handoff"]})])
        rows = schedule.scheduled(proj)
        self.assertEqual(schedule.next_item(rows, ready=True)["number"], 4)  # a triaged Handoff item
        self.assertEqual(schedule.next_item(rows)["number"], 4)

    def test_claim_on_another_authors_pr_needs_handoff_or_float(self):
        prs = [(50, "napes", "Backlog", [], "main", "a"), (51, "napes", "Handoff", [], "main", "b"),
               (52, "napes", "Float", ["float"], "main", "c"), (53, "crutcher", "Backlog", [], "main", "d"),
               (54, "crutcher", "Handoff", ["handoff"], "main", "e")]
        fake, proj = self.use([(1, 10, "OPEN")], prs=prs)
        with self.assertRaises(SystemExit):
            self.claim(proj, 50)
        _, warned = self.claim(proj, 51)
        self.assertEqual(warned, "")
        body, warned = self.claim(proj, 52)
        self.assertIn("never merge", warned)
        self.assertIn("Float", body)
        self.claim(proj, 53)  # the same account's PR
        self.claim(proj, 54)  # the same account's, handed off: a normal Handoff item
        self.assertEqual([(p["number"], p["status"]) for p in fake.prs],
                         [(50, "Backlog"), (51, "In Progress"), (52, "In Progress"), (53, "In Progress"),
                          (54, "In Progress")])
        # Released, a Float PR goes back to Float, never to Ready.
        schedule.release(proj, 52)
        schedule.release(proj, 51)
        self.assertEqual((fake.prs[2]["status"], fake.prs[1]["status"]), ("Float", "Ready"))

    def test_migration_maps_the_labels_only_onto_an_empty_status(self):
        planned = {"body": "## Layers\n1. one", "subs": 0, "parent": None, "comments": []}
        fake, proj = self.use([(1, 10, "OPEN", {"status": "Backlog", "labels": ["handoff"], "type": "Task",
                                                "kind": "Feature", "milestone": "M9"}),  # triaged: stays in Backlog
                               (2, 20, "OPEN", {"status": None, "labels": ["float"]}),
                               (3, 30, "OPEN", {"status": "Ready", "labels": ["handoff"]})],
                              prs=[(60, "napes", None, ["handoff"], "main", "x"),
                                   (61, "napes", "Backlog", ["handoff"], "main", "y")])
        rows = schedule.items(proj) + schedule.project_prs(proj)
        plan = schedule.plan_migration(rows, [], {1: planned}, options=set(proj["statuses"]))
        self.assertEqual({c["number"]: c["status"] for c in plan["changes"]}, {2: "float", 60: "handoff"})
        self.assertEqual(plan["ready"], [])  # a handed-off item in Backlog isn't made Ready either
        # Without the options, an item with no Status gets Backlog.
        plan = schedule.plan_migration(rows, [], {1: planned}, options={"backlog", "ready", "progress", "review", "done"})
        self.assertEqual({c["number"]: c["status"] for c in plan["changes"]}, {2: "backlog", 60: "backlog"})
        self.assertEqual(plan["ready"], [])

    def pr(self, n, base, head, **more):
        r = {"number": n, "title": f"PR {n}", "url": f"p/{n}", "state": "OPEN", "base": base, "head": head,
             "author": "napes", "labels": [], "queue": None}
        r.update(more)
        return r

    def test_stacks_follow_base_branches_to_main(self):
        prs = [self.pr(3, "b", "c"), self.pr(1, "main", "a"), self.pr(2, "a", "b"), self.pr(9, "rfc/base", "rfc/9"),
               self.pr(7, "main", "z")]
        stacks = schedule.stacks_of(prs, {2, 9})
        self.assertEqual([(s["base"], s["main"], [p["number"] for p in s["prs"]]) for s in stacks],
                         [("main", True, [1, 2, 3]), ("rfc/base", False, [9])])
        # A cycle of bases doesn't loop.
        self.assertEqual(len(schedule.stacks_of([self.pr(4, "q", "p"), self.pr(5, "p", "q")], {4})), 1)

    def test_parked_work_merges_the_project_and_the_repository(self):
        project = [dict(self.pr(2, "a", "b", queue="float"), item="I2")]
        every = [self.pr(1, "main", "a", labels=["handoff"]), self.pr(2, "a", "b"), self.pr(8, "main", "k")]
        issues = [{"number": 5, "state": "OPEN", "queue": "handoff", "labels": [], "title": "t", "url": "u"},
                  {"number": 6, "state": "OPEN", "queue": "ready", "labels": [], "title": "t", "url": "u"}]
        work = schedule.parked_work(issues, project, every)
        self.assertEqual([(p["number"], p["parked"], bool(p.get("item"))) for p in work["prs"]],
                         [(1, "handoff", False), (2, "float", True)])
        self.assertEqual([r["number"] for r in work["issues"]], [5])
        self.assertEqual([[p["number"] for p in s["prs"]] for s in work["stacks"]], [[1, 2]])
        with contextlib.redirect_stdout(io.StringIO()) as out:
            schedule.show_parked(work, schedule.datetime.datetime(2027, 1, 3, tzinfo=schedule.datetime.timezone.utc))
        self.assertIn("(not in the project)", out.getvalue())

    def test_sync_gives_a_handoff_label_its_status(self):
        # handoff.sh's label-only fallback (#1461): a contributor's account labels its PRs, and sync
        # sets the Status the account couldn't, adding a PR the project lacks.
        prs = [(60, "napes", None, ["handoff"], "main", "x"),        # in the project, no Status
               (61, "napes", "Backlog", ["handoff"], "main", "y"),   # triaged: left alone
               (62, "napes", "Handoff", ["handoff"], "main", "z")]   # in step
        fake, proj = self.use([(1, 10, "OPEN")], prs=prs)
        repo = [self.pr(n, "main", h, labels=["handoff"], issue=f"C{n}") for n, h in ((60, "x"), (61, "y"), (62, "z"))]
        repo += [self.pr(63, "main", "w", labels=["handoff"], issue="C63"),   # not in the project
                 self.pr(64, "main", "v", issue="C64")]                       # not handed off
        writes = fake.writes
        with contextlib.redirect_stdout(io.StringIO()) as out:
            plan = schedule.sync_handoff(proj, repo_prs=repo)
        self.assertEqual([(c["number"], c["item"]) for c in plan], [(60, "I60"), (63, None)])
        self.assertEqual(fake.writes, writes)  # a dry run
        self.assertIn("#63: add to the project; Status -> Handoff", out.getvalue())
        with contextlib.redirect_stdout(io.StringIO()):
            schedule.sync_handoff(proj, apply=True, repo_prs=repo)
        self.assertEqual((fake.prs[0]["status"], fake.prs[1]["status"], fake.item(63)["status"]),
                         ("Handoff", "Backlog", "Handoff"))
        # Without a Handoff option, nothing is written.
        schedule.graphql = fake = FakeProject([(1, 10, "OPEN")], statuses=FakeProject.QUEUE, prs=prs)
        proj = schedule.project()
        with contextlib.redirect_stdout(io.StringIO()) as out:
            schedule.sync_handoff(proj, apply=True, repo_prs=repo)
        self.assertEqual(fake.writes, 0)
        self.assertIn("no Handoff option", out.getvalue())

    def test_sync_gives_handoff_to_a_label_newer_than_the_status(self):
        # #3182: Auto-add put a contributor's PR in Backlog when `float` went on; `handoff` came later,
        # so the label is newer than the Status and wins. A Status set after the label (triage) stays.
        t0, t1, t2 = "2026-12-27T23:39:29Z", "2026-12-28T02:19:02Z", "2026-12-28T05:00:00Z"
        prs = [(70, "napes", "Backlog", ["handoff"], "main", "a"),   # Auto-add's Backlog, then the label
               (71, "napes", "Backlog", ["handoff"], "main", "b"),   # labelled, then triaged to Backlog
               (72, "napes", "Float", ["handoff"], "main", "c"),     # float swapped for handoff
               (73, "napes", "Backlog", ["handoff"], "main", "d"),   # no label event read: left alone
               (74, "napes", "Handoff", ["handoff"], "main", "e")]   # in step: not asked about
        fake, proj = self.use([(1, 10, "OPEN")], prs=prs)
        for p, at in zip(fake.prs, (t0, t2, t0, t0, t0)):
            p["status_at"] = at
        fake.labelled = {70: [("float", t0), ("handoff", t1)], 71: [("handoff", t1)],
                         72: [("handoff", t0), ("float", t0), ("handoff", t1)]}
        asked = []
        real = schedule.handoff_labelled_at
        def spy(numbers):
            asked.append(list(numbers))
            return real(numbers)
        repo = [self.pr(n, "main", h, labels=["handoff"], issue=f"C{n}") for n, h in
                ((70, "a"), (71, "b"), (72, "c"), (73, "d"), (74, "e"))]
        with contextlib.redirect_stdout(io.StringIO()) as out:
            plan = schedule.sync_handoff(proj, repo_prs=repo, labelled_at=spy)
        self.assertEqual([(c["number"], c["item"], c.get("was")) for c in plan],
                         [(70, "I70", "Backlog"), (72, "I72", "Float")])
        self.assertEqual(asked, [[70, 71, 72, 73]])  # one query, and not for #74
        self.assertIn("#70: Status Backlog -> Handoff  (labelled handoff after it)", out.getvalue())
        with contextlib.redirect_stdout(io.StringIO()):
            schedule.sync_handoff(proj, apply=True, repo_prs=repo)
        self.assertEqual([p["status"] for p in fake.prs], ["Handoff", "Backlog", "Handoff", "Backlog", "Handoff"])

    def test_audit_flags_float_and_unhanded_prs(self):
        now = schedule.datetime.datetime(2027, 1, 20, tzinfo=schedule.datetime.timezone.utc)
        old, recent, main = "2027-01-05T00:00:00Z", "2027-01-18T00:00:00Z", "2027-01-19T00:00:00Z"
        prs = [self.pr(1, "main", "a", queue="progress"),                               # flagged
               self.pr(2, "main", "b", queue="progress", labels=["handoff"]),
               self.pr(3, "main", "c", queue="progress", author="crutcher"),
               self.pr(4, "main", "d", queue="float", labels=["mergeable"], head_at=recent),  # mergeable
               self.pr(5, "main", "e", queue="float", head_at=old),                     # stale
               self.pr(6, "main", "f", queue="progress", labels=["float"], head_at=recent),
               self.pr(7, "main", "g", queue="float", head_at=old, state="MERGED")]
        found = schedule.audit([], [], now, prs=prs, main_at=main)
        self.assertEqual((found["pr_no_handoff"], found["float_mergeable"], found["float_stale"]), ([1], [4], [5]))
        self.assertEqual(schedule.audit([], [], now, prs=prs, main_at=old)["float_stale"], [])  # main hasn't moved


class ClaimableTest(unittest.TestCase):
    """The Claimable field and the `claim:*` labels (#1459 layer 3, #1462)."""

    def setUp(self):
        self.saved = schedule.graphql, schedule.rest

    def tearDown(self):
        schedule.graphql, schedule.rest = self.saved

    def use(self, rows, **options):
        schedule.graphql = fake = FakeProject(rows, statuses=FakeProject.QUEUE, claimable_field=True, **options)
        schedule.rest = fake.rest
        fake.repo_labels = {f"claim:{v}": {"name": f"claim:{v}"} for v in schedule.CLAIMABLE}
        return fake, schedule.project()

    def test_the_label_wins_then_the_field_then_maintainer(self):
        of = schedule.claimable_of
        self.assertEqual(of({"labels": ["claim:any"], "claimable": "local"}), "any")
        self.assertEqual(of({"labels": [], "claimable": "any"}), "any")
        self.assertEqual(of({"labels": [], "claimable": None}), "maintainer")
        self.assertEqual(of({"labels": ["claim:any", "claim:local"]}), "local")  # two labels: the narrowest
        drift = schedule.claimable_drift
        self.assertEqual([drift(r) for r in ({"labels": ["claim:any"], "claimable": "any"},
                                             {"labels": ["claim:any"], "claimable": "local"},
                                             {"labels": ["claim:any"]}, {"labels": [], "claimable": "any"},
                                             {"labels": []}, {"labels": ["claim:any", "claim:maintainer"]})],
                         [None, "differ", "no field", "no label", "neither", "labels"])
        for who, takes in (("any", ["any"]), ("maintainer", ["any", "maintainer"]),
                           ("local", ["any", "maintainer", "local"])):
            self.assertEqual([v for v in schedule.CLAIMABLE if schedule.claimable_by({"claimable": v}, who)], takes)
            self.assertEqual([v for v in schedule.CLAIMABLE
                              if schedule.claimable_by({"labels": [f"claim:{v}"], "claimable": "any"}, who)], takes)

    def test_next_claimable_any_takes_only_any_items(self):
        fake, proj = self.use([(1, 10, "OPEN", {"status": "Ready"}),                                 # maintainer
                               (2, 20, "OPEN", {"status": "Ready", "claimable": "local"}),
                               (3, 30, "OPEN", {"status": "Ready", "claimable": "maintainer"}),
                               (4, 40, "OPEN", {"status": "Ready", "labels": ["claim:local"], "claimable": "any"}),
                               (5, 50, "OPEN", {"status": "Ready", "claimable": "any"}),
                               (6, 60, "OPEN", {"status": "Ready", "labels": ["claim:any"]})])
        picked = {}
        for who in schedule.CLAIMABLE:
            with contextlib.redirect_stdout(io.StringIO()) as out:
                schedule.main(["next", "--claimable", who])
            picked[who] = int(re.search(r"#(\d+)", out.getvalue()).group(1))
        self.assertEqual(picked, {"any": 5, "maintainer": 1, "local": 1})
        rows = schedule.scheduled(proj)
        taken = []
        while (r := schedule.next_item(rows, ready=True, claimable="any", skip=set(taken))) is not None:
            taken.append(r["number"])
        self.assertEqual(taken, [5, 6])  # never a maintainer or local item
        taken = []
        while (r := schedule.next_item(rows, ready=True, claimable="maintainer", skip=set(taken))) is not None:
            taken.append(r["number"])
        self.assertEqual(taken, [1, 3, 5, 6])

    def test_sync_mirrors_the_label_and_audit_flags_drift(self):
        fake, proj = self.use([(1, 10, "OPEN", {"status": "Ready", "labels": ["claim:any"], "claimable": "local"}),
                               (2, 20, "OPEN", {"status": "Ready", "labels": ["claim:any"]}),
                               (3, 30, "OPEN", {"status": "Ready", "claimable": "local"}),
                               (4, 40, "OPEN", {"status": "Ready"}),
                               (5, 50, "OPEN", {"status": "Ready", "labels": ["claim:any", "claim:local"]}),
                               (6, 60, "OPEN", {"status": "Ready", "labels": ["claim:maintainer"],
                                                "claimable": "maintainer"}),
                               (7, 70, "OPEN", {"status": "Backlog", "labels": ["claim:any"]})])
        found = schedule.audit(schedule.items(proj), [], at())
        self.assertEqual((found["claimable_drift"], found["claimable_unset"]), ([1, 2, 3, 5], [4]))
        writes = fake.writes
        with contextlib.redirect_stdout(io.StringIO()) as out:
            plan = schedule.sync_claimable(proj)
        self.assertEqual(fake.writes, writes)  # a dry run
        self.assertEqual([(c["number"], c["field"], c["add"]) for c in plan],
                         [(1, "any", None), (2, "any", None), (3, None, "claim:local"), (7, "any", None)])
        self.assertIn("#1: Claimable local -> any  (labelled claim:any)", out.getvalue())
        self.assertIn("#3: add label claim:local  (Claimable local)", out.getvalue())
        with contextlib.redirect_stdout(io.StringIO()):
            schedule.sync_claimable(proj, apply=True)
        self.assertEqual([(fake.item(n)["claimable"], [l for l in fake.item(n)["labels"] if l.startswith("claim:")])
                          for n in range(1, 8)],
                         [("any", ["claim:any"]), ("any", ["claim:any"]), ("local", ["claim:local"]), (None, []),
                          (None, ["claim:any", "claim:local"]), ("maintainer", ["claim:maintainer"]),
                          ("any", ["claim:any"])])
        found = schedule.audit(schedule.items(proj), [], at())
        self.assertEqual((found["claimable_drift"], found["claimable_unset"]), ([5], [4]))
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(schedule.sync_claimable(proj), [])  # in step now
        # Without the field, sync says to run setup and changes nothing.
        schedule.graphql = fake = FakeProject([(1, 10, "OPEN", {"labels": ["claim:any"]})])
        with contextlib.redirect_stdout(io.StringIO()) as out:
            self.assertEqual(schedule.sync_claimable(schedule.project(), apply=True), [])
        self.assertIn("schedule.py setup creates it", out.getvalue())
        self.assertEqual(fake.writes, 0)


UTC = schedule.datetime.timezone.utc
T0 = schedule.datetime.datetime(2027, 1, 10, 12, 0, tzinfo=UTC)


def at(hours=0, seconds=0):
    return T0 + schedule.datetime.timedelta(hours=hours, seconds=seconds)


def rec(kind, agent, id, t, **more):
    """A claim record as `parse_comment` gives it, for `settle`."""
    r = {"kind": kind, "agent": agent, "id": id, "at": t, "author": None, "session": None, "branch": None,
         "layers": None, "paths": [], "env": None, "prs": [], "reason": None, "text": None,
         "lease": t + schedule.datetime.timedelta(hours=schedule.LEASE_HOURS) if kind in ("claimed", "heartbeat")
         else None}
    r.update(more)
    return r


class ClaimGrammarTest(unittest.TestCase):
    """The claim comment's grammar and the race rule (RFC #1459): pure, no project."""

    def test_a_claim_round_trips(self):
        body = schedule.claimed_comment("napes/7f3a21", at(48), "https://s/9", "napes/7f3a21/union-vararg",
                                        "2 (the Vararg merge; union_g)",
                                        ["crates/verne/types/src/gunion.rt", "crates/verne/types/specs/GUnion.antt"],
                                        "remote (TOOLCHAIN.md profile \"portable\")", notes=["For people."])
        self.assertEqual(body.splitlines()[0], "**Claimed** by `napes/7f3a21` · lease until 2027-01-12T12:00Z")
        r = schedule.parse_comment(body, "napes", 5, at())
        self.assertEqual((r["kind"], r["agent"], r["lease"], r["session"], r["branch"], r["layers"], r["env"]),
                         ("claimed", "napes/7f3a21", at(48), "https://s/9", "napes/7f3a21/union-vararg",
                          "2 (the Vararg merge; union_g)", "remote (TOOLCHAIN.md profile \"portable\")"))
        self.assertEqual(r["paths"], ["crates/verne/types/src/gunion.rt", "crates/verne/types/specs/GUnion.antt"])
        # Re-emitted from the record, it is the same comment.
        self.assertEqual(schedule.claimed_comment(r["agent"], r["lease"], r["session"], r["branch"], r["layers"],
                                                  r["paths"], r["env"], notes=["For people."]), body)
        none = schedule.parse_comment(schedule.claimed_comment("crutcher/cloud-3fa9c1", at(1)), "crutcher", 6, at())
        self.assertEqual((none["agent"], none["session"], none["branch"], none["paths"]),
                         ("crutcher/cloud-3fa9c1", None, None, []))

    def test_the_one_line_forms_round_trip(self):
        forms = [("heartbeat", {"lease": at(60)}), ("released", {"reason": "lost the race to `crutcher/a469d9`"}),
                 ("released", {}), ("revoked", {"reason": "the layer moved to #12"}), ("handed off", {"prs": [1501, 1502]}),
                 ("redirect", {"text": "Rebase onto #1500 first.\nThen drop layer 3."})]
        for kind, given in forms:
            body = schedule.claim_line(kind, "napes/7f3a21", **given)
            r = schedule.parse_comment(body, "crutcher", 9, at())
            self.assertEqual((r["kind"], r["agent"]), (kind, "napes/7f3a21"), body)
            for key, value in given.items():
                self.assertEqual(r[key], value, body)
            self.assertEqual(schedule.claim_line(kind, r["agent"], lease=r["lease"], reason=r["reason"], prs=r["prs"],
                                                 text=r["text"]), body)
        self.assertEqual(schedule.claim_line("released", None, reason="x"), "**Released** (x)")
        self.assertIsNone(schedule.parse_comment("Claimed it, see above.", "crutcher", 1, at()))
        self.assertIsNone(schedule.parse_comment("**Note**: claimed", "crutcher", 1, at()))

    def test_the_old_claim_comments_still_parse(self):
        # The forms on the issues before #1459 (#1240, #1228), with the default lease.
        old = ("**Claimed** by agent `a469d9`: https://claude.ai/code/session_01CPMiGg9Sdvf8swiBm16M2X\n"
               "- Branch: `crutcher/a469d9/parametric-conformance`\n- Layers: 1: cases; 2: posing\n\n"
               "A claim with no commit or PR activity for 48 hours goes back to the queue (docs/PLANNING.md).")
        r = schedule.parse_comment(old, "crutcher", 8044757165, at())
        self.assertEqual((r["kind"], r["agent"], r["lease"], r["branch"], r["layers"], r["session"]),
                         ("claimed", "crutcher/a469d9", at(48), "crutcher/a469d9/parametric-conformance",
                          "1: cases; 2: posing", "https://claude.ai/code/session_01CPMiGg9Sdvf8swiBm16M2X"))
        hand = ("**Claimed by an agent** of session a469d9 (the coordinator): https://claude.ai/code/session_01X. "
                "Branch `crutcher/a469d9/normalize-params`, in its own worktree.")
        h = schedule.parse_comment(hand, "crutcher", 8043737563, at())
        self.assertEqual((h["kind"], h["agent"], h["lease"], h["session"]),
                         ("claimed", "crutcher/a469d9", at(48), "https://claude.ai/code/session_01X"))
        released = schedule.parse_comment("**Released**: the claim by agent `a469d9` is given back to the queue. "
                                          "Layers 1 and 2 merged (#1413, #1414).", "crutcher", 8048321546, at(3))
        self.assertEqual((released["kind"], released["agent"]), ("released", "crutcher/a469d9"))
        bare = schedule.parse_comment("**Released**: given back.", "crutcher", 1, at())
        self.assertEqual(bare["agent"], None)  # ends whatever claim holds the issue
        held = schedule.settle([r, released], at(1))
        self.assertEqual((held["holder"], held["ended"]["of"]), (None, "crutcher/a469d9"))
        self.assertEqual(schedule.settle([r], at(1))["holder"]["agent"], "crutcher/a469d9")
        self.assertEqual(schedule.settle([r], at(49))["expired"]["agent"], "crutcher/a469d9")

    def test_two_claims_seconds_apart_the_earlier_wins(self):
        a = rec("claimed", "crutcher/a469d9", 101, at())
        b = rec("claimed", "napes/7f3a21", 102, at(seconds=3))
        for order in ([a, b], [b, a]):
            held = schedule.settle(order, at(seconds=8))
            self.assertEqual(held["holder"]["id"], 101)
            self.assertEqual([r["id"] for r in held["losers"]], [102])
        # In the same second, the comment id breaks the tie.
        c = rec("claimed", "napes/7f3a21", 100, at())
        self.assertEqual(schedule.settle([a, c], at(seconds=8))["holder"]["agent"], "napes/7f3a21")
        # The loser's own release doesn't touch the winner; the loser never comes back.
        lost = rec("released", "napes/7f3a21", 103, at(seconds=9), reason="lost the race to `crutcher/a469d9`")
        held = schedule.settle([a, b, lost], at(40))
        self.assertEqual(held["holder"]["id"], 101)
        self.assertEqual(schedule.settle([a, b, lost], at(50))["expired"]["id"], 101)
        # The holder's second claim renews it.
        again = rec("claimed", "crutcher/a469d9", 104, at(30))
        self.assertEqual(schedule.settle([a, b, again], at(70))["holder"]["id"], 104)

    def test_a_released_claim_frees_the_issue(self):
        a = rec("claimed", "crutcher/a469d9", 101, at())
        gone = rec("released", "crutcher/a469d9", 102, at(2))
        b = rec("claimed", "napes/7f3a21", 103, at(3))
        held = schedule.settle([a, gone], at(4))
        self.assertEqual((held["holder"], held["ended"]["of"], held["expired"]), (None, "crutcher/a469d9", None))
        self.assertEqual(schedule.settle([a, gone, b], at(4))["holder"]["agent"], "napes/7f3a21")
        # A revocation ends it too; a release naming another agent doesn't.
        self.assertIsNone(schedule.settle([a, rec("revoked", "crutcher/a469d9", 102, at(2))], at(4))["holder"])
        self.assertEqual(schedule.settle([a, rec("released", "napes/7f3a21", 102, at(2))], at(4))["holder"]["id"], 101)

    def test_an_expired_claim_loses_the_issue(self):
        a = rec("claimed", "crutcher/a469d9", 101, at())
        held = schedule.settle([a], at(49))
        self.assertEqual((held["holder"], held["expired"]["id"]), (None, 101))
        b = rec("claimed", "napes/7f3a21", 102, at(49))
        held = schedule.settle([a, b], at(50))
        self.assertEqual((held["holder"]["id"], held["losers"], held["expired"]), (102, [], None))
        # A heartbeat after the lease ended doesn't revive it.
        late = rec("heartbeat", "crutcher/a469d9", 102, at(49))
        self.assertEqual(schedule.settle([a, late], at(50))["expired"]["id"], 101)

    def test_a_heartbeat_extends_the_lease(self):
        a = rec("claimed", "crutcher/a469d9", 101, at())
        beat = rec("heartbeat", "crutcher/a469d9", 102, at(40))
        held = schedule.settle([a, beat], at(60))
        self.assertEqual((held["holder"]["id"], held["holder"]["lease"]), (101, at(88)))
        # Another agent's claim within the extended lease loses.
        b = rec("claimed", "napes/7f3a21", 103, at(60))
        self.assertEqual(schedule.settle([a, beat, b], at(61))["holder"]["id"], 101)
        # Another agent's heartbeat extends nothing.
        other = rec("heartbeat", "napes/7f3a21", 102, at(40))
        self.assertIsNone(schedule.settle([a, other], at(60))["holder"])

    def test_a_hand_off_has_no_lease_and_redirects_are_kept(self):
        a = rec("claimed", "napes/7f3a21", 101, at())
        off = rec("handed off", "napes/7f3a21", 102, at(5), prs=[1501])
        go = rec("redirect", "napes/7f3a21", 103, at(6), text="rebase")
        held = schedule.settle([a, off, go], at(500))
        self.assertEqual((held["holder"]["handed"], held["holder"]["prs"], [r["id"] for r in held["redirects"]]),
                         (True, [1501], [103]))
        self.assertEqual(schedule.settle([a, off, rec("claimed", "crutcher/a469d9", 104, at(400))], at(401))
                         ["holder"]["agent"], "napes/7f3a21")
        # handoff.sh run without an agent: the hand-off names none, and hands off whichever claim holds it.
        body = schedule.claim_line("handed off", None, prs=[1501, 1502])
        self.assertEqual(body, "**Handed off** #1501, #1502")
        anon = schedule.parse_comment(body, "napes", 102, at(5))
        self.assertEqual((anon["kind"], anon["agent"], anon["prs"]), ("handed off", None, [1501, 1502]))
        self.assertEqual(schedule.settle([a, anon], at(500))["holder"]["prs"], [1501, 1502])

    def test_identities_and_the_agent_field(self):
        self.assertEqual(schedule.identity("a469d9"), "crutcher/a469d9")
        self.assertEqual(schedule.identity("7f3a21", "napes"), "napes/7f3a21")
        self.assertEqual(schedule.identity("`Napes/7f3a21`"), "napes/7f3a21")
        self.assertEqual(schedule.agent_field("crutcher/a469d9"), "a469d9")
        self.assertEqual(schedule.agent_field("napes/7f3a21"), "napes/7f3a21")
        self.assertTrue(schedule.same_agent("a469d9", "crutcher/a469d9"))
        self.assertFalse(schedule.same_agent("a469d9", "napes/a469d9"))
        self.assertFalse(schedule.same_agent(None, "crutcher/a469d9"))


class PathsTest(unittest.TestCase):
    """The files an item or a claim covers, and their overlaps (RFC #1459)."""

    def test_an_items_files_are_the_paths_in_its_body(self):
        body = ("Change `crates/verne/types/src/gunion.rt` and crates/verne/types/specs/GUnion.antt, then "
                "tools/python/schedule.py. See FLOW.md and https://github.com/crutcher/verne/blob/main/docs/X.md.")
        self.assertEqual(schedule.item_footprint(body, ["area:eval"]),
                         {"crates/verne/types", "tools/python/schedule.py", "FLOW.md"})

    def test_with_no_paths_the_area_label_decides(self):
        self.assertEqual(schedule.item_footprint("Make it faster.", ["area:lower", "bug"]),
                         {"crates/verne/lower", "crates/verne/ir"})
        self.assertEqual(schedule.item_footprint("Make it faster.", ["bug"]), set())

    def test_scopes_are_crates_or_paths(self):
        self.assertEqual(schedule.scope_of("crates/math/nat/src/nat.rt"), "crates/math/nat")
        self.assertEqual(schedule.scope_of("crates/verne/README.md"), "crates/verne/README.md")
        self.assertEqual(schedule.scope_of("tools/python/*.py"), "tools/python")
        self.assertTrue(schedule.overlap({"tools"}, {"tools/python/schedule.py"}))
        self.assertFalse(schedule.overlap({"tools/python/schedule.py"}, {"tools/python/trajectory.py"}))
        self.assertFalse(schedule.overlap({"crates/math/nat"}, {"crates/math/natural"}))

    def test_the_overlap_rule(self):
        """#1991: claims In Progress hold; two a crate, one a path outside a crate, one if exclusive."""
        def claim(n, scope, handed=False, exclusive=False, live=True):
            r = dict(rec("claimed", f"crutcher/a{n}", n, at()), handed=handed)
            return {"holder": r if live else None, "expired": None if live else r, "scope": set(scope),
                    "exclusive": exclusive}
        types, nat, tool = "crates/verne/types", "crates/math/nat", "tools/python/schedule.py"
        claims = {
            10: claim(10, [types]), 12: claim(12, [types]),          # two In Progress in types: it is full
            13: claim(13, [types, "crates/verne/eval"], handed=True),  # handed off: holds nothing
            11: claim(11, [nat], live=False),                         # its lease is over
            14: claim(14, ["crates/verne/lower"]),                    # one In Progress in lower: room for one
            15: claim(15, [tool]),                                    # a file outside the crates: one claim
            16: claim(16, ["crates/verne/syntax"], exclusive=True),   # a shared table: the crate alone
        }
        scopes = {20: {types}, 21: {nat}, 22: {"docs"}, 23: {"crates/verne/eval"}, 24: {"crates/verne/lower"},
                  25: {"tools/python"}, 26: {"crates/verne/syntax"}, 27: {"crates/verne/lower", types}, 10: {types}}
        self.assertEqual(schedule.overlapping(scopes, claims), {20: [10, 12], 25: [15], 26: [16], 27: [10, 12]})
        # An exclusive issue waits for its crates to be empty of claims In Progress.
        self.assertEqual(schedule.overlapping({24: {"crates/verne/lower"}, 23: {"crates/verne/eval"}}, claims, {24, 23}),
                         {24: [14]})
        # The audit's pairs: the Ready items held back; the claims are within the rule among themselves.
        self.assertEqual(schedule.overlap_pairs(scopes, claims),
                         [(20, 10), (20, 12), (25, 15), (26, 16), (27, 10), (27, 12)])
        # A third claim In Progress in types, and a second beside the exclusive one, are beyond it.
        claims[17], claims[18] = claim(17, [types]), claim(18, ["crates/verne/syntax/matchers"])
        self.assertEqual(schedule.overlap_pairs({}, claims), [(10, 12), (10, 17), (12, 17), (16, 18)])
        rows = [{"number": n, "state": "OPEN", "epic": False, "blockers": [], "labels": [], "queue": "ready"}
                for n in (20, 21, 22)]
        self.assertEqual(schedule.next_item(rows, ready=True, skip={20})["number"], 21)

    def test_claimable(self):
        rows = [{"number": n, "state": "OPEN", "epic": False, "blockers": [], "labels": ls, "queue": "ready"}
                for n, ls in ((1, ["claim:local"]), (2, []), (3, ["claim:any"]))]
        self.assertEqual([schedule.next_item(rows, ready=True, claimable=w)["number"] for w in schedule.CLAIMABLE],
                         [3, 2, 1])

    def test_the_area_paths_exist(self):
        root = schedule.os.path.join(schedule.os.path.dirname(schedule.os.path.abspath(schedule.__file__)), "..", "..")
        for label in set(schedule.AREA_CRATES) | set(schedule.AREA_DIRS):
            for p in schedule.area_paths(label):  # a crate's name that isn't one fails in crate_dirs
                self.assertTrue(schedule.os.path.exists(schedule.os.path.join(root, p)), f"{label}: {p}")

    def test_the_area_paths_are_tracked(self):
        # An ignored path exists only once something builds it (#1529): a fresh checkout has none.
        root = schedule.os.path.join(schedule.os.path.dirname(schedule.os.path.abspath(schedule.__file__)), "..", "..")
        for label in set(schedule.AREA_CRATES) | set(schedule.AREA_DIRS):
            for p in schedule.area_paths(label):
                listed = schedule.subprocess.run(["git", "ls-files", "--", p], cwd=root, capture_output=True, text=True).stdout
                self.assertTrue(listed.strip(), f"{label}: {p} is not tracked")


class ClaimProtocolTest(unittest.TestCase):
    """`claim`, `heartbeat`, `sync` and the audit against the fake project, with a fake clock."""

    def setUp(self):
        self.saved = schedule.graphql, schedule.utcnow
        self.clock = [at()]
        schedule.utcnow = lambda: self.clock[0]

    def tearDown(self):
        schedule.graphql, schedule.utcnow = self.saved

    def use(self, rows, **options):
        schedule.graphql = fake = FakeProject(rows, statuses=FakeProject.QUEUE, **options)
        return fake, schedule.project()

    def claim(self, proj, number, agent="a469d9", **more):
        with contextlib.redirect_stderr(io.StringIO()) as said:
            body = schedule.claim(proj, number, agent, "b", session="https://s/1", **more)
        return body, said.getvalue()

    def test_a_claim_that_loses_the_race_releases_and_exits(self):
        fake, proj = self.use([(7, 10, "OPEN", {"status": "Ready"})])

        def rival(number, body):  # napes's claim, posted just before ours, unseen when we checked
            if body.startswith("**Claimed** by `crutcher/a469d9`"):
                mine = fake.thread[number].pop()
                fake.post(number, schedule.claimed_comment("napes/7f3a21", at(48), branch="napes/7f3a21/x"), "napes")
                fake.thread[number][-1]["databaseId"] = mine["databaseId"] - 0.5
                fake.thread[number].append(mine)

        fake.after_comment = rival
        with self.assertRaises(SystemExit) as lost:
            self.claim(proj, 7)
        self.assertIn("lost the race to napes/7f3a21", str(lost.exception))
        self.assertEqual(fake.comments[-1][1], "**Released** `crutcher/a469d9` (lost the race to `napes/7f3a21`)")
        self.assertEqual((fake.item(7)["status"], fake.item(7)["agent"]), ("Ready", None))  # no field written

    def test_a_claim_that_wins_sets_the_fields(self):
        fake, proj = self.use([(7, 10, "OPEN", {"status": "Ready"})])

        def rival(number, body):  # napes's claim, posted just after ours
            if body.startswith("**Claimed** by `crutcher/a469d9`"):
                fake.post(number, schedule.claimed_comment("napes/7f3a21", at(48)), "napes")

        fake.after_comment = rival
        body, _ = self.claim(proj, 7, paths=["tools/python/schedule.py"], env="local")
        self.assertIn("- paths: tools/python/schedule.py", body)
        self.assertIn("- env: local", body)
        self.assertEqual((fake.item(7)["status"], fake.item(7)["agent"]), ("In progress", "a469d9"))

    def test_a_claim_held_by_comment_is_refused_or_taken_over(self):
        fake, proj = self.use([(7, 10, "OPEN", {"status": "Ready"})])
        fake.post(7, schedule.claimed_comment("napes/7f3a21", at(48)), "napes", at(-1))
        with self.assertRaises(SystemExit) as held:
            self.claim(proj, 7)
        self.assertIn("claimed by `napes/7f3a21`", str(held.exception))
        self.assertEqual(fake.comments, [])
        self.claim(proj, 7, force=True)
        self.assertEqual(fake.comments[0][1], "**Released** `napes/7f3a21` (taken over by `crutcher/a469d9`)")
        self.assertEqual(fake.item(7)["agent"], "a469d9")

    def test_comment_only_writes_no_field(self):
        fake, proj = self.use([(7, 10, "OPEN", {"status": "Ready"}), (8, 20, "OPEN", {"labels": ["claim:any"]})])
        fake.login = "napes"
        writes = fake.writes
        _, warned = self.claim(None, 7, agent="7f3a21", comment_only=True)
        self.assertIn("isn't labelled `claim:any`", warned)
        self.assertEqual(fake.writes - writes, 1)  # the comment, nothing else
        self.assertTrue(fake.comments[0][1].startswith("**Claimed** by `napes/7f3a21`"))
        self.assertEqual((fake.item(7)["status"], fake.item(7)["agent"]), ("Ready", None))
        _, warned = self.claim(None, 8, agent="napes/7f3a21", comment_only=True)
        self.assertEqual(warned, "")

    def test_heartbeat(self):
        fake, proj = self.use([(7, 10, "OPEN", {"status": "Ready"})])
        self.claim(proj, 7)
        self.clock[0] = at(40)
        with contextlib.redirect_stderr(io.StringIO()):
            body = schedule.heartbeat(7, "a469d9")
        self.assertEqual(body, "**Heartbeat** by `crutcher/a469d9` · lease until 2027-01-14T04:00Z")
        with self.assertRaises(SystemExit):
            schedule.heartbeat(7, "napes/7f3a21")
        self.clock[0] = at(200)
        with self.assertRaises(SystemExit) as over:
            schedule.heartbeat(7, "a469d9")
        self.assertIn("lease ended", str(over.exception))

    def test_sync_mirrors_the_comments_and_releases_expired_leases(self):
        old, recent = "2027-01-01T00:00:00Z", "2027-01-14T00:00:00Z"
        fake, proj = self.use([
            (1, 10, "OPEN", {"status": "Ready"}),                                        # napes claims by comment
            (2, 20, "OPEN", {"status": "In progress", "agent": "b", "updated": old}),     # lease over, idle
            (3, 30, "OPEN", {"status": "In progress", "agent": "c", "updated": recent}),  # lease over, active
            (4, 40, "OPEN", {"status": "In progress", "agent": "napes/d"}),              # handed off
            (5, 50, "OPEN", {"status": "In progress", "agent": "e"}),                    # released by comment
            (6, 60, "OPEN", {"status": "In progress", "agent": "f"}),                    # in step already
            (7, 70, "OPEN", {"status": "Ready", "updated": old}),                         # lease over, not shown
        ], prs=[(90, "napes", None, [], "main", "napes/d/x")])                            # #4's PR, open
        fake.post(1, schedule.claimed_comment("napes/7f3a21", at(48)), "napes", at())
        fake.post(2, schedule.claimed_comment("crutcher/b", at(-100)), at=at(-148))
        fake.post(3, schedule.claimed_comment("crutcher/c", at(-100)), at=at(-148))
        fake.post(4, schedule.claimed_comment("napes/d", at(1)), "napes", at(-47))
        fake.post(4, schedule.claim_line("handed off", "napes/d", prs=[90]), "napes", at(-46))
        fake.post(5, schedule.claimed_comment("crutcher/e", at(40)), at=at(-8))
        fake.post(5, schedule.claim_line("released", "crutcher/e", reason="done for now"), at=at(-1))
        fake.post(6, schedule.claimed_comment("crutcher/f", at(40)), at=at(-8))
        fake.post(7, schedule.claimed_comment("napes/g", at(-100)), "napes", at(-148))
        fake.post(99, schedule.claimed_comment("napes/z", at(40)), "napes", at(-8))  # not in the project
        self.clock[0] = at(1)
        writes = fake.writes
        with contextlib.redirect_stdout(io.StringIO()) as out:
            plan = schedule.sync_claims(proj)
        self.assertEqual(fake.writes, writes)  # a dry run
        changes = {c["number"]: (c["status"], c["agent"], c["comment"]) for c in plan["changes"]}
        self.assertEqual(changes, {1: ("progress", "napes/7f3a21", None),
                                   2: ("ready", "", "**Released** `crutcher/b` (lease expired)"),
                                   4: ("review", None, None), 5: ("ready", "", None)})
        self.assertEqual((plan["active"], plan["outside"]), ([3], [99]))
        self.assertIn("(a dry run: --apply makes them)", out.getvalue())
        with contextlib.redirect_stdout(io.StringIO()):
            schedule.sync_claims(proj, apply=True)
        state = {n: (fake.item(n)["status"], fake.item(n)["agent"]) for n in range(1, 8)}
        self.assertEqual(state, {1: ("In progress", "napes/7f3a21"), 2: ("Ready", None), 3: ("In progress", "c"),
                                 4: ("In review", "napes/d"), 5: ("Ready", None), 6: ("In progress", "f"),
                                 7: ("Ready", None)})
        self.assertEqual(fake.comments, [(2, "**Released** `crutcher/b` (lease expired)")])
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(schedule.sync_claims(proj)["changes"], [])  # in step now

    def test_sync_releases_a_hand_off_whose_prs_have_merged(self):
        # Threads shaped like 12-25's (#2016): #1236's hand-offs all merged and nothing left in it
        # (here 1); #1237, a parent whose own PR merged and whose layers are sub-issues (here 2, with
        # 21 and 22); a parent whose sub-issue's PR is still open (3, with 31 and its PR 93); a hand-off
        # named by a stacked PR's `Part of` (4, PR 94); and a Ready item in the crate they all named (5).
        paths = ["crates/verne/types"]
        fake, proj = self.use([
            (1, 10, "OPEN", {"status": "In review", "agent": "a469d9", "prs": [(81, "MERGED", None)]}),
            (2, 20, "OPEN", {"status": "In review", "agent": "a469d9", "subs": [21, 22]}),
            (21, 21, "OPEN", {"status": "Ready"}),
            (22, 22, "OPEN", {"status": "Backlog"}),
            (3, 30, "OPEN", {"status": "In review", "agent": "a469d9", "subs": [31]}),
            (31, 31, "OPEN", {"status": "In review", "agent": "napes/e"}),
            (4, 40, "OPEN", {"status": "In review", "agent": "a469d9"}),
            (5, 50, "OPEN", {"status": "Ready", "kind": "Meta"}),
        ], prs=[(93, "napes", None, [], "main", "napes/e/x"), (94, "crutcher", None, [], "crutcher/a469d9/y", "z")])
        fake.bodies = {5: "Edit crates/verne/types/src/lib.rt."}
        real_read = fake.gh_read

        def gh_read(*args):  # PR 94's body names #4 as a layer of it
            if args[:2] == ("pr", "list") and "number,body" in args:
                return schedule.json.dumps([{"number": 93, "body": "Closes #31"}, {"number": 94, "body": "Part of #4"}])
            return real_read(*args)
        schedule.gh_read = gh_read
        for n, prs in [(1, [81, 82]), (2, [83]), (3, [84]), (4, [85])]:
            fake.post(n, schedule.claimed_comment("crutcher/a469d9", at(40), paths=paths), at=at(-8))
            fake.post(n, schedule.claim_line("handed off", "crutcher/a469d9", prs=prs), at=at(-6))
        fake.post(31, schedule.claimed_comment("napes/e", at(40), paths=paths), "napes", at(-4))
        fake.post(31, schedule.claim_line("handed off", "napes/e", prs=[93]), "napes", at(-3))
        with contextlib.redirect_stdout(io.StringIO()) as out:
            plan = schedule.sync_claims(proj)
        changes = {c["number"]: (c["status"], c["agent"], (c["comment"] or "").split("\n")[0]) for c in plan["changes"]}
        released = "**Released** `crutcher/a469d9` (hand-off merged)"
        self.assertEqual(changes, {1: (None, "", released), 2: ("backlog", "", released)})
        self.assertEqual(plan["close"], [1])
        self.assertIn("handed off, all merged, no open sub-issue: close each, or say what is left: #1", out.getvalue())
        with contextlib.redirect_stdout(io.StringIO()):
            schedule.sync_claims(proj, apply=True)
        state = {n: (fake.item(n)["status"], fake.item(n)["agent"]) for n in (1, 2, 3, 4)}
        self.assertEqual(state, {1: ("In review", None), 2: ("Backlog", None), 3: ("In review", "a469d9"),
                                 4: ("In review", "a469d9")})
        said = dict(fake.comments)
        self.assertIn("Its open sub-issues #21, #22 are the items to pick; it waits in Backlog", said[2])
        # The claims are over, so nothing of theirs holds the crate, and `next` offers the Ready item.
        claims = schedule.live_claims(schedule.threads([1, 2]), at())
        self.assertEqual([claims[n]["holder"] for n in (1, 2)], [None, None])
        with contextlib.redirect_stdout(io.StringIO()) as out, contextlib.redirect_stderr(io.StringIO()):
            schedule.main(["next", "--kind", "Meta"])
        self.assertIn("#5", out.getvalue())
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(schedule.sync_claims(proj)["changes"], [])  # in step now

    def test_audit_and_next_see_overlapping_claims(self):
        fake, proj = self.use([(4, 5, "OPEN", {"status": "Ready", "kind": "Meta"}),  # claimed by comment only
                               (1, 10, "OPEN", {"status": "Ready", "kind": "Meta"}),
                               (2, 20, "OPEN", {"status": "Ready", "kind": "Meta"}),
                               (3, 30, "OPEN", {"status": "Backlog", "kind": "Meta"})])
        fake.bodies = {1: "Edit tools/python/schedule.py.", 2: "Edit docs/PLANNING.md."}
        fake.post(3, schedule.claimed_comment("napes/7f3a21", at(48), paths=["tools/python/schedule.py"]),
                  "napes", at())
        fake.post(4, schedule.claimed_comment("napes/e", at(48)), "napes", at())
        claimed = schedule.claim_threads(schedule.items(proj), [1, 2])
        claims = schedule.live_claims(claimed, at(1))
        scopes = {n: schedule.item_footprint(claimed[n]["body"], claimed[n]["labels"]) for n in (1, 2)}
        found = schedule.audit(schedule.items(proj), [], at(1), claims=claims, scopes=scopes)
        self.assertEqual((found["overlaps"], found["lease_expired"]), ([(1, 3)], []))  # #4's files are unknown
        with contextlib.redirect_stdout(io.StringIO()) as out, contextlib.redirect_stderr(io.StringIO()) as err:
            schedule.main(["next"])
        self.assertIn("#2 ", out.getvalue())
        self.assertIn("skipped #1: its files are held by the claims in progress on #3", err.getvalue())

    def test_next_follows_the_overlap_rule(self):
        """One claim In Progress leaves its crate open; a handed-off one holds nothing; an exclusive one,
        by its issue's label, holds the crate alone."""
        fake, proj = self.use([(1, 10, "OPEN", {"status": "Ready", "kind": "Meta"}),
                               (2, 20, "OPEN", {"status": "Ready", "kind": "Meta"}),
                               (3, 30, "OPEN", {"status": "In progress", "kind": "Meta"}),
                               (4, 40, "OPEN", {"status": "In review", "kind": "Meta"}),
                               (5, 50, "OPEN", {"status": "In progress", "kind": "Meta", "labels": ["claim:exclusive"]})])
        fake.bodies = {1: "Edit crates/verne/types/src/x.rt.", 2: "Edit crates/verne/lower/src/y.rt."}
        fake.post(3, schedule.claimed_comment("napes/c", at(48), paths=["crates/verne/types/specs/X.antt"]), "napes", at())
        fake.post(4, schedule.claimed_comment("napes/d", at(48), paths=["crates/verne/types"]), "napes", at())
        fake.post(4, schedule.claim_line("handed off", "napes/d", prs=[90]), "napes", at())
        def nexts():
            with contextlib.redirect_stdout(io.StringIO()) as out, contextlib.redirect_stderr(io.StringIO()) as err:
                schedule.main(["next"])
            return out.getvalue(), err.getvalue()
        out, err = nexts()
        self.assertIn("#1 ", out)  # types has one claim In Progress and one handed off
        self.assertEqual(err, "")
        fake.post(5, schedule.claimed_comment("napes/e", at(48), paths=["crates/verne/types/src/table.rt"]), "napes", at())
        out, err = nexts()
        self.assertIn("#2 ", out)
        self.assertIn("skipped #1: its files are held by the claims in progress on #3 #5", err)
