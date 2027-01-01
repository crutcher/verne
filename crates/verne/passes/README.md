# passes: the analyses and rewrites after embedding

The passes of ADR 0013's `AnalyzerPhase` and `OptimizerPhase` (#4054, layer 5, #4061): analyses and
rewrites of [`xir`](../xir)'s code, run after `embed` and before an evaluator. It is a crate of its own,
as RFC 13 decided, so no pass lives in the parser or in lowering, and lowering stays a faithful port of
Julia's. The design is `docs/design/phase-reification.md`.

The first analysis is the tail-position analysis, `tail_at`. Its result is a fact
(`XCode.facts.tail_position`, xir), never a statement kind: an analysis that only licenses an
evaluator's choice is a mark (the design, section 5). The analysis manager (layer 6, #4062) runs the
analyses on demand: an analysis runs only through `require`, only when the plan (semantics'
`planned`) allows it, and its result is cached in the code's facts. `TailPositionAnalyzerPass` and the
trivial suffix are layer 7 (#4063). The second analysis is effect inference (E4, #3914, `effects.rt`):
marks (xir's `Mark`) proved of a body, each sound by eval's lift. RFC 06's inference is to become an
analysis here too.

**Use it when** you turn lowered code into what an evaluator runs (`prepare`), need an analysis's
result on a code (`require`), or add an analysis or a transform.

**Not for** the relation a pass preserves: that is eval's `Passes` (#3908, the E-plan, #3687), which
every transform here is to prove, so passes chain.

## What it offers

| Item | What it is |
|---|---|
| `tail_at(x, p)` | Whether statement `p` (from 1) of `x` is a call in tail position, equal to `specs.tail_at`: a call whose value goes to `%p`, after which the walk from `p + 1`, bounded by the body's length, meets only moves of a carrier of the value (`%q = x`), `goto`s, and then a `return` of a carrier. Anything else (a call, a store to a slot or a global, `GotoIfNot`, `enter`, `leave`, `new`) ends the walk: not tail. Linear in the body. |
| `tail_sites(x)` | Every statement of `x` that `tail_at` finds, in order, equal to `specs.tail_sites`. |
| `TailPositionAnalyzerPass::run(x)` | Analysis `TailPosition` (ADR 0013's name, #4063): `tail_sites`, run only through `require`, so only when an enabled consumer needs it (the tail move, `Semantics.tail.on`). |
| `infer(p, w, x)` | The effect marks proved of `x` in process `p` at world `w` (`fx.infer`, `specs/Effects.antt`). Its rows, each under any lawful reply, at `w`, for calls of any type (`entry` and `result` are `Any`), reading nothing: `world_stable` when every statement keeps to its frame (eval's `frame_only`: no `latestworld`, no global assigned); `quiet` and `effect_free` when every statement acts on the frame alone (`pure_frame`: a move, a branch, a `return`, a slot's write, or a call of the builtin table's, `===`, `!==` and `tuple`, by Core's or Base's name); `nothrow` when every statement is calm (`calm`: a move, a `return` or a slot's store of a slot defined there, a statement's value or a literal; a `goto`; a `newvar` or `isdefined`; a call of `===` or `!==` on two such operands, `egal_call`; a branch on a literal `Bool` or on the value of an `isdefined` or such a call, `bool_at`) under the defined slots cached in `x`'s facts, which it checks again (`calm_body`). Each mark is sound (`infer-sound`). |
| `free_check(rs, bodies)`, `free_reads(p, w, bodies)`, `free_mark(w, rs)` | The table check through calls (#3914, E4 IPO layer 3c, `calls.rt`, `fx.free_check`): readings of bindings alone, and every body's statements act on their frame or call a function of Main's that a `read_function` reading of `rs` names. When it holds, every body has `free_mark(w, rs)` (`effect_free` and `quiet`, lawful, for calls of any type, reading `rs`) with `bodies` as the program's table (`lemmas/Calls.antt`, `free-sound`). `free_reads` is the search for `rs`, unproved: a reading for each call of Main's global that `p` binds at `w` to a function no builtin runs. The check decides what it finds. The marks hold for this table only, so a table that gains a body has to be checked again (#3920). |
| `nothrow_check(rs, bodies)`, `pinned_reads(p, w, bodies)`, `pinned_mark(w, rs)` | The `nothrow` table check through pinned calls (#3914, E4 layer 4c, `pinned.rt`, `fx.nothrow_check`): every body's statements are calm, or a call of Main's global on literal arguments that a `calls_entry` reading of `rs` names with the same literals (`Int64`, `Bool`, `nothing`), under the body's cached defined slots. When it holds, every body has `pinned_mark(w, rs)` (`nothrow`, lawful, for calls of any type, reading `rs`) with `bodies` as the program's table (`lemmas/Pinned.antt`, `pinned-sound`). `pinned_reads` is the search, unproved: for each such call, a `calls_entry` reading of the first entry of the table that holds at `w`. The check decides what it finds. |
| `link(p, w, bodies)`, `link_with(w, rf, rp, bodies)`, `accepts(bs, x, m)`, `valid_at(p, w, bs, x, m)` | Link time (#3914, E4 layer 5, `link.rt`, `specs/Link.antt`). The table checks' marks have basis `linked`: each holds with every table that accepts it (`accepts`, `lemmas/Link.antt`'s `linked-sound`), not with any table. `link` runs the searches once over the assembled table, then the checks (`link_with`), and replaces each body's linked marks with the ones they accept (`link-accepted`, `link-sound`). `valid_at` is the one check a mark's user makes where a frame enters the body: readings at the world, and a linked mark accepted by the run's table (`valid-sound`). After a method is added, a mark that fails it isn't used; nothing is rewritten (the entry check #4418 proposes). |
| `defined_slots(x)` | Definite assignment (`DefinedSlotsAnalyzerPass`, `specs/Defined.antt`): before each statement of `x`, in order, the slots (each from 0) defined on every way there. A must-analysis: the arguments' slots at entry, a store to a slot defines it, a `newvar` clears it, a join keeps what every way in defines, a `try`'s catch block nothing; sweeps in statement order until one shrinks nothing, at most one more than the body has statements. The result is kept only if `check` passes it, else it is empty, so it is a certificate whatever the search does (`defined-check`). Effect inference `needs` it. |
| `check(x, r)` | Whether `r` is a certificate for `x` (`df.check`): the entry's set within the arguments' slots, and every edge's target set within what its source's set and statement give. Linear in the edges. |
| `prepare(s, p, w, c)` | `EmbedderPhase`, `AnalyzerPhase` and `OptimizerPhase` on lowered code under `s`'s options, in process `p` at world `w` (`mg.prepare`). Every fact of its result is sound (`prepare-sound`, no premise); with no transform on, its statements are `embed`'s (`prepare-code`). |
| `require(s, p, w, a, x)` | Analysis `a`'s result on `x` (`mg.require`): first the analyses `a` needs (semantics' `needs`, each if planned), then the cached one, or a run in context `(p, w)` cached in `x.facts`; refused (`x` as it is) when `s`'s plan doesn't allow `a`. Read the result from the returned code's facts. The only way an analysis runs. |
| `AnalyzerPhase::run(s, p, w, x)` | `require` for each analysis homed in `AnalyzerPhase` (`mg.analyze`). |
| `OptimizerPhase::run(s, p, w, x)` | Each transform that is on (none exists yet), then `require` for each analysis in `at_exit`, so the evaluator finds every fact it requires (`optimize-exit`). |
| `apply(t, x)` | A transform's step (`mg.apply`): its rewrite, then `keep_only` of what it keeps (`mg.kept`: what it `preserves` whose needs it preserves too, `kept-needs`; `apply-drops`). No transform exists yet. |
| `known_ints(g, x)`, `drop_unused_ints(g, x)` | What is known to hold an `Int64` before each statement of `x`, and `x` without the unused sums of such (`specs/Ints.antt`; `ints.rt`). |
| `IntVersions` | The table of versions for a program's bodies, eval's `Versions` (`specs/Versions.antt`; `versions.rt`): `new`, `extend(bodies)`. |
| `CallVersions` | The table of versions with a call written out, eval's `Versions` (`lemmas/Table.antt`; `call_versions.rt`): `new`. No statement of the binary uses it yet. |
| `Carrier` | Where the call's value is known to be (`specs.Carrier`): an SSA value. Not yet a local slot: a frame too short for a slot loses its write, and the read after it throws `UndefVarError` where a tail call would have returned the value, so slots wait for a proved frame shape (#1697). |

The specs (`specs/Lib.antt`) give the walk as RFC 13's table: `walk_step` for one statement, `tail_walk`
for the bounded walk, `call_carrier` for the call statement's own carrier. `specs/Manager.antt` gives
each analysis's `run` (with the `Context` it reads: the process and the world) and `Sound` (a tail
position is a place where `tail_at` holds; a mark is sound when it is `MarkSound`), `Fewer`, and the
manager. `specs/Effects.antt` gives what a mark says and what is inferred:

- **`MarkSound x m`:** each effect `m` names holds of every run of `x` (its facts aside) that starts where
  `m` holds (`Starts`: every reading of its proof finds at the frame's world what it found, eval's
  `holds_at`), through every binding whose replies are in `m`'s regime (`regime_of`), with any table of
  bodies, at every depth and fuel (eval's `Has`). `quiet`, `effect_free` and `footprint` are stated through
  the recording binding; `world_stable` starts from anchored handlers, as a call's first frame is; `nothrow`
  starts where the arguments' slots hold values, the frame has a place for each slot, and each statement that
  gives a `Bool` holds none or a `Bool` (`Entered`, as eval's `entry_frame` gives).
- **`infer cx x`:** the rows so far (#3914's plan: the meet over dispatch's candidates and the fixpoint over
  a call graph are next).
- **`builtin_row n`:** the builtin table: a function whose call by name gives a value or an exception and
  keeps the process, with or without the program's methods. No program's method can take it (eval's `opens`
  and `fresh` don't name it, #2064), so no lookup is read: its mark needs no reading. A row is added with its
  `Row` proof in `lemmas/Builtins.antt` (most by `refl` and `grind`) and a case of `row-of`.

### Adding an analysis or a transform

- **An analysis:** its id in semantics' `phases::Analysis`, its result type in xir's `R` and `Facts`, its
  `run` (which may read the `Context`), `Sound` (in `Type 1`: a `Type 0` claim goes in `Up`) and `Fewer` cases here, its case in `fill`, and its `run-sound` and `Sound-weaken`
  cases. Every transform drops it until that transform proves otherwise.
- **A transform that keeps the number of statements:** its whole-program theorem is
  [`in-place-passes`](lemmas/InPlace.antt) once each place is left alone or has one silent statement put for
  another whose value nobody reads. `unused-passes` is an example, and its last section shows what such a
  rewrite has to refuse.
- **A transform:** its id in `phases::OptimizerPass` (the first one turns `rewrite`, `preserves` and
  `on` into real cases), its rewrite, and its own `t-passes` and, for what it preserves, `t-keeps`
  (the design, 4). `apply-sound` then stops holding by `keep_only` alone.

### Exported lemmas (`lemmas/Manager.antt`)

`Rattle.passes.specs.Lemmas.Manager`.

| Lemma | Says |
|---|---|
| `run-sound`, `Sound-weaken` | Each analysis's run is sound; a result that claims less than a sound one is sound. |
| `infer-sound` (`lemmas/Infer.antt`) | Every mark `infer` gives is `MarkSound`. `stable-holds` is its `world_stable` row, eval's `has-world-frame` at the body; `quiet-holds` and `free-holds` its second row, eval's `has-logged-at` and `has-effectfree-at` with `pure-s_step` (a `pure_frame` statement's step gives a plain control and keeps the process). A call of the builtin table's is `call-ready` (`lemmas/Builtins.antt`): from each row's `Row` facts, its step through `s_named`, `s_builtin`, `guarded` and `invoke_settled`, or `invoked` with no bodies, gives a value or an exception and keeps the process. `nothrow-holds` (`lemmas/Nothrow.antt`) is its `nothrow` row, eval's `lift-nothrow` with the facts at each place `NoThrowAt` (what the certificate calls defined holds values, place 0 exempt; the frame has room; the `Bool`s' statements hold none or `Bool`s, `BoolVals`, kept by `vals-put`): a calm step ends at a place, a return or an uncatchable throw (`calm-s_step`), and writes no event, so its telling is the step itself (`told_m-quiet`). A call of `===` or `!==` is `call-bool` (`lemmas/Egal.antt`): `call-ready`'s chain with the value's type kept, its builtin giving a `Bool` or a refusal that doesn't defer to Base's source (`OkBool`; `!==` refuses a program's own string, R4609), which `hidden` and `settled` leave standing (`stop-bool`). |
| `tail_at-sound`, `tail_suffix`, `tail-fact`, `SoundProgram`, `limited` (`lemmas/Tails.antt`, #4063) | RFC 13's trivial suffix, on the code itself: at a call where `tail_at` holds, its value `val` at `%p`, the recursion's run of the caller from the next statement returns `val` with the process and the binding's state as they were, or ends at a limit (`limited`: out of fuel, or an exception no program may catch). Any binding, any runner. `tail_suffix` is the induction on the walk's bound: each statement is a carrier move, a `goto` or a `return`, which touches only the frame and tells the binding nothing (`told-frame`). `SoundProgram ci bs`: every code a run reaches has sound facts, so each place a `TailPosition` fact lists is one where `tail_at` holds (`tail-fact`); tail-sim (#1697) takes it as its premise. |
| `prepare-sound` | `SoundFacts Sound (prepare s cx c)` for every `s`, `cx` and `c`: the premise an evaluator feature needs (`SoundProgram`). Built from `embed-sound`, `require-sound`, `apply-sound` and the phases' `-sound` lemmas. |
| `optimize-exit` | Every analysis in `at_exit s` has its result in `optimize s x`. |
| `optimize-none`, `prepare-code` | With no transform on, the optimizer and `prepare` change no statement. |
| `apply-drops`, `kept-needs` | A fact a transform doesn't preserve is gone after its step; a fact it keeps rests only on facts it preserves. |
| `call-free-row`, `call-free-table`, `quiet-of-free` (`lemmas/Calls.antt`, #3914) | The `effect_free` row of a body whose statements act on their frame or call a function Main's global holds (`fn_stmt`: the mark's `read_function` reading names it, and no builtin runs it), when each body a call may enter is an `effect_free` row reading the same (`CoveredAt`). The readings hold where the frame may run (`RunsAt`, `HoldsAt` in `Starts`: its world and each open handler's, as a catch moves it there, `runs-caught`); a step keeps them (`runs-kept`: what the process defines but types is kept, eval's `reads-defined`). A call's step is eval's `call-fn` (`fn-s_step`). `quiet` for such a row comes from its `effect_free` (`quiet-of-free`), since a `quiet` callee may redefine the global. |
| `free-table`, `free-sound` (`lemmas/Calls.antt`, #3914) | A table `free_check` accepts is sound for `effect_free` with its own bodies (`free-table`, from `call-free-row`, each body covered by its own row). Each of its bodies is `MarkSoundIn (some bs)` for `free_mark w rs` (`free-sound`). |
| `pinned-row`, `pinned-table`, `pinned-sound` (`lemmas/Pinned.antt`, #3914, E4 layer 4b) | `nothrow` through calls that dispatch runs one method for (option A of the note on #3914). A statement is `calm_in`: calm, or a pinned call (`pinned_stmt`): Main's global on literal arguments, which a `calls_entry` reading of the mark names (`entry_read`, `lits_eq` on `Int64`, `Bool` and `nothing`; `lits_eq-eq`). The row's facts (`PinAt`) are `NoThrowAt`, the process as the run started, and the readings at the frame's world. Its end (`KeepsNoThrow`) is no catchable throw with the process kept, weakened to `nothrow` for the mark. A pinned call's step is eval's `one-call` on the quiet machine (`pin-s_step`, `calls-quiet`, `told-same`): a body entered in its first frame, which meets `nothrow`'s start (`entry-entered`, with `args_for-length` and `mem-upto`), or a stop no handler catches. The callee's row gives its end (`pin-return`, `Delivers`). A table that `nothrow_check` accepts is sound with its own bodies (`pinned-table`), and each body is `MarkSoundIn (some bs)` for `pinned_mark w rs` (`pinned-sound`). |
| `linked-sound`, `link-accepted`, `valid-sound` (`lemmas/Link.antt`, #3914, E4 layer 5) | `Sound Effects` is by basis (`MarkSoundBy`): a proved mark holds with any table, a linked one with each table that accepts it. `free-sound-over` and `pinned-sound-over` take a summary over bodies that hold the table's, so a body is checked with the table (`x ∷ l`) even when it isn't one of its bodies. `effect-cast` moves an effect between marks with the same regime and readings. `accepts-map` (via `Alike`): the checks read a body's statements and defined slots, never its marks, so marking a table doesn't change what it accepts. |
| `check-nil`, `defined-check` (`lemmas/Defined.antt`) | The empty result is a certificate, so the defined slots' result always is. |
| `require-has`, `require-keeps`, `code-require` | `require` leaves a planned analysis's result, keeps every other known one, and changes no statement. |

### A first rewrite, proved and not in the plan (`specs/Unused.antt`, #4036)

`drop_unused x` puts `nothing` for each statement that only gives a value which no statement of `x` reads:
`Base.+` of two literal integers, a literal, `isdefined` of a slot. It has no Rattle function and no
`OptimizerPass` yet. It is here so that the first transform finds its theorem.

| Lemma | Says |
|---|---|
| `unused-passes` (`lemmas/Unused.antt`) | `Passes` (eval's) holds of a program and the same program with `keep_only ks (drop_unused c)` for its main code and each method body `c`: for every process, host, depth and number of steps, and any `ks`. That is the shape of `apply`. |
| `in-place-passes` (`lemmas/InPlace.antt`) | The same for any edit in place: at each place the statement stays and reads no blanked place, or one silent statement stands for another whose value nobody reads. The number of statements and what a handler covers stay; the facts may be anything. |
| `in-place-passes-along` (`lemmas/InPlace.antt`) | The same where a statement is silent only in the states where a property `I` holds. The pass brings `I`, with a proof that the start has it and that each step keeps it (`Keeps`). `Keeps_from H I` lets a step count on more than the part it keeps. |
| `blind-step_with` (`lemmas/Wiped.antt`) | A statement that reads none of a frame's places `d` does the same whatever they hold. |

What it doesn't do:

- **Lowered sums stay,** also `Base.:+(1, 2)`: lowering reads the `+` in a statement of its own and calls
  `%1(1, 2)`, which is silent only where `%1` holds Base's `+`. A user's `x + 1` reads `Main.+`, as in Julia,
  which a program may bind, and `x`, which may hold anything. The next section has all three.
- **Chains stay:** a sum that only a dropped sum reads goes in a second round. The theorem holds for each round.
- **Nothing is deleted.** Then places move, and `goto`s and the exceptions' paths with them.

### The same for places that hold an `Int64` (`specs/Ints.antt`, #4036)

`drop_unused_ints g x` also drops `x + 1` where `x` holds an `Int64`, as it is lowered: `Main.+`, `_2`, then
`%1(%2, 1)`. A table (`known_ints`) gives each statement what is known before it: the slots and the statements'
values that hold an `Int64`, and the values that are Base's `+`. It is a search and then a check of its result,
and only the check is in the proof. A place is known after a literal, a known place, or `+` of such. A catch
block starts with nothing known. The call goes first; what it read is unused then, and goes in a second round.

`g` is what the body takes for granted (`Given`), and nothing here finds it out: the places that hold an
`Int64` when the body is entered (an argument declared `Int64`), and whether Main's `+` is Base's.

| Lemma | Says |
|---|---|
| `unused-local-ints-passes` (`lemmas/UnusedInts.antt`) | With nothing taken for granted, `Passes` holds for every program. `y = 3` and then an unused `Base.:+(y, 1)`: it goes, also in a loop. |
| `calm-passes` | With Main's `+`, `Passes` holds for a program whose main code only acts on its frame, but for `+` of known `Int64`s, if nothing binds Main's `+` at the start (`Unbound`; `unbound-begins`: a run starts so). `let; y = 3; y + 1; y; end` is one, with no premise left: `calm-example`. |
| `unused-ints-passes` | With any `g`, for a property `J` that every step keeps and that makes `g` true: Main's `+` reads as Base's (`Reads`), and each call gives an `Int64` in the places that the body names (`Fills`). |
| `int-args-passes` (`lemmas/IntArgs.antt`) | **With `Int64` parameters**, `Passes` holds for a program that acts on its frame, adds known `Int64`s and calls its own functions, where each method of a body declares `Int64` at the places that the body takes for granted (`ints_declared`, a check). Asked of the start: a valid process (`ValidP`), nothing that binds Main's `+`, and the readings that say which globals are functions; of the calls, that each enters such a body (`Lands`). |
| `f-passes` (`lemmas/IntArgsExample.antt`) | `f(x::Int64) = (x + 1; x)`, then `f(1)`, on any host, with no premise left: `f` is defined by eval's own steps from `start`. |
| `ints-kept` (`lemmas/Ints.antt`) | Every step keeps the table's property (`Here`), whatever it calls. |

**Open:** `Lands` for a process that has Base's source files: a call of `f` never enters a method whose callee is
another function's type. And statements beyond `simple`: for these, that every step only adds types, and that no
step binds Main's `+` (#4036).

**With the check at entry `f(x::Int64)` needs no premise** (next section): there the values are at hand, so nothing has
to be proved about dispatch.

### Versions of bodies, and their check at entry (`specs/Versions.antt`, #4418)

A body with an unused sum gets a version: its code after `drop_unused_ints g`, beside the body, which stays. eval's
`Versions` asks before each turn whether the machine may go on in a version (`ask`), and it may where all of this holds:

- the frame is a body's, at its first statement, with no handler and no pending reply;
- each argument that `g` names holds an `Int64`: the check reads the values, not the method's signature;
- if `g` counts on Main's `+`, nothing binds that name now: Main has none of its own, and no module that it uses exports one. Such a version is only made for a body that calls nothing but
  `+` of known `Int64`s (`all_calm`), since a call may bind `+`;
- the frame has the body's slots and places, and the version's number fits a machine word.

Anything else is a no, and the body runs. So a sum over a `Float64`, a vararg tail or a
type runs in the body. The pick (`pick_ints`) proposes `g`: the arguments that unused sums read. It is a search, and no
proof depends on what it finds. A body of more than 256 statements gets no version, as the table of its places grows with
the square of its size. A run's own top-level code gets none either: only bodies do.

| Lemma | Says |
|---|---|
| `versions-kept` (`lemmas/Versions.antt`) | **The run with these versions ends as the run without:** the same result, process and binding state, for every program, binding and limit. No premise but that the state's frames are in the program's code, as every start is. |
| `versions-right` | The same for each state that the check gives, for any pick that names Main's `+` only for a calm body (`Careful`). It is what eval's `versions-same` asks (`Right`). |
| `ints-fall`, `ints-same` | The laws that eval's `Versions` and `SameVersions` ask of a table. |
| `entered-same` (`lemmas/Entered.antt`) | A frame in code edited in place ends as in the body, from any state in which the edit's property holds. |
| `ask-weight`, `ask-blind` | The check keeps the machine's measure, and reads no event. |

`versions.rt` keeps the table (`IntVersions`). It starts empty, and a version is made the first time that a run enters its
body, so a program pays nothing for the bodies that it doesn't enter. `lower` gives it to each statement that the binary runs on the machine (`run_code_told`), but for a
process with no method bodies, which takes the loop without versions: Base's methods have bodies, so that is rare.

## Calls written out in a loop

`CallVersions` is a second table. Where a turn of a loop begins, the check looks at the types that the frame holds and at the functions that
the names hold, asks dispatch for the callee, and if all of it fits, the run goes on in a version of the body with that call's body in place of the
call. The first call that fits is written out, and the others stay calls, whose results have a known type (`kept_calls.rt`). The check is made at
one state in 4,093, and the state's fuel says which.

A version takes more steps at some places than the body does, so it gets 64 times the fuel. That has to fit in 64 bits: with today's limit
of 2^62 steps no version is entered.

| Lemma | Says |
|---|---|
| `call-run` (`lemmas/CallRun.antt`) | **For every program and limit, a run with these versions ends as the run without, or that one is out of fuel.** |
| `enough` | Where the run without them isn't out of fuel, both give the same result, process and binding state. |
| `table-right-at` (`lemmas/Table.antt`) | The same at each state that the check gives, also for what is told up to where the run without them is cut. |

What is told where the run without them is out of fuel isn't the same, only a beginning of it. So this table is `Versions` and not `SameVersions`, and `lower`'s
contract, which promises equality, doesn't allow it. The pass takes `Int64`, `Bool` and `nothing`, callees that make no call of the program's own, and no code that throws or uses the heap.

## What is proved, and what is open

`PROOFS.md` is the ledger. Every function is proved equal to its spec, and the manager keeps every fact
sound (`prepare-sound`). The semantic
claim, `tail_at-sound` (RFC 13's `trivial-suffix`), is proved on the recursion (`lemmas/Tails.antt`, #4063).
What is open is tail-sim itself: the machine with tail moves agrees with the recursion on a `SoundProgram`
(#1697).

## How it is checked

- Every function is proved equal to its spec (`PROOFS.md`).
- `passes_test`: `tail_at` on the shapes of RFC 13's `lowered.out`; `prepare` under the reference
  profile (no fact) and with tail calls on (the tail positions, nothing else); `infer` on a body that keeps
  to its frame (one `world_stable` mark) a body with no call (that mark, then `quiet` and `effect_free`), and one with a `latestworld` or a global's store (none).

```
bazel test //crates/verne/passes/...
```

## Pitfalls

- **Statements are numbered from 1**, as `xir`'s `stmt_at` numbers them; `tail_at x 0` is false.
- **Never read a fact without `require` before it** (or `prepare`'s `optimize-exit`): a `None` means
  not computed, which differs from an empty result.
- **`OptimizerPass` has no variant yet**, and a spec's clause sees one value of an empty enum, so
  `rewrite`, `preserves` and `on` are constant clauses (semantics' README).
- **`passes` reads eval's specs** (for what a mark says), so eval can't import `passes`: a lemma that needs
  both, such as layer 7's trivial suffix on the code (#4063), goes in `passes/lemmas`.
- **A slot is no carrier** (#1697): `x = f(n); return x` is not a tail call until a frame's shape is
  proved.
