# RFC 13: Tail calls: a space property of the machine, behind a host-only profile switch

*Draft, 2026-12-24, against `main` at `59866b0`. Not a decision. Asked for by the maintainer on #1635.
This is research only; no code changes. Paths without a prefix are under `crates/verne/`. The Julia
probes and their outputs are in [research/probes/tco/](../research/probes/tco/README.md).*

## Context

Verne runs a call in two ways, and keeps both (the maintainer's decision on #1559–#1564):

- **The recursion.** `runner` (`eval/specs/EvalIr.antt:556`) runs the callee's body inside the caller's
  step, on the host's stack.
- **The machine.** `move` (`EvalIr.antt:734`) pushes the caller onto `State.callers` as a `Suspended`
  (`:674`) and starts the body (`moved`'s `s_call` case, `:717`).

**Depth is part of the semantics on both.** Each raises `StackOverflowError` once `Limits.call_depth`
callers wait: 200,000 in the `cli` profile and 100,000 in `difftest` and `testing`
(`limits/specs/Lib.antt:8-14`). `limits` proves `fits`: `call_depth · CALL_FRAME_BYTES`, at 4 KB a level,
fits the 1 GiB stack (`limits/src/lib.rt:34,46`). The two evaluators agree exactly (`s_run_program-agrees`,
`s_eval_ir_in-agrees`, `eval/lemmas/Agree.antt:304,310`). The maintainer has since said (#921,
2026-12-24) that **fuel need not match between the evaluators**: the agreement may be stated up to fuel,
with the same results and effects when both finish.

A *tail call* is a call whose caller has nothing left to do but return the callee's value. To *optimize* it
is to drop the caller's frame at the call, so that the callee returns straight to the caller's caller. This
RFC asks whether Verne should do this, where, and at what observable cost.

## Problem

1. **Deep tail recursion overflows.** `loop(n) = n == 0 ? 0 : loop(n - 1)` raises `StackOverflowError`
   past 200,000 levels in the binary. Each level is a frame that does nothing after its call. On the
   machine each waiting caller costs about 0.8 KB of heap, so 200,000 of them cost about 160 MB. A smaller
   target, such as wasm (RFC 12), gets fewer levels.
2. **What TCO would change is observable.** It changes:
   - which programs overflow;
   - which frames a backtrace shows, from M10;
   - which values stay reachable, from M8.

   Julia makes no promise either way (below). So "should Verne do it" is a fidelity question (ADR 0008) as
   much as an optimization.
3. **There are three places to do it, and they cost different proofs.** A hook in the machine's move, a
   trampoline in the recursion, or a rewrite of the IR at compile time. They differ in what they can see:
   - whether the callee is the same method;
   - whether a handler is active;
   - whether the call goes through dynamic dispatch.

## Evidence

### Julia 1.14.0-rc1 does no tail-call optimization, at any `-O` level

These were measured on x86-64 Linux with an 8 MiB main-thread stack (`ulimit -s` 8192), using `julia -O1
--startup-file=no` (the reference profile, ADR 0008), `-O2`, `-O3`, and `-O1 --compile=min` (the
interpreter). Each probe ran under `probe.sh --mem 1G`.

**The deepest `n` that finishes without `StackOverflowError`** (`depth.out`; bisection stops within 0.1%, so
the small differences between columns are its resolution, not the optimization level):

| Shape | `-O1` | `-O2` | `-O3` | `--compile=min` |
|---|---|---|---|---|
| self tail: `f(n) = n == 0 ? 0 : f(n - 1)` | 522,752 | 522,752 | 522,752 | 3,926 |
| mutual tail: `ev`/`od` | 522,752 | 522,752 | 522,752 | 3,926 |
| not tail (control): `1 + nt(n - 1)` | 522,752 | 522,752 | 522,752 | 3,896 |
| self tail, 8 arguments rotated | 174,208 | 174,336 | 174,336 | 3,724 |
| "tail" inside `try … finally`, body may throw | 24,896 | 24,912 | 24,896 | 2,212 |
| "tail" inside `try … catch`, body may throw | 23,760 | 23,776 | 23,776 | 2,220 |
| inside `try … finally`, body inferred `:nothrow` | 522,752 | 522,752 | 522,752 | 2,250 |
| through dynamic dispatch (`inferencebarrier`) | 87,104 | 87,168 | 87,168 | 3,896 |

What the table shows:

- **No level eliminates a tail call.** If a self tail call became a loop, `f` would never overflow. It
  overflows at the same depth as the non-tail control, at every level.
- **The compiled frame for `f` is 16 bytes**: a return address and a saved frame pointer
  (8 MiB / 16 = 524,288).
- **The depth Julia overflows at is a property of the frame, not of the program.** It ranges from 2,212
  to 522,752 for the same recursion, depending on the shape, the arguments' count, a `try` and the
  execution mode.

**Mutual recursion becomes self recursion by inlining, and still overflows.** At `-O1`, `ev`'s optimized
IR calls `@julia_ev_0` (`od` was inlined into it). The call is a plain `call`, with no `tail` marker, and
the native code is `call rax`, not a `jmp` (`ir.out`). Dynamic dispatch goes through `ijl_apply_generic`
behind a GC frame, which also rules out a sibling call.

**Julia's pipeline leaves the pass out on purpose.** `src/pipeline.cpp:603` at 1.14.0-rc1 says: "No
TailCallElim: `tail` lets AA assume the callee cannot access caller allocas, but GC frames are reachable
through the task". `src/codegen.cpp` never marks a Julia-to-Julia call `tail`. `musttail` appears only in
plumbing: ccall wrappers and multiversioning trampolines (`src/llvm-multiversioning.cpp:619`).

**Every frame is visible.** At the bottom of a depth-10 tail recursion, `stacktrace()` and
`catch_backtrace()` show all 11 frames of the recursion (`frames.out`). This holds for self, mutual,
dispatched and `try` shapes, at `-O1`, at `-O2` and in the interpreter. A printed `StackOverflowError`
folds the repeats into one frame, "repeated 79984 times", because the backtrace buffer holds at most
80,000 entries (`JL_MAX_BT_SIZE`, `src/julia_threads.h:129`), not because the depth was 79,984.

**Julia does not model `StackOverflowError` as a throw.** `Compiler/src/effects.jl:68` says that
"environment-dependent errors like `StackOverflowError` … are not modeled by this effect", so a recursion
can be inferred `:nothrow`. `f(::Int)` is inferred `(+c,+e,+n,!t,…)`. The optimizer then removes a compiled
`try` around such a call, and the overflow escapes it (`catch.out`):

| Where the `try` is | `try f(10^7) catch … end` |
|---|---|
| at top level (interpreted) | caught `StackOverflowError` |
| in a compiled function, callee hidden behind `inferencebarrier` | caught |
| in a compiled function, callee inferred `:nothrow` | **not caught**: the program ends with the error |

So whether a Julia program can even observe its own overflow depends on inference and on interpreted
against compiled execution. This is the same split as RFC 08's float intrinsics.

**Julia's position.** Julia has declined to guarantee TCO:

- **#4964 (2013–2016).** Bezanson: "eventually we will probably do some of the optimizations, but not the
  semantic guarantee". yuyichao: a guarantee needs guaranteed inference and devirtualization, and
  interleaving compiled and interpreted frames.
- **Karpinski (#4964, 2021; Discourse "Tail-call recursion", 2022).** He says that TCE "changes the
  behavior of the program — stack overflow versus no stack overflow, and … the stack traces
  substantially". He would accept only an explicit, checked `@tailcall`.

### How Julia lowers a tail call: the shape is syntactic in the IR

`code_lowered` on 1.14.0-rc1 (`lowered.out`), abridged:

```
f(n::Int) = n == 0 ? 0 : f(n - 1)            # 3 ─ %5 = Main.f … %8 = (%5)(%7); return %8
g(n, acc=0)                                   # 1 ─ %1 = (#self#)(n, 0); return %1
h(x) = try x == 0 ? 0 : h(x-1) finally … end  # @_4 = (%8)(%10); … leave; finally; return @_5
```

Three facts follow from these listings:

- **A tail call is `%i = call(…); return %i`, adjacent.**
- **A "tail" call inside `try` is never in that shape.** Its value goes to a slot, and `leave` and the
  `finally` code come between it and the `return`. A recognizer that looks only for the adjacent pair
  cannot fire inside a handler's scope, by Julia's own lowering.
- **Ordinary recursion calls the global `Main.f`, not `#self#`.** `#self#` appears in the
  default-filling method, where it calls a **different method** of the same function (`g(n)` calls
  `g(n, acc)`). This matters for #745 (below).

### Verne's machine already has the right shape for a tail move

In `moved` (`EvalIr.antt:717`), a call pushes `suspend k i f m dst` and starts the callee with the
caller's fuel `f`. A return pops the top caller, delivers the value to its `Dest` and resumes it with the
fuel it saved. Take a call at statement `i` whose next statement is `return %i`. In that case:

- **The dropped caller's remaining work is one move.** It is `deliver (to_ssa i) v`, which is `stored i v`:
  a frame store that always goes on (`EvalIr.antt:363`). Then comes `returned v`.
- **The value and the process are the same.** The value is `v` either way, and the process is the one
  the callee left either way (`resumed` takes the callee's process). The dropped caller's world and frame
  are discarded either way.
- **Fuel cannot tell the two apart.** The callee starts with `f` and must make at least one move to
  return, so `f ≥ 1`. The resumed caller then has the one unit its `return` needs. So under today's
  per-activation fuel, a tail move changes **no** outcome except `StackOverflowError`. (Under a whole-run
  budget, #664, it saves one move per dropped frame. The maintainer has allowed that difference.)
- **Totality survives.** A tail move keeps `callers` and lowers the fuel, so `weight` (`:764`) still
  falls, and `move-weight` needs one more case.

### Prior art

| System | What it does | Debuggability answer | Source |
|---|---|---|---|
| Scheme (R7RS §3.5) | Required: "an unbounded number of active tail calls"; tail contexts defined syntactically; `dynamic-wind` bodies are not tail | none required | [R7RS](https://standards.scheme.org/official/r7rs.pdf) |
| Clinger 1998 | Proper tail recursion is a **space-complexity class** (O(S_tail)), not a technique; any mechanism that meets it counts | — | Clinger, "Proper tail recursion and space efficiency", PLDI 1998, DOI 10.1145/277650.277719 |
| Lua 5.4 | `return f(x)` is a tail call (not `return (f(x))`, not inside a to-be-closed scope); `OP_TAILCALL` reuses the frame | a per-frame `istailcall` bit; tracebacks print `(...tail calls...)`; Lua 5.1 kept a counter | [Lua 5.4 manual §3.4.10](https://www.lua.org/manual/5.4/manual.html) |
| Wasm 3.0 | Explicit `return_call`, `return_call_indirect`, `return_call_ref`; the producer decides | V8: "the tail caller frames are gone" | [proposal](https://github.com/WebAssembly/tail-call/blob/main/proposals/tail-call/Overview.md), [V8 blog 2023](https://v8.dev/blog/wasm-tail-call) |
| CPython | Refused: "TRE is incompatible with nice stack traces"; people would come to depend on it | — | van Rossum, "Tail Recursion Elimination" and "Final Words on Tail Calls", neopythonic.blogspot.com, 2009 |
| CPython 3.14 | `musttail` between the interpreter's own opcode handlers: host-level, no Python-level TCO | unchanged | [What's New 3.14](https://docs.python.org/3.14/whatsnew/3.14.html) |
| GHC / STG | Every application is a tail call; the stack holds continuations, not frames | opt-in `HasCallStack`, cost-centre stacks under `-prof`, IPE maps return frames to source | Peyton Jones, "Implementing lazy functional languages on stock hardware", JFP 1992, §§4–6 |
| CompCert | `Itailcall` in RTL, recognized only when the caller has no stack block and arguments fit in registers | — | `backend/Tailcall.v`, `Tailcallproof.v` |
| CakeML | Machine behaviour ⊆ source behaviours plus "resource limit hit" anywhere; `is_safe_for_space` lifts this to equality | — | Gómez-Londoño et al., "Do You Have Space for Dessert?", OOPSLA 2020, DOI 10.1145/3428272 |
| JavaScriptCore | ES6 proper tail calls, shipped | ShadowChicken: a bounded log, up to 128 tail-deleted frames, shown in the inspector; `Error.stack` still omits them | [WebKit blog 2016](https://webkit.org/blog/6240/ecmascript-6-proper-tail-calls-in-webkit/) |
| V8, SpiderMonkey | Did not ship ES6 PTC: `error.stack` and telemetry lose frames | proposed explicit `return continue f(x)` | [V8 blog 2016](https://v8.dev/blog/modern-javascript), [tc39/proposal-ptc-syntax](https://github.com/tc39/proposal-ptc-syntax) |
| Racket | Proper tail calls with continuation marks: a mark in tail position **replaces** the frame's mark | errortrace, approximate traces | [Racket reference](https://docs.racket-lang.org/reference/contmarks.html); Clements & Felleisen, "A Tail-Recursive Machine with Stack Inspection", TOPLAS 2004 |
| Scala, Kotlin, Clojure | Compile-time self tail call to loop, explicit and checked: `@tailrec`, `tailrec`, `recur` | the frames are a loop's iterations | language references |

More detail on three of the rows:

- **CompCert's proof.** `match_stackframes_tail` lets one source frame match **no** target frame. A
  measure on the leftover source steps rules out stuttering forever. Cminor also has a big-step outcome
  `Out_tailcall_return`, a big-step/small-step pair like Verne's two evaluators.
- **CakeML's lesson** (§5.1): a tail call to a callee with a larger frame can **grow** the stack, so
  "tail calls don't change stack size" is unsound for a depth measured in bytes.
- **Clements & Felleisen's model.** Two machines with a proved equality, and a space class matching
  Clinger's. This is the template for a TCO machine beside a non-TCO one.

### What #745's contract gives, and doesn't

#745 records the maintainer's point that a call through `#self#` is "a contract written into the code:
this method calls itself", which an optimizer can use to turn tail calls into loops. Two things limit it
in Julia's IR:

- 1.14 lowers ordinary recursion through `Main.f`, not `#self#`.
- `#self#` names the **function**, and the call still dispatches. Julia's own `#self#` call is to a
  different method (`g(n)` → `g(n, acc)`). A compile-time jump needs the **method** to be the same.
  Untyped IR can prove that only with a run-time dispatch check, or with RFC 06's inference.

## Options

**A. A tail move in the machine.** In `moved`'s `s_call` case: if statement `i + 1` of the running code is
`return %i`, the `Dest` is `to_ssa i`, and the activation has no active handler (from M10), the callee
replaces the running activation and nothing is pushed:

    going { code = b; pc = 1; fuel = f; m = with_frame fr m; callers = cs }     -- no suspend, no depth check

Its effects:

- **Generality.** It covers self, mutual and dynamically dispatched tail calls, because it acts after
  dispatch, on the `enter` that `s_apply` returns.
- **Proof.** The proof is a simulation in CompCert's style. Each machine run with tail moves relates to a
  run without them whose `callers` list has extra frames, each of whose next move is "deliver to `%i`,
  return".
- **Agreement.** It holds up to depth: wherever the plain run does not overflow, the results and
  processes are equal, and fuel is exactly equal (above). Wherever the tail run finishes, the plain run
  finishes too with a large enough `call_depth`. That is RFC 12's monotonicity, with tail moves acting as
  more room.

**B. The same rule in the recursion, as a trampoline.** `run_from_with` meets `%i = call(…); return %i`
and returns a "tail" request (the body and its first frame) instead of running the callee. `runner` then
loops on it at the same level `k`, with the callee's fuel. That fuel is strictly smaller, which gives the
loop its measure.

- **Host stack.** It does not grow for a tail call.
- **Agreement.** With A and B together, the two evaluators keep **exact** agreement. `sim` already
  inducts on levels and then on fuel, and a tail hop stays on its level with less fuel.
- **Cost.** The recursion's spec and code change, and so do `step-factor` and the `sim` cases.

**C. A rewrite at compile time** (lowering, or an IR pass after it):

- **Scope.** It can turn only a **self** call to the **same method** into a jump. Mutual recursion needs
  the bodies merged.
- **Dispatch.** Untyped IR can't know the method without a run-time dispatch guard. Julia's IR has no
  such guard.
- **IR shape.** It changes the IR away from Julia's, against IR parity (#368) and the
  keep-Julia's-shape rule behind #745.
- **Proof.** `lower-refines` is stated over `s_eval_ir`, so this needs its own refinement proof, "up to
  depth".
- **Where it belongs.** It fits a later optimizing backend (#353) over typed IR (RFC 06), not Verne's
  semantics.

**D. None.** Keep every frame, as Julia does. Deep tail recursion overflows at `call_depth`, as Julia's
overflows at its stack.

### The effect of each option

| | A: machine | A + B: both | C: compile time | D: none |
|---|---|---|---|---|
| **Overflow depth** | unbounded for tail chains on the machine only; the recursion still overflows at `call_depth` | unbounded for tail chains on both | unbounded for self tail calls the pass can prove; others as now | as now (200,000 in `cli`) |
| **Backtraces (M10)** | tail callers missing on the machine; the recursion keeps them | tail callers missing on both, unless recorded (below) | self iterations missing | every frame, as Julia |
| **Unwinding (`Unwinds`, #921 item 8)** | unchanged: a dropped frame has no handler by construction, so a throw meets the same handlers | same | same, for the rewritten loops | unchanged |
| **`try`/`finally` in "tail" position** | never a tail call: Julia's lowering puts a slot store and `leave` between call and `return` | same | same | — |
| **Effects, streaming (#921's decision)** | unchanged order: a dropped frame's remaining work is a frame store and a return, which has no effect; eager observers see the same events | same | same | — |
| **GC roots (M8)** | a dropped caller's frame is no longer a root: values only it held become garbage earlier (observable only through finalizers or `WeakRef`, class Any) | same | same | as now |
| **Fuel** | equal under per-activation fuel; one move fewer per dropped frame under a whole-run budget | same | fewer moves (no `return` chain) | — |
| **Agreement theorems** | up to depth: `Agree` gains a hypothesis "the plain run did not overflow" | exact, as now | unaffected (both run the same IR); `lower-refines` needs a pass proof | as now |
| **Proof cost** | a tail case in `moved`, `move-weight`, and a CompCert-style simulation against plain moves | A, plus the trampoline in `runner`, `step-factor` and `sim` | a refinement proof of the rewrite, plus dispatch-stability side conditions | none |
| **Fidelity (ADR 0008)** | depth already differs from Julia's (200,000 against Julia's 2,212 to 522,752, by shape); frames differ from M10 | same | same, for self loops | Julia's frames; depth as now |

### Keeping backtraces honest, in constant space

If Verne drops frames, M10's traces can say so:

- **A counter on each `Suspended`, `tails : ℕ`** (Lua 5.1). A trace prints one line in place of the
  dropped frames, as Julia prints "repeated N times".
- **A bounded ring of the last N dropped frames** (ShadowChicken, or STG's trail of recent jumps).
- **TCO only in profiles without traces.** Traces are then always Julia's, with no counter or ring
  needed.

The first two make traces a Relation-class observable (ADR 0008); the third keeps them Exact in the
reference profile.

## Proposal

1. **State proper tail calls as a space property of the machine, in Clinger's sense, not as a pass.** A
   tail call is `%i = call(…); return %i` with `Dest = to_ssa i` and, from M10, no active handler in the
   activation. A run with tail moves never holds more waiting callers than the non-tail calls in progress.
2. **Treat depth as a resource limit, as RFC 12 already does.** The evidence: Julia's own overflow depth
   moves by more than 200× with shape and execution mode, and Julia's effect system leaves `StackOverflowError`
   unmodelled. A tail move is then "more room", covered by RFC 12's monotonicity theorem. Conformance
   compares only below both limits.
3. **Build A and B together, behind a host-only profile switch.** A field `tail_calls : Bool` in
   `Limits` (RFC 12) would be invisible to Julia. B keeps the agreement exact, which matters more than B's
   cost while both evaluators are roots. If B is judged too costly, A alone, with `Agree` stated up to
   depth.
4. **Defaults.** Off in `difftest` and the reference profile, so that depth and, later, frames stay
   Julia's. On in `cli` once M10's traces can mark dropped frames.
5. **No compile-time rewrite now.** Revisit C with typed IR (RFC 06) and the backend seam (#353). There
   a self tail call to a known method is a loop, and its refinement is a pass proof, not a semantic change.
6. **Not a Julia surface.** No `@tailcall` macro in Verne: Julia programs don't have one, and a
   Verne-only form would be a dialect (ADR 0001). If Julia adds one upstream, it is a feature to follow.

## Experiment

No implementation until this RFC is decided. When it is, these would measure the choice:

1. **The tail move alone (A), spec and proof.** Add the tail case to `moved` and `move-weight`. State
   `tail-agrees`: for every run where the plain machine doesn't overflow, the tail machine gives the same
   `Result × Machine`. This measures the simulation's cost with a CompCert-style `match_stackframes_tail`.
2. **The trampoline (B).** Add the tail request to `run_from_with` and the loop to `runner`, and re-prove
   `step-factor` and `sim`. Measure what the exact agreement costs over A's.
3. **A difftest shape.** Tail recursion to 10^6 under `cli` with tail calls on: it finishes, where Julia
   overflows at 522,752. Under `difftest` with them off, it overflows at `call_depth`, as now. Also check
   the one class that changes (overflow against value) against ADR 0008's classes.
4. **The trace marker,** with M10's first trace: a `tails` counter, and how it prints beside Julia's
   "repeated N times".

## Decide by

- **Whether depth is a resource limit (Proposal 2):** with RFC 12's and RFC 01's depth-limit decision,
  before M10's handlers. A catchable `StackOverflowError` would make TCO observable by `catch`.
- **Which evaluators (A, A+B, C, D):** before M10's traces, whose shape must say whether a frame can be
  missing, and before #664's whole-run budget, which changes the fuel half of the theorem.

## Questions for the maintainer

1. **Is call depth a resource limit or a Julia observable?**
   - Resource limit (as RFC 12 proposes, and as Julia's own effect system treats it): TCO is just more
     room.
   - Observable that must match Julia: TCO is ruled out, and so is any depth that differs from Julia's.
     Verne's already differs: 200,000 against Julia's 2,212 to 522,752, by frame shape.
2. **Which evaluators get tail calls?**
   - Both (A + B): the agreement stays exact.
   - The machine only (A): `Agree` holds up to depth, that is, "same results and effects when the plain
     run doesn't overflow".
   - Neither (D).
3. **Should tail calls be a host-only switch in `Limits`, off in `difftest` and the reference profile?**
   If so, should they be on in `cli` now, or only once M10's traces can mark dropped frames?
4. **What should a backtrace show for dropped frames at M10?**
   - Nothing (V8, Lua 5.4).
   - A count line beside Julia's "repeated N times" (Lua 5.1).
   - A bounded ring of recent frames (JavaScriptCore).
   - Every frame, with TCO off wherever traces are compared.

   And should backtrace frames be Exact, Relation or Any under ADR 0008?
5. **Is "tail call" only the adjacent `%i = call(…); return %i` with no active handler?** This is the
   proposal, and it makes `try`/`finally` never tail by Julia's lowering. Or should it also cover
   `x = f(y); return x` through a local slot?
6. **#745's contract: does `#self#` mean "this function calls itself" or "this method calls itself"?**
   Julia's own `#self#` call (`g(n)` → `g(n, acc)`) is to a different method of the same function. A
   compile-time loop needs the method, so it needs a dispatch check or inference (RFC 06), whichever
   reading is meant.
7. **Should the compile-time rewrite (C) be left to the later optimizing backend (#353, over RFC 06's
   types), and dropped from Verne's semantics?**
8. **Julia's uncatchable overflow:** a compiled `try` around a callee inferred `:nothrow` does not catch
   `StackOverflowError`, while the same `try` interpreted does. Is this worth an `upstream-julia` note,
   or is it accepted as Julia's documented design (`effects.jl:68`)?

## Related proposals

- **RFC 01** (honest outcomes): whether `StackOverflowError` at a Verne limit is catchable. If it is,
  TCO becomes observable by `catch`.
- **RFC 02** (the machine, #921): the machine's `State` is where a tail move lives, and `Unwinds` is
  where "a dropped frame has no handler" is used. Its fuel decision (up to fuel) gives this RFC its
  theorem's shape.
- **RFC 06** (inference): the only route to a compile-time self loop that is dispatch-sound.
- **RFC 08 / ADR 0008** (fidelity): overflow depth and backtrace frames need a class.
- **RFC 12** (limits and profiles): the `Limits` record, the honest-limits and monotonicity theorems, and
  the profile a switch would live in.
- **#745** (the self-call contract) and **#353** (the backend seam): where a later optimizer would use
  `#self#`.
