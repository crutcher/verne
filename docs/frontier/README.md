# Verne's research frontier: scratch proposals

> **On `main` since 2026-12-25, as the record** (#1891, the maintainer's answer 1). This folder was
> the shared base of the RFC branches (`rfc/base`). It now lives on `main`, so the design pages can cite
> it by path. Each adopted RFC's own folder joins it here (RFC 08, RFC 09). Its text is kept as written:
> it describes `main` as of 2026-12-23, and its decisions now live in ADRs and issues, which win where
> they differ.

*Scratch branch `scratch/frontier`, 2026-12-23, against `main` at `7f00e9a`. Nothing here is decided.
AGENTS.md says plans live in issues, not files, so each proposal that survives review becomes an issue,
an ADR or a SPEC.md amendment, and this folder is deleted.*

## What this is

A study of what will bite Verne *much further out*: decisions being made now, or soon, that will be
expensive to undo, and places where the literature has an answer (or shows there is none). Nine Sonnet
research agents each took one area. Each read the repo, the prior spikes (#344, #102, #103), Julia
1.14.0-rc1's source, the Rattle checkout and the literature, and probed the reference Julia and the
built `verne` binary. Their reports are in [research/](research/), as written. The eleven proposals in
[rfcs/](rfcs/) synthesise them; overlapping findings were merged and conflicts settled.

**What was rechecked** for the proposals, by reading the code or rerunning the probe:

- `run_callee` gives callees a fresh `Machine`;
- `Agree` requires equal processes;
- `unsupported` and `exhausted` are `Exception`s, and `eval zero` throws `stack_overflow`;
- the five `⊥` cases in `Supp`, and SPEC.md:156's stale sentence;
- `FUEL = 1000000`, and type names looked up before builtin names;
- on 1.14.0-rc1: the intransitive `<:` triple, a fourth method turning `Int64[]` into `Any[]`,
  `accumulate`'s `Union` element type, symbol-keyed `Dict` order, `Char`'s byte layout, `sum`
  differing between native and `--compile=min`, `1.1^30`, and #793's text.

Everything else is as the reports state it, with their own [memory]/[inferred] marks. **No build or proof
was run.** Every cost estimate is a forecast that the proposals' spikes are designed to measure.

**Since then** (still 2026-12-23): each RFC was rewritten to stand alone, in one layout (context,
problem, evidence with `file:line`, proposal, alternatives, experiment, decide-by, open questions,
related proposals), and its evidence spot-checked again; corrections are folded into the RFCs, and the
fidelity and base reports carry errata. Each RFC has a review brief for a fresh Opus session in
[reviews/](reviews/README.md), and its verdict (adopt, revise or drop) goes at its top. The quick fixes
are issue drafts in [quick-fixes/](quick-fixes/README.md).

## The headline

**Three of Verne's structural decisions are cheapest now, and get much more expensive at M8 and M10.**
The window exists because lowering's refinement theorem doesn't cover definitions or user calls yet, and
calls into method bodies are only weeks old.

1. **[Honest outcomes](rfcs/01-honest-outcomes.md).** Running out of fuel and "not supported" travel as
   catchable Julia exceptions. The first `try`/`catch` (M10) would swallow them, which falsifies fuel
   monotonicity and SPEC's "never different behaviour". With type variables (M9), subtyping can give up,
   and `Bool` can't say so.
2. **[The machine](rfcs/02-the-machine.md).** Callers' frames live on Rattle's native stack (1 GiB,
   100,000 calls). GC roots (M8), handlers (M10), streaming IO and `readline`, stack traces, tasks and any
   second engine all need them as data.
3. **[A heap that never collects in the spec, behind state interfaces](rfcs/03-heap-and-state-interfaces.md).**
   SPEC.md's GC claim, as written, pushes the collector into every proof. The state has no abstraction
   barriers (1,758 `abbrev pub` against 77 `unfoldable pub`), so each new field ripples through the lowering proofs.

Next is a gap that is already open:

4. **[One call semantics, so that the lowering theorem is about real runs](rfcs/04-reference-semantics-and-coverage.md).**
   `lower-refines` is about runs without method bodies, and the binary makes none. Second version, 2026-12-27.

## How independent streams converged

| Finding | heap | types | base | control | fidelity | foreign | programs | perf | proofeng |
|---|---|---|---|---|---|---|---|---|---|
| Frames must leave the native stack (RFC 02) | ● | | | ● | | ● | | ● | ● |
| Aborts aren't exceptions; type queries can give up (RFC 01) | | ● | | ● | | | ● | | |
| Contracts observe handles, fuel and store growth (RFC 03, 10) | ● | | | | | | ● | ● | ● |
| Refinement coverage has stalled (RFC 04) | | | | ● | | | ● | | ● |
| Hashes and `objectid` decide printed `Dict` order; type and struct hashes depend on the Julia binary (RFC 08, 09) | ● | | | | ● | ● | | | |
| Output must stream; events carry bytes (RFC 02) | ● | | | ● | | ● | | ● | |
| Values are copied trees (RFC 03) | ● | | | | | ● | | ● | ● |

## The proposals

| RFC | Title | Decide by | Cost now | Cost if late |
|---|---|---|---|---|
| [01](rfcs/01-honest-outcomes.md) | A limit ends the run, and no program sees it (second version) | the law for whole runs and for the trees is on `main`; the rest as it comes | one law for foreign replies | a finished answer that depends on a limit |
| [02](rfcs/02-the-machine.md) | The machine: frames, roots, handlers and effects as data | **before M8** | `EvalIr`, `eval_ir.rt`, `Calls.antt`, `Walk.antt`, part of `Refine` | the same after roots, handlers, the REPL and macros thread through recursion, plus calls proved twice |
| [03](rfcs/03-heap-and-state-interfaces.md) | A heap that never collects in the spec, behind state interfaces | **before M8** | one spec file, a `Process` field, laws modules | the collector in every evaluator theorem; per-field ripples at 5× the size |
| [04](rfcs/04-reference-semantics-and-coverage.md) | One call semantics, so that the lowering theorem is about real runs (second version) | with #2813 | a lemma on fuel, then `reval`'s call step | a theorem about runs that nobody makes |
| [05](rfcs/05-stage-b-types.md) | Stage B: the spec of `<:` is an algorithm; applied types before M8 | `Apply` before M8; spec shape before M9 | a SPEC amendment and a store node | a declarative development replaced at the first `sparams` failure |
| [06](rfcs/06-inference-as-semantics.md) | Inference is part of the semantics: a specified partial function | before M8's `collect` | one interface plus refusal | M8/M9 collection specs with embedded rules, reopened later |
| [07](rfcs/07-staged-top-level.md) | Which definitions each step of a file sees (third version) | the check of `include` is on `main`; `include` inside a statement with #2355; macros with #1448 | one check of a binding, on `main` | a statement that means something else in a file than in a module |
| [08](rfcs/08-fidelity-charter.md) | What "the same as Julia" means: fidelity contract, numerics as Julia source, version as data | before `sum` (M8); #793 now | a document, a harness flag, #793 rewritten | re-specifying reductions and math; an archaeology project per release |
| [09](rfcs/09-foreign-surface-and-text.md) | The foreign surface: a ledger, Julia's `Char`, one Unicode crate, a regex subset | `Char` recorded in #744 now, binding at M8; the Unicode crate before #744's layer 3; the ledger when #101 starts | near zero | a `Value` change under every printer |
| [10](rfcs/10-performance-runway.md) | When fast code may replace a stretch of a run (third version) | the lemma is on `main`; the rest after the language features | two files of proofs, on `main` | a second description of Julia inside a compiler |
| [11](rfcs/11-proofs-about-programs.md) | Proofs about Julia programs: now a section of 04 | with 04 | – | – |
| [13](rfcs/13-tail-calls.md) | Tail calls and what a backtrace means: a space property of the machine, behind `Semantics.tail` (written 2026-12-24, decided 2026-12-25 on #1635; on `main` 2026-12-30; probes in [research/probes/tco/](research/probes/tco/README.md)) | decided; built as epic #1690 | the passes crate and `tail_at`, the `tail_call` node, tail moves on the machine | M10's backtraces defined without saying which list they show |
| [12](rfcs/12-limits-and-profiles.md) | What a host chooses before a run: limits, profiles and switches (second version) | on `main`; the rest with #1727 and #664 | a text | bounds that each host sets its own way |
| [15](rfcs/15-two-runs.md) | When two runs are the same, and how we prove it: one relation for passes, one walk, and a table of who can tell two runs apart (written 2026-12-30, for comment; #4035). Its [research map](reviews/15/README.md) has all other uses | before the first pass that drops a cell or a type (#3917) | text, and one small pass | each pass brings its own relation and its own walk through `eval` |

### Order

```mermaid
graph LR
  R01[01 Honest outcomes] --> R02[02 The machine]
  R02 --> R03[03 Heap and interfaces]
  R02 --> R04[04 One call semantics]
  R04 --> R11[11 Proofs about programs]
  R01 --> R05[05 Stage B types]
  R05 --> R06[06 Inference]
  R03 --> R10[10 Performance runway]
  R08[08 Fidelity charter] --> R09[09 Foreign surface]
  R07[07 Staged top level] --> R11
  R08 --> R11
```

| When | What |
|---|---|
| **Now** (while #740 and M7 land) | RFC 04's fuel lemma, and its theorem with #2813; RFC 09's `Char` layout recorded in #744 and its Unicode crate (before #744's layer 3); RFC 08's #793 rewrite |
| **Before M8's first layer** | RFC 01; RFC 02; RFC 03; RFC 05's `Apply`; RFC 06's refusal stage; RFC 08's profile (before `sum` exists) |
| **Before M9/M10** | RFC 05's algorithmic spec and `Verdict` everywhere; RFC 08's drift harness |
| **Before M11/M12** | RFC 07's staged top level; RFC 06 stage 1 |
| **Horizon** | RFC 11; RFC 06 stage 2 (`Compiler/` interpreted); RFC 10 from its step 4 on; RFC 09's ledger (when #101 starts) and regex |

## Quick fixes, ready to be issues today

Each is small, and none needs an RFC decision. Each has an issue draft, with its evidence rechecked, in
[quick-fixes/](quick-fixes/README.md):

- #793's premise is wrong for 1.14: float `^` is Julia code with compensated FMA steps, not libm or
  per-product rounding. ([RFC 08](rfcs/08-fidelity-charter.md))
- #664's text (callees get 2^32) no longer matches the code. As written, with `FUEL = 1000000`, it would
  stop any program after about half a second. ([RFC 10](rfcs/10-performance-runway.md))
- A 100,000-iteration loop runs out of fuel today. ([RFC 10](rfcs/10-performance-runway.md))
- `base_name` checks type names before builtins. About 77% of sampled time; 4× by workaround.
  ([RFC 10](rfcs/10-performance-runway.md))
- The `verne` binary lacks `o3 = True`. ([RFC 10](rfcs/10-performance-runway.md))
- #101's spike calls julia-sub "the completeness fragment". It leaves out distributivity, the diagonal rule
  and `Vararg`. ([RFC 05](rfcs/05-stage-b-types.md))
- #692's "members are exactly both types'" won't extend to parametric types. Restate it one-sided.
  ([RFC 05](rfcs/05-stage-b-types.md))
- #773: adopt "up to renaming of world numbers" rather than waiting on upstream. ([RFC 08](rfcs/08-fidelity-charter.md))
- `2>&1` puts all of stdout before all of stderr, where Julia on a pipe interleaves them. ([RFC 02](rfcs/02-the-machine.md))
- A failed write makes `main` return 1 silently. Julia prints an `IOError` on a broken pipe, and a finalizer error (exit 0) on a full file. ([foreign](research/foreign.md))
- `lower-refines` lives in `proofs/`, so no other crate can use it. ([RFC 11](rfcs/11-proofs-about-programs.md))

## Things worth knowing that didn't fit a proposal

- **Julia-in-Lean** (Miles Cranmer, October 2026) hand-models Base in Lean and reports 745 refuted
  docstring properties. Verne is the natural differential oracle for its hand models ([RFC 11](rfcs/11-proofs-about-programs.md)).
- **SafeJIT** (arXiv 2611.28436) proves a JavaScript JIT with a GC never crashes, in Lean 4. **CertiGC**
  (arXiv 2609.13186) verifies a generational GC with mutable references in VST. Both are recent, and both
  were read at abstract or partial depth only.
- **Base boots under flisp lowering;** JuliaLowering is activated near the end of `Base.jl`. Verne follows
  JuliaLowering, so loading Base will meet the differences ([RFC 07](rfcs/07-staged-top-level.md)).
- **The local Julia checkout** is on `verne/1.14-patches`, 4 commits past rc1, with an apparent patch for
  ADR case 0006. The types agent noticed it, and its line numbers may be offset.

## Suggested next steps

1. Read the four headline RFCs (01–04). They interlock, and each has a one-session spike that measures its cost.
2. Run the spikes in this order: RFC 01's toy `try_catch` (it settles the argument), RFC 02's
   stack-machine `walk` (it measures the `Refine.antt` cost), and RFC 03's barrier experiment (it measures
   whether opacity pays with Rattle's tactics).
3. File the quick fixes.
4. For each RFC kept: an issue under its epic (or an ADR), linked from #246's graph.

## Research reports

| Stream | Report | Proposals that draw on it |
|---|---|---|
| Heap, identity, mutation and GC | [heap.md](research/heap.md) | 02, 03, 08 |
| Stage B types | [types.md](research/types.md) | 01, 05 |
| Loading upstream Base | [base.md](research/base.md) | 06, 07, 10 |
| Control: stack, exceptions, tasks, traces | [control.md](research/control.md) | 01, 02, 08 |
| Fidelity: numerics, non-determinism, versions | [fidelity.md](research/fidelity.md) | 08, 09 |
| Foreign dependencies: Unicode, regex, IO | [foreign.md](research/foreign.md) | 02, 09 |
| Proofs about programs, published semantics | [programs.md](research/programs.md) | 01, 04, 11 |
| Performance and a JIT path | [perf.md](research/perf.md) | 02, 03, 10 |
| Proof engineering at scale | [proofeng.md](research/proofeng.md) | 02, 03, 04 |
| Julia's annotations: claim, meaning or hint (#3949) | [annotations.md](research/annotations.md) | 12 |

Probe scripts are in [research/probes/](research/probes/), by stream. [research/SOURCES.md](research/SOURCES.md) lists the papers the agents read and how to regenerate the outputs left out.
