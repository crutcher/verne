# Toolchain

Verne is built by the Rattle compiler, which has no binary release and has to be bootstrapped from
source. Rattle supports x86-64 Linux only.

## The pinned Rattle

| | |
|---|---|
| Repository | https://github.com/anthropics/rattle |
| Commit | `3237c1496bb7566637d2bacf51c67d8c984d4e56` |
| Bazel | 9.3.1 (through Bazelisk, from `.bazelversion`) |

Move the pin only in a pull request of its own, since a new compiler can rename goals and break
proofs.

## Building Rattle

Follow [Rattle's instructions](https://github.com/anthropics/rattle/blob/main/rattle/README.md#building-from-source).
In short:

```sh
git clone https://github.com/anthropics/rattle ../rattle
cd ../rattle && git checkout 3237c1496bb7566637d2bacf51c67d8c984d4e56
(cd antt && rustup target add x86_64-unknown-linux-musl)
(cd rattle && ./bootstrap.sh)
```

Rattle's README gives four to six hours on 12 cores, and asks for 32 GiB of memory. The result is
`../rattle/rattle/build/rattle`. On the development machine it took 2 h 8 min on 128 cores, and its
SHA-256 is `f33002fbf311d44a0c1d4df229dbcbed5bdb06e401a992fb12f615fdc35747e0`: the bootstrap is
reproducible, so a compiler built anywhere at the pin should have this hash (#6).

The bootstrap also leaves AnTT's own program, `rattle/build/cargo/x86_64-unknown-linux-musl/release/antt`.
`tools/shell/spec_check.sh` and the law fixtures (`tools/typescript/src/law_fixtures.ts`) run it, so presubmit
fails without it. If `build/rattle` was downloaded, that file is missing. The bootstrap's first step builds it
alone, with the Rust target added above:

```sh
(cd ../rattle/rattle && bash -euc 'source bootstrap/steps.sh; build_antt')
```

## Pointing Verne at it

`MODULE.bazel` expects the checkout beside this one, at `../rattle`. For a checkout elsewhere, such
as from a git worktree, put the path in `user.bazelrc`, which git ignores:

```
common --override_module=rattle=/absolute/path/to/rattle/rattle
```

If your `~/.bazelrc` uses a config that this repository doesn't define, such as
`build --config=remote`, define it in `user.bazelrc` too, for example as
`build:remote --show_timestamps`, or Bazel stops with "Config value 'remote' is not defined".

## One cache for all your checkouts

Bazel keeps what it built and proved for each checkout apart, so a new clone or worktree proves
everything again. A shared disk cache avoids that. Put this in your `~/.bazelrc`:

```
build --disk_cache=~/.cache/bazel-disk
build --guard_against_concurrent_changes=full
build --experimental_disk_cache_gc_max_size=80G
build --experimental_disk_cache_gc_idle_delay=1m
```

With it, a build of `//crates/verne/cli/verne:verne` in a second checkout of the same commit took 11
seconds instead of about ten minutes, with 159 of 164 actions from the cache (on 16 vCPUs, while
other work ran). After a change, Bazel still proves whatever depends on it.

- `--guard_against_concurrent_changes=full` keeps a result out of the cache if one of its sources
  changed while it was being made. By default Bazel looks only at this repository's sources, and not
  at the Rattle checkout beside it.
- Bazel trims the cache to the size given, oldest entries first, once one of its servers has been idle
  for the delay. A `bazel shutdown` right after each build leaves no time for that. One commit of
  Verne takes about 10 GB.
- The cache is trusted: an entry stands for a proof that isn't run again. Share it between your own
  checkouts, not with people whose builds you wouldn't trust. `--disk_cache=`, with no path, builds
  without it.
- Each checkout still has an output base of several GB. Run `bazel clean --expunge` in a worktree
  before you remove it.
- This is in `~/.bazelrc` and not in this repository's `.bazelrc`, since where to keep the cache, and
  how much of it, is for each machine.

## Portable profile

An agent on another machine (a cloud session, another workstation, a contributor's) can claim items
off the Agent Queue, build them and hand them off ([RFC #1459](https://github.com/crutcher/verne/issues/1459)).
It needs less than the coordinator's machine. Run `tools/shell/doctor.sh` first: it reports what the
machine has, then what an agent on it may claim (`--json` gives the same for agents). It exits 1 if a
required tool is missing, and it only reads: it installs and changes nothing.

**Required:**
- **Bazel through Bazelisk,** which reads `.bazelversion` and runs `tools/bazel`, the slot gate. The
  gate's directory, `~/.cache/verne/bazel-slots`, is made on the first build; with no count set
  there, it lets two builds run at once.
- **The Rattle checkout at the pin, with its compiler built:** the path that `MODULE.bazel`'s
  `local_path_override` names (`../rattle/rattle`), or the `--override_module` line in `user.bazelrc`
  above. `presubmit.sh` refuses a checkout off the pin, even with `--static`.
- **`bun`,** for the TypeScript tools, and **Python 3.12 or later** for the rest; `flock`, for the
  gate.

**Optional.** Without some of these, an agent may claim less:

| Tool | For | Without it |
|---|---|---|
| Julia 1.14.0-rc2 (`tools/reference_julia`), run as `julia -O1 --startup-file=no` (`tools/reference_julia_flags`), found as `julia_probe.sh` finds it (`julia`, or juliaup's `julia +VERSION`; `$JULIA` overrides) | difftests, conformance, the Julia generators | no items whose acceptance compares with Julia (difftests, conformance) |
| `systemd-run --user`, with the memory controller | `probe.sh`'s memory caps | no limit probes |
| `gh` | `schedule.py`'s claims, `handoff.sh`, pull requests | the claim comment and the PR made on GitHub by hand |
| kache | speed only, for Rust builds such as Rattle's bootstrap | nothing |

An agent off this machine claims only what its labels allow (`claim:any` for contributors' agents,
also `claim:maintainer` for the maintainer's), never `claim:local`, and never one that the doctor's
`except:` lines rule out.

**Checks before the hand-off.** A portable agent runs what is below the full presubmit:
`tools/shell/presubmit.sh --static`, the builds (with proofs) and tests of the crates it changes,
and, with the reference Julia, their difftests. **The full presubmit and the merge stay with the
coordinator** ([FLOW.md](../FLOW.md)), so a portable machine needn't have what only they need: the
reference Julia first on the path as the binary itself (not the juliaup launcher), every crate built
and proved at once (`bazel build //...`, many GB per build), every crate's 5000-case difftests under
`probe.sh`'s caps, the conformance programs regenerated and compared with Julia, and the checks of the
built `verne` binary (a long file, and the conformance programs run as `verne FILE`).

## Memory for proofs

When a large crate changes, keep an execution log of the build (#3451).
Use the same options for the build and the query. For example, run

```sh
mkdir -p build
bazel build --execution_log_json_file=build/actions.json --jobs=4 \
  //crates/verne/eval //crates/verne/eval/tests:eval_tests_test
bazel aquery 'mnemonic("RattleTheorem", set(//crates/verne/eval:all //crates/verne/eval/tests:all))' > build/actions.txt
bun tools/typescript/src/proof_memory.ts build/actions.json build/actions.txt
```

The log can be large. It includes paths and environment values. Keep it local.
Bazel's Linux process wrapper records the maximum resident set size. In
`--execution_log_json_file` each local action has `metrics.measuredMemoryPeakBytes`.
A build event or a timing profile alone does not give that number. The query
gives `resources:memory`. Either file can name two actions with the same label,
so the report matches their output paths. With just the log it prints peaks.

The report rounds peaks up to MiB. It marks a reservation more than a fifth
from the measured peak for review. Failed actions, cache hits and missing
measurements cannot supply a new size. Leave the cache in place. Look again
on the next edit, after growth or a compiler change.

Use the largest recent peak of the crate and both test theorems, and a tenth
more for growth, to set `proof_megabytes` on the library. Recheck the query and the next run. The
setting is a floor. Rattle applies it to all proof steps on an ordinary
crate. For a large crate, the contracts and typing steps have their own
sizes and the theorem uses four threads instead of twelve. Compare peaks
at the same thread count.

These reservations apply within one Bazel invocation. They do not cap a
process or coordinate separate builds. The machine's build slots still matter.
Unless told otherwise, each build hands out two thirds of the machine's memory,
so two builds may plan for more than there is. Where two run side by side, put
`build --local_resources=memory=HOST_RAM*.4` in `~/.bazelrc`. On 32 GB that
still leaves room for the largest reservation, 10,000 MB.

## What a pool day costs

Measured over the first day run by a coordinator with a pool of agent worktrees, 2026-12-24 19:17Z
to 2026-12-25 09:36Z (#1720), from the session transcripts, the batch presubmit logs and GitHub's
timelines. 101 agent runs did 70.2 agent-hours in 14.3 hours; 143 pull requests merged in 22 batches.
Read these before changing the gate, the presubmit queue or the pool's size.

**The build gate is not a cost.** Of 1,654 foreground `bazel build`, `test` and `run` calls, 32
waited for a slot, for half an hour in all. The count follows the machine's memory
(`tools/shell/bazel_slots.sh`), and the log showed three builds at once at times. Raising it would
buy nothing; the 2026-12-24 out-of-memory stop is what it prevents.

**Builds are a quarter of an agent's time.** 17.7 agent-hours were foreground Bazel calls, with a
median of 14 seconds: 1,113 calls under 30 seconds (2.9 h), 434 from 30 seconds to 2 minutes (7.3 h)
and 107 longer (7.5 h). `.dev` rechecks were another 2,016 calls and 4.3 hours. The long calls are
the large crates' whole theorem checks: `types` was the largest named target, so the size of a crate
is paid here, on every edit (#795).

**The batch presubmit queue.** The coordinator tests a batch of handed-off layers at one head, in
the snapshot checkout (`tools/shell/presubmit_snapshot.sh`), then merges that exact tree.

| | |
|---|---|
| Batch runs | 35, of 4 to 16 minutes each from the first build step, by how much the batch changed |
| Failed | 6 (17%) |
| Hand-off to merge, per pull request | median 0.95 h, 90th percentile 3.7 h, longest 5.9 h |
| Queue delay from the failures | about 110 minutes in all |

Every failure was two layers that each passed alone and broke together. None was a flaky test, and
none a layer that was broken when handed off:
- a proof whose goal changed shape under a concurrent edit to the same lemma file (`types`);
- a test pinned to a refusal that another layer had lifted (`lower`);
- a program added under `tests/conformance/unsupported/` that Julia itself doesn't run cleanly
  (twice);
- the same name imported by two layers (`builtin_supers`);
- a new `Value` variant that another layer's `match` didn't cover, and a generated table stale
  after another layer added declarations.

An agent's own checks can't find these. The batch presubmit does, so the cost is the time a batch
waits for the repair, and it grows with the number of layers in flight in one crate.

**The mutant sample failed batches that weren't at fault** (later on 12-25, #2014). B30 and B31
failed at the last stage, 20 and 27 minutes in, on survivors in `bigint`, and nothing merged for
over an hour. The sample took a batch's crates from its diff since the merge base with `main`, and
squash merges leave that base behind: every layer `main` had landed since counted as the batch's,
31 crates where B31 changed 5. The merge queue's workaround was to refuse a batch not rebased onto
today's `main`. Since #2014:
- the sample, and `--smoke`'s list of what changed, take the head's own files: those that differ
  from `main`'s tree and also changed since the merge base (`lib/mutants.ts`'s `changedPaths`). A replay
  of B31's head against its base picks no `bigint`. B30 did change `bigint`'s directory (#1715 moved
  its laws into `bigint_testing`, a nested library with no record yet, so it counts as `bigint`);
- a survivor that `main` has too, in a file the batch leaves as it is, with no spec, record, BUILD
  file or test of the crate changed, is reported for the merge coordinator to file or record, and
  doesn't fail the batch;
- the sample runs first of the Bazel stages, before the build: on B30's and B31's logs, about 8 and
  11 minutes sooner.

**Merge conflicts are mostly in files where every layer adds a row.** About 150 conflicted files
came up across rebases and batches, in 77 distinct files. The most frequent:

| File | Conflicts |
|---|---|
| `tools/python/difftest.py` | 15 |
| `tools/README.md` | 12 |
| `crates/verne/eval/README.md` | 11 |
| `crates/verne/eval/PROOFS.md` | 5 |
| `crates/verne/lower/README.md`, `eval/specs/Builtins.antt`, `eval/proofs/Invariants.antt` | 4 each |
| `tests/difftest/*/regressions.txt` | 6 over four files |

By crate: `eval` 41, `tools/python` 16, `types` 15, `lower` 14, `tools/README.md` 12. Index tables,
ledgers and regression lists are over half of it; both sides are nearly always kept. Taking Handoff,
porting Float forward, rebasing and merging took 7.6 agent-hours and 5.7 coordinator-hours, a sixth
of the day.

**Idle worktrees cost more than anything above.** Thirteen worktrees were busy 38% of the time
(67.5 of 177 worktree-hours). From 21:10Z to 02:35Z about one agent ran: the coordinator was working
the Handoff backlog itself, and one question to the maintainer held the session for 129 minutes.
That is about 40 agent-hours not used, more than builds and integration together. Questions now go
to `decision` issues and work goes on ([META_CYCLE.md](META_CYCLE.md)); the other half of the fix is
a Ready queue deep enough that every free worktree has an item (plan step 4 made one).

**Waiting on a background job by `sleep`.** 118 calls slept 7.6 hours, 6.1 of them polling a log,
mostly a recorded mutant run. It costs little compute but holds a worktree. Run the job in the
background and take the notification, or hand the wait to the coordinator.

**Context is the compute.** The day's agents wrote 20.8 M tokens and read 4.0 billion from the
prompt cache. A long feature run made 250 to 450 tool calls and re-read 100 to 160 M tokens. Shorter
runs on narrower layers cost less per layer; so does output piped through `tail` or `grep`.

**GitHub's rate limit** produced 8 errors all day, with calls paced 3 seconds apart. It is not a
cost at this pool size.

## Commands

```sh
bazel build //...                          # build and prove everything
bazel run //crates/verne/lexer:lexer.dev        # recheck only what changed, without a verdict
bazel test //...                           # unit and conformance tests
tools/shell/presubmit.sh                         # everything above, before a pull request is merged
```
