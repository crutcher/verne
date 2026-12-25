# RFC 13: Tail calls and what a backtrace means

*Draft, 2026-12-24, against `main` at `59866b0`. Revised the same day after the maintainer's answers on
#1635 ([comment](https://github.com/crutcher/verne/issues/1635#issuecomment-8059159766), and the
follow-ups that name SICP and answer questions 5, 7 and 8). Not a decision. Research only; no code
changes. Paths without a prefix are under `crates/verne/`. The Julia probes and their outputs are in
[research/probes/tco/](../research/probes/tco/README.md).*

## Decided so far

The maintainer answered on 2026-12-24:

| Question | Answer |
|---|---|
| Is call depth something programs observe? | **Not the concern.** The concern is the **semantics extension for backtraces**: what a backtrace means once tail calls drop frames. Scheme has answers, through **SICP**. This RFC is now centred on that. |
| Which evaluators get tail calls? | **Deferred** until the backtrace semantics are settled. Direction: on the machine, tail calls are an **environment-binding option**. On the recursion they are also an option for now; the recursion may later need its own implementation. Both exist for speed. |
| A switch? | **A host switch in `Limits`, off by default**, and off in `difftest` and the reference profile. |
| What is a tail call? | **Wider, via analysis**: not only the adjacent `%i = call(…); return %i`, but any call after which an analysis shows only trivial code before the return. Never a handler or `finally`. |
| A compile-time rewrite? | **Waits for the backend** (RFC 06's types, #353's seam). |
| Julia's uncatchable overflow | **Filed** as an `upstream-julia` note: #1655. |
| #745's `#self#` | Means **the same function**, any of its methods, as Julia uses it. It does not mean the same method. |

**How the two switch answers fit together** (my reading; cheap to change): `Limits` is the record the
host fills, and the environment binding the machine runs under (#921's decision, which already lets the
binding choose how effects are delivered) carries `tail_calls` from it. No Julia code can read or set it.

## Context

Verne runs a call in two ways, and keeps both:

- **The recursion.** `runner` (`eval/specs/EvalIr.antt:556`) runs the callee's body inside the
  caller's step, on the host's stack.
