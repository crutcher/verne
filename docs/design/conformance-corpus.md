# The conformance corpus: units, a ladder, a fan-out map, refreshed nightly

The issue is #4010. This page is a design, and little of it is built yet: the packages' lock and
their measurement as a third root of the inventory (#4082). Its layers are #4010's sub-issues. Its
decisions, D1 to D6 below, were settled by the maintainer on 2026-12-31 (#4010, issuecomment-8247160632
and issuecomment-8247271144), and this page follows them.

> "We want to design a conformance corpus. Right now, that includes Base and stdlib, but we'll want to
> add additional libs (and their transitive deps). The analysis of 'parsable > lowerable > equivalent
> execution of unittests', and the dep/dependency fanout map over the corpus is a strong induction for
> ordering our work plans, but we only want to rebuild that map incrementally." (the maintainer,
> 2026-12-30)

**The design in one paragraph.** The corpus is a locked list of *units* (libraries, their source
files, their test files), each with a source identity and its dependencies. Each unit climbs a
*ladder* of rungs (parse, lower, load, tests). A rung is reached when Verne accepts the unit (D1). It
is stored as measured, and a `grounded` flag is derived from the rungs below and the dependencies (D2).
Once a night, one command measures every unit at every rung, with nothing reused (D4, D6). It writes
one data file for the console and one ranking for the planner. One tool, `corpus.ts`, replaces the
inventory and julia_tests commands that do these jobs separately today.

**The maintainer on D4 and D6 (2026-12-31):** "if we're doing this nightly, better to target accuracy
over trying to balance cache with correctness". The quote above asked to rebuild the map
incrementally. That premise was dropped once the refresh became nightly.

## What exists, measured

Measured on 2026-12-30 at `80b2dae79`, with no Bazel build. Julia runs were under
`tools/shell/probe.sh --mem 1G`.

