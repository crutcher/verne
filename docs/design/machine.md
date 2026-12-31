# The machine: a call waits as data

How Verne runs a call: the caller becomes a value in a list, and the run is one loop over that list.
The definitions are in `crates/verne/eval/specs/EvalIr.antt`, under "The machine". The research behind
them is RFC 02 (#921).

**Where it stands:** both evaluators are kept (the maintainer's decision, 2026-12-25, reworking #1161 to
#1167): the recursion and the machine are each a root that a host can run, and lowering's theorem is
stated over the machine. **Recursion depth stays part of the semantics:** the machine's limits are the
recursion's, so a program gets the same result and process from either, which is proved (see "Two roots" below).

## Why

The plain way to run a call is by recursion: the step that meets the call runs the callee's whole body
inside itself, on the host's stack. Three things follow.

- **The budget can't be shared.** The callee starts with the fuel its caller has left, but nothing comes
  back, so a loop of calls spends the same fuel again in each (#664). The machine keeps this rule for
  now, so that the two agree; a budget for a whole run is a later choice, for both at once.
- **Depth costs native stack,** about 3 KB a call, on a thread that has to reserve 1 GiB.
- **Nobody can look at the callers.** A collector needs their frames as roots (M8), and `try` needs
  their handlers (M10). In the host's stack, neither the spec nor the code can read them.

## The shapes

```
Machine   = { frame, process }                   the running activation; as before
Frame     = { slots, values, statics, handlers, excs, at }   an activation's own; `at` its version handle (#2878)
State     = { code, pc, fuel, m : Machine, callers }   it, its place in its code, its fuel, and who waits
Suspended = { code, pc, fuel, frame, dest }      a caller: where it goes on, and with what
Dest      = to_ssa i | to_place target           where the callee's value goes in it
Process   = { store, trace, current }         what the run has defined, its events, and the module it runs in (#2872)
Store     = { globals, base_globals, modules, defs, version, seals, bodies, heap, naming, space }   the binding store (#2868); version is world age (#2873); seals the images closed, Base's first (#3426)
```

`callers` is a list with the innermost caller last, as the code's `Vec` holds it. `code` is a number: 0
is the run's own code, and `b + 1` is the program's method body `b`. The process isn't in a `Suspended`,
because there is one process: a caller goes on with whatever its callee left in it.

A frame holds only a version handle into the store (ADR 0010 case 0001, #2878): `at`, the store's
version it runs in, a world in Julia's words. A run's first frame is at the store's newest version
(`entry`), a callee's frame at its caller's (`entry_frame`), `latestworld` moves the running frame to the
newest, and a catch moves it back to its handler's. Dispatch reads it (`frame_at`). A pop gives the caller
its frame back, and so its version: a `Suspended` keeps no world of its own.
The tree evaluator's `State` holds the same handle, `at`, which a call reads as the machine's frame's
(#2878, layer b); it defines nothing, so it stays at the start's version. Lowering's `reval` holds one
too, `RState.at` (#2878, layer c): it starts at the newest version, as a run's first frame does, and keeps
it, since `reval` defines nothing. A type called with no method bodies (`bare_m`, `bare_r`) reads the
handle, as dispatch does. Refine's `Agree` relates the machine's frame's handle to `reval`'s, and Front's
`Matches` `reval`'s to the tree evaluator's. A read of Main's global reads the handle too (#2877,
`EvalIr.read_global`): the binding's partition that covers it (`find_at`), the machine's at the frame's
version and `reval`'s at the state's; so do the machine's reads of Base's own bindings (`read_base`) and of a
module's (`read_user`, `Modules.module_get_at`, #3373). While each binding is one whole partition that is the newest
(`find_at-whole`), which is how Front's `read-agrees` meets the tree evaluator, whose globals are plain
cells, one in every version.

## A move

`move` takes a `State` to the next one, or to how the run ends. It runs one statement, with `s_step`,
which sees only the running activation and answers with what to do next:

| The statement | The move |
|---|---|
| has no fuel left | the run ends out of fuel |
| goes on, or jumps | the same callers, a new `pc`, one unit of fuel less |
| calls a method | push: the caller is suspended at the statement after, with the fuel it has left, and the body starts in a new frame with that same fuel |
| calls with `depth` callers waiting | the run ends with `StackOverflowError` |
| returns, and a caller waits | pop: the caller's frame (so its version) and fuel again, the value put at its `Dest` |
| returns, and none waits | the run ends with the value |
| throws | the run ends with the exception (M10 will look for a handler among the callers first) |

A pop can throw: `x = f()` stores into the global `x` after `f` returns, and the store may be refused.

**Each move costs one unit of the running activation's fuel**, and a callee starts with what its caller
has left, as `runner` gives it: so the machine runs out of fuel exactly where the recursion does. A return
is the callee's last move, not one more.

`s_run` moves until the run ends. It is total by a measure, not by a budget: `weight` bounds the moves
left (`cost f d` for an activation with `f` fuel and room for `d` more callers, summed over the callers),
and every move that goes on lowers it (`move-weight`), as does serving a request record (`serve-weight`; both: `turn-weight`). The code's loop has the same measure.

**The foreign binding stays out of the move** (#2479, layer 3c). A step that calls a foreign entry pushes a
request record; the drivers (`s_run_to`, `s_listen_with`), which hold the binding and its state beside
the machine (`Machine × S`), serve it at the next turn (`turn`) by the binding's model, and `move` never
sees the binding. So lowering's proofs, over the refusing binding's instances `s_run` and `s_listen`, are
unchanged, and the agreement (`s_eval_ir_in_with-agrees`) holds for every binding's model and state.

**The drivers tell** (#3370), as the recursion's do. Each move's step tells its events to the environment
binding as the step ends (`spec.move_told`; a failed write throws), and the drivers leave the state quiet;
from a quiet state that is `move` through the pair of bindings (`both`) with its end `hushed`
(`move-hushed`, `turn-hushed`). `s_run_to` hears the state's events first and runs to the end, the run
being `s_run_with` with the told events taken out. The roots that keep the old contract (`s_run`,
`s_listen_with`, `s_eval_ir_with`) tell a collecting binding and put its events back.

## What stays

With no method bodies, nothing is ever pushed, and the machine is the evaluator it was. That is proved
(`crates/verne/eval/lemmas/Machine.antt`), and it is why lowering's proofs hardly change:

- `s_step-none`: a step of the machine is `step`.
- `s_run-flat`: a run of the machine is `run_from`, whatever the room.
- `s_eval_ir-flat`: so `s_eval_ir` is `eval_ir`. Lowering's theorem, `lower-refines`, is stated over
  `s_eval_ir`.

## One step, two drivers

A statement is run by one piece of the spec, `s_step`, and by one piece of the code, `s_step`, on both
roots. Dispatch is shared too: `s_apply` finds the method and builds its frame (`Called`: a value at once,
or `enter k fr`). What differs is only what is done with an `enter`:

- the recursion runs the body there, by `run_called` (`run_control`'s `s_call` case), and the code's
  `step_to` calls `run_body_to`;
- the machine pushes it (`moved`'s `s_call` case).

The recursion's `step_with` is defined so (#2479, layer 3b): `s_step`, then `run_control` (a push run by
recursion, its value put at its `Dest` by `deliver`; a foreign call's request answered in place). The
code's `step_to` is proved against it. What is not shared is each root's driver: `run_from_to` with its
recursive call, and `s_run` with its callers' list.

## Two roots

The recursion (`eval_ir`, `eval_ir_in`, `run_program`) and the machine (`s_eval_ir`, `s_eval_ir_in`,
`s_run_program`) take the same arguments and give the same `Result × Process`. They differ only in where
a waiting caller lives: on the host's stack, or in `State`.

**They agree, exactly** (`crates/verne/eval/lemmas/Agree.antt`): `s_run_program ≡ run_program` and
`s_eval_ir_in ≡ eval_ir_in`, with `s_eval_ir-flat` for `eval_ir`. The proof is a simulation, `sim`, by
induction on the levels of calls left and, within one level, on the fuel: each step is `step-factor`, and
a callee's run is the machine's walk of it lifted over its caller (`ends-above`, from `move-above`). The
one place they differ inside is that a callee out of fuel is `out_of_fuel` on the machine and
`exhausted` thrown in each recursive caller; `out_of_calls`, which both roots apply, makes them one.

Recursion depth is part of the semantics on both. The recursion counts its levels down from
`Limits.call_depth` (`runner`); the machine counts its waiting callers up to the same number. Both raise
`StackOverflowError` at the same call, with the same process, and both run out of fuel at the same move.

`semantics`' `fits` theorem (`call_depth · CALL_FRAME_BYTES` and the parser's levels within the stack) is
about the recursion's path, where each level takes host stack. The machine's callers take heap (about 0.8
KB each), so on its path `fits` is more than is needed; it stays while the recursive path exists.

One more lemma is for later proofs about calls. `move-above`: a move with other callers `k` below its own
is the same move, with `length k` more room. So what a body does can be proved once, on an empty list,
and used under any callers.

## Stopping and going on

A `State` is a value, so a run can stop after any number of moves and go on later (#921, re-ported from
#1165 and #1166 onto the two roots):

- `s_listen n` (`crates/verne/eval/specs/EvalIr.antt`) makes up to `n` moves and stops after the first that
  makes an event. Where it stops, the run goes on to the same end (`s_listen-going`, `s_listen-stopped`),
  and if `n` isn't 0 it has fewer moves left (`s_listen-weight`). `take_events` takes the events out of a
  paused state. No move looks at the trace (`crates/verne/eval/lemmas/Trace.antt`, `s_run-after`), so
  taking them out changes nothing else (`s_run-quiet`).
- Lowering carries that up to a whole program (`crates/verne/lower/specs/Run.antt`, "A program
  part-way"). `Running` is a paused program, and `whole_of` is what it has left to do, done: how it ends,
  its process, and which top-level statement stopped it. `advance` takes it a little further: its contract
  is that `whole_of` is the same before and after, and that the program is over or nearer its end
  (`Nearer`), so a pause can't become a halt. `take_trace` takes out what the run did so far: `whole_of`
  is the same, with those events in front (`crates/verne/lower/lemmas/Pause.antt`).
- **Which root pauses where.** On the machine, `advance` pauses inside a statement, after each event: so
  a host that writes what `take_trace` gives, then advances, writes each `println` before the program's
  next move, in program order. That is the eager binding (#367, and the maintainer's answer on #921). The
  recursion can't pause inside a statement, since a waiting caller lives on the host's stack; there
  `advance` runs a whole top-level statement, and its events come out at the statement's end, still in
  order. Through a binding it needn't pause (below): `advance_to` hands each step's events on as it ends.
- **The recursion through a binding** (the maintainer's decision on #921: keep the recursion, and give it
  the environment binding). The recursion still can't pause, but it needn't: it runs with a `Binding`,
  the binding's operation for effects (`crates/verne/eval/src/process.rt`), and `run_from_to` hands each
  step's events to it as the step ends, at every depth of calls. So through a binding that writes them out,
  each event reaches the outside before the next step, in order, as on the machine. What a binding keeps
  is its own (`hear_all` of its `hear_one`: Writer's `tell` into any state); the collecting binding,
  `Vec<Event>`, keeps the list, and through it the recursion is today's (`run_from`, `eval_ir_in`). The
  proof rests on the recursion being blind to its trace too (`blind-runner`, `run_from_with-quiet`), and
  through any binding both roots hear the same events (`s_eval_ir_in-heard`). Lower carries it up to a
  program (`advance_to`, whose contract `Taken` says what the binding heard, then what is left, is what was
  left), and the cli to the host's binding (`step_to`, a `Teller`; the binary's writes each effect as it
  comes).
- `whole_of` doesn't say which root runs it: the two agree exactly (`PauseWith`'s `run_code_w-closed`,
  from `s_eval_ir_with-flat` and `s_eval_ir_in_with-agrees`). That a statement's run doesn't see the
  trace before it needs no agreement: it is the recursion's own (eval's `eval_ir_in-after`,
  `eval_ir_in_under-after`, from `blind-runner`). Fuel is counted the same on both, so nothing here needs
  agreement "up to fuel".

## Choices, and what would change them

| Choice | Now | It changes if |
|---|---|---|
| Room | the profile's `call_depth`, as the recursion's; about 0.8 KB a caller | Verne's depth limit is decided to be memory, or not to be Julia's `StackOverflowError` at all (RFC 01) |
| The limit's form | a call compares how many wait with the room | never: `move-above` rests on it |
| Fuel | one unit a move, each activation its own, the caller's left at the call (as the recursion) | one budget for a whole run (#664) is chosen, for both evaluators at once; a faster engine wants to charge only jumps back and calls (RFC 10) |
| Frames | copied into `Suspended` whole | M8 needs them in one place; `State` already is one |

## What it is for next

*Task list frozen at 2026-12-28; the plan is [#921](https://github.com/crutcher/verne/issues/921)'s sub-issues.*

- **M8, the collector:** the roots are a function of the `State`: the running frame, each caller's
  frame, and the globals.
- **M10, `try` and `catch`:** a handler is one more field of an activation, and a throw pops callers until
  one has a handler.
- **Output as it happens:** done (above). The cli's `session::step_to` tells a session's effects to the
  host's binding as they happen, and the binary's binding writes each as it comes, before the program's
  next step, on either evaluator: measured on a loop that prints for ever (`tools/shell/probe.sh --mem
  1G`, 5 s, on main of 2026-12-25 with stack #1663), the recursion wrote 605,173 lines and the machine
  612,622, each at a flat 1.7 MB. A write that fails (a closed pipe) ends the run with status 1 and
  nothing on stderr; Julia raises a catchable `IOError` (EPIPE) there, which is the open question on
  #921.
