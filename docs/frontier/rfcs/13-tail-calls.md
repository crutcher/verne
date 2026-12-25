# RFC 13: Tail calls and what a backtrace means

*Draft, 2026-12-24, against `main` at `59866b0`; revised 2026-12-25 after the maintainer's answers on
#1635. **Ready for the maintainer's final read**: every question raised so far is answered, and the open
questions below are the new ones that the compiler-stage sketch raises. This is research only; no code
changes. Paths without a prefix are under `crates/verne/`. The Julia probes and their outputs are in
[research/probes/tco/](../research/probes/tco/README.md).*

## Decided so far

The maintainer answered on #1635, 2026-12-24 and 2026-12-25.

**Scope and placement:**

| Question | Answer |
|---|---|
| Is call depth something programs observe? | **Not the concern.** The concern is the **semantics extension for backtraces**: what a backtrace means once tail calls drop frames. The reference is **SICP**. |
| Which evaluators get tail calls? | **The machine:** an option of the environment binding. **The recursion:** also an option, for speed; it may later need its own implementation. The recursion stays (2026-12-25). |
| A switch? | **Host-only, off by default**, and off in `difftest` and the reference profile. |
| Where does the switch live? | In **one structure specifying runtime semantics**, which `Limits` becomes (#1688). The backtrace record is part of the same structure. |
| Where do the analysis and rewrites live? | **In a separate compiler stage, not in the parser or lowering**: "adding compilation steps implies a non-trivial compiler mechanic". Lowering stays a faithful port of Julia's lowering. #745's `#self#` stays in lowering, as Julia does it. |
| A compile-time rewrite to jumps? | **Waits for the backend** (RFC 06's types, #353's seam). It then becomes a pass in that stage. |

**Backtraces:**

| Question | Answer |
|---|---|
| What a backtrace shows with tail calls on | **The continuation, plus a record** of the dropped calls. |
| What each live frame records | **The last K dropped calls, and a count.** |
| What `stacktrace()` returns | **Live frames only.** The record appears only in printed traces. |
| The ADR 0008 class of traces with tail calls on | **Relation**, with the record's normalisation as the named relation. |
| Where records are kept | **The machine only.** |

**Tail position and Julia:**

| Question | Answer |
|---|---|
| What is a tail call? | **Wider, via analysis.** After the call, the analysis accepts only **moves of the call's value, `goto`, and no-ops**, up to a `return` of that value, with no handler active. |
| Julia's uncatchable overflow | **Filed** as an `upstream-julia` note: #1655. |
| #745's `#self#` | Means **the same function**, any of its methods, as Julia uses it. |

## Context

Verne runs a call in two ways, and keeps both:

- **The recursion.** `runner` (`eval/specs/EvalIr.antt:556`) runs the callee's body inside the
  caller's step, on the host's stack.
- **The machine.** `move` (`:734`) pushes the caller onto `State.callers` as a `Suspended` (`:674`) and
  starts the body (`moved`'s `s_call` case, `:717`).

Both raise `StackOverflowError` once `Limits.call_depth` callers wait; #1688 will generalise `Limits`.
The two agree (`s_run_program-agrees`, `eval/lemmas/Agree.antt:304`). The maintainer has said that fuel
need not match between them (#921).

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

## What counts as a tail call

The maintainer chose the wider rule. Julia 1.14's lowering (`lowered.out`) shows why the adjacent pair
`%i = call; return %i` is too narrow:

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

The analysis is decidable and linear in the body. It **annotates and never rewrites**: the IR stays
Julia's (#368), and the result is one mark per call statement. The adjacent pair is its one-statement
case. Where it runs is the next section.

## A compiler stage, between lowering and evaluation

The maintainer's direction is that compilation steps imply a real compiler mechanic, and that they do
not belong in the parser or in lowering. So `tail_at` lives in a **stage of its own**: a pipeline of
passes over the IR, after lowering and before an evaluator (or, later, the backend, #353). This section
sketches the least that stage needs to hold `tail_at` today and the rewrites of RFC 06 and #353 later.

### Where it sits

    parse → lower (Julia's lowering, ported)  →  stage: passes over CodeInfo  →  eval (recursion or machine)
                      lower-refines                 each pass: refines                both read the marks

Today, `run_program` (`lower/specs/Run.antt:149`) lowers each top-level statement and runs it. Each
method body lowering adds goes into `Process.bodies` (`eval/specs/Process.antt:88`), and a
`define_method` names it by index. The stage runs on both kinds of code, the top-level thunk and each
body, once, when lowering hands it over. A body is analysed when it is added, not on each call.

### The IR contract

- **What the stage takes:** lowering's `CodeInfo` (`ir/specs/Lib.antt:81`), well formed by `ir`'s
  rules, unchanged from what lowering produced. Lowering's own theorem, `lower-refines`, ends there.
- **What it gives:** a `Compiled` value. This is the `CodeInfo` that the stage's rewrite passes left,
  plus the **annotations** its analyses computed:

      record Compiled where
        code  : CodeInfo                -- still Julia-shaped; today, exactly lowering's
        tails : List Bool               -- one mark per statement: tail_at at that statement

- **What every pass keeps:**
  - well-formedness;
  - the meaning of the code without annotations, up to the pass's refinement relation (below);
  - the soundness of the annotations it leaves.
- **Annotations do not change meaning.** An evaluator with tail calls off ignores them and runs
  `code` alone. With tail calls on, it trusts a mark only through the invariant `SoundTails c`, which
  says that every marked statement satisfies `tail_at`. The stage proves `SoundTails`. The evaluator's
  simulation assumes it.

### Pass ordering

1. **Rewrites first.** None exist today. Later, from RFC 06 and #353, these could be inlining, or a
   self tail call turned into a loop where types fix the method.
2. **Analyses last.** `tail_at` runs last, because a rewrite can invalidate a mark.

A rewrite that runs after an analysis must either prove it preserves the analysis's invariant, or drop
the annotation so the analysis reruns. This is LLVM's rule for analysis invalidation, in its plainest
form.

### How the proofs compose

**The refinement relation.** A rewrite pass proves `Refines (pass c) c`: for every process and
runtime structure (#1688), running the output gives the same result and effects as running the input,
whenever the input's run neither overflows nor runs out of fuel. That is "up to fuel and depth", the
same relation as the evaluators' agreement.

**Why passes chain.** The relation is a preorder: reflexive, and transitive because "same result when
the first finishes" composes. So a pipeline is proved pass by pass, and the end-to-end theorem is

    source  ⟵ lower-refines ⟵  CodeInfo  ⟵ Refines ⟵ … ⟵ Refines ⟵  Compiled.code

followed by the evaluator's theorem on `Compiled`. An analysis pass is the identity on `code`, so its
`Refines` is reflexivity, and its whole obligation is the soundness of its annotation (`SoundTails`).

**What this means for `lower-refines`.** It is untouched: lowering's output is still Julia's.

**Where the tail-call proof splits:**

| Proof | What it shows | Where it lives |
|---|---|---|
| `tail_at-sound` | If `tail_at c p`, the caller's suffix after `p` is trivial (`trivial-suffix`, below) | the stage |
| `tail-sim` | Given `SoundTails`, a run with tail moves simulates the plain run, up to fuel and depth | the evaluator |
| `trace-tail` | The trace with tail calls is the plain trace under `N` (below) | the evaluator |

### What must be proved for `tail_at`

1. **`trivial-suffix`.** If `tail_at ci p`, and the caller resumes at `p + 1` with a carrier holding
   `v`, then within `n ≤ length ci` moves it reaches `returned v`. Each of those moves:
   - goes on, with no throw (carriers are defined, so a read can't be `UndefVarError`);
   - changes only the caller's frame, with no process change and no event in the trace;
   - is one of the moves the analysis table allows.
2. **A simulation with stuttering**, in CompCert's style (`Tailcallproof.v`'s
   `match_stackframes_tail`). A tail run's state matches a plain run's state that has extra callers,
   each sitting at a trivial suffix. The measure is the trivial moves those callers still owe.
3. **Agreement up to fuel and depth.** If the plain run neither overflows nor runs out of fuel, the
   tail run ends with the same `Result` and process.
   - A caller's trivial suffix costs it moves of its own fuel, which the tail move skips. The
     maintainer allows this difference (#921).
   - The adjacent case is exact in fuel.
4. **Space.** A tail run never holds more waiting callers than the plain run has callers that are not
   sitting at a trivial suffix. This is Clinger's bound, stated on `callers`.

## Backtrace semantics for Verne

**A backtrace is a function of the machine's state.**

    trace : State → List Entry        -- the running activation, then each caller, innermost first

`Entry` is a method and a statement, from which a line follows. With tail calls off, `trace` lists the
calls in progress, as Julia's backtrace does.

**With tail calls on.** The simulation relates each tail state `s` to a plain state `s′`. The extra
callers in `s′` are exactly the dropped frames. The trace is a **normalisation** `N` of the plain one:

    trace_tail s ≡ N (trace_plain s′)

This is ADR 0008's **Relation** class, as decided.

**The record, as decided: the last K and a count.** The record attaches to a **stack slot**, MIT
Scheme's subproblem:

- **When an activation tail-calls,** its slot passes to the callee. The slot adds the dropped entry to
  its ring of the last `K` and counts it.
- **When it makes a non-tail call,** the slot is saved in its `Suspended`.

So the record is `O(K)` per slot, and Clinger's space class is kept. `N` replaces each run of dropped
frames by its last `K` entries, plus a marker for the rest, which prints as, for example,
`⋮ 999,990 tail calls (last 5: f at x.jl:3 …)`. That line prints beside Julia's own display-time folding
("repeated N times").

**What `stacktrace()` returns, as decided: live frames only.** The record appears only in printed
traces, as Julia's "repeated N times" appears only in display. A program's view of its own frames is
always Julia's kind of `StackFrame`.

**The machine only, as decided.** The record lives in `State` and `Suspended`. When the recursion's
option drops frames, it keeps no record. A host that wants traces runs the machine.

## The evaluator options

- **The machine.** In `moved`'s `s_call` case, when the runtime structure has tail calls on and the
  statement's mark is set, the callee replaces the running activation:
  - nothing is pushed, and there is no depth check;
  - the slot's record carries over.

  It covers self, mutual and dynamically dispatched calls, because it acts after `s_apply` returns
  `enter`. `weight` still falls, since the callers are kept and fuel drops, so the run stays total.
- **The recursion.** At a marked call, `run_from_with` returns a "tail" request, and `runner` loops on
  it at the same level, with the callee's smaller fuel. It exists for speed and keeps no record.
- **Both read the same marks** from `Compiled`, so the agreement between the evaluators with tail
  calls on holds up to fuel and depth. It is exact in results wherever neither run overflows.

**What does not change:**

- the order of effects, and streaming (#921), because the suffix a tail move skips has no effects;
- handlers and `Unwinds`, because by the analysis a dropped frame has no handler;
- the result of any run that does not overflow, up to fuel.

**What changes:**

- **Overflow depth:** unbounded for chains of tail calls.
- **GC roots (M8):** a dropped frame stops being a root. That is observable only through finalizers
  or `WeakRef` (class Any).
- **The printed backtrace:** as above.

## Proposal

1. **The compiler stage.** Build it between lowering and evaluation, holding the `Compiled` contract,
   the pass-ordering rule and the `Refines` preorder. Its first pass is the `tail_at` analysis, with
   `tail_at-sound`.
2. **Tail moves, as an option.** Add them to the machine, as an option of the runtime structure
   (#1688), off by default and off in `difftest` and the reference profile. The recursion gets the
   same option, without a record.
3. **The backtrace record.** Keep it on the machine: the last `K` dropped calls and a count per slot.
   Use `K = 5` (MIT Scheme's) until it is measured.
   - The trace theorem is the simulation's corollary.
   - `stacktrace()` returns live frames only.
4. **No rewrites yet.** The tail-call-to-jump rewrite is a later pass of the same stage, waiting for
   RFC 06 and #353.

## Experiment

No implementation until this RFC is decided. Then:

1. **The stage, spec only.**
   - `Compiled`, the `Refines` preorder and its transitivity lemma.
   - The identity pipeline, proved.
   - `tail_at` and `tail_at-sound` over `Stmt`.

   This measures the proof cost before any evaluator changes.
2. **The tail move on the machine.** Add it behind the runtime option, with `tail-sim` and
   `trace-tail`, and the record in `State` and `Suspended`.
3. **A conformance shape.** Tail recursion 10^6 deep, with an error at the bottom. With tail calls off,
   it gives `StackOverflowError`, as Julia does. With them on, it gives the error with a last-5 trace,
   compared under the Relation class.
4. **The recursion's option**, without a record.

## Decide by

- **The stage's contract (`Compiled`, ordering, `Refines`):** before the first pass of any kind, and
  before RFC 06 adds inference's results. Inference would be the second analysis that needs a home.
- **Tail moves and the record:** before M10's first trace, which fixes `stacktrace()` and the printed
  trace. #1688 must land first, since the switch lives there.

## Questions for the maintainer

The compiler-stage sketch raises these. ★ marks the recommendation the RFC assumes.

1. **Where are the marks stored?**
   - ★ (a) A separate `Compiled` record beside lowering's `CodeInfo`. The evaluator cannot then run
     unmarked code with tail calls on, and `CodeInfo` stays exactly lowering's.
   - (b) A per-statement flags field in `CodeInfo`, like Julia's `ssaflags`, with a Verne-only bit.
2. **Does the stage always run, with the runtime switch deciding only whether marks are used?** Or
   does it run only when tail calls are on? ★ Always run: the marks are facts about the code, not
   about the run.
3. **Is the stage one crate**, for example `crates/verne/compile`, sitting between `lower` and `eval`?
   Or are its passes spread over the crates they concern? ★ One crate: the contract and the
   `Refines` lemmas live in one place.
4. **Is `Refines` "same result and effects when the input's run neither overflows nor runs out of
   fuel"** for every pass, the same relation as the evaluators' agreement? Or does each pass name its
   own relation? ★ One relation, so passes chain by transitivity.
5. **When RFC 06 lands, does inference become an analysis pass of this stage,** its types an
   annotation like the tail marks? ★ Yes.

## Related proposals

- **RFC 01** (honest outcomes): whether a Verne-limit `StackOverflowError` is catchable.
- **RFC 02** (the machine, #921): the `State` that tail moves and the record live in, and the binding
  that already chooses how effects are delivered.
- **RFC 06** (inference) and **#353** (the backend): the later passes of the compiler stage, and the
  tail-call rewrite.
- **RFC 08 / ADR 0008** (fidelity): traces are Relation-class with tail calls on. #1655 belongs on RFC
  08's interpreted-against-compiled list.
- **RFC 12** (limits and profiles) and **#1688** (one runtime-semantics structure): where the switch
  and the record's `K` live.
- **#745** (`#self#`, the same function): stays in lowering, and is the contract a later rewrite pass
  uses.
