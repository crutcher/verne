# The trajectory console

The page of the trajectory console (#1327): https://claude.ai/artifact/8M5YoTCGB9cj1wm864z7KA. It has
four tabs, and a fifth, optional one (Review, below), the one shown named in the URL's hash (`#timeline`,
`#review`, `#plan`, `#coverage`, `#decisions`), so a link
or a reload keeps it; the tab bar stays at the top and is sized for a phone. It has no prose beyond one
folded note on the forecast: other explanations are in hover titles. Time is in days: every ETA is days
from the build, with its date in the hover title.

- **Timeline**: each open milestone's finish day inside its estimation margin (below), the summary
  tiles (when the queue clears, ranked items, estimate coverage, in progress, waiting on you, blocked,
  parked upstream reports, and Handoff and Float, counted apart: Handoff is mergeable by the agent
  once triaged, Float is never merged; [FLOW.md](../../FLOW.md#handoff)), and the domain bars.
- **Review**, shown only while a review pass runs: its burndown, open questions and surfaced items (below).
- **Plan**: the two passes' reasons for each ranked item, from `--edges` (below).
- **Coverage**: the Base and stdlib coverage map (below).
- **Decisions**, its tab showing how many wait: the open `decision` issues (below).

The ranked queue as Now, Next and Later, the milestone list, the close rate, plan steps and schedule
health were dropped at the maintainer's request (2026-12-26): `schedule.py list` and `schedule.py
audit` show the queue and the checks.

## Milestone finish days

The top graph has one row per open milestone with a forecast, in order of its day: a dot at the day
it finishes at the measured room, inside a band over the interquartile range of the last week's days,
cyan for feature milestones (M) and pink for tooling ones (T). Each row is
labelled at its band with the milestone's short name (`shortName`: the title after its code, as
"Parametric types" for "M9 Parametric types"; cut at a dash, colon or comma past five words; else the
description's first clause; else the code), as is every list of milestones on the page; the code,
the days and the dates are in the hover, read against the time axis. `trajectory.ts` recomputes it
on every build, from `lib/schedule.ts`, the port of `schedule.py`'s own code (checked equal to it), so
the console and the project's Day iterations agree:

- **The room** is `schedule.capacity`'s: two budgets a day, measured over the last 3 days, the
  agent-hours closed (each closed task's `Actual (h)`, or the median actuals where it has none) and
  the layers merged (PRs). Before any actuals are recorded, it is the issues closed a day.
- **The packing** is `schedule.derive`'s: tasks in rank order, after their blockers, each into the
  first day with room in both budgets, costing its `Estimate (h)` and `Layers`, or the median actuals
  while it has none. Epics take no room. A milestone finishes on its last open issue's day.
- **The cone** (`budgetForecast`) runs that packing three times: at the measured room (the dot), and
  at the room times the third and the first quartile of the last 7 days' agent-hours over their
  median (`spreadOf`; the band's ends): the interquartile range, the likely range rather than the
  worst day, while the actuals fill in.
- **Planned**: each milestone also shows the last Day iteration the project gives it, as the last
  `schedule.py sync --apply` placed it.
- **No forecast**: a milestone with no open issues is *done*; one whose open issues are none of them
  ranked in the queue is *not ranked*.

A tile shows the estimate coverage: how many open tasks carry an `Estimate (h)` (and `Layers`, in its hover).
`trajectory.json`'s `estimate` holds the room, the medians, the last 7 days, the cone's factors, the
coverage and the scale, which the page's note reads.

Its **Domains** section is the high-level view: one bar per domain (the Julia surface map, then the
tooling and utility domains), at the domain's expected size in layers, split into done, scheduled in
this work, pending and not yet planned. Each segment is a chunk, one planned stack (an issue); a
domain opens to its chunks grouped by area, and a chunk opens to its issue, its layer sub-issues and
its merged pull requests.

| Term | Where it comes from |
|---|---|
| Domain, its expected size | The issue titled `Domain map`: one fenced `domains` block, a JSON array of `{"id","name","group","expected","summary","basis"}`, set at plan steps |
| An issue's domain and areas | Its `domain:<id>` label and its `area:*` labels; with no domain label, or one not in the map, it shows under Unassigned |
| Chunk | An issue that is work: not a log, an upstream report or an epic, not closed as not planned, and not a layer (a sub-issue of a non-epic issue) |
| Done layers | Merged PRs whose title names the chunk or one of its layers as `#N`, or, with none in the title, whose body closes it or names it as "part of", "for" or "of"; at least the closed layers, and at least one for a closed chunk |
| Layers left | Its open layer sub-issues; with none, an estimate (striped): the domain's mean layers per closed chunk, less those done, at least one |
| Scheduled | Open chunks in Now, Next or Soon: today's, tomorrow's and the next day's iterations (and claimed work), from `trajectory.ts`'s `bandsByDay()`: Now is today's day iteration (and earlier ones), with everything claimed, in review or waiting on a decision; Next is tomorrow's; Soon the day after |
| Pending | Every other open chunk |
| Unplanned | What the expected size leaves; a volt mark shows the expected size where the plan runs past it |

## The two passes

The **Plan** tab draws the two-pass planner's reasons (#3382; [docs/PLANNING.md](../../docs/PLANNING.md),
"Two passes"), from `trajectory.json`'s `weak` on each queue item and its summary `weak_edges`, which
`trajectory.ts --edges` writes. Without them the tab says the build had no `--edges`.

- **Tiles**: the open tasks that carry a weak edge; the ranked items pulled earlier and pushed later;
  the tasks moved 5 places or more (`FAR`); the ranked items a blocker holds. Under them, the blast
  radii in force, each with its barrier issue.
- **One row per item**, in the order both passes give: its place by blockers alone (pass 1, struck
  grey) and by both passes, the move (volt when pulled earlier, red when pushed later), and a track of
  the move over every open task. Then each weak edge of its own: its kind (blast radius, collision, coupling,
  lowering, payback), its signed agent-hours and why, with the net when there are several. Last, the
  blockers that hold it: its edges would put it before them, so it waits.
- **Filters**: *Edges* (the default: items with edges of their own), *Moved* (also those displaced by
  others' moves), *Held*, and *All*; and a search over titles, numbers and reasons.

## Base and stdlib coverage

The **coverage map** (#2541, #2862) is a roll-up treemap of the corpus's **libraries** (Base, each
stdlib package, and the corpus's packages outside Julia's tree with their dependencies, #4082), their
folders and their files. A library is in one or more **sets** (`base`, `stdlib`, and the packages' own:
`algebraicjulia`, `aj-core`, `aj-light`, `picked`, `deps`): the maintainer, 2026-12-30, "treat
`stdlib` as a set-selector operation over libraries that we may add more to". So the top level is
every library side by side, with no `stdlib` box; each library's box carries a tag for each set it is
in, said in its label too. A row of toggles above the map, one per set, all on at first, chooses the
libraries shown, and the tiles and the legend count over them. Inside a library: its files and its
folders by their last name (`strings`), the files at the top of `base/` in Base itself; files by their
short name. Paths (`base/`, `stdlib/X/src/`) are in the detail only. The breadcrumb reads
*Libraries*, then the library, then its folder. It shows one level at a time, each box sized by its
top-level statements, with its insides drawn in it down to the files; a box's name, its set tags and
its two shares (statements that lower · tests that agree) are written inside it where they fit, and
there are no other headings. Clicking a box, or pressing Enter on it, opens it: the next level grows out of it (a
zoom, unless the reader's system asks for less motion). The breadcrumb above the map, Escape or
Backspace go back up, and focus returns to the box come out of. The arrow keys move between a level's
boxes, largest first; Enter or Space on a file pins its detail. Nothing runs Base yet, so lowering
counts what lowers, not what runs.

The colour is one code, the **conformance ladder** (the maintainer, 2026-12-30: "parsable > lowerable
> equivalent execution of unittests"; `trajectory.ts`'s `LADDER`): *not parsed*, *parsed, none lowers*,
*lowers 1–49%*, *50–74%*, *75–99%* (of its top-level statements), *lowers in full*, *tests run, none
agree*, *tests partly agree*, *tests all agree*, on one ramp from deep teal to volt (one ordinal ramp
of neighbouring hues: lightness rises at every step, the darkest is 2:1 on the page). Every box's
colour is split: its left half is how far it loads, its right half how far Julia's own tests of it
agree (the julia_tests corpus, #2551: each `@test` run as a program on Julia and on Verne); dark
purple is no tests, hatching no data. The two are kept apart because the data has them apart: tests
agree on files that don't lower in full, since they run on Verne's own builtins, so one rung a box
would hide one or the other. A library's or a folder's colour rolls up its files: the left half is the
share of all their statements that lower (a large file weighs more), the right half the share of all
its tests' programs that agree (a stdlib library's or a folder's: every test file of its area, some of
no one file; Base's: the tests' export's totals for it). The legend counts the files on each rung. The tiles above it are
the selected libraries' totals (statements that lower, files that lower in full, tests that agree,
files with tests run, libraries that load); each library's own are in its box.

Hovering over a box, frame or file, focusing it, or tapping it shows its detail beside the map (below
it, as a sheet, on a narrow screen): its two rungs, how a roll-up is computed, its numbers, the three
gaps that stop the most of its statements, each linked to its issue (a group or a root: five, summed
over its files; `base/`'s own test area's numbers and blockers are within Base's totals, as it has no box),
for a library its sets and the module it is lowered as, and its tests by verdict (agree, known differences, differ, refused, Julia's run
errs, not extracted, in the expected-pass set) with its test files linked at the tests' Julia commit,
or for a group the refusal blockers that stop the most of its tests, linked to their issues. A file
links to its source at the map's Julia commit, except in a stdlib package fetched from outside Julia's
tree (the export's `packages`, `external`), and in a corpus package, whose files link into its
repository at its pinned commit, and whose detail names its version and commit (`pin`). A gap with no detector is *unclassified*; a gap that has a
refusal code (#2544's `not supported by verne yet [RN]`) shows it beside its name. A finder dims the
boxes that neither match nor hold or sit in a match. There is no list of the test runs (the maintainer,
2026-12-30): the detail holds them. The header says when each was measured, at which Verne commit,
and against which Julia; packages the inventory didn't measure are named under the map.

Which area a test file tests is `tests/conformance/julia_tests/areas.tsv` (`test/strings/basic.jl` is
`base/strings/`, mostly of `base/strings/basic.jl`; `stdlib/X/test/…` is the package X). Areas the map
has no group for, and test files no area holds, are named under the map.

When the tests' export has `stdlib_reach` (the full presubmit measures it with
`tools/typescript/src/stdlib_reach.ts`, #3210, #3236), each stdlib package's detail also says how far
`using PKG` gets: the statements of its module body that run, of all of them, and where it stops (the
refusal code or exception, the place and its statement). A tile counts the packages that load in full.

The numbers are the inventory's ([docs/design/base-inventory.md](../../docs/design/base-inventory.md),
[docs/design/stdlib-inventory.md](../../docs/design/stdlib-inventory.md)), exported per file by
`bun tools/typescript/src/inventory.ts coverage base stdlib packages` into `docs/design/inventory-coverage.json`, which
`trajectory.ts --coverage` reads into `trajectory.json`'s `coverage` (`libraryView`): `sets` (each its
`id`, `name`, the `module` its libraries are lowered as, its `libraries` count and what it didn't
measure) and `libraries`, a flat list, each with its `sets`, `module`, statements and those that
lower, `ladder` (its load rung, and its tests' rung or null; a library's and a folder's roll up their
files), `tests`, a stdlib package's `reach` and `external`, a corpus package's `pin`, its `folders` (each `name`, `path`, the same
counts and its `files`) and its own `files`. An export root with `packages` (the stdlib) gives a
library per package; any other (Base) is one library. A root whose packages name their own sets (the
export's `sets`, from tests/conformance/corpus/packages.tsv) gives those sets in place of its id. The corpus's own export (#4010's `corpus.json`,
#4026) is to have the same libraries and sets. A file that doesn't parse clean carries its parse errors in the export (a seventh item;
-1 when the parser gave no answer), and is *not parsed* on the ladder; today every file parses. Without `--coverage` the section
is hidden. Measuring again takes an hour or more and is done when the inventory pages are
regenerated, not at every plan step. So the export can lag a change of the reference Julia, which
Julia's tests' map (a presubmit artifact) follows at once: then the map is kept, and marked stale
(`coverage.stale`, with both Julias), and the section says so under its heading (#3292).

## Decisions

The **Decisions** tab lists the open issues labelled `decision` (`trajectory.ts`'s `decisionsOf`):
first those *waiting on you*, whose latest question has no answer after it, then those *answered, label
still on*. Each links to its issue, to its latest question and to its latest answer, and shows the
first line of the question (of the answer, once answered). A question is a comment (or the issue's
own body) whose first line asks: "**Decision for the maintainer: …**", "**Decision needed: …**",
"**Decision: …**", one that names a question, or "**Still open for the maintainer …**". An answer's
first line is "**Decision (maintainer, DATE): …**" or "**Maintainer's answer …**". An issue with no
question found still counts as waiting, as its label says. The tab's count is the waiting ones, as is
the Timeline's *Waiting on you* tile.

## Review

The **Review** tab follows a review pass over the open issues and PRs, such as the post–Big Dig
congruence pass (#3950). It is optional: the page fetches a `congruence.json` beside it, and shows
the tab (after Timeline) only when that file loads; without it, the tab and its keys are absent.
The agent running the pass writes the file and republishes it alone, so a console rebuild, which
republishes `index.html` and `trajectory.json`, keeps it. The tab's label is the file's `label`
("Review" by default), its count the open questions.

- **Burndown**: tiles (items, reviewed, left, fixes made, open questions, chunks done), a chart of
  items left, reviewed and fixes over the recorded updates (`history`), and the chunks in flight and
  still to do.
- **Open questions needing a resolution**: one card per question, linked to its issue, with its
  options, the recommendation and its status; answered and done ones fold away.
- **Chunks**: one row per chunk: what it covers, items, reviewed, fixes (by kind in the hover),
  status, and a link to the chunk's results comment.
- **Surfaced issues**: one row per finding (orphan, out of model, superseded, stale…), filterable by
  kind, with the action taken or proposed.

| Field of `congruence.json` | What it holds |
|---|---|
| `label`, `title`, `note`, `tracking` | The tab's label; the pass's title, a note, and its tracking issue `{number, url}` |
| `updated` | When the file was written (ISO time) |
| `chunks` | `[{id, title, covers, items, reviewed, fixes: {closed, relinked, relabelled, commented}, status: todo / flight / done, comment}]` |
| `history` | `[{at, items, reviewed, fixes}]`: one point per update, for the chart |
| `questions` | `[{issue, url?, title?, question, options[], recommendation, status: open / answered / done, answer?, asked?}]` |
| `surfaced` | `[{number, url?, title, kind, finding, action, status: taken / proposed, chunk?}]` |

Text fields are Markdown in the page's subset: `code` spans only.

## Building the data

It reads a `trajectory.json` beside it. `tools/typescript/src/trajectory.ts` builds that file from the issues
and the schedule project. Nothing in it is stored in the repository ([docs/PLANNING.md](../../docs/PLANNING.md)).

At a plan step, or when 8 hours have passed since the last build, whichever comes first (the maintainer,
2026-12-27; the coordinator runs it):

    bun tools/typescript/src/trajectory.ts build/trajectory/trajectory.json \
        --coverage docs/design/inventory-coverage.json \
        --tests docs/design/julia-tests-coverage.json \
        --edges docs/weak_edges.json --spills scratch/spill

`--edges` (#3382) adds the two-pass planner's reasons ([docs/PLANNING.md](../../docs/PLANNING.md), "Two
passes"): each queue item's `weak`, with its place in pass 1's order and in both passes', the weak edges
that moved it (kind, agent-hours, why) and the blockers that hold it, and the summary `weak_edges`.
`--spills` adds the collisions the spill log records: each `cross-conflict` entry with an `issues:`
line (`spill.ts add --issues`), by the minutes it lost. A
plan step's #1340 comment cites them for the items that moved.

Then republish the console with two files: this `index.html`, and that `trajectory.json`.

### The full rebuild

The two exports are measured apart from the plan step and kept in `docs/design/`; measure them again
when they are stale (the tab says how old each is), then rebuild:

    # The verne binary and the drivers the measurements run.
    bazel build //crates/verne/cli/verne //crates/verne/lower/driver:lower_driver_unproved \
        //crates/verne/syntax/driver:syntax_driver_unproved
    # The coverage map: an hour or more (inventory.ts's DOC, or its `--help`, has the steps and their options).
    bun tools/typescript/src/inventory.ts all base
    bun tools/typescript/src/inventory.ts all stdlib
    bun tools/typescript/src/inventory.ts coverage base stdlib
    # Julia's own tests: main's map is current, since each batch commits its presubmit's (#3236,
    # `merge_queue.ts coverage`). By hand, run the corpus (Julia's runs are remembered in the reuse
    # store), then export:
    bun tools/typescript/src/julia_tests.ts run
    bun tools/typescript/src/julia_tests.ts coverage --json docs/design/julia-tests-coverage.json
    # The console's data.
    bun tools/typescript/src/trajectory.ts build/trajectory/trajectory.json \
        --coverage docs/design/inventory-coverage.json \
        --tests docs/design/julia-tests-coverage.json

Both exports should be of the same reference Julia commit; when the coverage map's lags, `trajectory.ts` keeps
the map and marks it stale (#3292).
