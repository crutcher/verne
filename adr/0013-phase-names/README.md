# 0013: The pipeline's phases have identifier names, `{AgentNoun}Phase`, and a pass is named for its phase

- **Status:** Accepted, 2026-12-30
- **Decided by:** the maintainer, 2026-12-30, in the coordinator's session:

  > "I think we need to distinguish phases between Lowering and {NAME GOES HERE}. I think calling the
  > optimiation pass "compiling" is a problem, and is leading to confusion. Maybe we need to also add
  > detail to the lowering phase."

  Then, on the names' shape: "I need the names to be ident phase names; {Name/Gerund}Pass? /
  {Name}Phase?", and "if a ...Pass lives inside of something, we want to keep that info, so
  OptimizerPhase / {Thing}OptimizerPass ?". The table below is the plan the maintainer accepted.

  Amended before it merged by the maintainer's six answers on #4054 (2026-12-30, all as recommended),
  after "there might be additional analizer / marking passes inside the optimizer stage": marks are
  analysis results kept in `XCode.facts`, analyses run on demand for the consumers that require them,
  analyses inside the optimizer keep both names, and tail calls are a fact and an evaluator feature.
  The design is `docs/design/phase-reification.md` (#4067, charter #4054).
- **Renames:** #4013 renames the existing code, docs and issues to these names.

## Context

RFC 13 (tail calls, epic #1690) added a stage between lowering and evaluation, and called it "the
compiler stage": `xir`'s `XCode`, `embed` and `erase`, and the passes over `XCode` (the `passes` crate,
#3996, whose pipeline function is `compile`). Its issues are titled "compiler stage 3" to "compiler
stage 8".

That stage doesn't compile anything in the usual sense. It rewrites `XCode` into `XCode`, each rewrite
proved to keep the code's meaning, and the result is still interpreted. The name caused confusion in
planning: "compile" read as code generation (a JIT, native code), "the compiler" also names Julia's
`Compiler/` and Rattle's compiler, and the boundary between lowering and the stage after it had no name
of its own. #1693's re-scope (the maintainer's answer of 2026-12-30) had to say "pre-compiler IR" and
"compile should be another pass" to describe one seam.

The pipeline had names only as crates (`lexer`, `syntax`, `ast`, `lower`, `ir`, `xir`, `eval`), and a
crate is not a phase: `lower` holds expansion, four steps of lowering and a tree evaluator; `xir` holds
the embedding and the marks the analysis writes.

## Decision

Every phase of the pipeline, from source text to a run, has an identifier name, and so does every pass.

**The shape.**
- A **phase** is a fixed position in the pipeline. It is named `{AgentNoun}Phase`: the agent noun of
  what it does, then `Phase`.
- A **pass** is one step inside a phase. It may change the form, as linearization does. It keeps the
  name of the phase it lives in: `{Thing}{AgentNoun}Pass`, where `{AgentNoun}` is its phase's.
- A pass whose kind differs from its phase's keeps both, kind first: `{Thing}{Kind}{AgentNoun}Pass`.
  An analysis inside `OptimizerPhase` is `{Thing}AnalyzerOptimizerPass`
  (`LivenessAnalyzerOptimizerPass`); a transform there stays `{Thing}OptimizerPass`.
- A switchable behaviour of the evaluator that reads an analysis is a **feature**,
  `{Thing}EvaluatorFeature` (`TailMoveEvaluatorFeature`).

**The phases, in order.**

| Phase | Input → output | Where it lives now | Passes inside |
|---|---|---|---|
| `LexerPhase` | source → tokens | `lexer` | |
| `ParserPhase` | tokens → green tree → `Expr` | `syntax`, `ast` | |
| `ExpanderPhase` | macro expansion, `Expr` → `Expr`; it runs code | `lower`, today inside desugaring: `macros::prepare` and the module step (`in_module`); user macros are not expanded yet | |
| `LowererPhase` | `Expr` → `CodeInfo` | `lower`, `ir` | `DesugarLowererPass`, `ScopeLowererPass`, `ClosureLowererPass`, `LinearizeLowererPass` |
| `EmbedderPhase` | `CodeInfo` → `XCode` | `xir`'s `embed` (and `erase`, its inverse) | |
| `AnalyzerPhase` | proved facts and marks on `XCode`, kept in `XCode.facts`; never changes behaviour | #3687's E-plan, layers E2–E4; `xir`'s `Mark` (#3929), which `facts` generalizes | `TailPositionAnalyzerPass`, `EffectsAnalyzerPass`, … |
| `OptimizerPhase` | `XCode` → `XCode` rewrites, each switchable (#3687, Q6), and the analyses they need | `passes` (#3996; its `compile` today) | transforms `DeadCellsOptimizerPass`, …; analyses `LivenessAnalyzerOptimizerPass`, … |
| `EvaluatorPhase` | running `XCode`: the machine, which is the reference, and the recursion as a spine | `eval` (`eval_ir`'s roots) | |

The tree evaluators, eval's `eval` and lowering's `reval` (ADR 0011), run `Expr` and resolved trees,
not `XCode`. They are references beside the pipeline, for the proofs of its phases, and not phases of
it.

**Analyses and their consumers.** A mark is an analysis's result: the effects proved of a body, or the
places of its tail calls. Results are kept in `XCode.facts`, a table inside each `XCode` beside its
statements, one optional result an analysis; `embed` makes none and `erase` drops them, as #3929's
`marks` field does today.

- A **consumer** is an optimizer pass or an evaluator feature. It declares the analyses it
  **requires**.
- `AnalyzerPhase`'s passes are of two tiers: **always-on**, each with an off switch in `Semantics`,
  and **on demand**, run only when an enabled consumer requires them. An analysis inside
  `OptimizerPhase` runs lazily, when a transform that is on asks, and again after a transform
  invalidates it.
- The **plan** is what `Semantics` allows to run: the always-on analyses, and those an enabled
  consumer reaches through `requires`. An analysis the plan doesn't hold never runs.
- A transform declares what it **preserves**; every other result is dropped after it runs.

**In prose,** the phases' work is named by the gerund or the action noun: lexing, parsing, expansion,
lowering, embedding, analysis, optimization, evaluation. "The optimizer" is `OptimizerPhase`; "an
optimizer pass" is one of its passes.

**"Compile" and "compiler" are reserved** for future code generation: a JIT, a transpiler, WASM,
native code. They are no longer used for anything between `EmbedderPhase` and `EvaluatorPhase`.
Julia's `Compiler/`, Julia's `--compile` flag, JuliaLowering's `compile` (its linearization) and
Rattle's compiler keep their names: they are other projects' terms, and a sentence that uses one names
whose it is.

**Options are keyed by phase and by pass.** #1693's execution environment, in which lowering and the
phases after it run with a host's chosen options, keys those options by phase and by pass. `Semantics`
(#1688, [`crates/verne/semantics`](../../crates/verne/semantics/README.md)) hosts them: one record a
phase (`lowerer`, `analyzer`, `optimizer`, beside the evaluator's `limits`, `root` and `tail`), with
one switch for each always-on analysis and each optimizer pass.

## Tail calls

The maintainer's answer to #4054's first question (2026-12-30): tail calls are a fact and an
evaluator feature, not a rewrite.

- **Tail position is a fact.** `TailPositionAnalyzerPass` (`tail_at`, RFC 13's tail-position
  analysis, #1695) writes the places of the calls in tail position into `XCode.facts`. It is on
  demand: with no tail move on, it doesn't run.
- **The tail move is `TailMoveEvaluatorFeature`,** an `EvaluatorPhase` feature on when
  `Semantics.tail.on` is, which requires `TailPositionAnalyzerPass`. The machine (#1697) and the
  recursion's option (#1698) take the move where the fact says.
- **There is no `TailCall` form in `XCode` and no `MarkTailsOptimizerPass`.** A call in tail position
  is the same statement as any other call; the fact beside it is what differs.
- **What lowering and the pipeline promise about tail calls depends on `tail.on`,** the
  environment's switch, not on the shape of the code.

## Consequences

- New code, docs, issues and PRs use these names. A new phase or pass gets its identifier when it is
  first written, in this shape.
- The existing names are renamed by #4013, which lists them: `passes::compile` (replaced by
  `OptimizerPhase::run`, not renamed), `xir`'s "compiler stage" wording, the crate READMEs' rows, #1693's text, RFC 13's "compile" and "compiler
  stage", and the "compiler stage" issue titles. The renames wait for the open stacks in those files
  to land, so that they don't collide.
- A phase need not be a crate, and a crate need not be a phase. A crate's README says which phases
  and passes it holds.
- Each phase and pass identifier names a unit type with one entry, `run` (`LowererPhase::run`,
  `DesugarLowererPass::run`), whose contract is the phase's spec function on its options and input.
- The **driver** is not a phase. It enters the pipeline once for each top-level statement and for
  each `@eval`, under one environment, so the options hold for the whole program.
