# The conformance corpus: units, a ladder, a fan-out map, rebuilt incrementally

The issue is #4010. This page is a design: nothing in it is built yet. Its layers are #4010's
sub-issues, and its open decisions are on #4010 under the `decision` label (D1 to D6 below).

> "We want to design a conformance corpus. Right now, that includes Base and stdlib, but we'll want to
> add additional libs (and their transitive deps). The analysis of 'parsable > lowerable > equivalent
> execution of unittests', and the dep/dependency fanout map over the corpus is a strong induction for
> ordering our work plans, but we only want to rebuild that map incrementally." (the maintainer,
> 2026-12-30)

**The design in one paragraph.** The corpus is a locked list of *units* (libraries, their source
files, their test files), each with a source identity and its dependencies. Each unit climbs a
*ladder* of rungs (parse, lower, load, tests), and each rung's verdict is stored under a key made of
every input the measurement read. One tool, `corpus.ts`, measures only the keys the store lacks,
writes one data file for the console and one ranking for the planner, and replaces the inventory and
julia_tests commands that do these jobs separately today.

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
| `pkg:` (later, #3829) | a registry package | name, UUID, version and the registry's `git-tree-sha1` |

**The lock.** `tests/conformance/corpus/roots.tsv` names the roots (today: `base`, `stdlib`).
`corpus.ts units` resolves them into `build/corpus/units.json`: every unit, its hash and its
dependencies. It is the corpus's `Manifest.toml`. Nothing else in the tool reads a source tree
directly, so a new kind of root changes only the resolver.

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
| `build` | the Verne commit and the stage's identity it was measured on, and the date |
| `key` | the cache key (below), so `corpus.ts why UNIT` can say which part changed |

| Rung | Unit | Measured by | Passes when | Blockers come from |
|---|---|---|---|---|
| **parse** | `file`, `test` | `syntax_driver_unproved validate` on the file's bytes | no error token | the first error and its place |
| **lower** | `file` | `lower_driver_unproved ir`, one session a file, each statement in its library's module | every statement lowers | the refusal code; the detectors' gaps (`lib/inventory.ts`), which name every gap a statement holds, not only the first |
| **load** | `library` | `stdlib_reach.ts`'s cut search on the built `verne`: how many statements of the module body run before the first stop | `using P` runs its whole top level | the stop the development mode names (`lib/verne_dev.ts`) |
| **tests** | `test` | each extracted program on Verne by both evaluators, against rc2's answer from the store | every extracted program agrees | the refusal code, the name Verne lacks, `load:P`; a known difference's issue |

**The reference is rc2 on every rung.** The splits are rc2's parser's, the expected output is rc2's,
and a rung's key holds which Julia gave them.

**Two things the data forces, which are decisions:**
- **Accepting is weaker than agreeing (D1).** The parse rung today means "no error token", and the
  lower rung "no refusal". Neither says Verne's tree or lowered code is rc2's. The comparators exist
  for small programs (difftest's `syntax` and `lower` drivers) and have not been run on whole files.
  The design stores a second verdict per rung, `agrees`, empty until a comparator covers the unit.
- **The ladder is not monotone today (D2).** 43 test files have programs that agree, while 6 of
  Base's 200 files lower in full: the tests run on Verne's own builtins, not on Base's lowered
  source. So each rung is stored as measured, and a second flag is derived: a rung is **grounded**
  when the unit passes the rungs below it and its dependencies are grounded at this rung. The
  measured rungs colour the console. The grounded ones are the induction.

**Load is a rung of its own (D3).** The maintainer's ladder has three rungs and #3829's has load,
lower and tests. `stdlib_reach.ts` already measures load, and it is what gates a package's tests, so
the data keeps it as a rung on `library` units, between lower and tests.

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

This is #2551's `rank` with units for programs and all four rungs as sources of blockers. Blockers
join into issues by `tests/refusals/registry.tsv` and `tests/conformance/julia_tests/blockers.tsv`,
as now. A blocker with no issue is listed for the feature-order review to file.

**What the weight cannot know.** A run stops at its first refusal, so `alone` on the tests rung means
"alone among the blockers seen". Lifting a blocker often shows the next one. The tool therefore
records what each closed issue did free (`corpus.ts diff` of the maps before and after), and the
ratio of freed to predicted is the planner's discount. It starts as a guess.

**Feeding the planner.** `docs/PLANNING.md`'s pass 1 is unchanged: a blocker is not a hard
dependency of anything. Pass 2 gains one weak edge, the **corpus pull** (D5): an issue is pulled
forward by `hours_per_doubling × log2(unblocks × realization / floor_items)`, capped, with the
weights in `docs/weak_edges.json` under `"corpus"`. A blocker already inherits its dependents' pull,
so an issue that a high-weight issue is blocked by moves with it. `plan.ts` reads the ranking file.
The feature-order review keeps its part: it files issues for unowned blockers and checks the order
the edge produced.

## Incremental rebuild

**The rule is `lib/reuse.ts`'s:** a key names every input the measurement read, built from bytes, and
a verdict is stored under its key. The store differs from today's in one way: it keeps every
verdict, not only passes, since a refusal is a result here.

### The stages of a Verne build

A rung depends on a *stage*: the binary that measures it. The stages' crate closures were read from
the `BUILD.bazel` files (run-time `deps`, not `test_deps`):

| Stage | Binary | Closure | Commits that change it |
|---|---|---|--:|
| parse | `syntax_driver_unproved` | 9 crates: `lexer`, `syntax`, `semantics`, `unicode`, `utf8`, `nat`, `facts`, `show` and the driver | 5 of 400 |
| lower | `lower_driver_unproved` | 23 crates, `eval` and `cli` among them | 246 of 400 |
| run | `verne` | the same 22 crates, with the `verne` binary's crate in place of the driver | 246 of 400 |

The counts are main's last 400 commits (2026-12-27 to 2026-12-30), counting a commit when it edits
a closure crate's `src/` (not its tests) or `BUILD.bazel`. 154 commits (39%) change no stage: they
edit proofs, specs, docs, tools or tests.

**A stage has two identities:**
- its **fingerprint**: the git tree ids of `src/` and `BUILD.bazel` over the closure, with the Rattle
  pin and the build mode. It is known before any build. If no stage's fingerprint is new, nothing is
  built and nothing is measured.
- its **digest**: the SHA-256 of the built binary, as `inventory.ts` takes it now. This is the key's
  part. The store remembers fingerprint → digest, so a second worktree at the same sources reuses
  the first one's verdicts without building.

### The key of each rung

| Rung | Key parts |
|---|---|
| parse | the file's hash; the parse stage's digest |
| lower | the file's hash; the splitter (`tools/julia/` script hash and the Julia commit); the module it lowers in; the lower stage's digest |
| load | the library's tree hash; each required library's load verdict; the run stage's digest |
| tests, per program | the program's hash; the evaluator; the run stage's digest; the load verdict of each library its `using` lines name |
| extraction, per test file | the file's hash; its helper files' hashes; the extractor's tree hash (`lib/julia_tests*.ts`); the exports' key |
| rc2's answer, the call graph | the program's hash; which Julia (kept as built: `julia-tests/`, `julia-tests-calls/`) |
| fan-out and ranking | the lock's hash; the hash of every verdict read |

**A dependency's verdict is a key part, not its source.** A package's tests are re-measured when a
library they load changes its load verdict, not when that library's code changes without effect.
While a required library doesn't load, its dependents' tests are `blocked` with that unit as the
blocker and are not run: 2,955 stdlib programs are run today to learn that their package doesn't
load.

### Invalidation

| What changed | What is measured again |
|---|---|
| a proof, a spec, a doc, a tool outside the extractor (39% of commits) | nothing, and no binary is needed |
| the parser's closure | parse, for every file; lower and tests too, since the other stages contain it |
| lowering or eval (61% of commits) | lower, load and tests go **stale** for every unit (see below) |
| the extractor | extraction for every test file; then only programs whose bytes changed |
| one test file or one source file | that unit, then its dependents only if its verdict changed |
| the reference Julia | everything: every hash and every expected answer has Julia in its key |
| the lock (a unit added) | the new units; fan-out and ranking |

**Stale is not gone.** When a stage's digest changes, the verdicts under the old digest stay in the
map, each with the build it was measured on and `stale: true`. A refresh then measures stale units
in this order, inside a time budget:
1. units whose source changed;
2. the expected-pass set and the known differences (`julia_tests.ts check`'s ratchet, which is a
   gate and is never skipped);
3. the rest, by fan-out weight, oldest measurement first among equals.

What the budget doesn't reach stays stale and is first in line next time. The console shows a
unit's age from `build`.

**What this design cannot save, and the premise to recheck (D6).** #4010 asks that "a lowering-only
change doesn't rerun every unit's tests". By keys that name every input, it must rerun them: a test
program runs through the lowerer, and the lower driver's closure is the binary's own (it holds `eval` and `cli`), so the lower and run
stages change together in every one of the 246 commits. Only the parse rung is isolated by stage.
Three ways forward are in D6. The one this page recommends: after #1693 makes lowering a pass with
its own output, key a program's run on the digest of its lowered code, so that a lowering change
which leaves a program's code alone reuses its verdict. Until then the tool records that digest as
evidence where a driver prints it, so the reuse rate is known before anything depends on it.

**Which rungs get a budget (D4).** The tests rung costs 286 s today and is a regression gate (a
refusal that turns into a wrong answer), so it stays complete on each batch the merge queue tests.
The lower rung costs about 40 minutes, so it gets the budget. The parse rung needs neither.

### Where the cache lives

| Path | Holds | Shared |
|---|---|---|
| `build/reuse/corpus/` (the reuse store, beside the clone's `.git`; git-ignored) | the verdicts by key, and fingerprint → digest, in one SQLite file (`bun:sqlite`) | by every worktree |
| `build/corpus/` (git-ignored) | the lock, fetched sources, the assembled map and ranking, logs | one worktree |
| `docs/design/corpus.json`, `docs/design/corpus-rank.tsv` | the two outputs, committed by the merge queue with each batch, as the tests' export is now | main |

One file, not a file per entry: `julia-tests/` spends 2.6 GB on 166,356 small answers.

**A full rebuild is by hand:** `corpus.ts measure --full` ignores the store's verdicts (never Julia's
answers) and measures every unit. It is also the audit: any verdict it changes for a unit the store
called fresh is a key that missed an input, printed as a defect. `PRESUBMIT_FRESH=1` implies it.

## Packages, later (#3829)

Base and the stdlibs are the corpus's first roots, and nothing above is particular to them. A package
joins by a line in `roots.tsv`: its name and version. The resolver then:
- reads the registry at a pinned commit for the package's tree hash and its `[deps]`, and adds every
  transitive dependency as a `library` unit, so the lock holds the closure;
- fetches each tree into `build/corpus/src/` by its hash, once. A measurement never uses the network;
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
 "stages": {"parse": {"verne": "512e0a1c5", "digest": "…"}, "lower": {}, "run": {}},
 "blockers": [{"id": "R2500", "name": "eval.eval.base_value.export", "issues": [101, 30, 2748]}],
 "roots": [{"id": "base", "name": "Base", "module": "Base", "weight": 1}],
 "units": [{"id": "base:base/int.jl", "kind": "file", "root": "base", "group": "base/",
   "hash": "…", "deps": ["base:base/boot.jl"], "fanout": {"units": 212, "items": 9120},
   "rungs": {
     "parse": {"verdict": "pass", "items": [1, 1], "build": "512e0a1c5", "measured": "2026-12-30"},
     "lower": {"verdict": "partial", "items": [139, 180], "blockers": [[0, 23]], "build": "e469089d0",
               "stale": true, "grounded": false},
     "tests": {"verdict": "partial", "items": [41, 97], "of": ["base:test/int.jl"],
               "counts": {"agree": 41, "refused": 55, "known": 1}}}}]}
```

It is generic over units: a row has a kind, a root, a group and its rungs, and nothing names Base.
The redesigned console's `ladder: [load rung, tests rung]` is computed from a unit's `parse`, `lower`
and `tests` items, which are the numbers it reads from the two exports today. During the migration
`corpus.ts map --legacy` also writes the two old exports, byte for byte, so the console's reader and
this tool need not change in the same layer.

**For the planner, `docs/design/corpus-rank.tsv`:** one row an issue (and one a blocker with no
issue), with `stops`, `alone`, `unblocks`, `potential`, `step`, `frees`, the units and items per
rung, and an example unit. `plan.ts` reads it for the corpus pull. `builtins_rank.ts` keeps reading
the stand-ins' rows, which move here from `standins.tsv`.

## Migration: one tool

`bun tools/typescript/src/corpus.ts`, with `units`, `measure [--rung R] [--budget S] [--full]
[UNIT...]`, `check`, `map`, `rank`, `diff A B` and `why UNIT`.

| Today | Becomes |
|---|---|
| `lib/inventory.ts` (the split, the detectors, the gaps), `lib/julia_tests.ts` (extraction), `lib/julia_calls.ts` (the call graph), `lib/julia_tests_narrow.ts`, `lib/reuse.ts`, `lib/verne_dev.ts` | **kept** as libraries the tool calls |
| `passing.txt`, `known_differences.txt`, `files.txt`, `areas.tsv`, `blockers.tsv`, `tests/refusals/registry.tsv` | **kept**; `files.txt` becomes the lock's list of test units |
| `inventory.ts sources`, `split`, `measure`, `all`; `julia_tests.ts run`, `check`, `extract`, `survey`; `stdlib_reach.ts` | **unified** into `corpus.ts units` and `measure`, on the store |
| `inventory.ts coverage`, `julia_tests.ts coverage`, the two exports | **unified** into `corpus.ts map` and `corpus.json`; the exports are retired after the console reads it |
| `julia_tests.ts rank`, `rank.tsv`, `rank_issues.tsv`, `order.tsv`, the inventory pages' gap tables | **unified** into `corpus.ts rank` and `corpus-rank.tsv` |
| `julia_tests.ts diff` | **unified** into `corpus.ts diff`, over any rung |
| `inventory_refresh.ts` | **retired**: a change of reference is an ordinary invalidation |
| `inventory.ts analyze`, and the tables in `base-inventory.md` and `stdlib-inventory.md` | **retired** as hand-kept tables. The pages keep what the numbers mean and link to the console |
| `check_coverage.ts` | **untouched**: another subject |

The old commands stay as thin calls into the new tool until the last layer removes them, so
presubmit, `layer_check.sh` and `judge.ts julia_tests` keep working through the stack.

**The layers** (sub-issues of #4010, 36 hours in 15 layers, on the schedule's estimate scale):

| | Issue | Layer | Hours | Layers | After |
|---|---|---|--:|--:|---|
| L1 | #4020 | The lock: `roots.tsv`, `corpus.ts units`, unit ids, hashes, the `requires` and `includes` edges | 4 | 1 | |
| L2 | #4021 | The verdict store and the stages: keys, fingerprint and digest, `why` | 4 | 2 | L1 |
| L3 | #4022 | The parse and lower rungs on the store, with the budget and its order | 4 | 2 | L2 |
| L4 | #4023 | The load and tests rungs on the store: extraction keyed by file, the ratchet, blocking by a dependency's verdict | 8 | 4 | L2 |
| L5 | #4024 | The graph, fan-out and the unified ranking; `diff` and the realized-frees record | 4 | 2 | L3, L4 |
| L6 | #4026 | `corpus.json`, the legacy exports, and the console's reader | 4 | 1 | L4 |
| L7 | #4027 | The planner's corpus pull: `plan.ts`, `weak_edges.json`, PLANNING and META_CYCLE (after D5) | 2 | 1 | L5 |
| L8 | #4028 | Presubmit and the merge queue run `corpus.ts`; `--full` as the audit | 4 | 1 | L6 |
| L9 | #4029 | The old commands, exports and tables retired; `tools/README.md` | 2 | 1 | L8 |

## Decisions

Each is on #4010 with its options. The recommendation is first.

| | Question | Recommended |
|---|---|---|
| D1 | Does a rung mean Verne accepts the unit, or agrees with rc2 on it? | Accepts, with `agrees` stored beside it and required later, rung by rung |
| D2 | Is the ladder strict? | Store each rung as measured, derive `grounded`, and rank by grounded |
| D3 | Is load a rung? | Yes, on libraries, between lower and tests |
| D4 | What is measured again on each batch? | Tests in full, lower inside a budget by weight, parse on change |
| D5 | Does the ranking move the plan by itself? | Yes, as a capped weak edge of pass 2, with the review checking it |
| D6 | "A lowering-only change doesn't rerun every unit's tests" cannot hold by exact keys today. Which way? | Record lowered-code digests now, and key runs on them once #1693 separates the pass |

## Risks

- **The saving is smaller than "incremental" suggests.** 61% of commits change the lower and run
  stages together, and for those the cost is bounded by the budget, not avoided. The sure savings are
  the 39% that change no stage, the keyed extraction and splits, and the tests not run behind a
  library that doesn't load.
- **`alone` overstates** on the tests rung, as above. The realized-frees record is what corrects it,
  and it needs several closed issues before it means anything.
- **The `calls` edges are from inference in rc2**, per program. Mapping functions to files is new
  work in L5, and a dynamic call is missed.
- **`[deps]` is not everything.** Weak dependencies and extensions are not in the 159 edges. L1
  records them as edges of their own kind, and no rung follows them yet.
