---
name: verne
description: Supplements the rattle and antt skills for work in this repository (Verne, Julia's core in Rattle). Use with them for any .rt, .antt, proof, test or tooling work here - where the shared libraries and tools are, the patterns that work, and the corrections that cost a build cycle.
---

# Working in Verne

Read the `rattle` and `antt` skills first; this adds what is particular to this repository. Then
[AGENTS.md](../../../AGENTS.md) for the rules, and [docs/PITFALLS.md](../../../docs/PITFALLS.md) for
every mistake that has cost a cycle here. This page is the core: the corrections that cost most, the
loop, and pointers. Read a reference below when its trigger applies, not before.

| Read | When |
|---|---|
| [references/libraries.md](references/libraries.md) | Before writing a helper, lemma, generator, matcher, bench or probe: the table of libraries and tools for each need |
| [references/proofs.md](references/proofs.md) | Writing or repairing a proof: answers by branch, typed steps, catch-alls, `to_vec`/`clone`, `split_first`, zero products, bit patterns |
| [references/tests.md](references/tests.md) | Writing a test: `Env::new().check(…)`, `Recorder`, `assert_that_panics!`, and why `prove_that!` can't see a helper `fn` |
| [references/checks.md](references/checks.md) | Reject fixtures for a false claim, difftest against Julia, laws, mutation runs |
| [references/workflow.md](references/workflow.md) | Issues and decisions, stacks, landing a feature (conformance `unsupported/`), what Verne can't run yet |

## Corrections to the general skills

- **Don't plant bugs** (the maintainer, 2026-12-24: "disable the 'plant an error' mechanic. Just,
  remove that rule."). The general `rattle` skill says to break a body on purpose to see a proof
  fail. In verne that rule is overridden: it cost a build per plant. The build, the tests, the
  difftests and presubmit are the checks, so don't list plants under "Checked:". `plant.ts` stays as
  an optional tool, and the READMEs' records of past plants stay.
- **Enum variants are bare in clauses:** `types.Below`, even when the enum is inside a module (its
  type is then `compare-Side`, but the variant is still `types.Below`).
- **`from` and `mod` lines go in a file's header**, above every declaration. In `proofs/Lib.antt` the
  header is the `ThisTarget` import, then `mod proofs ⦃this_target : ThisTarget⦄ where`, then the
  rest. Never append an import at the end of a file.
- **Implicit arguments are given by name:** `mul-div-mul_right {m = c} n k pos`.
- **A variable named after an imported constructor is a pattern** (`pos`, `zero`, `true`): call it
  `nz`, `none`.
- **Out-of-range casts and shifts are goals, not wraps**: `w as i64`, `1u64 << k` for `k ≥ 64`,
  `u128` sums. In tests, `checked_add`; for a minimum, `-MAX - 1`.
- **Another crate can't import a crate's `proofs/`.** Shared lemmas go in `lemmas/` (exported as
  `Rattle.CRATE.specs.Lemmas.*`, listed in `specs/Lemmas.antt`, with `pub mod Lemmas` in the header
  of `specs/Lib.antt`).
- **`×` is flat** (spill 030, 29 build cycles): `(a, b, c)` is one triple, projected `.0 .1 .2`,
  never nested pairs. A record of facts is the same.
- **Look a library name up before importing it** (spill 003): `bun tools/typescript/src/lemmas.ts --name NAME`.
  `native.Nat` mixes `mul_assoc` with `mul-pos`; constructors are `Some`/`None` in code and
  `some`/`none` in specs; `◌×◌` and `tt` are built in, so importing them is an error.
- **Generated names** (spill 027): a struct `Token` in module `token` is `token-Token` in
  `Rattle.CRATE.types`; a function `f` of module `m` is `m-f` in goal names (`m-f-returns-goal`), and
  its loop invariants are `m-f` in `proofs/Invariants.antt`; a spec helper that isn't `pub` can't be
  named from `crate.needs`. A wrong name in `record { zzz = ⊤; }` lists the real ones.

## Finding things

- **Any name you know** (a fn and its contract, specs, goal names, the proofs answering them; a spec's
  users; a refusal code; a builtin): `bun tools/typescript/src/where.ts NAME` (`--kind`, `--crate`),
  before any grep.
- **A lemma:** `bun tools/typescript/src/lemmas.ts WORDS` (or `--name`); whether a name is taken:
  `lemmas.ts --symbols CRATE WORD`.
- **Every library:** `crates/README.md`; every tool: `tools/README.md`; the full table by need:
  [references/libraries.md](references/libraries.md). A utility that existed but wasn't found is a
  defect: file it with the `findability` label.

## The loop, as it is done here

1. Spec in `specs/`, then code and contract. `tools/shell/quiet.sh bazel run //crates/GROUP/NAME:NAME.dev`
   (add `-- --only PREFIX`) after each edit: `quiet.sh` prints only errors, open goals, failures and
   `did NOT complete`, then a line with the full log's path (#2818). Run `bazel build`, `bazel test`,
   difftest and presubmit through it too.
2. When the output asks for imports ("add `from M use x`") or says a name is declared "further down",
   run `bun tools/typescript/src/fix_dev.ts //crates/GROUP/NAME:NAME` (`--only PREFIX` too): it adds the
   imports, moves each definition above its first use, and reruns until neither is left.
3. To learn a record's fields or a loop's name, give `record { zzz = ⊤; }`: the error lists them.
4. `tools/shell/quiet.sh bazel build //crates/GROUP/NAME` is the verdict: it shows any `did NOT complete`.
5. **A file left out of the build passes silently:** a new `proofs/NAME.antt` needs its `pub mod NAME`
   in `proofs/Lib.antt`.
6. Then the layer's checks, in one command: `tools/shell/layer_check.sh --crates GROUP,...` (one
   table; logs under `build/layer_check/`; [AGENTS.md](../../../AGENTS.md#a-layers-checks-beyond-the-loop)
   says what each step guards). Any other check through `bun tools/typescript/src/judge.ts NAME`:
   silent when it holds, a next step per violation; a long one in the background, then `judge.ts wait
   ID`, never `sleep`-and-`tail`; `judge.ts bazel build ...` keeps going, so fix every failing target
   at once. Rebase with `bun tools/typescript/src/restack.ts`, which prints only the conflicts left.
   Fixtures, laws and mutation runs: [references/checks.md](references/checks.md).

## Rules that cost a cycle when missed

- **Never `git checkout FILE`** to undo an experiment: it throws away uncommitted work (a hook,
  `tools/shell/guard_restore.sh`, refuses it over uncommitted changes). To keep a false claim, use a
  reject fixture ([references/checks.md](references/checks.md)).
- **Before committing, `tools/shell/presubmit.sh --static`** (about ten seconds): the READMEs'
  baseline, ledgers, tools' tests, spec tools, ADR cases and generated files. Twelve full presubmits
  failed late on rules like these.
- To stop a runaway process, `tools/shell/stop.sh NAME` (or `-f PATTERN`), never `pkill -f`, which
  kills the shell that runs it.
- **Spend fewer tokens** (#2818): put independent calls in one turn (one Bash command for several
  reads, greps and git checks, or parallel calls in one message: each turn re-reads the whole
  context), read one item with `bun tools/typescript/src/show.ts NAME [--in PATH]` or a file's shape
  with `show.ts --outline FILE` before reading it whole (#3448), read line ranges, filter output, and
  hand off after two layers with a state comment: `bun tools/typescript/src/state.ts N --post FILE`. Orient on an issue with `state.ts N` (its body and newest state comment), not the
  thread.
- Commit messages and PR bodies say what changed and how it was checked. When a mistake costs you a
  cycle, add it to `docs/PITFALLS.md`.

## Failure words

- **"ran out of room"** (exit 133) is a stack overflow: a larger `Value` or `Exception` variant, or a
  deep recursion on a test thread's 8 MB. Box the new variant's payload (docs/PITFALLS.md).
