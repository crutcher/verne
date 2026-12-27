# How it works, for whoever works on this

[README.md](README.md) says what is claimed and how to repeat it. The script
quotes `EvalIr.move` once, checks its meaning in AnTT and specialises its
Core code with a [certificate emitter](emit.ts), an earlier form of the one
in [melt-proof](../melt-proof). [Integration](INTEGRATION.md) describes the
runtime work that remains.

## What a run leaves

Each run uses a fresh directory. `source.sh` archives Verne at
`df4811234e33` and adds the two modules in `budget/`. `driver.sh` adds a trace command to a
scratch copy of the lowerer's driver. `run.ts` builds the examples and
exports the whole program. `finish.ts` derives the proof, reads back
the code, specialises it, runs the checker and checks the complete AnTT
project with `--no-cache`. Intermediate calls may use the cache.
AnTT runs sequentially, with one worker, 12 GiB and a 595 second timeout
per call. The script stops on a failed check or comparison.

Look in the printed `moves-*` directory. It contains the displayed IR
(`.ir`), traces (`.trace`), the staged sources (`Rattle/src`), standalone
input (`work/roots`), proof index (`work/equations.tsv`), generated
modules (`src`), shared Core programs (`whole.core`, `term.nf` and
`step.nf`), checker inputs (`graphs/*.wire`) and the final `check.log`.
The normal forms can be large.

The complete sample project took 51.76 seconds for the cache-disabled
check of 30,830 declarations in 166 modules. This includes the earlier
controls, five graphs and their entry proofs. Each timing here and
in the next section covers one check on a shared machine. It excludes
generation and normal-form export.

## How the other definition works

