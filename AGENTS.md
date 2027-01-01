# Working in this repository

Verne is Julia's core, written in Rattle and verified as it is built. Read [the spec](docs/SPEC.md)
first: it says what each part claims, and what counts as done.

The plan and the process live in GitHub issues. Start at the pinned entry issue,
[#246](https://github.com/crutcher/verne/issues/246): the epics that order all open work, how work
lands, and how to pick up where the last session stopped (#39 holds the current state).
[The meta-cycle](docs/META_CYCLE.md) maps what is done every time something happens, and what is done
every so often (rechecks, tracker refreshes, parsimony scans, back-ports), with the evidence of each.
How a change lands is [CONTRIBUTING.md](CONTRIBUTING.md); how code, tests, tools and prose are
written is [STYLE.md](STYLE.md).

**An agent arriving cold**, on another machine or as a contributor's agent, starts at
[docs/AGENT_START.md](docs/AGENT_START.md): the doctor, picking a `claim:any` item, the claim
comment, the checks, and the hand-off. **Claim in one call:** on your layer's branch,
`tools/python/schedule.py claim N --layers ... --paths ...` (`--branch` defaults to the current branch,
`--agent` to `$VERNE_AGENT`, else the branch's `<login>/<ref>`).

## Before writing code

Rattle looks like Rust and AnTT looks like Agda or Lean, but neither is, and habits from those give
wrong text. In the Rattle checkout (see [the toolchain page](docs/TOOLCHAIN.md)), read:

| To write | Read |
|---|---|
| Rattle code, contracts or proofs (`.rt`, `specs/`, `proofs/`) | `skills/rattle/SKILL.md`, then `rattle/docs/GUIDE.md` |
| AnTT definitions or proofs (`.antt`) | `skills/antt/SKILL.md` |
| A large or fast program | `skills/rattle/references/large.md` |

Check that `rattle/build/rattle` exists in the Rattle checkout. Building it takes hours.

The `verne` skill (`.claude/skills/verne/SKILL.md`) supplements those two for this repository: a
short core (corrections to the general skills, how to find things, the loop) that points to
references read on demand (`references/`: libraries, proof idioms, tests, checks, workflow). For proofs, [strategies/](strategies/README.md) says which move to make given what a trial says. Then read [the pitfalls page](docs/PITFALLS.md): the mistakes that have cost a rewrite or a build
cycle here, grouped by where they bite. Add one when it costs you a cycle.

## Before writing a utility

Look in [the crate index](crates/README.md) first: its groups list every library. Before proving a general lemma, search for it with `bun tools/typescript/src/lemmas.ts` (by the symbols it states, such as `bun tools/typescript/src/lemmas.ts take ++ get_or`). To find where a name is (a Rattle fn with its contract, goal names and the proofs answering them; a spec or lemma and its users; a refusal code; a builtin), run `bun tools/typescript/src/where.ts NAME` before grepping (#2818). A utility that existed but wasn't found, or one that was misused, is a defect: file it with the `findability` label. Foundation libraries meet [docs/CRATES.md](docs/CRATES.md)'s foundation standard: docs written for agents, grouped by meaning, and tested beyond their proofs.

## Layout

Each crate under `crates/` has:

| Path | Contents |
|---|---|
| `src/` | Code and contracts, in `.rt` files |
| `specs/` | The AnTT definitions that contracts name. This is what a reader trusts. |
| `proofs/` | Proofs, loop invariants and measures |
| `lemmas/` | Proofs that other crates import |
| `fixtures/accept/`, `fixtures/reject/` | Uses of the lemmas that AnTT must accept, and false claims it must refuse (`tools/typescript/src/law_fixtures.ts`, a presubmit stage) |
| `BUILD.bazel` | A `rattle_library` or `rattle_binary`, and a `rattle_test` |

Every crate has a README that meets [docs/CRATES.md](docs/CRATES.md)'s baseline, which presubmit
checks; a foundation library meets its foundation standard too.

An edit reruns its crate's whole theorem check, so keep each crate small enough that an edit's proof
comes back while you wait: split a crate when an edit's reproof passes about 30 seconds
(`bun tools/typescript/src/crate_size.ts --time CRATE`). Time follows the proofs' difficulty more than their length, but
lines are the cheap proxy: presubmit warns past 10,000 lines of code, specs and proofs (#143).

## The loop

1. Write the spec function in `specs/`, then the code and its contract.
2. Run and test before proving, with a `proved = False` target beside the proved one. Its name must
   end in `_unproved`: `tools/shell/presubmit.sh` refuses any other target that skips proofs.
3. `bazel run //crates/GROUP/NAME:NAME.dev` rechecks what changed and prints open goals. Give each loop
   its invariant first.
4. `bazel build //crates/GROUP/NAME` is the verdict. `bazel test //...` runs the tests.

Run each of these, difftest and presubmit through `tools/shell/quiet.sh` (`tools/shell/quiet.sh bazel
build //crates/GROUP/NAME`): it prints only errors, open goals, failures and `did NOT complete`, then one
line with the full log's path. Every line you read is read again on each later call (#2818).

**Memory is shared.** At most the machine's slot count (`~/.cache/verne/bazel-slots/slots`; 3 on the maintainer's machine since 2026-12-30, 2 if unset) Bazel builds run at once on the machine: `tools/bazel`, which bazelisk
runs in place of Bazel, makes the others wait for a slot. A probe of a limit (deep nesting, deep calls,
a large input) runs under `tools/shell/probe.sh`, capped at 1 GB: measure small and extrapolate, never
push a binary to its full stack. Both came after the OOM killer ended a session (2026-12-24).

## A layer's checks, beyond the loop

The coordinator's brief to agents used to carry these. They are here so that every agent, session
and contributor reads the same list (the maintainer, 2026-12-28, #3448: "Solutions should be baked
into the repo, not local memory").

**Run them with one command:** `tools/shell/layer_check.sh --crates GROUP,...` builds and tests the
crates touched (with the conformance tests, the drivers, the cli and the `verne` binary), then runs the static presubmit,
difftest, binary_check and `julia_tests.ts check`, and prints one compact table; the whole logs go
under `build/layer_check/` (#3448; `--plan` lists the steps, `--skip`/`--only` pick them, and
`tools/typescript/src/layer_check.ts`'s header lists the options). Read a log only for a step that
failed. The bullets below say why each step is there, and what the command doesn't cover.

**Run any other check through a judge:** `bun tools/typescript/src/judge.ts NAME` (`worktree`, `pr
N...`, `bazel ARGS`, `static`, `difftest`, `julia_tests`, `binary_check`, `refusals`, `ledger`; the
rules are in `tools/typescript/src/judge_rules.json`, and `--list` names them). Silence means the
check holds; each violation prints a line with its next step, and the whole output goes to
`build/judge/`. A long check runs with run_in_background, then `judge.ts wait ID` gives its verdict in
one call: never `sleep` and `tail` (#3448: agents read and interpreted about 57 tool outputs per
layer by hand). `judge.ts bazel build|test ...` adds `--keep_going`, so every failing target's errors
show at once: fix them all, then rebuild only those targets; `judge.ts layer_check --crates C` prints
only the steps that failed.
- **Changed an error enum, a value variant, or any type a driver matches on** (`IntError`, `Value`,
  `Exception`, ...): also build `//tests/drivers/...`. The difftest drivers match those types, and
  a missing arm otherwise fails the full presubmit late (B89, #2902's `NotBig`).
- **Touched the cli, lowering's loading, or refusals:** build `//crates/verne/cli/verne` (the binary;
  `//crates/verne/cli` is only the library), then run
  `bun tools/typescript/src/binary_check.ts`. Neither the static presubmit nor the Bazel tests run it,
  and a coded refusal must print its `verne dev: exception:` line under `VERNE_DEV=1` (b99a, 2026-12-27).
- **A refused program turning into a wrong answer is a regression.** `julia_tests.ts check` replays
  only the passing and known lines. If a change could reach refused programs (a new feature, a new
  rule), run `bun tools/typescript/src/julia_tests.ts run` on the affected test files and compare
  before handing off.
- **Difftest** a crate with a driver: `bun tools/typescript/src/difftest.ts CRATE --fuzz 2000 --seed 1`,
  under `tools/shell/probe.sh --mem 1G`.
- **Every Julia process runs under `tools/shell/probe.sh --mem 1G`**, not only limit probes: difftest's
  oracle, and above all its shrinking of a differing case (one shrink grew past 5 GB). If a shrink
  needs more, restart the oracle between steps rather than raise the limit.
- **Generated files are renewed by one command:** `bun tools/typescript/src/renew.ts`, after a merge, a
  rebase or a change to what a generator reads, also in the middle of a conflict. Never merge one by hand.
- **Name the generator:** `bun tools/typescript/src/generated.ts --keys GENERATOR`. With none named it
  reruns every keyed generator, Julia ones included (`base_methods.jl` reached 1.67 GB).
- **A layer that adds a conformance program reruns `tests/conformance/regenerate.sh` after each
  rebase,** with each fixup in the layer that adds the program.
- Then `tools/shell/presubmit.sh --static`, and
  `bun tools/typescript/src/proof_ledger.ts --missing --since origin/main` reporting 0.

## Sharing the machine and the repository

- **Address other agents by role, never by id.** The live agents are in one map,
  `scratch/agents.tsv` in the main checkout (`role<TAB>id`; roles such as `coordinator`, `rework`
  (the serial lane, 2026-12-29 to 2026-12-30), `lane-1`, `T1`–`T4`, `tool-1`; `lane-2` retired on 2026-12-29). Resolve the role in the same turn as each message
  (`awk -F'\t' '$1=="ROLE"{print $2}' scratch/agents.tsv`); a role marked `-` has no live agent, so
  message the coordinator. Don't keep ids in briefs, messages or memory: a message to a finished
  agent wakes it into a worktree that may now be someone else's ([META_CYCLE.md](docs/META_CYCLE.md),
  "Concurrency").
- **Stay in your worktree.** Never build in, edit or check out another one. Before switching branches,
  run `git status` and `git reflog -3` to check the worktree is still yours.
- **Never `git stash`:** the stash is shared by every worktree, so a `pop` can apply another agent's
  entry. Commit work in progress on your own branch. **Never `git reset --soft origin/main`** to
  squash: another agent's `git fetch` moves `origin/main` under you
  ([PITFALLS.md](docs/PITFALLS.md)).
- **Force-push only your own branches, only through `bun tools/typescript/src/push.ts`**
  (`--force-with-lease`), after `git log --oneline origin/main..HEAD` shows only your commits. Never
  force-push a PR a merge lane holds in a batch (the `in-batch` label); tell the lane instead.
- **Rows in shared tables** (tools/README.md, crate READMEs, generator lists) go at the place the
  table's order says, never at the end, so parallel layers don't collide.
- **Scratch files get unique names.** The session's scratchpad is shared by every agent: prefix each
  file with your worktree and issue (`pool-09-3247-pr_body.md`), or use `mktemp`. On 2026-12-28 one
  agent's PR body was overwritten by another's, and a PR briefly said it closed the wrong issue.
- **Pace GitHub calls,** about 3 s apart. Every agent shares one account's rate limit; on a limit,
  wait (`handoff.sh` retries by itself).
- **Don't poll with `sleep`, and wait on a job once.** Run long jobs in the background. A judged run:
  `judge.ts wait ID`. Any other job: run it through `quiet.sh`, or end it with `; echo "# exit $?"`
  into a log, then `judge.ts NAME --log FILE --wait` once (#3448: polls and output reads were about
  25 lone turns per layer).
- **Rebase in one call:** `bun tools/typescript/src/restack.ts [--onto BASE] [--check "RULESET
  ARGS"]... [--push]` moves your branch, and the stack's lower branches with it (`--update-refs`), onto
  `origin/main`. It skips lower layers that landed as squash merges, resolves row files, and prints
  only the conflicts left, as three sides: edit those hunks, then `restack.ts --continue` (#3448: a
  rebase took about 18 turns).
- **Never `pkill`;** stop your own processes with `tools/shell/stop.sh`.

## Rules

These are [the spec's rules for every layer](docs/SPEC.md#rules-for-every-layer), in short:

- Never get a pass by weakening a contract, strengthening a `requires`, or adding
  `proved = False`, `unproved` or `axioms` to a shipped target. If a goal stays open, say which and
  why on the issue.
- Code that handles Julia input never panics. Julia errors are values. Every library carries the strongest
  marks it can prove, `#![total]` and `#![never_panics]` at least ([ADR 0004](adr/0004-strongest-marks/README.md)).
- Recursion over input has an explicit depth bound.
- A spec is written to be read. The plain implementation follows it function by function, and a
  faster one takes the same contract text.
- At a boundary with the outside world (the OS, a gap in Rattle's std, a host runtime), prove to a
  proxy interface and reach the real system through one thin host, by inspection and aggressive tests
  ([ADR 0002](adr/0002-prove-to-a-proxy-at-the-boundary/README.md)). Don't stop the proof short of the
  edge, and don't wait on the outside fix.
- Where Rattle's exported surface is too thin (its `#[test]`, its lemma libraries, its std), build our own
  clean library over its machinery and program against that
  ([ADR 0003](adr/0003-build-our-own-surface/README.md)), not a workaround at each call site.
- New tests run on `testkit`'s runner, with checks named for their environment, and climb toward
  `prove_that!` where they can ([ADR 0005](adr/0005-test-environments/README.md)).
- Rattle is read-only for now: a gap that costs a cycle becomes a Rattle note, an `upstream-rattle`
  issue in the ready-to-file form ([ADR 0006](adr/0006-rattle-policy/README.md)).
- Specs prefer standard FP structures, unified locally with `facts`' stack; Haskell is the yardstick,
  not a task ([ADR 0007](adr/0007-fp-alignment-scope/README.md)).
- Fast code (RFC 10, #2922, adopted 2026-12-27) may replace a stretch of a run only by its proved
  result. Host (Rattle) code comes back only as a proved row behind Base's own source. Work that
  retires a builtin or a stand-in cites #2922.
- A new refusal carries a code, `Exception::Refused(N)`, never a bare `Exception::Unsupported`,
  registered in `tests/refusals/registry.tsv` ([tests/refusals/README.md](tests/refusals/README.md),
  #2544). `refusals.ts --check` in the static presubmit fails on an unregistered one.
- Unification is the default, and a special case carries the burden of proof: it must pay for
  itself in utility and velocity above the benefit of the unification, counting the context it
  costs and the cost of manipulating it. Proofs, formality and unified implementations are future
  cost reduction, cheap to reason about at reduced context (the maintainer, 2026-12-25; as a
  velocity investment, [META_CYCLE.md](docs/META_CYCLE.md#pick-choose-the-next-item)).

## Terms

- The `.rt` language is **Rattle**, never "Rust", even where it looks like Rust. Rust's own crates and
  tools are Rust.
- A **Rattle note** is an `upstream-rattle` issue in [ADR 0006](adr/0006-rattle-policy/README.md)'s form.

## Decisions and Julia's bugs

- Decisions that shape the design are recorded in [`adr/`](adr/README.md). Read them before
  changing what they cover.
- A bug found in Julia itself gets an issue labelled `upstream-julia`, with a minimal reproduction,
  to report upstream later. Verne copies Julia's behaviour by default. It may fix a proven bug
  instead, under [ADR 0001](adr/0001-fix-proven-julia-bugs/README.md), which then gets a case file in
  [variants/](variants/README.md).
- We also keep a repaired build of Julia, which isn't published. An issue about that build (a mistake
  in a repair, a decision, a release) is labelled `patched-julia`, never `upstream-julia` as well.
  [PLANNING.md](docs/PLANNING.md#reports-against-julia) has these labels and the `repair:*` ones.

## Machine-only text

Text that no person reads is an optimization surface for tokens and tool calls (the maintainer,
2026-12-28: "Internal reasoning, agent communications, and tool control dialect choices (text which
doesn't appear in human messages or issues) is a valid surface for optimization"; #3412). This text
includes agent-to-agent messages, reports to the coordinator, briefs, tool control and reasoning.
Text a person reads keeps [STYLE.md](STYLE.md)'s prose standards: issues, PR bodies, commit
messages, docs, #39 and #1340, and anything said to the maintainer.

The trial dialect, for messages between agents and to the coordinator:
- **one line per item:** `PR #N head SHA | checks | next | blocked | spill`, with `-` for an empty
  field. For example: `PR #3421 head b56e8375c | static ok | L2-B62 after B106 | - | -`;
- **details go on the issue's state comment** (`state.ts N --post FILE`), and the message points
  there instead of repeating them;
- **filtered tool output:** `tail`, `grep` and `--jq` select the lines needed, and `tools/shell/quiet.sh`
  runs builds and checks, rather than printing whole logs;
- **range reads:** read the lines of a file that matter, not the whole file. To find one item, use
  `bun tools/typescript/src/show.ts NAME... [--in PATH]` (the item and its `file:first-last` range;
  Rattle, AnTT, TypeScript, Python and Markdown headings), and `show.ts --outline FILE` for a long
  file's items without their bodies, before any `cat` or wide `sed -n` (#3448: reading files whole was
  about 29% of agents' context spend). Otherwise an offset and limit, or `sed -n A,Bp`;
- **batched calls:** put independent calls in one turn: several reads, greps and git checks as one
  Bash command, or parallel tool calls in one message, and one script for a sequence of edits. Each
  turn re-reads the whole context (about 190k tokens), and on 2026-12-27/28, 95% of calls were alone
  in their turn (#3448).

The dialect is a trial. Its cost is measured with `pool_report.ts`'s cost per layer (#3412), and
changes to it go in this section.

## Tracking work

GitHub issues are the plan. Each milestone has an epic issue with a task list, and each task is an
issue. How a change lands (picking an issue, a branch never on `main`, stacks, presubmit, merging) is
[CONTRIBUTING.md](CONTRIBUTING.md). Who may move work and how, including the PR labels and another
author's PRs (Handoff and Float), is [FLOW.md](FLOW.md).
The roles an agent can be given (coordinator, merge queue, feature worker) are in [roles/](roles/README.md);
who holds each standing role now is on [#4467](https://github.com/crutcher/verne/issues/4467).

- An agent hands off after two layers with a state comment on its issue, and a successor starts from
  it (#2818): `bun tools/typescript/src/state.ts N --post FILE` posts one, and `state.ts N` prints
  the issue body and the newest one. Read that, not the whole thread.
- A milestone is delivered as one stack of small pull requests, each of which builds and proves on
  its own and closes its issue.
- A later milestone's epic is split into task issues when its turn comes.
- Milestones that add Julia features are `M1`, `M2` and so on. Milestones for tooling (test libraries,
  build, conformance infrastructure) are `T1`, `T2` and so on. Their order relative to each other is
  stated in the epics ("starts after ..."), never by renumbering.