- **The machine.** `move` (`:734`) pushes the caller onto `State.callers` as a `Suspended` (`:674`) and
  starts the body (`moved`'s `s_call` case, `:717`).

Both raise `StackOverflowError` once `Limits.call_depth` callers wait. The two agree
(`s_run_program-agrees`, `eval/lemmas/Agree.antt:304`). The maintainer has said that fuel need not
match between them (#921).

**What tail calls do.** A *tail call* is a call whose caller has nothing left to do but return the
callee's value. Proper tail calls drop the caller's frame at that call, so a loop written as recursion
runs in constant space.

**Why backtraces become the question.** Verne has no backtraces yet. M10 brings `try`, `catch`,
`stacktrace()`, `backtrace()` and `catch_backtrace()`, and printed error traces. Once frames can be
dropped, what those show has to be defined.

## Problem: a backtrace has two meanings, and tail calls separate them

In Julia a backtrace means **the calls in progress**. Julia never drops a frame. It even rebuilds frames
the compiler removed: an inlined call has no machine frame, yet `stacktrace()` lists it, marked
`inlined=true`, at its caller's address (`inlined.out`). So in Julia, "the calls in progress" and "the
work still pending" are the same list.

Under proper tail calls they differ:

- **The calls in progress** include every caller that tail-called and has nothing left to do.
- **The pending work** (the continuation) holds only the callers that still have work to do.

A Verne backtrace with tail calls on must say which list it shows. If it shows the second, it must also
say whether, and how, it records the callers it left out.

**It is visible to programs.** `stacktrace()` returns a `Vector{StackFrame}`, so a program can count
its frames. The printed trace of an uncaught error is part of the output that conformance compares
(ADR 0008).

## SICP's answer: the stack holds pending work

SICP is the maintainer's reference for this. It never defines a "backtrace", but its machine fixes what
one would show.

- **Process, not procedure** (§1.2.1).
  - A recursive process is "characterized by a chain of deferred operations", which "requires that the
    interpreter keep track of the operations to be performed later on".
  - An iterative process "is one whose state can be summarized by a fixed number of state variables".
  - "We must be careful not to confuse the notion of a recursive process with the notion of a recursive
    procedure."
  - An implementation that runs "an iterative process in constant space, even if the iterative process
    is described by a recursive procedure" is "called tail-recursive" (footnote 31: the IEEE Scheme
    standard requires it).
- **The explicit-control evaluator** (§5.4.2, "Sequence Evaluation and Tail Recursion").
  - It does not save `continue` before the last expression of a sequence, so "our evaluator is
    tail-recursive".
  - The variant that saves for every expression gives the same values, but "these extra saves will
    accumulate during a nest of procedure calls", and an iterative process then needs "space
    proportional to the number of iterations".
- **The stack as a measured quantity** (§5.4.4).
  - The simulator reports `total-pushes` and `maximum-depth`.
  - Exercise 5.26 asks to show that the maximum depth for the iterative factorial "is independent of
    n".
  - Exercise 5.27 asks for the recursive factorial's depth as a function of n.
  - Exercise 5.28 removes tail recursion and shows both grow linearly.

**What this gives Verne:**

- **The stack is SICP's.** Verne's machine is SICP's register machine with `callers` as its stack. A
  `Suspended` is the registers a caller saved, and a frame on the stack is a deferred operation.
- **A backtrace is the continuation.** Read off that stack, a backtrace is *what remains to be done*.
  It is not the history of calls. A tail call leaves nothing to show, because nothing remains to do in
  the caller.
- **Exercise 5.28 is the agreement theorem.** The two variants of SICP's evaluator compute the same
  values, and only their stack depth differs. That is exactly the statement "the evaluator with tail
  calls agrees with the one without, up to depth" (below).

## How Scheme systems keep backtraces useful

Every Scheme system takes the backtrace to mean **the continuation**. Clinger 1998 and R7RS §3.5 define
proper tail calls as a space property and say nothing about debugging; neither text mentions a
backtrace. The systems then add, optionally, a **bounded and labelled record of history**.

| System | What a backtrace shows | What it adds for the tail calls it dropped | Source |
|---|---|---|---|
| **MIT/GNU Scheme** | **Subproblems**: the non-tail continuation frames, read from the stack, which is complete | **Reductions**: tail steps within each subproblem, from the interpreter's execution history. The history is a ring of 10 subproblems × 5 reductions (`max-subproblems`, `max-reductions` in `runtime/histry.scm`). A wrapped rib is flagged. Debugger: `u`/`d` between subproblems, `r` lists reductions, `b`/`f` step through them. "Reduction numbers increase until the next subproblem, where they start over at zero." | [user manual, "Subproblems and Reductions"](https://web.mit.edu/scheme_v9.2/doc/mit-scheme-user/Subproblems-and-Reductions.html), [debugger commands](https://web.mit.edu/scheme_v9.2/doc/mit-scheme-user/Command_002dLine-Debugger.html) |
| **Guile** | "the only frames that are on the stack are 'active' frames, frames which need to do some work … a function that has tail-called another function will not be on the stack, as it has no work left to do" | nothing shipped. The VM's apply hook sees tail calls, but no option rebuilds them | Guile manual, "Evaluation Model" (`api-debug.texi`) |
| **Chez Scheme** | the inspector shows "the frames of pending calls" | `debug-level` 2–3 (default 1) "discourage[s] optimizations that affect the continuation" (since 10.1 only discourages). At 0–1 even a call to `error` is a tail call. The release notes point to continuation marks for reliable reflection | CSUG `debug.stex`, `system.stex`; release notes 8.9.1, 10.1.0 |
| **Racket** | `continuation-mark-set->context`: "an approximate 'stack trace' … not reliable enough for programmatic use" | errortrace marks each expression (2–3× slower). A mark in tail position **replaces** the frame's mark, so "only the source positions associated with current continuation frames will be present" | [reference, continuation marks](https://docs.racket-lang.org/reference/contmarks.html); Clements, PhD thesis 2006, §2.3 |
| **CHICKEN** | (CPS: the C stack is not a call chain) | **"Call history:"**, a ring of the last 16 procedure entries (`-:aNUMBER`, minimum 3), tail calls included. Printed oldest first, with `...more...` if it wrapped and ` <--` on the newest | [CHICKEN 5 manual, "Using the compiler"](https://wiki.call-cc.org/man/5/Using%20the%20compiler) |
| **Gambit** | the continuation | **a switch**: `(not proper-tail-calls)` makes every call push a frame, "useful for debugging because the caller of a procedure will be visible in the backtrace" | Gambit manual v4.8.3, §"proper-tail-calls" |
| CMUCL | the continuation | a switch: debug quality > 2 disables tail-call merging | [CMUCL manual, "Debug Tail Recursion"](https://cmucl.org/docs/cmu-user/html/Debug-Tail-Recursion.html) |
| Lua 5.1 / 5.4 | the continuation | 5.1: a count of the tail calls lost below each frame. 5.4: a per-frame `istailcall` bit, printed `(...tail calls...)` | [Lua 5.4 manual §3.4.10](https://www.lua.org/manual/5.4/manual.html) |
| JavaScriptCore | the continuation (`Error.stack`) | ShadowChicken: a bounded log of up to 128 tail-deleted frames, shown greyed in the inspector only | [WebKit blog 2016](https://webkit.org/blog/6240/ecmascript-6-proper-tail-calls-in-webkit/) |
| GHC / STG | continuations only (every call is a jump) | STG's trampoline kept "a trail of the most recent few jumps" (§6.4). GHC: opt-in `HasCallStack`, cost-centre stacks, IPE | Peyton Jones, JFP 1992 |
| gdb | native frames | rebuilds *virtual* tail-call frames from DWARF call-site data, only where they are unambiguous ("GDB has no execution history") | [gdb manual, "Tail Call Frames"](https://sourceware.org/gdb/current/onlinedocs/gdb.html/Tail-Call-Frames.html) |

**Others who refused tail calls over traces:**

- CPython: van Rossum, "Tail Recursion Elimination", 2009: "TRE is incompatible with nice stack traces".
- V8 and SpiderMonkey did not ship ES6 tail calls, because `error.stack` and telemetry lose frames.
- Julia (#4964; Karpinski on Discourse, 2022): TCE "changes … the stack traces substantially".

**The theory behind it.** Clements & Felleisen ("A Tail-Recursive Machine with Stack Inspection",
TOPLAS 2004) prove that stack inspection and proper tail calls are compatible. They keep a mark table
per frame, overwritten in tail position, and show it stays in Clinger's space class. Knuth ("Structured
Programming with go to Statements", 1974, §"Recursion Elimination") gives the rewrite itself: "If the
last action of procedure p before it returns is to call procedure q, simply go to the beginning of
procedure q instead". He treats it as a transformation for speed and does not discuss debugging.

**Four designs recur:**

1. **The continuation only** (Guile, Chez, Racket's context, Lua 5.4).
2. **The continuation plus a bounded, labelled history**, either per frame (MIT Scheme's reductions, Lua
   5.1's count) or global (CHICKEN's call history, ShadowChicken, the STG trail).
3. **A switch that makes every call push** (Gambit, CMUCL, Chez's `debug-level`). This is the
   maintainer's host switch.
4. **Inference after the fact** (gdb). Free, but incomplete.

## Julia 1.14.0-rc1: no tail calls, every frame shown

These were measured on x86-64 Linux with an 8 MiB stack, using `-O1 --startup-file=no` (the reference
profile), `-O2`, `-O3` and `--compile=min`. Each ran under `probe.sh --mem 1G`.

**The deepest `n` without `StackOverflowError`** (`depth.out`; bisection to 0.1%):

| Shape | `-O1` | `-O2` | `-O3` | `--compile=min` |
|---|---|---|---|---|
| self tail: `f(n) = n == 0 ? 0 : f(n - 1)` | 522,752 | 522,752 | 522,752 | 3,926 |
| mutual tail: `ev`/`od` | 522,752 | 522,752 | 522,752 | 3,926 |
| not tail (control): `1 + nt(n - 1)` | 522,752 | 522,752 | 522,752 | 3,896 |
| self tail, 8 arguments rotated | 174,208 | 174,336 | 174,336 | 3,724 |
| "tail" inside `try … finally` | 24,896 | 24,912 | 24,896 | 2,212 |
| through dynamic dispatch | 87,104 | 87,168 | 87,168 | 3,896 |

**No level eliminates a tail call:**

- Self and mutual tail recursion overflow exactly where the non-tail control does.
- Julia's LLVM IR marks no recursive call `tail`, and the native code is `call`, not `jmp` (`ir.out`).
- `src/pipeline.cpp:603` explains it: "No TailCallElim: `tail` lets AA assume the callee cannot access
  caller allocas, but GC frames are reachable through the task".

**Every frame is shown.** At the bottom of a depth-10 tail recursion, `stacktrace()` and
`catch_backtrace()` show all 11 frames, in every shape and mode (`frames.out`). A printed overflow folds
repeats into "repeated 79984 times". That count is the 80,000-entry backtrace buffer
(`JL_MAX_BT_SIZE`), not the depth. The folding happens in `base/errorshow.jl:915`, at display time only:
the vector holds every frame.

**Julia's overflow is not reliably catchable** (`catch.out`, #1655). A compiled `try` around a callee
inferred `:nothrow` is removed, because `StackOverflowError` is "not modeled by this effect"
(`Compiler/src/effects.jl:68`). The same `try` at top level catches it.

## What counts as a tail call: a tail-position analysis

The maintainer chose **wider, via analysis**. Julia 1.14's lowering (`lowered.out`) shows why the
adjacent pair is too narrow:

```
f(n) = n == 0 ? 0 : f(n - 1)        %8 = (%5)(%7); return %8                       adjacent
k(n) = (x = k2(n); x)               x = (%1)(n); %3 = x; return %3                 a slot, then a read
j(c, n) = (r = c ? k2(n) : k(n);    @_5 = (%2)(n); goto #4  │  @_5 = (%5)(n)       a join, then moves
           return r)                4: %7 = @_5; r = %7; %9 = r; return %9
h(x) = try … h(x-1) finally … end   @_4 = (%8)(%10); @_5 = @_4; @_3 = 1; leave …   not tail: `leave`, then `finally`
```

**The analysis.** `tail_at ci p` is defined for a call statement `p` whose value goes to `%p` or to a
local slot. Walk forward from `p + 1`, keeping the set `V` of *carriers*: SSA values and local slots
known to hold the call's value, which starts as `{%p}` or `{slot}`. At each statement:

| Statement | Effect |
|---|---|
| `%q = x` or `slot = x`, with `x ∈ V` (a local slot, not a global) | add the target to `V`, go on |
| `goto L` | go on at `L` |
| a no-op (`nothing`, a line or meta node) | go on |
| `return x` with `x ∈ V` | **tail** |
| anything else: a call, `GotoIfNot`, `enter`, `leave`, `pop_exception`, a global store, `new`, a `return` of a non-carrier | **not tail** |

Two more conditions:

- **A bounded walk.** It stops after `length ci` statements, so a cycle of `goto`s is not tail.
- **No active handler at `p`** (from M10). Julia's lowering already puts a `leave` between any call in a
  `try` and its `return`, so the walk rejects these anyway. The handler check makes it independent of
  lowering.

The analysis is decidable and linear in the body. It is computed once per body, and is **not a
rewrite**: the IR stays Julia's (#368), and the result is a bit per call statement. The adjacent pair is
its one-statement case.

**What must be proved:**

1. **`trivial-suffix`.** If `tail_at ci p`, and the caller resumes at `p + 1` with a carrier holding
   `v`, then within `n ≤ length ci` moves it reaches `returned v`. Each of those moves:
   - goes on (no throw: carriers are defined, so a read can't be `UndefVarError`);
   - changes only the caller's frame (no process change, no event in the trace);
   - is one of the moves the table allows.
2. **A simulation with stuttering**, in CompCert's style (`Tailcallproof.v`'s
   `match_stackframes_tail`). A tail run's state matches a plain run's state that has extra callers,
   each sitting at a trivial suffix. The measure is the trivial steps those callers still owe.
3. **Agreement up to fuel and depth.** If the plain run neither overflows nor runs out of fuel, the
   tail run ends with the same `Result` and process.
   - **Fuel.** A caller's trivial suffix costs it moves of its own fuel, which a tail move skips. So a
     plain run can run out of fuel in a suffix where the tail run finishes. The maintainer allows this
     difference (#921).
   - **The adjacent case is exact in fuel.** The callee needs at least one unit to return, so the
     resumed caller always has the one its `return` needs.
4. **Space.** A tail run never holds more waiting callers than the plain run has callers that are not
   at a trivial suffix. This is Clinger's bound, stated on `callers`.
5. **The trace theorem** (below): the tail run's backtrace is a named normalisation of the plain run's.

## Backtrace semantics for Verne: the options

**A backtrace is a function of the machine's state:**

    trace : State → List Entry        -- the running activation, then each caller, innermost first

Here `Entry` is a method and a statement (from which a line follows). With tail calls off, `trace` is
the calls in progress, which is Julia's meaning.

**With tail calls on.** The simulation above relates each tail state `s` to a plain state `s′`. The
extra callers in `s′` are exactly the frames that were dropped. So every option below is a
**normalisation** `N` with

    trace_tail s ≡ N (trace_plain s′)

That puts backtraces in ADR 0008's **Relation** class ("equal up to a named normalisation"), with `N`
named by the option. The theorem comes from the simulation itself; no separate proof is needed.

**Where the record lives.** Drops attach to a **stack slot**, MIT Scheme's subproblem. When an
activation tail-calls, its slot passes to the callee together with what the slot has recorded. When it
makes a non-tail call, the slot is saved in its `Suspended`. A slot's record therefore describes the
tail steps between its frame and the caller below it.

| Option | What a slot records | `N` (the normalisation) | Space | Like |
|---|---|---|---|---|
| **T0: the continuation only** | nothing | drop the dropped frames | constant | Guile, Chez, Lua 5.4, SICP's machine |
| **T1: a count** | `tails : ℕ` | replace each run of dropped frames by one marker with its length | constant per slot | Lua 5.1 |
| **T2: a bounded history** | the last `K` dropped entries, and the total | replace each run by its last `K` entries plus a marker for the rest | `O(K)` per slot, so Clinger's class is kept | MIT Scheme (5 reductions per subproblem) |
| **T3: a global history** | one ring of the last `N` calls, beside the trace | the trace as T0, plus a separate list | constant | CHICKEN (16), ShadowChicken (128), the STG trail |
| **T4: tail calls off** | — | the identity: Julia's frames | linear (no tail calls) | Gambit's switch, CMUCL; the maintainer's default |

**How it prints.** Each live frame prints as Julia prints it. Between two frames, a marker line prints in
place of the run of dropped frames, for example `⋮ 999,990 tail calls (last 5: f at x.jl:3 …)`. It
prints beside Julia's own display-time folding ("repeated N times"), which a run of history entries can
still trigger.

**What `stacktrace()` returns.** There are two choices:

- **Live frames only.** Markers and history appear only in printed traces, as Julia's "repeated N
  times" appears only in display.
- **Synthetic `StackFrame`s.** History entries become frames. This needs a flag Julia's `StackFrame`
  does not have (its fields are `func`, `file`, `line`, `linfo`, `from_c`, `inlined`, `pointer`, `pc`,
  `debuginfo`), so it would be a dialect.

**On the recursion.** Its frames are on the host's stack, not in data. Any trace there needs a shadow
list passed down, as RFC 02 noted ("no traces without a shadow stack"). The slot records above would
live in that list. Alternatively, the recursion gives no trace, and a host that wants traces runs the
machine.

## Mechanisms (deferred, by the maintainer's answer)

- **A: the machine, as an environment-binding option.**
  - In `moved`'s `s_call` case, when `tail_at` holds for the statement, the callee replaces the running
    activation. Nothing is pushed, there is no depth check, and the slot record carries over.
  - It covers self, mutual and dynamically dispatched calls, because it acts after `s_apply` returns
    `enter`.
  - It keeps totality: `weight` still falls, since the callers are kept and fuel drops.
- **B: the recursion, as an option.**
  - `run_from_with` returns a "tail" request at such a call, and `runner` loops on it at the same level
    with the callee's smaller fuel.
  - It exists for speed. The maintainer expects it may later need its own implementation.
- **C: a compile-time rewrite. Waits for the backend** (RFC 06, #353).
  - Typed IR is needed to turn a self call to a known method into a jump. `#self#` names the function,
    and the call still dispatches (#745's answer).
- **D: none.** This is the default: the host switch is off.

**What does not change, under any of them:**

- **The order of effects and streaming (#921).** The suffix a tail move skips has no effects.
- **Handlers and `Unwinds`.** A dropped frame has no handler, by the analysis.
- **The result of any run that doesn't overflow**, up to fuel.

**What changes:**

- **Overflow depth.** Unbounded for tail chains.
- **GC roots (M8).** A dropped frame stops being a root. Values only it held become garbage earlier,
  which only finalizers or `WeakRef` can observe (class Any).
- **The backtrace**, as above.

## Proposal

1. **Define the backtrace as SICP's continuation, plus a slot record chosen by the binding.**
   - The binding's field is `tail_calls : off | on (record)`, with `record` one of T0–T3.
   - It is off by default, and off in `difftest` and the reference profile, where traces are Julia's.
   - It is set only by the host, through `Limits`.
2. **Recommend T2 with T1's count for `cli` when the switch is on:** a per-slot ring of the last `K`
   entries, plus the total. Use MIT Scheme's `K = 5` unless measured otherwise. It keeps Clinger's space
   class, and it is the closest to Julia's full trace that is still bounded.
3. **`stacktrace()` returns live frames only.** Markers and history appear in printed traces. A
   program's view of its own frames is then always Julia's kind of frame, never a dialect.
4. **Tail position by the analysis above,** proved with `trivial-suffix` and a stuttering simulation,
   with the agreement stated up to fuel and depth.
5. **The evaluators (A, B) once 1–3 are decided.** The machine's version comes first: it is the one
   that has frames as data.

## Experiment

No implementation until this is decided. Then:

1. **Spec only.**
   - Add `tail_at` and its `trivial-suffix` lemma over `Stmt`.
   - Add the slot record to `State` and `Suspended`.
   - Add `trace`, and define T0–T2's `N`.
   - This measures the proof cost before any evaluator changes.
2. **The tail move (A)** behind the binding option. Prove the stuttering simulation and the trace
   theorem.
3. **A conformance shape.**
   - Tail recursion 10^6 deep with an error at the bottom.
   - With the switch off: `StackOverflowError`, as Julia. With it on: the error, with a T2 trace.
   - Both compared under their ADR 0008 class.
4. **The recursion's option (B)**, and whether it gives traces through a shadow list.

## Decide by

- **The backtrace meaning and the record (Proposal 1–3):** before M10's first trace, because
  `stacktrace()`'s value and the printed trace are fixed there.
- **The evaluators:** after that, and before #664's whole-run budget, which changes the fuel half of
  the theorem.

## Questions for the maintainer

1. **With tail calls on, is a backtrace the continuation (SICP, Guile: pending work)?** Or must it still
   show every call in progress, as Julia does? ★ The continuation, plus a record.
2. **What should each frame record about the calls it dropped?** ★ T2 + T1.
   - T0: nothing.
   - T1: a count.
   - T2: the last K (MIT Scheme: 5).
   - T3: one global ring (CHICKEN: 16).
3. **Does `stacktrace()` return live frames only, with markers only in printed traces?** Or should
   history entries become synthetic `StackFrame`s (a dialect)? ★ Live frames only.
4. **Are backtraces Relation-class under ADR 0008, with the record's normalisation as the named
   relation?** ★ Yes.
5. **Is the record part of the same binding field as the switch (`off | on record`)?** ★ Yes.
6. **On the recursion, should traces use a shadow list?** Or should a host that wants traces run the
   machine? ★ Run the machine.
7. **Should the analysis allow only carrier moves, `goto` and no-ops after the call** (the table above)?
   Or also other harmless statements, such as a constant stored to a non-carrier slot? ★ Only those.

## Related proposals

- **RFC 01** (honest outcomes): whether a Verne-limit `StackOverflowError` is catchable.
- **RFC 02** (the machine, #921): the `State` a tail move and the slot record live in, and the binding
  that already chooses effect delivery.
- **RFC 06** (inference) and **#353** (the backend): where a compile-time rewrite waits.
- **RFC 08 / ADR 0008** (fidelity): the class of backtrace frames. #1655 belongs on RFC 08's
  interpreted-against-compiled list.
- **RFC 12** (limits and profiles): the `Limits` record the host switch lives in.
- **#745** (`#self#`, the same function): the contract a later optimizer uses.