In [one-evaluator](https://github.com/crutcher/verne/tree/rfc02/engines-fast/docs/frontier/rfc02/one-evaluator), `gen/quote.ts` reads
elaborated definitions. Each becomes a typed term with three fields.
`code` is Core, `mean` is an AnTT function of the environment and `ok`
relates them. The relation interprets a pair field by field. A closure
must take every represented argument to a representation of its prescribed
result. Under any continuation, a successful run must pass a related value
to that continuation. `terms/src/Sound.antt` turns this into a result
theorem for the empty continuation. It does not establish termination.

The generator emits introductions, projections, folds and pattern matches.
It links earlier closed terms at each use. An equation compares the
meaning of a named term with the original definition. Small equations
reduce directly. Large ones abstract over dependencies and compose their
equations. Some matches need a proof by cases. Generated `Whole.eqWhole`
applies the equations for `Step.move` and `Choice.ours` to get
`mean whole tt ≡ move ours`. `gen/Finish.antt` adds the view and the
driver's prefix theorem. Given the driver and recording equations,
`gen/Talk.antt` proves the report, view and both streams in `complete`.
`missing` retains the prefix and streams when the view fails. The Rattle
proofs under `proofs/` cover execution machinery.

The matching snapshot matters. On a shared machine the cache-disabled
check at `528616b32` took 130.87 seconds for 105 modules and
5,617 declarations.
[The version note](https://github.com/crutcher/verne/blob/rfc02/engines-fast/docs/frontier/rfc02/one-evaluator/README.md#the-definition-that-this-follows)
describes the breakage against a newer definition.

## Quoting Verne

`front.ts` adapts a scratch copy of that generator. `derive.ts` writes
the following modules from the dependency closure of `move` alone.

* `Shapes` supplies a representation for each type. `Build` and `Eliminate`
  give typed instructions with proofs. `Patterns` handles the matches in
  histories of recursive calls. `Tabulate` builds these histories for
  naturals, lists and mutually recursive values.
* `Chain*` contains one term per dependency, in order. The file index
  gives the source name, module, term and kind of check. For a public
  definition, its body has a meaning equation. `Instructions.named` uses
  the equation to give callers the original meaning while retaining the
  generated code. This keeps later checks small. Sealed bodies open
  locally. An unknown rule stops generation.
* Of 3,009 terms, 2,920 have individual equations. Eight lenses and one
  list length use separate rules. The 77 compiler helpers and three
  private byte encoders have typed terms whose meanings are checked in
  their callers. There is no independent public equation for these 80.
  No dependency is assumed correct as an opaque Core operation.
* `Quoted.agrees` gives `mean quoted tt ≡ EvalIr.move`. Its arguments
  are the stack limit, outer code, optional body table and state.
  `Codec.inverse` proves that the decoder recovers a represented `Moved`.
  A successful call on represented arguments therefore gives the exact
  move, including pending requests and stopped outcomes.

There are five differences worth checking on a later revision.

* The other definition has a `Do` effect with continuation fields. Verne
  uses state transformers with `Step E A`. A fold must substitute both
  parameters before reading the motive.
* A lens has two functions and three laws. Only the functions are data.
  `Instructions.lens` compares both projections to those of the original
  record, whose laws remain available in AnTT.
* The other definition has mutual types too. Its single-node folds give
  unit for results from another family member. Here a mutual family needs
  separate result types and sometimes two functions on one history.
* The other definition can put a task into `waiting` with a request. Here
  a request lives in `Pending`. Service belongs to the listener.
* Verne has a `bigint` constructor carrying an integer `ℤ`. The 13
  reachable `Rattle.bigint` definitions use integer and natural arithmetic.
  No new Core opcode or foreign service is needed.

The previous 145,795-node program lost the second member of two pairs.
The old history reader used the first local eliminator. `front.ts` now
reads the final product and constructs both members. The corrected
program has 145,854 shared instructions. `Regressions.antt` checks the
source answers for materialising an empty list and printing an empty
tuple. `regressions.ts` calls both functions in the emitted code.

The direct emitter and the normal form of `Quoted.wholeCode` must have
the same root after interning by constructor and child numbers. The same
test compares the wrapper and `Guard.step`. The compiler consumes AnTT's
`step.nf`. Neither comparison is needed as a premise of the AnTT theorems.

## From a certificate to a listener answer

The guarded step costs 30 more shared nodes. Its quiet input holds
the limit and program. Its other input is a whole `Moved`. A stop,
pending request or nonempty trace makes it keep that input unchanged.
Otherwise it applies the quoted move. `Guard.one` proves the rule for
one completed Core execution.

`Landings.antt` gives the entry states. Register zero holds activation
fuel. The remaining natural registers hold one word or three tuple
elements. The first four examples use world 1 and small fixed stores.
The wrapper enters `g` as outer code with `f` in the table and an interned
call signature. The fifth uses the decoded prelude table. `graphs.ts`
specialises the same step for all five, with no per-statement equations.

| Entry | Blocks | Tickets | Extra certificate bytes | Silent sample turns | Answer |
| --- | ---: | ---: | ---: | ---: | ---: |
| `f(41)` | 9 | 3 | 10,498 | 3 | 42 |
| Sum down from 5 | 77 | 9 | 240,061 | 77 | 15 |
| `g(41)` calling `f` | 17 | 3 | 10,904 | 7 | 42 |
| Loop over `(1,2,3)` | 104 | 7 | 251,265 | 58 | 6 |
| `f(41)` at body 24 with a caller | 10 | 3 | 10,520 | 4 | 42 |

Blocks include exits. Bytes include extra table rows and count changes
in the decimal wire format. The shared instruction table lives in the
base file. Each graph can leave early. `graphs.ts` also compares 225
successive states across eight runs with Core through return, including
wraparound and a signed range exit.

1. The [checker](../melt-proof/checker/src/lib.rt) replays each ticket
   and each certified jump. It verifies the evidence for shortcuts and
   compares the destination after register substitution. Its Boolean
   equals `Checker.verdict`. A true result implies `Checked`.
2. `Theorem.compiled` gives a bounded count and exactly that many
   `Moves`, starting from a found block whose facts hold. In each generated
   `Graph*`, `fixed` and `start` check the quiet input, first block,
   empty facts and full state for arbitrary registers.
3. `WholeHit.prefix` applies `Guard.one` and works backwards from a
   decoded live, silent end. An earlier boundary would still be visible.
   `hit` therefore gives positive progress and `Budget.Silent`. A zero
   count or ineligible end is a miss. `madeProgress` evaluates the sample
   prefix in AnTT. Given acceptance, `answer` leaves the last turn to
   the listener and checks the returned word and unchanged binding.
4. `WholeHit.sound` allows any lookup returning a valid entry or a miss.
   `listener` combines `Checker.right` and `BudgetProof.budget`.
   Equality covers all listener budgets, states, foreign bindings and
   binding states. The listener checks that each hit fits.

## After loading the prelude

The driver loads 23 bodies before defining `f`. `prelude.rt` checks
the observed slots, caller and worlds. `prelude.ts` decodes all 24
bodies and the outer call. `PreludeRun.selected` checks the whole
`CodeInfo` at code 24, including its site. The trace gives declaration
186, frame and latest world 34, and Base world 32. The fifth graph fixes
the uninspected parts of the process to sample values, with no names in
`Base` and an empty type store. So no state that the real prelude leaves
can match it. The row below can.

A separate compact increment row has a wider proof. `Prelude.exactAt`
transfers the checked singleton prefix to any table where `code_at`
selects this body. It requires the global `+` to resolve to function 45.
The matcher checks for an absent Main override, the code and entry pc,
self and integer slots, empty result cells and statics, no request and
an empty trace. Integer addition here bypasses method lookup. No world
equality is needed after dispatch. `Prelude.hit` quantifies over the
word, world, callers, Base bindings, method tables and any 23 preceding
bodies. `shadowMiss` covers a Main override. `PreludeRun.result` checks
the three-turn hit and both returns on the decoded table.

## Limits of the evidence

The input to the proof is reconstructed. `stage.ts` copies the specs
and supplies the generated namespace using `../fast-paths/types.ts`
and a few extra declarations. The scratch lowerer, display readers,
loading and arrival at the entry state are outside the theorem.
The first four examples use simplified tables. The prelude proof starts
inside the callee. It does not prove the loader or dispatch into it.

AnTT uses its native natural, character and string extensions. Acceptance
is measured with the compiled Rattle checker on in-memory values supplied
by the wire reader. The file writer, reader and correspondence to the
generated AnTT graph are trusted. There is no kernel reduction of those
five certificate files. No theorem here covers the binary, a deployed
row matcher, arbitrary source programs or the speed of a future runtime.

## Earlier controls

The same command keeps the earlier experiments as cross-checks.

* `inspect.ts` and `quote.ts` specialise a single statement at a time
  for increment and sum. `prove.ts` checks the arms against `move`
  and 520 ticks of compact Core. `certify.ts` cuts the edge before
  return or exhaustion. `link.ts` computes the cell requirements at
  each pc. `Prefix.antt` and `Listener.antt` prove the prefix and
  listener equations for a singleton table. The compact graphs have
  9 and 71 blocks, with 75 and 404 Core instructions respectively.
* `Cases.antt` covers 196 moves and 50 prefix and hit decisions.
  `Concrete.antt` checks source traces for 265 moves in total, adding
  tuple iteration, indexing, a call and a request. The general Core
  interpreter compares each full result with its encoded expectation.
  The test input encoder is shared between the two sides.
* `Calls.antt` specialises a known call by hand. `Loop.antt` checks
  the fixed three-word loop at every pause. `Index.antt` leaves the
  builtin opaque. With the prelude, `vector.jl` stops at `Main.Vector`
  with R2500. The tuple control uses an unannotated argument.
* The replay timings use `../melt/counter.ts` on the common 196 moves.
  Both exclude loading and start after five warmups. The compact path
  averages 100 passes. The general path averages five and reuses
  memoised name lookups. These paths carry different state layouts.