| Tool | What it measures | Time | What it recomputes |
|---|---|--:|---|
| `inventory.ts sources` | Julia's `base/` (200 files) and `stdlib/` (287 files, 16 packages fetched at their pins) | 0.3 s, 9 s | everything; the clones are kept in `build/inventory/cache/` |
| `inventory.ts split` | 14,341 and 17,465 top-level statements | 4 s each | everything |
| `inventory.ts measure` | each file through `syntax_driver_unproved`, each statement through `lower_driver_unproved` | 10 min for Base, 30 min for the stdlib on a quiet machine (the pages' own figures; not rerun here) | everything, unless `--reuse` and both drivers' digests are unchanged; then only files whose statements moved |
| `inventory_refresh.ts` | the whole inventory in a worktree of its own, as a PR | a driver build plus the 40 min above | everything; it runs only when `tools/reference_julia` changes |
| `julia_tests.ts survey` | what each test file needs | 106 s | everything |
| `julia_tests.ts extract` | 33,236 programs from 34,144 tests in 88 files | 48 s, then 53 s on a second run | everything; nothing is keyed by the test file |
| `julia_tests.ts check --all`, `stdlib_reach.ts`, `coverage` | every program on Verne by both evaluators, how far `using PKG` gets in 48 packages, the export | 286 s in the full presubmit (`build/presubmit.times`) | every Verne run; Julia's answers are reused from the store |
| `julia_tests.ts rank` | the call graph, the dependency order, the blockers ranked | not measured: it needs a built binary and a full report | the ranking; the call graph is reused from the store |

**What is already keyed.** `lib/reuse.ts`'s store (`build/reuse/`, shared by every worktree) holds
Julia's answer for each program (`julia-tests/`, 166,356 entries, 2.6 GB), the call graph
(`julia-tests-calls/`, 708 MB) and the packages' exports. Verne's side has no store: a verdict is
kept only as the last report.

**The two maps have two clocks.** `docs/design/julia-tests-coverage.json` is written by every full
presubmit and committed by the merge queue (measured 2026-12-30 at `512e0a1c57`).
`docs/design/inventory-coverage.json` is measured by hand (2026-12-28 at `e469089d0`). Neither
records a build per file.

**Where the corpus stands** (those two exports):

| | Files | Statements | Lower | Files that lower in full |
|---|--:|--:|--:|--:|
| Base | 200 | 14,341 | 10,647 | 6 |
| stdlib | 287 | 17,465 | 11,000 | 14 |

Of 33,236 extracted programs, 2,463 agree with rc2, 30,068 are refused and 32 are known differences.
Of 48 stdlib packages, 3 load in full.

**Other tools named by #4010:**
- `check_coverage.ts` is not part of the corpus. It measures the M4 type checker's `chk_top` on
  generated programs. It shares only the word "coverage", and stays as it is.
- #2551's ranking (`julia_tests.ts rank`, `lib/julia_calls.ts`) is the fan-out idea already built for
  one rung: programs as nodes, functions Verne lacks as the graph, blockers ranked by `programs`,
  `alone`, the greedy `step` and `downstream`. This design keeps that algorithm and widens its nodes.
- The console (`trajectory.ts`'s `coverageView` and `testsView`) joins the two exports by path. Its
  redesign (branch `crutcher/a469d9/coverage-unified-map`, in progress) gives each file and group
  `ladder: [load rung, tests rung or null]` over one ordinal ramp, and calls its rows corpus units.

## Units

A unit is something that has a source and can be measured. There are four kinds.

| Kind | Example id | Source identity | Its items |
|---|---|---|---|
| `library` | `stdlib:Dates` | name, UUID, and where its tree comes from (below); the hash of its files' hashes | its files |
| `file` | `stdlib:Dates/src/periods.jl` | the library, the path, the SHA-256 of the bytes | its top-level statements, as the reference Julia's parser splits them |
| `test` | `base:test/int.jl` | the same | the programs `lib/julia_tests.ts` extracts from it, each with its own hash |
| `module` | `base:Base.Iterators` | none of its own: the statements of its body | a roll-up over statements, never measured by itself |

A library's tree comes from one of three places, and the id's prefix says which:

| Prefix | Where the tree is | Pinned by |
|---|---|---|
| `base:` and in-tree `stdlib:` | a path of the Julia tree | the reference Julia's commit (`tests/conformance/julia_tests/files.txt`, `tools/reference_julia`) |
| external `stdlib:` | a git URL | the SHA in Julia's `stdlib/NAME.version` |
| `pkg:` (#4082) | a registry package | name, UUID, version, the registry's `git-tree-sha1` and the commit it is fetched at (`tests/conformance/corpus/packages.tsv`) |

**The lock.** `tests/conformance/corpus/roots.tsv` names the roots: `base`, `stdlib` and `packages`.
The packages' part is already locked: `package_roots.tsv` names their roots and sets, and
`corpus_packages.ts lock` writes `packages.tsv` with every package the roots need (#4082).
`corpus.ts units` resolves the roots into `build/corpus/units.json`: every unit, its hash and its
dependencies. It is the corpus's `Manifest.toml`. Nothing else in the tool reads a source tree
directly, so a new kind of root changes only the resolver. A hash is the unit's identity, recorded
with each verdict to say what was measured. It is not a cache key (D6).

The console's shape stays: a root holds groups (a Base folder, a package) and a group holds files.
Groups are a display roll-up over `file` units, and a `library` unit is the group for a package.

## The ladder

A rung is a measurement of a unit by one stage of Verne. Each stored verdict has the same fields.

| Field | Meaning |
|---|---|
| `verdict` | `pass` (every item), `partial`, `fail` (none), `blocked` (not measured: a lower rung or a dependency stops it), `error` (a timeout or no answer) |
| `items` | `[reached, total]`, with the rung's own counts beside it |
| `evidence` | what the driver said, cut to what a reader needs: the first parse error; per statement, its outcome; per program, its verdict and detail |
| `blockers` | what stops the items that don't reach the rung, each with the items it stops: a refusal code (`tests/refusals/registry.tsv`), a gap of the inventory's detectors, a name Verne lacks, or a dependency's unit id |
| `build` | the Verne commit and the digests of the binaries that measured it, and the date |
| `agrees` | whether Verne's result agrees with rc2's on the unit: empty until a comparator covers the unit and rung (D1) |
| `grounded` | derived, not measured: the unit passes the rungs below, and its dependencies are grounded at this rung (D2) |

| Rung | Unit | Measured by | Passes when | Blockers come from |
|---|---|---|---|---|
| **parse** | `file`, `test` | `syntax_driver_unproved validate` on the file's bytes | no error token | the first error and its place |
| **lower** | `file` | `lower_driver_unproved ir`, one session a file, each statement in its library's module | every statement lowers | the refusal code; the detectors' gaps (`lib/inventory.ts`), which name every gap a statement holds, not only the first |
| **load** | `library` | `stdlib_reach.ts`'s cut search on the built `verne`: how many statements of the module body run before the first stop | `using P` runs its whole top level | the stop the development mode names (`lib/verne_dev.ts`) |
| **tests** | `test` | each extracted program on Verne by both evaluators, against rc2's answer from the store | every extracted program agrees | the refusal code, the name Verne lacks, `load:P`; a known difference's issue |

**The reference is rc2 on every rung.** The splits are rc2's parser's, the expected output is rc2's,
and each run's `build` records which Julia gave them.

**Two things the data forced, settled as D1 and D2:**
- **A rung means Verne accepts the unit (D1).** The parse rung means "no error token", and the lower
  rung "no refusal". Neither says Verne's tree or lowered code is rc2's. Each verdict has an `agrees`
  field beside it, empty until a comparator covers the unit. The comparator is a design of its own,
  settled before `agrees` is required on any rung. It can't be byte equality. The maintainer: Julia
  "isn't required to build the same tree for the same syntax as itself, version to version (lacking a
  formal spec, some tree choices are incidental construction choices, or grammar engineering
  artifacts)". It might be a normalizing relation, a projection onto the parts Julia's semantics
  reads, or agreement on what runs. The comparators that exist (difftest's `syntax` and `lower`
  drivers) are for small programs and have not been run on whole files.
- **The ladder is not monotone today (D2).** 43 test files have programs that agree, while 6 of
  Base's 200 files lower in full: the tests run on Verne's own builtins, not on Base's lowered
  source. So each rung is stored as measured, and a second flag is derived: a rung is **grounded**
  when the unit passes the rungs below it and its dependencies are grounded at this rung. The console
  colours by the measured rungs and marks the ungrounded ones. The planner's weights count only
  grounded rungs: they are the induction.

**Load is a rung of its own (D3).** The ladder has four rungs: parse, lower, load and tests, with load
measured on `library` units. `stdlib_reach.ts` already measures load, and it gates a package's tests:
a package that doesn't load has its tests marked `blocked`, not run.

## The dependency graph and fan-out

An edge `u → d` says `u` depends on `d`. Each edge has a kind, since not every rung follows every edge.

| Edge | From | Rungs that follow it |
|---|---|---|
| `requires` | a library's `Project.toml` `[deps]`; every library requires `base` | load, tests |
| `includes` | a file comes after the files its module includes before it | load, tests |
| `tests` | a test file tests a unit (`tests/conformance/julia_tests/areas.tsv`), and needs the libraries its `using` lines and `[targets] test` name | tests |
| `calls` | a test's programs reach functions (`lib/julia_calls.ts`), and each function's methods are in files | tests |

The `requires` graph of the stdlib at rc2 was computed for this page from the 63 `Project.toml`
files (0.2 s): 159 edges, no cycle. `Libdl` has 32 transitive dependents, `Artifacts` 31,
`CompilerSupportLibraries_jll` 23, `SHA` 12. 14 packages require nothing but Base, and 17 have no
dependent.

**A unit's fan-out** is the items (statements and test programs) of its transitive dependents,
itself included, along the edges a rung follows. It is stored per unit as `{units, items}`.

**A blocker's weight** is the fan-out it unblocks. For a blocker `b`:

| Count | Meaning |
|---|---|
| `stops` | the items `b` is seen to stop |
| `alone` | those it alone stops |
| `unblocks` | `alone`, plus the items of every unit that is `blocked` only through units `b` alone holds back, transitively. These become reached, or at least measurable |
| `potential` | every item `b` stops, plus the fan-out of every unit it stops: the upper bound |
| `step`, `frees` | its place in the greedy order that lifts, at each step, the blocker with the most `unblocks` given the ones lifted before it, ties by `potential` |

This is #2551's `rank` with units for programs and all four rungs as sources of blockers. The items
counted are those of grounded rungs only (D2). Blockers
join into issues by `tests/refusals/registry.tsv` and `tests/conformance/julia_tests/blockers.tsv`,
as now. A blocker with no issue is listed for the feature-order review to file.

**What the weight cannot know.** A run stops at its first refusal, so `alone` on the tests rung means
"alone among the blockers seen". Lifting a blocker often shows the next one. The tool therefore
records what each closed issue did free (`corpus.ts diff` of the maps before and after), and the
ratio of freed to predicted is the planner's discount. It starts as a guess. The two maps compared are
consecutive nights', so an issue's frees show the day after it lands.

**Feeding the planner.** `docs/PLANNING.md`'s pass 1 is unchanged: a blocker is not a hard
dependency of anything. Pass 2 gains one weak edge, the **corpus pull** (D5, adopted): an issue is pulled
forward by `hours_per_doubling × log2(unblocks × realization / floor_items)`, capped, with the
weights in `docs/weak_edges.json` under `"corpus"`. A blocker already inherits its dependents' pull,
so an issue that a high-weight issue is blocked by moves with it. `plan.ts` reads the ranking file.
The feature-order review keeps its part: it files issues for unowned blockers and checks the order
the edge produced.

## The nightly refresh

**Once a night, every unit at every rung (D4, D6).** Nothing is measured again per batch, and nothing
is reused: there is no store of Verne's verdicts, no stage key and no lowered-code digest. The map can
be up to a day old, and the console shows each verdict's `build` and date. Presubmit's conformance
checks are unchanged: the full presubmit still runs `julia_tests.ts check`'s ratchet (`passing.txt`,
`known_differences.txt`), which is the regression gate. D4 decides only the corpus map.

**What is still reused is Julia's, not Verne's.** rc2's answer for each program and the call graph
stay in `lib/reuse.ts`'s store (`julia-tests/`, `julia-tests-calls/`), keyed by the program's bytes
and the Julia that gave them. They are the reference, not verdicts, and rerunning rc2 nightly would
cost its 166,356 runs for no accuracy. Fetched package trees stay in `build/inventory/cache/` and are
checked against the lock's tree hash each run.

**One command:** `bun tools/typescript/src/corpus_nightly.ts`. In a worktree of its own at `origin/main`
(`build/corpus-nightly/wt`), it builds the drivers and `verne`, measures every rung over every root,
writes the exports with `grounded`, and opens a PR with them. The merge coordinator lands it as any
other PR. Until `corpus.ts` exists the command runs today's tools (`inventory.ts all` per root, then
`coverage`). Each later layer swaps in its rung. It replaces `inventory_refresh.ts`, which measured
again only when the reference Julia changed.

**What a night costs,** measured on 2026-12-31 at `076575fb5` in one worktree, one driver at a time:

| Rung | Root | Time |
|---|---|--:|
| parse and lower (`inventory.ts all`: sources, split, measure) | Base (14,341 statements) | 97 s |
| | the stdlib (17,465) | 156 s |
| | the packages (107; 29,702) | 177 s |
| load and tests (`julia_tests.ts check --all`, `stdlib_reach.ts`) | Base and the stdlib | 286 s (the full presubmit's step) |

**Scheduling is the maintainer's.** The command is written for a cron on the maintainer's machine, at
an hour when no feature build needs the Bazel slots, for example
`0 3 * * * cd ~/git/jattle && bun tools/typescript/src/corpus_nightly.ts >> build/corpus-nightly/cron.log 2>&1`.
No cron is installed by the tool.

**Why not incremental.** The design before D6 keyed each verdict on every input it read, with a
stage's fingerprint and the binary's digest. The data showed the saving was small: 61% of main's
commits change the lower and run stages together, because the lower driver's closure holds `eval` and
`cli`. Only the parse rung was isolated by stage. A missed key part would show a stale verdict as
fresh. A full nightly run is exact by construction.

## Where the data lives

| Path | Holds | Shared |
|---|---|---|
| `build/corpus-nightly/` (git-ignored) | the nightly's worktree, its log and the measured roots | one clone |
| `build/inventory/` and `build/corpus/` in that worktree (git-ignored) | fetched sources, the splits, the measurements | dropped with the worktree |
| `docs/design/corpus.json`, `docs/design/corpus-rank.tsv` | the two outputs, committed by the nightly's PR | main |

Until L6 the console's inputs are today's two exports: `inventory-coverage.json`, written by the
nightly, and `julia-tests-coverage.json`, still written by the full presubmit.

## Packages (#4082)

Base and the stdlibs were the corpus's first roots, and nothing above is particular to them. The
packages root holds 107 packages since #4082: 16 AlgebraicJulia roots and three picked ones
(DataStructures, OrderedCollections, LogExpFunctions), each with its closure, pinned from General.
The full AlgebraicJulia closure (412 packages, about 1.01M lines) is parked (#4098), and the general
sweep stays deferred (#3829). A package joins by a line in `package_roots.tsv`. The resolver then:
- reads the registry at a pinned commit for the package's tree hash and its `[deps]`, and adds every
  transitive dependency as a `library` unit, so the lock holds the closure;
- fetches each tree at its pinned commit into `build/inventory/cache/`, once, and checks its tree hash.
  A measurement never uses the network;
- makes `file` and `test` units as for a stdlib package (`src/`, `test/runtests.jl` and what it
  includes).

"Dependencies first" is then the grounded flag: a package's load and tests are `blocked` until what it
requires is grounded, and the blocker's weight says which gap frees the most packages. A root also
carries a `weight` (1 today), where download rank enters later as a multiplier on its items. A JLL
or a `ccall` is a unit whose load is `blocked` on its environment binding's issue (ADR 0010). What
#3829 still has to settle is its own: the ranking snapshot, and which versions.

## The outputs

**For the console, `docs/design/corpus.json`:**

```json
{"schema": 1, "julia": "1.14.0-rc2", "julia_commit": "ca0c5c99…",
 "ladder": ["parse", "lower", "load", "tests"],
 "build": {"verne": "512e0a1c5", "measured": "2026-12-30",
           "digests": {"syntax_driver_unproved": "…", "lower_driver_unproved": "…", "verne": "…"}},
 "blockers": [{"id": "R2500", "name": "eval.eval.base_value.export", "issues": [101, 30, 2748]}],
 "roots": [{"id": "base", "name": "Base", "module": "Base", "weight": 1}],
 "units": [{"id": "base:base/int.jl", "kind": "file", "root": "base", "group": "base/",
   "hash": "…", "deps": ["base:base/boot.jl"], "fanout": {"units": 212, "items": 9120},
   "rungs": {
     "parse": {"verdict": "pass", "items": [1, 1], "agrees": null, "grounded": true},
     "lower": {"verdict": "partial", "items": [139, 180], "blockers": [[0, 23]], "agrees": null,
               "grounded": false},
     "tests": {"verdict": "partial", "items": [41, 97], "of": ["base:test/int.jl"], "agrees": null,
               "counts": {"agree": 41, "refused": 55, "known": 1}, "grounded": false}}}]}
```

It is generic over units: a row has a kind, a root, a group and its rungs, and nothing names Base. One
run measures every unit, so `build` is the file's, not each verdict's.
The redesigned console's `ladder: [load rung, tests rung]` is computed from a unit's `parse`, `lower`
and `tests` items, which are the numbers it reads from the two exports today. During the migration
`corpus.ts map --legacy` also writes the two old exports, byte for byte, so the console's reader and
this tool need not change in the same layer.

**For the planner, `docs/design/corpus-rank.tsv`:** one row an issue (and one a blocker with no
issue), with `stops`, `alone`, `unblocks`, `potential`, `step`, `frees`, the units and items per
rung, and an example unit. `plan.ts` reads it for the corpus pull. `builtins_rank.ts` keeps reading
the stand-ins' rows, which move here from `standins.tsv`.

## Migration: one tool

`bun tools/typescript/src/corpus.ts`, with `units`, `measure [--rung R] [UNIT...]`, `map`, `rank` and
`diff A B`; `corpus_nightly.ts` runs them in order.

| Today | Becomes |
|---|---|
| `lib/inventory.ts` (the split, the detectors, the gaps), `lib/julia_tests.ts` (extraction), `lib/julia_calls.ts` (the call graph), `lib/julia_tests_narrow.ts`, `lib/reuse.ts` (Julia's answers only), `lib/verne_dev.ts` | **kept** as libraries the tool calls |
| `passing.txt`, `known_differences.txt`, `files.txt`, `areas.tsv`, `blockers.tsv`, `tests/refusals/registry.tsv` | **kept**; `files.txt` becomes the lock's list of test units |
| `inventory.ts sources`, `split`, `measure`, `all`; `julia_tests.ts run`, `extract`, `survey`; `stdlib_reach.ts` | **unified** into `corpus.ts units` and `measure` |
| `julia_tests.ts check` | **kept** as presubmit's ratchet (D4) |
| `inventory.ts coverage`, `julia_tests.ts coverage`, the two exports | **unified** into `corpus.ts map` and `corpus.json`; the exports are retired after the console reads it |
| `julia_tests.ts rank`, `rank.tsv`, `rank_issues.tsv`, `order.tsv`, the inventory pages' gap tables | **unified** into `corpus.ts rank` and `corpus-rank.tsv` |
| `julia_tests.ts diff` | **unified** into `corpus.ts diff`, over any rung |
| `inventory_refresh.ts` | **replaced** by `corpus_nightly.ts`, which measures every night, not only on a change of reference |
| `inventory.ts analyze`, and the tables in `base-inventory.md` and `stdlib-inventory.md` | **retired** as hand-kept tables. The pages keep what the numbers mean and link to the console |
| `check_coverage.ts` | **untouched**: another subject |

The old commands stay as thin calls into the new tool until the last layer removes them, so
presubmit, `layer_check.sh` and `judge.ts julia_tests` keep working through the stack.

**The layers** (sub-issues of #4010, reshaped on 2026-12-31 to D4 and D6: 28 hours in 11 layers, on the
schedule's estimate scale). The nightly comes first, over today's commands, so the map is fresh from
the start. Each later layer swaps its rung into it.

| | Issue | Layer | Hours | Layers | After |
|---|---|---|--:|--:|---|
| L8 | #4028 | The nightly refresh: `corpus_nightly.ts`, over today's commands; it replaces `inventory_refresh.ts` | 3 | 1 | |
| L1 | #4020 | The lock: `roots.tsv`, `corpus.ts units`, unit ids, hashes, the `requires` and `includes` edges | 4 | 1 | |
| L3 | #4022 | The parse and lower rungs as verdicts per `file` unit, every unit each run | 3 | 1 | L1 |
| L4 | #4023 | The load and tests rungs: a library's load, its tests `blocked` behind it, each run in full | 6 | 3 | L1 |
| L5 | #4024 | The graph, fan-out, `grounded` and the unified ranking; `diff` of two nights and the realized-frees record | 4 | 2 | L3, L4 |
| L6 | #4026 | `corpus.json`, the legacy exports, and the console's reader | 4 | 1 | L5 |
| L7 | #4027 | The planner's corpus pull: `plan.ts`, `weak_edges.json`, PLANNING and META_CYCLE | 2 | 1 | L5 |
| L9 | #4029 | The old commands, exports and tables retired; `tools/README.md` | 2 | 1 | L6 |

L2 (#4021: the verdict store, the stages' fingerprints and digests, `why`) was closed as void by D6.
L8 no longer changes presubmit or the merge queue (D4).

## Decisions

Each is on #4010 with its options. All six are settled.

| | Question | Settled |
|---|---|---|
| D1 | Does a rung mean Verne accepts the unit, or agrees with rc2 on it? | Accepts, with `agrees` beside it, empty until a comparator exists; the comparator needs a design of its own |
| D2 | Is the ladder strict? | Each rung stored as measured, `grounded` derived; the console marks ungrounded rungs; the planner counts grounded ones |
| D3 | Is load a rung? | Yes: four rungs, load on libraries; a package that doesn't load has its tests `blocked` |
| D4 | What is measured again on each batch? | Nothing: a full refresh nightly; presubmit's checks unchanged |
| D5 | Does the ranking move the plan by itself? | Yes, as a capped weak edge of pass 2, with the review checking it |
| D6 | "A lowering-only change doesn't rerun every unit's tests" cannot hold by exact keys. Which way? | The premise is dropped: no stage keys, no digests as keys, no verdict reuse |

## Risks

- **The nightly holds Bazel slots and memory** for its whole run (the table above). It runs one driver
  at a time under `tools/shell/probe.sh`'s cap, and should be scheduled when feature work is idle.
- **The map lags main by up to a day.** A regression is still caught by presubmit's ratchet, not by the
  map.
- **`alone` overstates** on the tests rung, as above. The realized-frees record is what corrects it,
  and it needs several closed issues before it means anything.
- **The `calls` edges are from inference in rc2**, per program. Mapping functions to files is new
  work in L5, and a dynamic call is missed.
- **`[deps]` is not everything.** Weak dependencies and extensions are not in the 159 edges. L1
  records them as edges of their own kind, and no rung follows them yet.
