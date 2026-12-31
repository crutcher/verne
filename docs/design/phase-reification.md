# Phases and passes in the code: boundaries, a driver, and analyses on demand

How ADR 0013's phases and passes become things the code has: a type for each, a value at each
boundary, one driver, an environment keyed by phase and pass, and analyses that run only when an
enabled consumer requires them. It also says what that structure implies for the tail-call stack
(#3995–#4005). The charter is #4054.

**Status:** a design. Nothing here is built. The decisions it needs are on #4054 with the `decision`
label, and each section says which option the text assumes. The Rattle and AnTT below are sketches
of shapes, not checked text.

**Read with:** ADR 0013 (PR #4014) for the names; #1693 and #1688 for the environment; #3687 for the
E-plan; #3928 for the pass relation `Passes`; #1697 for the tail-sim plan, and the tail-sim lane's
proof facts on #4054.

## 1. The boundaries today

Surveyed on `main` at 4d69d33fc, and on `crutcher/a469d9/tail-suffix` for the `passes` crate, which
is not on `main`.

| Phase | Where its work is done | What is implicit or interleaved | Its type today |
|---|---|---|---|
| `LexerPhase` | `lexer` | The parser takes `tokens: &[Token]`; nothing names the step | none |
| `ParserPhase` | `syntax` (green tree), then `ast::to_expr` | Callers go through `lower::to_expr`, which also expands (next row) | none |
| `ExpanderPhase` | `lower::source`, which is `macros::prepare` (`ds.source`), called inside `lower::to_expr`; the module step `in_module`; and the macro forms `desugar` handles itself (docstrings, annotations, file macros) | Expansion is split between the parse boundary and desugaring. No value says "expanded". User macros are not expanded. `@eval` is not run: lowering only knows its name (`jump_context`) | none |
| `LowererPhase` | `lower::run::lower_with`: `desugar`, `scopes::resolve_in`, `closures::named_in` (only when the statement defines), `linearize::lower_at`, `ir::linear::renumber` | The four passes are four calls in one function. The result is a 5-tuple: code or error, bodies, warnings, `defines`, naming state | `Core`, `Res`, `Linear`, `CodeInfo` exist; the passes and the result have none |
| `EmbedderPhase` | `xir::embed`, `embed_all` | Called directly at six places in `lower/src/run.rt` (`run_code`, `next_bodies`, `inside_of`, and three more runners) | `XCode` |
| `AnalyzerPhase` | nowhere in the pipeline | `xir::Mark` (#3929) is a field of `XCode` that nothing writes; `eval::marks::holds_at` checks one at a world. On the tail branch, `tail_at` sits in `passes` | `Mark`, with no producer |
| `OptimizerPhase` | `passes::compile(Enabled, XCode)`, on the tail branch only | Nothing calls it: lower still calls `embed`. Its one pass, `mark_tails`, is "an analysis whose result is a node" (its own spec's words) | `Enabled`, `Pass` (tail branch) |
| `EvaluatorPhase` | `eval::eval_ir`'s roots | About 25 entry points (`eval_ir`, `eval_ir_in`, `…_told`, `…_with`, `…_under`, `…_by`). Only the `…_under` roots read `Env.semantics`, and only `limits.call_depth`; the rest take `Root` and fuel as arguments, or a fixed profile | `Env<B, F> { semantics, binding, foreign }`, `Root` |

Three more facts shape the design.

- **The driver is lowering's statement runner.** `lower/src/run.rt` (`begin_one`, `begin_plain`,
  `run_one`, `run_stmts`, `Running`/`resume`) takes one top-level statement, handles a module marker,
  lowers it against the process's globals, logs warnings, embeds, and runs. It repeats per
  statement, because a statement's lowering reads what earlier statements defined. So the pipeline is
  already re-entered, once per top-level statement. That loop has no name of its own, and it is why
  `lower` depends on `eval`.
- **The environment doesn't reach lowering.** `run_one(root, fuel, e, p)` takes a root and fuel.
  No `Semantics` value is in scope where `embed` is called, so nothing there could decide which
  analyses or transforms run (#1693's re-scope).
- **The tree evaluators stay beside the pipeline** (ADR 0011, ADR 0013): eval's `eval` runs `Expr`,
  lowering's `reval` runs resolved trees. Nothing below changes them, and #3852 is untouched by it.

## 2. The reified structure

### 2.1 What a phase and a pass are in code

Assumes decision 4, option (a).

A phase is a unit type named as ADR 0013 names it, with one entry, `run`, whose signature is the
boundary. A pass is the same, one level down. The names stop being prose: `LowererPhase::run` is a
function, and `DesugarLowererPass::run` is the call inside it.

```rattle
/// `Expr` (expanded) to lowered code: ADR 0013's `LowererPhase`.
pub struct LowererPhase;

impl LowererPhase {
    pub fn run(o: &LowererOptions, at: &Site<'_>, e: Expanded) -> Lowered
        ensures { result ≡ ph.lowerer o.now at.now e }
    { … }
}
```

Every phase's contract has that one shape: `result ≡ ph.<phase> options input`, where `ph` is a spec
module, `specs/Phases.antt`, holding one function per phase. The phases' types differ, so there is
no `Phase` trait: eight fixed positions gain nothing from dynamic dispatch, and a trait would need
associated types for the boundary values. What is shared is the shape of the contract and the id
(2.3).

The values at the boundaries get names where they have none:

| Boundary | Value | Today |
|---|---|---|
| Lexer → Parser | `Tokens` (`Vec<Token>`, with its source) | `&[Token]` |
| Parser → Expander | `Expr` | `Expr` |
| Expander → Lowerer | `Expanded`: an `Expr` that `ExpanderPhase` made | `Expr`, the same type as before expansion |
| inside Lowerer | `Core`, `Res`, `Res`, `Linear` | the same, unnamed as a sequence |
| Lowerer → Embedder | `Lowered { code: Result<CodeInfo, Error>, bodies, warns, defines, naming }` | a 5-tuple |
| Embedder → Analyzer → Optimizer → Evaluator | `Unit { code: XCode, bodies: Vec<XCode> }`, with facts inside each `XCode` (3.4) | `XCode` and `Vec<XCode>` passed apart |

`Expanded` is a wrapper with a private field. Only `ExpanderPhase::run` makes one, so
`LowererPhase::run` can't be handed an unexpanded tree. In the specs it is `Expr` (an `abbrev`), so
no proof changes.

`LowererPhase::run` is `lower_with`, with each of its four calls made through its pass:
`DesugarLowererPass::run : Expanded → Core`, `ScopeLowererPass::run : Core → (Res, State)`,
`ClosureLowererPass::run : Res → Res`, `LinearizeLowererPass::run : Res → (Linear, Defs)`, then the
renumbering to `CodeInfo`. Their specs are today's (`ds.desugar`, `sc.resolve`, …); `rn.lower_stmt`
stays as the composition, so `lower-refines` is not restated.

### 2.2 The driver

Assumes decision 5, option (a): the driver stays in `lower` for now.

One function turns lowered code into what an evaluator runs, and it is the only caller of `embed`:

```rattle
/// EmbedderPhase, AnalyzerPhase, OptimizerPhase, in order, under the host's options.
pub fn prepare(s: &Semantics, l: LoweredCode) -> Unit
    ensures { result ≡ ph.prepare s.now l }
{
    let x = EmbedderPhase::run(l);
    let a = AnalyzerPhase::run(&plan(s), x);
    OptimizerPhase::run(&plan(s), a)
}
```

```antt
-- The three phases after lowering, on one code.
abbrev pub prepare : Semantics → CodeInfo → XCode
prepare s c = optimize (plan s) (analyze (plan s) (embed c))
```

This is #1693's seam, as the maintainer's answer there describes it: lowering gives a form, and the
next step runs "with the same env semantics options".

The outer driver is the statement runner, given its name:

```rattle
/// One top-level statement entered into the pipeline in process `p`: expanded, lowered against
/// `p`'s globals, prepared under `env`'s options. Today's `begin_one`.
pub fn enter<B: Binding, F: Foreign>(env: &Env<B, F>, e: Expr, p: Process) -> Entered
    ensures { result ≡ ph.enter env.now.semantics e p }
```

`Entered` is today's `Begun`: it stops (a lowering error, a marker's exception) or it runs a `Unit`
in a process. `run_one` is `enter` then `EvaluatorPhase::run`. The runner's `root` and `fuel`
arguments become reads of `env.semantics`.

### 2.3 The environment, keyed by phase and pass

`Semantics` (#1688) hosts the options, one record a phase. The ids are plain enums in `semantics`,
which sits below every pipeline crate, so a phase's crate reads its own record and no crate above.
As `xir`'s marks do, the ids only name things; the crate that owns a pass gives it meaning.

```rattle
pub enum Phase { Lexer, Parser, Expander, Lowerer, Embedder, Analyzer, Optimizer, Evaluator }

pub enum Analysis { TailPosition, Effects /* , Liveness, Escape, … */ }
pub enum OptimizerPass { /* DeadStatements, Fold, DropHandlers, … (E5) */ }
pub enum EvaluatorFeature { TailMove /* , DroppedCheck(Regime), … */ }

pub struct Semantics {
    pub limits: Limits,              // EvaluatorPhase's resource part, as today
    pub root: Root,                  // EvaluatorPhase
    pub tail: Tail,                  // EvaluatorPhase: the TailMove feature's switch, and K
    pub platform: Platform,
    pub lowerer: LowererOptions,     // language features, as they arrive
    pub analyzer: AnalyzerOptions,   // one off switch for each always-on analysis
    pub optimizer: OptimizerOptions, // one switch for each OptimizerPass (#3687, Q6)
}
```

`limits`, `root`, `tail` and `platform` keep their places, so no consumer of today's fields changes.
Every profile proves that no optimizer pass is on, beside its proof that tail calls are off. The
`passes` crate's `Enabled` becomes `OptimizerOptions`.

A **consumer** is anything that reads an analysis's result: an optimizer pass or an evaluator
feature. Whether it is on is a function of `Semantics` alone:

```antt
pub data Consumer : Type 0 where
  transform : OptimizerPass → Consumer
  feature : EvaluatorFeature → Consumer

abbrev pub enabled : Semantics → Consumer → Bool
enabled s (feature tail_move) = Tail.on (Semantics.tail s)
enabled s (transform t) = on (Semantics.optimizer s) t
```

### 2.4 Re-entry: top-level statements, `@eval`, and macros

Assumes decision 6, option (a).

Three things re-enter the pipeline while a program runs:

1. the next top-level statement (today, the runner's loop);
2. `@eval` and `Core.eval(m, ex)`: a running program hands an `Expr` to lowering (not built);
3. `ExpanderPhase` running a user macro's body, whose result is lowered in turn (not built).

All three are one operation: `enter(env, e, p)` with the same `env`. The maintainer's point on #1688
is the requirement: "Runtime semantics and lowering / compiler semantics connect through @eval". The
unit that `@eval` makes must have been prepared under the options the running program was prepared
under, or a tail move, a dropped check or a fold could hold in one half of a program and not the
other.

**The mechanism is an ask, answered by the driver.** `eval` sits below `lower`, and an evaluator
that called lowering would re-enter itself from a builtin, which the machine avoids
(docs/design/machine.md). So the machine does for `@eval` what it does for a foreign call and for
`include`: it stops with a request, and whoever holds the pipeline answers.

```rattle
// eval: one more ask
pub enum Asked { …, Enter { module: u32, expr: Value } }

// the driver's loop, in lower: answer an Enter by entering the pipeline under the same env
match advance(&mut env, running) {
    Going::Asks(Asked::Enter { module, expr }, k) => {
        match enter(&env, expr_of(expr), in_module(k.process, module)) {
            Entered::Runs(unit, p) => push_toplevel(k, unit, p),   // a caller as data; no host recursion
            Entered::Stops(x, p) => resume_thrown(k, x, p),
        }
    }
    …
}
```

The nested statement runs as a new activation on the same machine state, with the asking
activation waiting among the callers. It runs in the latest world, as a top-level statement does,
and its bodies append to `Process.bodies` by the rule `next_bodies` already has.

In the specs, pausing isn't semantic. The evaluator's spec takes the entry function as a parameter,
as it takes a foreign binding's `Answers`:

```antt
-- The evaluator, over whatever enters code for it.
s_run : (enter : Process → Value → Entered) → …

-- The driver ties the knot by fuel: the entry it passes is the pipeline at the same semantics.
abbrev pub drive : Semantics → ℕ → …
drive s (suc f) … = s_run (λ p v. ph.enter s (expr_of v) p) …

-- What decision 6 must give, whichever option: an entered unit is prepared as the first was.
enter-same : (s : Semantics) (p : Process) (v : Value) (u : Unit)
           → entered_unit (ph.enter s (expr_of v) p) ≡ some u
           → Unit.code u ≡ prepare s (lowered_code s p (expr_of v))
```

Lowering itself runs no code, so only macro expansion makes the knot recursive, and fuel bounds it.
The eval roots already ensure `env.new.semantics ≡ env.old.semantics`, so "the same options" needs no
new invariant.

## 3. Analyses on demand

### 3.1 An analysis

An analysis reads code and gives a result. It never changes what the code does. Each has an id
(`Analysis`), a result type, a function, the analyses it reads, and a meaning:

```antt
-- What analysis `a` gives.
abbrev pub R : Analysis → Type 0
R tail_position = List ℕ            -- the places of the calls in tail position
R effects = List Mark               -- #3929's marks

-- Its function. `needs a` lists the analyses whose results it reads.
run : (a : Analysis) → Context → XCode → R a
needs : Analysis → List Analysis

-- What a result says of the code's runs. This is the soundness the proofs carry.
Sound : (a : Analysis) → XCode → R a → Type 0

-- One theorem an analysis: what it computes is sound.
run-sound : (a : Analysis) (cx : Context) (x : XCode) → Sound a x (run a cx x)

-- A result may always be weakened: fewer tail sites, fewer effects.
Sound-weaken : (a : Analysis) (x : XCode) (r r′ : R a) → r′ ⊑ r → Sound a x r → Sound a x r′
```

`Context` is what an interprocedural analysis reads besides the code: the method table and the
world, for E4's effect inference. `tail_at` reads none.

### 3.2 Two homes

The maintainer's note of 2026-12-30: an expensive analysis runs only for the passes that need it,
and so "there might be additional analizer / marking passes inside the optimizer stage". An analysis
has one of two homes, and its pass is named for its home (decision 3):

| Home | Pass name | Runs | On what | For example |
|---|---|---|---|---|
| `AnalyzerPhase` | `{Thing}AnalyzerPass` | once, eagerly, on every code that enters, when it is **planned** (below) | the embedded code, which is Julia-only | `TailPositionAnalyzerPass`, `EffectsAnalyzerPass` |
| `OptimizerPhase` | `{Thing}AnalyzerOptimizerPass` | lazily, when a transform that is on asks for it, and again after a transform invalidates it | the code as the optimizer has it at that moment | `LivenessAnalyzerOptimizerPass`, `EscapeAnalyzerOptimizerPass` |

Both homes share one mechanism (3.3) and one soundness statement (4). The home decides only who
schedules the run and on which code. An analysis whose result matters on the code as lowering made
it, or that every run pays for, is homed in `AnalyzerPhase`. One that is expensive and serves
transforms alone is homed in `OptimizerPhase`.

Within `AnalyzerPhase` there are two tiers:

- **always-on:** it runs for every code, whatever is enabled. `AnalyzerOptions` still gives each one
  an off switch, for the day a semantic change breaks it (#3687, Q6). Checking a claimed mark
  (#3913, #3920) is the likely first one.
- **on demand:** it runs only when an enabled consumer requires it. `TailPositionAnalyzerPass` is
  one: no tail move, no walk.

### 3.3 The plan, the cache, and what a transform keeps

**Consumers declare.** Each optimizer pass and each evaluator feature lists the analyses it reads:

```antt
requires : Consumer → List Analysis
requires (feature tail_move) = tail_position ∷ []
-- requires (transform dead_statements) = effects ∷ liveness ∷ []
```

**The plan** is computed from `Semantics`, before any code is seen:

```antt
-- Is `a` allowed to run under `s`? It is always-on and not switched off, or some enabled consumer
-- reaches it through `requires` and `needs`.
abbrev pub planned : Semantics → Analysis → Bool

-- What the evaluator must find when the optimizer is done: the enabled features' requirements.
abbrev pub at_exit : Semantics → List Analysis

planned-only : (s : Semantics) (a : Analysis) → planned s a ≡ true
             → (always_on s a ≡ true) ⊎ (Σ (c : Consumer). (enabled s c ≡ true) × (reaches c a ≡ true))
```

**An analysis runs only through `require`,** and `require` refuses what isn't planned:

```rattle
/// `a`'s result on `x`: the cached one, or a run that is then cached in `x`.
pub fn require(pl: &Plan, a: Analysis, x: &mut XCode) -> Option<&Result>
    ensures cached  { fact a x.old ≡ some r → (result ≡ some r) × (x.new ≡ x.old) }
    ensures ran     { planned pl a ≡ true → fact a x.old ≡ none → x.new ≡ with_fact a (run a cx x.old) x.old }
    ensures refused { planned pl a ≡ false → (result ≡ none) × (x.new ≡ x.old) }
```

So "an analysis runs only when some enabled consumer requires it" is `refused` with `planned-only`,
and "results are cached per code" is `cached`: the cache is the code's own `facts` field (3.4), so a
result can't outlive the code it is about. `AnalyzerPhase::run` is `require` for each planned
analysis homed there.

**A transform declares what it preserves, and the driver drops the rest.** This is LLVM's
`PreservedAnalyses`, with the default on the safe side:

```antt
-- The analyses whose results transform `t` carries across, each with how places move.
preserves : OptimizerPass → List Analysis

-- One step of the optimizer: the rewrite, then every fact `t` doesn't preserve is dropped, and so is
-- every fact that `needs` a dropped one.
abbrev pub apply : OptimizerPass → XCode → XCode
apply t x = keep_only (closed (preserves t)) (rewrite t x)

apply-drops : (t : OptimizerPass) (a : Analysis) (x : XCode)
            → member a (closed (preserves t)) ≡ false → fact a (apply t x) ≡ none
```

A new analysis is invalidated by every existing transform until someone proves otherwise, so adding
one creates no proof obligation in any transform. A result keyed by place survives a transform that
moves statements only if the transform's `preserves` entry carries the place map.

**The optimizer's exit.** After the last transform, `OptimizerPhase::run` calls `require` for each
analysis in `at_exit`. A result that survived is a cache hit; one that was dropped is computed again
on the final code. So:

```antt
optimize-exit : (s : Semantics) (x : XCode) (a : Analysis)
              → member a (at_exit s) ≡ true → is_some (fact a (optimize (plan s) x)) ≡ true

-- With no transform on, the optimizer changes no statement.
optimize-none : (s : Semantics) (x : XCode) → no_transform s ≡ true
              → XCode.code (optimize (plan s) x) ≡ XCode.code x
```

This replaces RFC 13's "Pass ordering" rule (run `mark_tails` once, last; a later rewrite must keep
every `TailCall` sound or mark again) with the general mechanism.

**How an evaluator feature asks.** It doesn't call anything. It declares `requires`, and reads the
fact from the code it runs. The plan puts its requirements in `at_exit`, and `optimize-exit` says
they are there, whichever home the analysis has:

- homed in `AnalyzerPhase` (the tail move's `tail_position`): `AnalyzerPhase` runs it; each
  transform keeps or drops it; the exit recomputes it if dropped;
- homed in `OptimizerPhase`: nothing runs it before the optimizer; the exit's `require` runs it,
  even when no transform is on.

The evaluator's precondition is one statement, `SoundProgram` (4), and it never learns the home.

### 3.4 Where marks live

Assumes decision 2, option (b): a table inside each `XCode`, keyed by analysis and, within one, by
statement place.

```rattle
pub struct XCode {
    pub code: Vec<XStmt>,
    pub slotnames: …, pub nargs: …, pub isva: …, pub site: …,
    pub facts: Facts,
}

/// One optional result an analysis. `None`: not computed, or dropped by a transform.
pub struct Facts {
    pub effects: Option<Vec<Mark>>,        // #3929's `marks`, moved here
    pub tail_position: Option<Vec<usize>>, // places, from 1, as `stmt_at` numbers them
}
```

`facts` generalizes #3929's `marks` field and keeps its laws: `embed` makes none, `erase` drops
them, and `stmt_at`, `julia_only` and `well_formed` don't read them (`marks-embed`, `erase-marks`,
`stmt_at-marks` and the rest, restated for the record).

Why not on the statements (a statement kind or a flag on `XStmt`):

- **Every reader of statements pays for every analysis.** The `tail_call` node split four eval
  lemmas and broke eight proof sites (#1690's impact report), and none of those lemmas is about tail
  calls. A fact in `facts` is invisible to them.
- **A transform that doesn't know an analysis would carry its marks along,** stale. With a table,
  invalidation is `keep_only`, which the driver does, and no transform can forget it.
- **"Not computed" has a value.** `None` is different from "computed, and there are none", which an
  on-demand analysis needs.

Why not a table outside `XCode` (in the process, keyed by body index): it needs an identity for
code that isn't a body yet, it doesn't travel with a body into `Process.bodies`, and the cache then
has a lifetime to manage. A persistent cache across worlds (a JIT's) can be added outside later,
keyed by what a mark's `reads` name; `facts` stays the source of truth for the code at hand.

## 4. The proof side

**One invariant: every fact a code carries is sound for that code.**

```antt
-- Every fact `x` carries is sound for `x`.
abbrev pub SoundFacts : XCode → Type 0
SoundFacts x = (a : Analysis) (r : R a) → fact a x ≡ some r → Sound a x r

-- Every code a run of `ci` with the bodies `bs` can reach has sound facts.
abbrev pub SoundProgram : Code → Option (List Code) → Type 0
```

`SoundProgram` is the tail stack's `SoundMarks` (#4005), generalized from tail calls to every fact.
`Sound tail_position x r` is its `SoundTails`: every place in `r` is one where `tail_at x` holds.

**Every step of `prepare` keeps it:**

| Step | Why `SoundFacts` holds after it |
|---|---|
| `embed` | no facts (`facts-embed`; today's `julia-sound`) |
| `require a` | `run-sound a` |
| `apply t`, for `a` not preserved | the fact is gone (`apply-drops`) |
| `apply t`, for `a` preserved | `t`'s own lemma, below |

So `prepare-sound : (s : Semantics) (c : CodeInfo) → SoundFacts (prepare s c)`, by composition, with
no premise. Lowering's runner gets `SoundProgram` for every program it runs, because every code it
runs comes out of `prepare`. That is the premise tail-sim needs (#1697: "lower supplies it because
every code goes through `compile`").

**What a transform owes.** Each transform's module proves, on its own, with no other transform
imported (the impact sort's rule, #3687):

```antt
-- 1. It preserves the run, given the facts it reads. `Passes` is #3928's relation.
t-passes : (x : XCode) → SoundFacts x → has_all (requires (transform t)) x
         → Passes n (run_of x) (run_of (rewrite t x))

-- 2. For each analysis it declares preserved, the carried result is sound on the new code.
t-keeps : (a : Analysis) → member a (preserves t) ≡ true
        → (x : XCode) (r : R a) → Sound a x r → Sound a (rewrite t x) (carry t a r)
```

The optimizer's theorem is the chain of the steps that are on, by `passes-trans`:

```antt
optimize-passes : (s : Semantics) (x : XCode) → SoundFacts x
                → Passes n (run_of x) (run_of (optimize (plan s) x))
```

A transform that keeps nothing owes only (1). Preserving an analysis is an optimization of the
optimizer, proved when the rerun is measured to cost something.

**What an evaluator feature owes.** A simulation from the reference run to the run with the feature
on, on the same code, from `SoundProgram`. `tail-sim` is the first, and it is proved on the branch
`crutcher/a469d9/tail-sim` (`eval/lemmas/TailSim.antt`) for the node form:

```antt
-- Where the recursion ends at no limit (fuel, depth, a refusal), the machine with tail moves ends
-- the same.
tail-sim : SoundProgram ci bs → unlimited (recursion ci bs) → machine (on s) ci bs ≡ recursion ci bs
```

**A feature's promise is indexed by the environment, never by the code's shape** (the tail-sim
lane's first fact, on #4054). With the feature off, the machine doesn't read the fact, and today's
exact agreement (`Agree`) holds for every code, facts or none. With it on, agreement holds where the
recursion ends below its limits, and no exact promise is possible. So the evaluator's entry points
and lowering's theorems over them take the `Semantics` value and split on the feature's switch:

```antt
agree-by : (s : Semantics) → SoundProgram ci bs
         → cond (Tail.on (Semantics.tail s))
             (unlimited (recursion ci bs) → machine s ci bs ≡ recursion ci bs)
             (machine s ci bs ≡ recursion ci bs)
```

**How it fits `Passes` (#3908, #3928) and E6c (#3915).**

- `Passes` relates whole programs and isn't a congruence. `t-passes` above is stated on one code;
  applying a transform to a body inside `Process.bodies` and concluding for the program is the step
  that needs either a direct simulation per transform or E6c. The impact sort's column "needs E6c"
  (#3687) is unchanged by this design.
- **A fact about `f` after a transform of its callee `g`.** An `effects` mark on `f` names the
  entries its proof read (`Reading`), and an entry's index is fixed. A transform rewrites the body
  under that index. The mark stays sound if `Sound effects` is a property that `Passes` transports:
  it speaks only of the exchanges and the ending of runs that end. Stated once, as
  `Sound-passes : Stable a → Passes … → Sound a … → Sound a …`, this would remove every
  transform-by-analysis obligation across bodies. **It is not proved, and `Passes`' first version
  says nothing of runs that end at a limit.** Until it is, the driver takes the safe course: a
  transform of any body drops the interprocedural facts of every code whose `reads` name it. This is
  a question for E6c's spike and RFC 15 (#4035).
- E4 (#3914) is `EffectsAnalyzerPass`: `run effects` is the inference, `run-sound effects` is its
  soundness by E1's lift, and `holds_at` (E3b) stays the check at a frame's world. E5's passes are
  `OptimizerPass`es with `requires … = effects ∷ …`.

## 5. The tail-call stack

**The question (#4054, point 5).** Option 1: keep `TailCall` as an `XCode` statement that an
optimizer rewrite makes. Option 2: tail position is an analysis result, and the evaluator acts on it
when `Semantics.tail.on` holds.

**The structure implies option 2.** In the terms above, `mark_tails` isn't a transform:

- it owes nothing under (1): `erase (mark_tails x) ≡ erase x`, and its `Passes` proof is an equality;
- its result is a set of places, `tail_sites x`, written into the statements;
- its ordering rule ("run it last; a later rewrite keeps every `TailCall` sound or marks again") is
  `preserves` and the optimizer's exit, done by hand for one analysis;
- its two switches (`Semantics.tail.on` and `Enabled.mark_tails`) are one consumer being enabled;
- the tail-sim plan already treats the node as a mark: its M0 is the machine on `embed (erase y)`,
  and it needs the lemma "the recursion ignores marks".

The tail move is an evaluator feature: `requires (feature tail_move) = tail_position ∷ []`.

**What changes.**

| | Option 1 (the stack as built) | Option 2 |
|---|---|---|
| `XStmt` | `Julia`, `TailCall` | `Julia` only, until a rewrite needs a statement Julia can't spell |
| the mark | a node, by `mark_tails` | `facts.tail_position`, by `TailPositionAnalyzerPass` |
| the machine's move | `moved_at st`, by the statement's kind | `moved_at`, by `tail.on`, the place being in `tail_position`, and `shut` |
| `Agree` (exact) | holds on Julia-only code (`julia_run`, `all_julia`): a premise on the code's shape, which the lane's first fact says doesn't fit | holds with the feature off, for every code: a premise on the environment |
| the promise with tail calls on | tail-sim, where the recursion ends at no limit; the same under both options | the same |
| lowering's exact pausing agreement (`inside_at-end`, `PauseWith`) | can't hold for marked code in a program that overflows; needs the environment's switch | holds at `tail.on ≡ false`; at `true` it is restated with tail-sim's premise. Both need `Semantics` in the runner (layer 8) |
| eval's statement walkers | each has a `tail_call` case (`s_step-erase`; `Plain`, `Trace`, `AgedRun`, `HeapRun` split) | untouched |

**What carries over, as it is or restated:**

- `tail_at`, `tail_walk`, `Carrier` with SSA carriers only, and `tail_sites` (#3996, #4004): this is
  `run tail_position`. The walk loses its case for "a kind of the stage's own".
- `SoundTails` (#3997): restated over the fact, `(p : ℕ) → member p r ≡ true → tail_at x p ≡ true`,
  and proved by `run-sound tail_position` in place of `mark_tails-sound`.
- `tail_suffix` and `tail_at-sound`, RFC 13's trivial suffix (#4005): kept. They are stated on
  `embed (erase c)` today, and become statements on `c`.
- `SoundMarks` (#4005): becomes `SoundProgram`.
- The registry and its off switches (#3997): become `OptimizerOptions` and the plan. `compile-none`
  becomes `optimize-none`.
- The laws test (#3997), which runs the corpus marked and unmarked on both evaluators: kept, with
  "marked" meaning the fact is present.
- tail-3's machine code and the repair lemma `moved_at-by`: kept, with the move's condition read from
  the fact. The simulation's relation (dropped frames, `shut`, the trivial suffix) is unchanged, and
  so is its case split: "with a mark, `moved_at` would read the mark instead of the statement's
  constructor" (the lane, on #4054).
- SSA carriers only (the lane's second fact): a property of `tail_at`, the same under both options.

**The lane's branches, under each option.** Neither has a PR.

| Branch | What it holds | Option 1 | Option 2 |
|---|---|---|---|
| `crutcher/a469d9/tail-blind` (d34ba9227, its top commit) | The recursion's roots are blind to the trace before them (`blind-runner`); lowering's `run_code-after` reproved through `Trace.antt`, with no machine agreement | survives; lands alone | survives; lands alone. It names no node, so it is layer 4 below, rebased onto `main` without the stack under it |
| `crutcher/a469d9/tail-sim`: the machine's tail move (847574182) | `moved_at`, `tail_moved` in spec and code | as built | kept; the condition reads `facts.tail_position` and `Semantics.tail.on` |
| the same: the machine lemmas repaired (f50b6ce89) | `moved_at-by` and the eight sites; `Agree` on Julia-only code | as built | `moved_at-by` and the sites kept; `Agree`'s Julia-only premise becomes `tail.on ≡ false` |
| the same: `TailSim.antt` (15de46075) | the simulation, proved | as built | kept; `SoundMarks` becomes `SoundProgram`, and the tail case reads the fact |
| the same: S5, the `Agreeing` premise on the `_by` contracts (eed9d8192) | agreement on Julia's code, or on sound marks where the recursion ends at no limit | kept, but still needs the environment's switch for lowering | restated as `agree-by` (4) |

**Still open in lowering under both options:** `PauseWith:61`, `run_code(root)` and the `Told`
callers. They need the tail switch where the runner calls the evaluator, which is `Semantics` in
the runner: layer 8 (#1693). Under option 2 nothing else is needed, since `prepare-sound` gives the
runner `SoundProgram` for free.

**What is dropped:** the `TailCall` constructor, `erase_stmt`'s case, `mark_one`, `mark_with`,
`mark_tails`, `erase-mark_tails`, `s_step-erase`, the Julia-only premise on `Agree` and its
threading, and the split of the four eval lemmas (#3995's eval and lower parts).

**Recommendation.** Don't land #3995 or #3997 as they are. Restack:

1. `tail-blind` alone, and the `passes` crate with `tail_at` and `tail_sites` (#3996 and #4004),
   each based on `main` with no node (layers 4 and 5);
2. `facts` in `xir` and the analysis manager (layers 3 and 6 below);
3. `TailPositionAnalyzerPass`, `SoundTails` over the fact, and #4005's suffix restated;
4. the machine's tail move and `TailSim.antt` from `crutcher/a469d9/tail-sim` on top, keyed by the
   fact, then lowering's open sites after layer 8.

RFC 13's design A still holds: `XCode` may grow statement kinds of its own. The rule this adds is
when: **a fact that only licenses an evaluator's choice is a mark; a statement kind is for a rewrite
whose result Julia's statements can't express.** RFC 13's later rewrite of a self tail call into a
jump (#353) would be a real `OptimizerPass`, and a second consumer of `tail_position`.

## 6. The migration

Layers in an order that keeps both feature slots busy. Layers 1 to 5 have no blockers. Layers 1, 2, 3 and 5
touch different crates, so they can run side by side; layer 4 shares `lower`'s proofs with layer 2.

| # | Layer | Crates | Hours | PRs | Blocked by |
|---|---|---|---|---|---|
| 1 | The ids and options: `Phase`, `Analysis`, `OptimizerPass`, `EvaluatorFeature`, `Consumer`; `Semantics`' `lowerer`, `analyzer` and `optimizer` records; `requires`, `needs`, `planned`, `at_exit`, `planned-only`; each profile proves nothing is on | `semantics` | 3–5 | 1 | |
| 2 | Lowering's boundaries: `Expanded`, `Lowered`; `ExpanderPhase::run`; `LowererPhase::run` with its four `…LowererPass::run`; `rn.lower_stmt` unchanged | `lower` | 4–6 | 1–2 | |
| 3 | `XCode.facts` in place of `marks`, with the `marks-*` lemmas restated; `SoundFacts`' shape | `xir`, `eval` (`marks.rt` reads the field) | 3–4 | 1 | |
| 4 | `tail-blind` alone: the recursion's roots blind to the trace before them, and lowering's `run_code-after` through `Trace.antt` (d34ba9227, rebased onto `main` with no node under it) | `eval`, `lower` | 1–2 | 1 | |
| 5 | The `passes` crate from the tail stack, with no node: `tail_at`, `tail_sites`, SSA carriers (#3996 and #4004 restacked) | `passes` | 1–2 | 1 | |
| 6 | The analysis manager: `run`, `Sound`, `require`, `apply`, `AnalyzerPhase::run`, `OptimizerPhase::run` with no transform, `prepare`; `prepare-sound`, `optimize-exit`, `optimize-none` | `passes` | 6–9 | 2 | 1, 3, 5 |
| 7 | `TailPositionAnalyzerPass` under the manager; `SoundTails` over the fact; the trivial suffix restated on the code (#4005) | `passes`, `eval` | 4–6 | 1–2 | 6 |
| 8 | The seam: lowering's runner takes `Semantics` and calls `prepare` in place of `embed`. **This is #1693,** as re-scoped. It is also where lowering's open tail sites (`PauseWith:61`, `run_code(root)`, the `Told` callers) get the switch they need | `lower`, `cli` | 5–8 | 2 | 6 |
| 9 | The driver named: `enter`, `Unit`, `EvaluatorPhase::run` as the one entry the driver uses | `lower`, `eval` | 3–5 | 1 | 8 |
| 10 | `@eval` and `Core.eval`: the `Enter` ask, the nested top-level activation, `enter-same`. A survey first: how a quoted `Expr` value converts back | `eval`, `lower` | 8–14 | 3 | 9 |

The layers are sub-issues of #4054: #4057 to #4063 for layers 1 to 7, #1693 for layer 8, and #4064
and #4065 for layers 9 and 10.

That is 38–61 hours over 14–16 PRs, with #1693's 5–8 included. The machine's tail move and
`TailSim.antt` (#1697, built on `crutcher/a469d9/tail-sim`) are rekeyed after layer 7, and lowering's
open sites close after layer 8; neither is counted here.

**Against the other open work:**

- **#4013 (the renames).** New code here is written with ADR 0013's names, so #4013 doesn't touch
  it. `passes::compile` is never renamed: layer 6 replaces it with `OptimizerPhase::run`. #4013's code
  section shrinks to wording in `xir` and the READMEs; its docs and issue-title renames stand.
- **The E-plan (#3687).** E4 (#3914) registers its inference as `EffectsAnalyzerPass` and should
  follow layer 6. E5's passes (#3916, #3917, #3919) are `OptimizerPass`es and follow layer 6 too; each
  already has to carry its own switch. `Passes` (#3928) and E6c (#3915) are used as they are.
  E3b's `holds_at` is untouched apart from where it reads the marks (layer 3).
- **#3852 (the tree evaluators over a live binding).** It rewrites `eval.rt` and `reval.rt`. No
  layer here edits either. Layers 2 and 8 edit `lower/src/lib.rt` and `run.rt`; if #3852's stack is
  open in `run.rt` when layer 8 starts, layer 8 goes above it.
- **#1688.** Layer 1 is the half of what `Semantics` hosts that isn't runtime: the options of lowering and of the phases after it.

**Not proposed now:** moving the runner out of `lower` into a crate of its own (decision 5). `lower`
would still depend on `eval` through `reval`, so the move buys a name and costs a rewrite of
`Run.antt`'s importers. Layer 9 gives the driver its name where it is.

## 7. Risks

- **Layer 3 changes `XCode`'s record** while the E-plan is building on `marks`. It is one field
  renamed and wrapped, and `XCode` is built only in `xir/src/lib.rt` (#3929's blast radius), but it
  should land in one sitting with E3b's reader.
- **Restacking the tail stack costs what was built.** About a third of its 1,900 added lines are
  dropped (the node, `mark_tails` and the lemma splits), and #4005's 350 are restated. In exchange `Agree` keeps its
  statement.
- **`Sound-passes` is unproved** (4). Without it, interprocedural facts are dropped more often than
  they need to be: a cost in speed, never in soundness.
- **`require`'s sketch returns a reference into the code it mutates.** The built form may have to
  return a copy, or split the run from the read.
