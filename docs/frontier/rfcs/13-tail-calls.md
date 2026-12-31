# RFC 13: Tail calls and what a backtrace means

***Decided**, 2026-12-25.* Drafted 2026-12-24 against `main` at `59866b0`, then revised three times on
2026-12-25 as the maintainer answered on #1635. Every question is answered, and the build is epic #1690
(layers #1691–#1699). Paths without a prefix are under `crates/verne/`. The Julia probes and their
outputs are in [research/probes/tco/](../research/probes/tco/README.md).

*Brought forward,* 2026-12-30 (the maintainer: "bring this forward, move to Semantics"). The switch is
a field of `Semantics`, which `Env` carries: `Semantics.tail` (`semantics/src/profile.rt`), with `on`
(off in every profile) and `keep`, the record's K (`TAIL_KEEP`, 5). `Env` (`eval/src/binding.rt`)
holds the `Semantics` a host runs under, beside its effect and foreign bindings. The stage's IR crate
was built as `xir`, not `compile`. Line citations below are from the 2026-12-24 draft and may have
moved.

## Decided so far

The maintainer answered on #1635, 2026-12-24 and 2026-12-25.

**Scope and placement:**

| Question | Answer |
|---|---|
| Is call depth something programs observe? | **Not the concern.** The concern is the **semantics extension for backtraces**: what a backtrace means once tail calls drop frames. The reference is **SICP**. |
| Which evaluators get tail calls? | **The machine:** a field of `Semantics`, which `Env` carries (`Semantics.tail`). **The recursion:** also an option, for speed; it may later need its own implementation. The recursion stays (2026-12-25). |
| A switch? | **Host-only, off by default**, and off in `difftest` and the reference profile. |
| Where does the switch live? | In **one structure specifying runtime semantics**, which `Limits` becomes (#1688): as built, `Semantics`, carried by `Env`. The switch is `Semantics.tail.on`; the backtrace record's K is `Semantics.tail.keep`. |
| Where do the analysis and rewrites live? | **In a separate compiler stage, not in the parser or lowering**: "adding compilation steps implies a non-trivial compiler mechanic". Lowering stays a faithful port of Julia's lowering. #745's `#self#` stays in lowering, as Julia does it. |
| A compile-time rewrite to jumps? | **Waits for the backend** (RFC 06's types, #353's seam). It then becomes a pass in that stage. |
| What the stage produces | **An IR with its own node kinds**, not flags. A tail call becomes a node. |
| Which IR | **Design A: a parallel IR**, starting as a superset of `CodeInfo`. Build it first, with the identity `embed`, and move eval and both evaluators to it before `tail_call`. Design B (`CodeInfo` itself as a superset) was rejected, to keep the separation clean from the start. |
| Does `tail_call` keep the statements after it? | **Yes.** With tail calls off, it runs exactly as `call`. |
| What reflection shows | **Lowering's output only**, never a pass's. |
| Does the stage always run? | **Yes.** Its output is what eval runs. With a parallel IR, the minimal stage is an identity step from `CodeInfo`. |
| Its proofs | **One `Refines` relation** for every pass, so passes chain. |
| Its home, and inference | **Its own crate.** RFC 06's inference becomes an analysis pass inside it. |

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
Julia's (#368). Its result is a `tail_call` node in place of the `call` (next section). The adjacent
pair is its one-statement case.

## A compiler stage, between lowering and evaluation

The maintainer's direction: compilation steps imply a real compiler mechanic, and they do not belong in
the parser or in lowering. So `tail_at`, and every later analysis or rewrite, lives in a **stage of its
own**. That stage is a crate (decided), and it runs passes after lowering and before an evaluator (or,
later, the backend, #353). It always runs, because its output is what an evaluator runs. Every pass
proves the same refinement relation (decided). RFC 06's inference becomes an analysis pass inside it
(decided).

**How the stage's output differs from a flag.** It is an IR with **its own node kinds**, not flags on
Julia's. A tail call becomes a `tail_call` node, not a marked `call`. Two designs give the stage that
IR. The maintainer chose A. B is kept below as the rejected alternative, with its reason.

### Today's shapes

- **Code.** `CodeInfo` (`ir/specs/Lib.antt:81`) is Julia's untyped lowered code: `Stmt`'s 17 kinds
  (`call`, `assign`, `goto`, `ret`, …, `new_struct`), slots and SSA values.
- **Who consumes it.** `lower` emits it. `run_program` (`lower/specs/Run.antt:149`) runs each top-level
  statement's code, and each method body goes into `Process.bodies` (`eval/specs/Process.antt:88`).
- **Who matches on `Stmt`.** Exhaustive matches are in `ir` (`specs/Lib.antt`, `specs/Linear.antt`,
  `lemmas/Dominance.antt`, `src/lib.rt`) and in `eval` (`specs/EvalIr.antt`, `specs/Define.antt`).
  Lowering itself builds `Stmt`s but hardly matches on them.

### Design A (decided): a parallel IR, a superset of `CodeInfo`

**The new type.** A new crate (say `crates/verne/compile`) defines the stage's IR, which starts as
`CodeInfo` plus room to grow:

    data XStmt where
      julia     : Stmt → XStmt                 -- every CodeInfo statement, as it is
      tail_call : List Operand → XStmt         -- first new kind: a call in tail position
    record XCode where
      code : List XStmt;  slotnames; nargs; isva; site      -- the rest as CodeInfo

**The first pass: an identity lowering.** `embed : CodeInfo → XCode` is `map julia`. Its proof is that
running `embed c` is running `c`. That holds exactly, at every fuel and depth, because
`step_x (julia st) = step st` by definition. `lower-refines` chains into `embed`:

    source ⟵ lower-refines ⟵ CodeInfo ⟵ embed (exact) ⟵ XCode ⟵ Refines ⟵ … ⟵ XCode → eval

**Staying a faithful port.** This holds by **type**: lowering's output is `CodeInfo`, which has no
extended kinds. `ir_parity` (#368) keeps comparing lowering's `CodeInfo` with Julia's, unchanged.

**What eval needs.** It runs `XCode`:

- `s_step` gains `s_step_x`, which delegates `julia st` to today's `s_step` and handles each new kind.
- `Process.bodies` holds `XCode`.
- **Both evaluators** move to `XCode`. The agreement theorems are restated over it. On `embed`'s image
  they reduce to today's theorems, through a lemma `run_x (embed c) ≡ run c` for each root.

**How it grows.** New kinds are added to `XStmt` only:

- `tail_call` first;
- then inference's results, as typed nodes. One is an `invoke` with its method resolved, as Julia's
  typed IR has (`Expr(:invoke, …)`).
- Later, an SSA form with φ-nodes is possible, as Julia's optimizer's `IRCode` (`Compiler/src/ssair/ir.jl:475`)
  is a separate IR from `CodeInfo`.

`ir` and `lower` never see any of them.

**Migration from today:**

1. **The `compile` crate.** Add `XStmt`, `XCode`, `embed` and `erase` (`tail_call ↦ call`), and the
   lemma `erase (embed c) ≡ c`. Nothing else changes.
2. **Eval learns `XCode` beside `CodeInfo`.** Add `s_step_x` and the `XCode` roots, defined by
   delegation, and prove `run_x (embed c) ≡ run c` on both roots. The `CodeInfo` evaluators stay, and
   are still what runs.
3. **The switch.** `run_program` lowers, then `embed`s, then the evaluators run `XCode`, and
   `Process.bodies` holds `XCode`. The old `CodeInfo` roots become `run_x ∘ embed`, kept until no caller
   needs them. Reflection (`code_lowered`) keeps showing lowering's `CodeInfo`.
4. **The first new kind.** `tail_call`, with the `mark_tails` pass and tail moves under
   `Semantics.tail.on`.

**Cost.** A one-time move of eval and its agreement proofs onto `XCode`, with mostly mechanical
delegation, and two code types to keep. After that, each new kind costs only the `compile` crate and
eval.

### Design B (rejected): Verne's `CodeInfo` becomes a superset of the JuliaLowering contract

**The changed type.** `Stmt` gains the new kinds directly (`tail_call : List Operand → Stmt` first).
Lowering still emits only Julia's kinds. Passes are `CodeInfo → CodeInfo`, and eval runs the extended
`CodeInfo` directly. There is no translation step.

**Staying a faithful port.** This holds by a **predicate**:

- `julia_subset : CodeInfo → Bool` says no statement has an extended kind.
- Lowering proves `lower-julia_subset`: its output always satisfies it.
- `ir_parity` checks the same on every corpus program, and compares only the subset with Julia.
- Reflection shows only Julia-subset code. Lowering's output is always in it, and a pass's output is
  not what `code_lowered` shows.

**Proof chaining.** There is no `embed`:

    source ⟵ lower-refines ⟵ CodeInfo (julia_subset) ⟵ Refines ⟵ … ⟵ CodeInfo → eval

**What eval needs.** `s_step` and `step_with` gain a case per new kind. `Agree`'s `sim` and
`step-factor` gain the same case. Both evaluators keep running `CodeInfo`, so there is no switch-over.

**How it grows.** Every new kind is a new `Stmt` constructor:

- `tail_call` first;
- then inference's results. These can be fields as well as nodes. Julia's own `CodeInfo` already has
  `ssavaluetypes` and `ssaflags`, and `code_typed` returns a `CodeInfo` with `:invoke` nodes. So
  Julia's `CodeInfo` is itself a superset of what lowering produces, and design B follows that
  precedent.

**The ripple.** Each new kind reaches every exhaustive match on `Stmt`:

- `ir`'s well-formedness, renumbering (`Linear.antt`) and dominance (`Dominance.antt`), and its code;
- eval's step;
- any later consumer: printing, linearizing, `ir_parity`'s reader.

Lowering's proofs are untouched unless they match on `Stmt` exhaustively.

**Migration from today.** Almost none before the first new kind:

1. **The predicate.** Add `julia_subset` and prove `lower-julia_subset` today. It holds trivially,
   while every kind is Julia's.
2. **The stage crate.** It holds the pass type and `Refines`.
3. **The first new kind.** Add `tail_call` to `Stmt`, with its cases in `ir` and eval, the
   `mark_tails` pass, and tail moves.

**Cost.** Nothing up front. Each new kind costs `ir`, eval and every `Stmt` consumer. `CodeInfo`
drifts from Julia's shape, and a predicate, not the type, holds lowering to the subset.

### A and B side by side

| | A: a parallel IR | B: `CodeInfo` as a superset |
|---|---|---|
| What holds lowering to Julia's contract | the type: `CodeInfo` has no extended kinds | a predicate, `julia_subset`, proved for lowering and checked by `ir_parity` |
| Proof chain | `lower-refines`, then `embed` (exact), then passes | `lower-refines`, then passes |
| Eval's change | once: both evaluators and `Agree` move to `XCode`; then a case per new kind | a case per new kind, in place |
| What a new kind touches | `compile` and eval | `ir` (WF, `Linear`, `Dominance`, code), eval, every `Stmt` consumer |
| Up-front migration | the `compile` crate, delegation, the switch-over | `julia_subset` and its lemma |
| Room to change representation later (SSA, φ, typed) | yes: the IR is Verne's own, as Julia's `IRCode` is | only within `CodeInfo`'s flat form; an SSA IR would be a design-A step anyway |
| Julia precedent | `IRCode` beside `CodeInfo` | typed `CodeInfo` (`ssavaluetypes`, `:invoke`) |

**Decision: A, now** (the maintainer, #1635). The reason is a clean separation from the start:

- Lowering's output and the stage's IR are different types from the first layer.
- No new kind ever reaches `ir`'s `CodeInfo` code or lowering.
- The IR can later take another representation (SSA, φ-nodes, typed nodes) without moving the
  boundary again.

B's lower up-front cost was not worth a predicate standing where a type can. B's analysis stays above
as the record.

### Pass ordering

1. **Rewrites first.** None exist today. Later ones come from RFC 06 and #353: inlining, or a self tail
   call turned into a loop where types fix the method.
2. **Analyses last,** because a rewrite can invalidate an analysis's facts. `mark_tails` turns a
   `call` into `tail_call` where `tail_at` holds, which makes it an analysis whose result is a node.

A rewrite that runs after `mark_tails` must either keep every `tail_call` sound, or erase them so the
pass reruns. This is LLVM's rule for analysis invalidation, in its plainest form.

### How the proofs compose

**The relation.** Every pass proves `Refines (pass c) c` (decided: one relation). For every process
and `Semantics`, running the output gives the same result and effects as running the
input, whenever the input's run neither overflows nor runs out of fuel. That is "up to fuel and
depth", the same relation as the evaluators' agreement.

**Why passes chain.** The relation is a preorder: reflexive, and transitive. So a pipeline is proved
pass by pass, and it chains after `lower-refines` and `embed`.

**What `tail_call` means.** Its meaning depends on the `Semantics` the run is under:

- **With tail calls off,** a `tail_call` runs exactly as `call`, so `mark_tails`' `Refines` is
  equality.
- **With them on,** it is a tail move. `mark_tails` then owes `SoundTails`: every `tail_call` sits
  where `tail_at` holds on the erased code. The evaluator's simulation, given `SoundTails`, gives
  `Refines`.

**Where the tail-call proof splits:**

| Proof | What it shows | Where it lives |
|---|---|---|
| `tail_at-sound` | If `tail_at c p`, the caller's suffix after `p` is trivial (`trivial-suffix`, below) | the stage |
| `mark_tails-sound` | Every `tail_call` that `mark_tails` makes satisfies `tail_at` (`SoundTails`) | the stage |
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

- **The machine.** At a `tail_call` statement, when `Semantics.tail.on` holds, the callee replaces the
  running activation:
  - nothing is pushed, and there is no depth check;
  - the slot's record carries over.

  It covers self, mutual and dynamically dispatched calls, because it acts after `s_apply` returns
  `enter`. `weight` still falls, since the callers are kept and fuel drops, so the run stays total.
- **The recursion.** At a `tail_call`, `run_from_with` returns a "tail" request, and `runner` loops on
  it at the same level, with the callee's smaller fuel. It exists for speed and keeps no record.
- **Both run the same `tail_call` nodes,** so the agreement between the evaluators with tail calls on
  holds up to fuel and depth. It is exact in results wherever neither run overflows.

**What does not change:**

- the order of effects, and streaming (#921), because the suffix a tail move skips has no effects;
- handlers and `Unwinds`, because by the analysis a dropped frame has no handler;
- the result of any run that does not overflow, up to fuel.

**What changes:**

- **Overflow depth:** unbounded for chains of tail calls.
- **GC roots (M8):** a dropped frame stops being a root. That is observable only through finalizers
  or `WeakRef` (class Any).
- **The printed backtrace:** as above.

## Build plan

Epic **#1690**, milestone M10. One stacked PR per layer; each layer is blocked by the one before it.

| Layer | Issue | What | Also blocked by |
|---|---|---|---|
| 1 | #1691 | **The IR crate**, below eval: `XStmt` (`julia : Stmt`), `XCode`, `embed`, `erase`, `erase (embed c) ≡ c` | — |
| 2 | #1692 | **Eval runs `XCode` beside `CodeInfo`.** `s_step_x` and the `XCode` roots of both evaluators, by delegation; `run_x (embed c) ≡ run c`; `Agree` over `XCode`. The `CodeInfo` evaluators still run everything. *As built:* after #2191's pivot (#2413) the evaluators run `XCode` natively, so the `XCode` roots became compatibility names for the native ones; #2414 removed them, with `run_x (embed c) ≡ run c`. | — |
| 3 | #1693 | **The switch-over.** `run_program` lowers, `embed`s and runs `XCode`; `Process.bodies` holds `XCode`; the old roots become `run_x ∘ embed`; the end-to-end theorem chains `lower-refines` and `embed`. Reflection keeps lowering's `CodeInfo`. *As built:* the two switches this row names were made by #2191's pivot (#2413): the native roots run `XCode` under their old names, `Process.bodies` holds `XCode`, and no `run_x ∘ embed` remains (#2414). #1693 itself is still open, under a proposed re-scope (a comment on #1693, from #2191's plan, §7): it becomes the stage's own switch-over, where `run_program` calls the stage's `compile : Semantics → CodeInfo → XCode` (the identity pipeline, `embed`, until a pass exists) in place of `embed`, and the end-to-end theorem chains each pass's relation. So re-scoped, it needs layer 4. | — |
| 4 | #1695 | **The passes crate**, above eval: the `Refines` preorder; `tail_at` and `tail_at-sound` (`trivial-suffix`). *Proposed* (#3687): the relation every pass proves is #3908's, the E-plan's pass relation, so this layer keeps the crate and `tail_at`. | — |
| 5 | #1696 | **The `tail_call` node**, which keeps its suffix and runs as `call`; the `mark_tails` pass; `mark_tails-sound`; `Refines` as equality | — |
| 6 | #1697 | **Tail moves on the machine** under `Semantics.tail.on`; the record (last 5, and a count) per slot; `trace`; `tail-sim`, `trace-tail`, Clinger's bound | #1688 |
| 7 | #1698 | **The recursion's tail option**, without a record; agreement with the plain recursion and with layer 6 | #1688 |
| 8 | #1699 | **Printed traces show the record** (`⋮ N tail calls (last 5: …)`); `stacktrace()` returns live frames; Relation-class comparison | #1544 |

**What comes after this epic,** in order:

- **Inference's results** (RFC 06), as an analysis pass of the same stage: types per SSA value, and an
  `invoke` node with its method resolved.
- **The tail-call-to-jump rewrite**, which needs those types (#353).

## Open questions

None. Every question the RFC raised is answered in "Decided so far".

## Related proposals

- **RFC 01** (honest outcomes): whether a Verne-limit `StackOverflowError` is catchable.
- **RFC 02** (the machine, #921): the `State` that tail moves and the record live in, and the binding
  that already chooses how effects are delivered.
- **RFC 06** (inference) and **#353** (the backend): the later passes of the compiler stage, and the
  tail-call rewrite.
- **RFC 08 / ADR 0008** (fidelity): traces are Relation-class with tail calls on. #1655 belongs on RFC
  08's interpreted-against-compiled list.
- **RFC 12** (limits and profiles) and **#1688** (one runtime-semantics structure): `Semantics`, where
  the switch (`tail.on`) and the record's K (`tail.keep`) live.
- **#745** (`#self#`, the same function): stays in lowering, and is the contract a later rewrite pass
  uses.
