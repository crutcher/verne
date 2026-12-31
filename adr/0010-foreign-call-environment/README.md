# 0010: Foreign calls resolve through eval's environment binding, each bound entry under a formal contract

- **Status:** Accepted, 2026-12-26. Its cases 0001 to 0006 (the maintainer's decisions on #2479, the
  same day) and 0007 (on #2486, 2026-12-28) amend decisions 1, 2 and 4: read them with it.
- **Decided by:** the maintainer, on #2473: "This is every bit as much a semantic boundary as the pseudo
  main. This should be modeled as an env binding; as this is the seam retargetting and embedding uses
  for encapsulation. We don't want direct calls in the evaluator, want to model the ffi call as a formal
  contact" (read as "contract"). Written up on #2475.
- **Builds on:** [0002](../0002-prove-to-a-proxy-at-the-boundary/README.md) (a proxy at each boundary,
  one thin host), [0008](../0008-fidelity-contract/README.md) (one reference profile),
  [0009](../0009-foreign-surface/README.md) (the foreign surface and its ledger)

## Context

Base 1.14 makes 914 foreign calls (`ccall`, `@ccall`, `cglobal`) to 708 C entry points, from 673
top-level statements (the survey, #2472). About 25 of them run while Base loads: the OS name and
architecture, the version, struct sizes, whether C's `char` is signed, and module setup
(`jl_set_istopmod`, `jl_toplevel_eval_in`). So Base can't load past the first one Verne refuses. Of the
708, 159 take and give only bits values, 186 take Julia objects, and 362 take or give raw pointers.

SPEC's "Portable" goal allows a foreign library only behind an interface that a Rattle version also
fills, and its "Not goals" listed `ccall`. ADR 0009 gave each foreign symbol a ledger status (runtime,
crate, interface, constant, off-platform, unsupported) and said a `ccall` lowers to a foreign-call
statement, but not what eval does with one.

**How Julia treats them** (1.14.0-rc1). JuliaLowering's `expand_ccall`
(`JuliaLowering/src/desugaring.jl:1809`) lowers `ccall(name, [cconv,] RT, (AT…,), args…)` to
`cconvert` and `unsafe_convert` of each argument, then one statement
`foreigncall(name, RT, svec(AT…), nreq, cconv, args…, roots…)`; `cglobal` becomes `foreignglobal`.
Julia's interpreter runs none of them (`src/interpreter.c:389`, "`ccall` requires the compiler").
Codegen answers about 25 runtime entries itself (`src/ccall.cpp`'s `emit_ccall`: `jl_value_ptr`,
`jl_gc_safepoint`, `jl_threadid`, `jl_get_tls_world_age`, `jl_string_ptr`, `jl_symbol_name`,
`memcpy`, `jl_object_id`, …) and looks every other one up by library and name with `dlsym`, with no
check of the signature. The compiler knows a call's effects only from `@ccall`'s declared ones
(`abstract_eval_foreigncall`). So Julia already treats some entries as part of its runtime, and the
rest as opaque.

**How typed FFIs do it elsewhere.** GHC's `foreign import ccall "sin" c_sin :: CDouble -> CDouble`
makes the Haskell type the contract and purity a declaration (`IO` or not), and its JavaScript and
Wasm backends take the same declaration form with another calling convention. Idris 2's
`%foreign "C:puts,libc" "javascript:lambda:…"` lists one specifier per backend, and a backend with
none for a function refuses it by name. Algebraic effects (Koka, Eff) make an operation's meaning the
handler its context installs. WebAssembly components make imports a typed interface that the embedder
satisfies. Verne's case differs in two ways: the calling side is upstream Base, which Verne doesn't
edit, so each signature lives on Verne's side and is checked at each call; and a contract is a proof
obligation, not a type.

**How eval threads its environment today.** Eval already takes an *environment binding*: the trait
`Observer` (`crates/verne/eval/src/process.rt`, #921), the binding's operation for effects. Both
evaluators (the recursion and the machine) are generic in it, hand it each step's events (`Write`,
`Uncaught`, `Log`), and agree through any binding (`crates/verne/eval/lemmas/Agree.antt`). What a
binding keeps is its own ghost model (`Heard`, `hear_one`: Writer's `tell`). The cli adapts it to the
session's `Teller` (`crates/verne/cli/src/session.rt`), and the binary's host performs the effects
(ADR 0002, case 0001). The host chooses the run's other switches by a `semantics` profile
(`crates/verne/semantics/README.md`).

## Decision

### 1. The binding: one environment, given to eval, with a second operation

- **The environment binding eval already takes gains an operation for foreign calls.** A trait
  `Foreign` stands beside `Observer`, and eval's roots that take `obs: &mut O` (`O: Observer`) also
  take `env: &mut F` (`F: Foreign`): two parameters, not one `E: Observer + Foreign` (the maintainer,
  #2479, 2026-12-26). The two traits have no laws relating one's operation to the other's state, so
  with one object eval could not show that hearing an event leaves the binding's state alone, or that a
  call leaves what was heard. A host with one object for both passes two borrows of its parts. Both
  evaluators thread `env` as they thread `obs` (case 0006).
- **No entry's name appears in eval.** Eval knows the statement forms (`ir`'s foreign call and foreign
  global), not what any entry means. Its step for a foreign call:
  1. evaluates the operands, as for any call (Base's `cconvert` and `unsafe_convert` already ran as
     ordinary calls, by lowering);
  2. builds a `Request`: the entry (its constant name, and the library if one is written), the call's
     C signature (the return type, the argument types, `nreq` and the convention, from the statement's
     static operands), and the argument values;
  3. calls the binding: `call(&mut self, p: &mut Process, req: Request) -> Reply`;
  4. acts on the `Reply`: `Returned(value)` is the statement's value; `Threw(exception)` is thrown as
     a Julia exception (as `jl_throw` and `jl_error` do); `Refused(why)` ends the run as not supported,
     with the reason; `Reenter(code)` runs `code` under the same binding and gives its value to the call
     (for entries that call back into Julia, such as `jl_toplevel_eval_in`; its exact form is settled
     with the first such entry). A foreign global is a request of its own kind, answered the same way.
- **Resolution is by entry name, then signature.** A binding holds a table of entries, each with its
  name, its C signature and its contract.
  - A name the binding doesn't bind is refused by name: ``foreign call `jl_fs_read` is not supported by
    verne``.
  - A bound name called with another signature is refused with both signatures. Julia would run it and
    misbehave; Verne says so, and a Base bump that changes a signature fails loudly.
  - The library is not part of the key: Base's 708 entries are distinct by name. A binding may name an
    entry's library and refuse a call that names another.
  - An entry given by a computed pointer (the survey's group M) is refused: it has no portable meaning.
- **A refusal is not a Julia exception.** Like every "not supported" today, `try` doesn't catch it, and
  a refused request changes neither the process nor the binding's own state.
- **The binding may read and change the process** (Verne's heap, modules and definitions), because
  Julia's runtime entries do (`jl_set_istopmod`, `jl_eqtable_put`). What it changes is what the entry's
  contract says.

### 2. The contract: each bound entry has an AnTT spec, and eval's proofs see only the contract

- **The trait carries a ghost model**, as `Observer` does: the binding's own state (`World`), and
  `answer : World → Process → Request → Reply × World × Process`. `call`'s `ensures` is that its reply,
  new state and new process are `answer`'s. This is a `State` action of `crates/rattle/facts` over the
  pair of the world and the process, beside `Observer`'s Writer; specs are written in those classes and
  cite their laws.
- **Laws every binding keeps**, stated on the trait over its ghost members (an impl can't add clauses):
  an unbound name, a wrong signature and a computed pointer are refused; a refusal changes neither the
  world nor the process; a reply holds only Verne values.
- **Each bound entry's meaning is a spec** in its binding's `specs/`, as a function on Verne's values:
  `jl_get_UNAME` is the symbol `:Linux`; `__gmpz_add` is `crates/math/bigint`'s addition on the
  operands' values; `jl_set_istopmod` sets a flag of a module in the process. The binding's Rattle code
  is proved against it, at the strongest marks it can carry (ADR 0004).
- **Eval's specs take the binding's model as a parameter.** Every theorem about eval (each root's
  contract, the roots' agreement, fuel, trace blindness) holds for every model that keeps the laws, and
  no proof of eval unfolds any entry. Both roots make the same requests in the same order, so under one
  model they get the same answers; `Agree.antt`'s theorem is restated so.
- **Each entry's spec is tied to Julia by tests**, not proofs: the conformance runs, and for each
  constant of the reference platform a test against the reference Julia. Their class is Profile (ADR
  0008).
- **State on the C side:**
  - *State Julia keeps in its own objects* (GMP's limbs, MPFR's struct in a `Memory{Limb}`, `IdDict`'s
    table) is in Verne's heap, read and written through the process by the entry's contract.
  - *State outside Julia* (file descriptors, libuv handles, `ios_t`, the clock, the environment
    variables) is in the binding's `World`. Julia code sees it only as a handle the binding made.
  - *No host address ever enters a Verne value.* Raw pointers (`Ptr{T}`, `Cstring`, `Ref{T}` passed as a
    pointer) are not modelled here: an entry whose signature takes or gives one is unbound until the
    pointer-model survey decides a model, as a case of this ADR. That model must keep the rule: a
    pointer is an object of Verne's heap and an offset, or a handle the binding made.
  - *The GC:* Verne's heap is the only heap. A foreign call's GC-root operands are evaluated and held by
    the frame, and mean nothing to a binding. The reference binding answers the `jl_gc_*` entries as
    one thread with no observable collection (`jl_gc_safepoint` and `jl_gc_collect` change nothing;
    `jl_gc_enable` gives the previous state, kept in `World`). Collection is on the binding's far side
    (allocation is the binding's ask, case 0004), so finalizers stay unbound: when one runs is a
    binding's to answer (the maintainer, 2026-12-30, #27).
  - *Threads, tasks and signals:* the reference binding answers as thread 1 of 1; signals are unbound.

### 3. Who supplies a binding

| Binding | What it answers | Proved |
|---|---|---|
| **Refusing** | nothing: every request is refused by name | yes |
| **Reference platform** | ADR 0008's reference profile (Linux, x86-64): the load-time facts as constants, the runtime entries over Verne's process, GMP and MPFR over `crates/math/bigint` and `crates/math/bigfloat`, utf8proc's value entries over `crates/util/unicode`, `llvm.powi`, one thread; its capability entries go to a host part | yes, but its host part |
| **Host part** of the reference binding | the entries that reach the outside world (files, streams, clock, environment, entropy): requests as data, performed by a thin host | the proxy yes; the host by inspection (ADR 0002) |

- **The refusing binding is the default.** A root given no foreign binding refuses every foreign call,
  which is #2083's scope, with no special case in eval.
- **The reference binding's table is generated**, as `builtins.tsv` is: one row per entry with its
  name, signature, ADR 0009 status, provider and spec. ADR 0009's ledger is generated from it, so the
  ledger and what Verne binds are one list. Off-platform and unsupported entries are absent, and so
  refused.
- **The `verne` binary** runs the reference binding with a host part that does the OS's I/O.
- **The test harness** runs it with an in-memory host part (files as a map, a scripted clock), as
  `bench`'s tests use a made-up clock (ADR 0002, case 0003). Eval's own tests may also use small
  bindings of their own, since eval's theorems hold for any.
- **A Wasm build** runs the same reference binding, compiled to Wasm, with a host part over the
  embedder's imports. It still answers as the reference profile (`Sys.KERNEL` is `:Linux`), so a Wasm
  Verne is observably the reference Julia, which is ADR 0008's claim. A binding that answers as another
  platform (`Sys.ARCH == :wasm32`) is a new named profile under ADR 0008's third point, with its own
  expectations.
- **An embedder** supplies its own binding: the reference one with entries removed (a sandbox with no
  files), replaced (a virtual file system) or added, or its own host part. It proves only its own
  entries: eval's proofs already hold for it. This is the seam for encapsulation.
- **Runs pick a binding by the profile.** `semantics`'s `Semantics` gains the platform a run answers
  as (only the reference platform for now). Conformance, the difftests and the Base inventory run the
  reference binding with the in-memory host part; the binary runs it with the OS host part. A program's
  expectations stay the reference profile's.

### 4. One boundary with the pseudo-main

**The same binding carries I/O.** The pseudo-main's effects and the foreign calls cross one boundary.

- Base's own I/O *is* foreign calls (`jl_uv_write`, `ios_write`, `jl_fs_*`). When Base's `print`
  reaches its C call, the reference binding answers it by emitting the same `Write(stream, bytes)`
  event that Verne's builtin `print` emits today. The event vocabulary, the session's effects and the
  binary's host are unchanged, and the two roads to stdout meet in one ordered trace.
- Input (reads, the clock, the environment) becomes the binding's answers through its host part, in the
  ask-and-tell shape of `bench`'s session. The session stays a pure function of the answers it is
  given, so the pseudo-main strategy holds: proved up to a pure pseudo-main, with one thin host.
- Two boundaries would mean two models of stdout, Verne's builtins and Base's C calls, whose writes
  would have to interleave correctly with no place to state it.
- The trace stays write-only for eval: no move reads it (`crates/verne/eval/lemmas/Trace.antt`). A run
  now depends on the binding's answers, which come from its `World`, not from the trace.
- The machine doesn't pause at a request for now: the call is answered within the move. A request is
  data, so a host that answers later (a Wasm host awaiting JavaScript) can have the machine pause at
  one, as `s_listen` pauses at an event, when such a host is built.

### 5. `SPEC.md`

`ccall` moves out of "Not goals" into the "Portable" goal: foreign calls run through the environment
binding, each bound entry under a contract, and nothing loads a host library.

## Alternatives considered

The four options of #2473:

1. **A table of Rattle builtins inside eval, refusing the rest.** Its content is kept: it is the
   reference binding's table. Its place is not: a table inside eval is a direct call path, fixes one
   platform into the evaluator, and leaves an embedder no way to change an entry without editing eval.
   As a binding, the table is one implementation, and eval's proofs don't depend on it.
2. **Refuse every foreign call, and only lower them.** It is the refusing binding: the default, and
   #2083's first step. Not an end state: Base stops at its first load-time call.
3. **Overlays: Verne replaces Base's methods that call C.** Not the mechanism. Patched copies of Base
   drift from upstream, and compliance runs would measure Verne's copies, not Base. For I/O, where
   libuv's handles make binding entry by entry costly, the I/O survey may still propose one, as a case
   of this ADR with the measured reason the binding can't serve.
4. **A swappable host FFI** (`dlopen` and `dlsym` in a native build, the table in a portable one). Not
   chosen. No binding Verne ships loads a host library: raw host addresses would enter Verne's values,
   results would vary by host, and the bindings would need unsafe code that carries no contract. The
   trait doesn't forbid an embedder's own binding from doing it, but such a binding is outside Verne's
   claims.

## Consequences

- Eval gains no knowledge of any C entry. Adding an entry is a row of the reference binding's table, its
  spec and its proof, and never an edit to eval.
- Eval's specs and theorems gain the binding's model as a parameter. The agreement of the two roots,
  trace blindness and fuel are restated over it once.
- `Exception::Unsupported` carries no reason today, so a refusal that names its entry needs one (with
  #2097, which names lowering's refusals).
- ADR 0009's ledger becomes the reference binding's generated table.
- The follow-up work is filed under #30 (M11), linked from #2475, and listed there.

## Cases

| Case | What it decides | Amends |
|---|---|---|
| [0001](0001-semantic-layers.md) | Four semantic layers (environment, binding store versioned by world age, frame, far side) | 1, 2 |
| [0002](0002-pause-and-refusal.md) | A foreign call pauses eval (`Ask`, `resume`); a foreign refusal is an outcome of its own | 1, 4 |
| [0003](0003-binding-state.md) | A binding's model is `answer : S → Request → Reply × S`, its state private | 2 |
| [0004](0004-allocation.md) | Allocation is a far-side request; C's writes come back in the reply (the frame rule) | 2 |
| [0005](0005-equivalence.md) | Equivalence of runs: the same interaction under every binding, up to handles | 2 |
| [0006](0006-halt-or-run.md) | A foreign call halts or runs; the recursion calls the binding in place, the machine through a request record | 1; case 0002 |
| [0007](0007-pointer-model.md) | A `Ptr` is a store handle, a byte offset and its type, given an address only on an integer cast; a ccall's pointer operand is a buffer in the request | 2; cases 0004, 0005 |
| [0008](0008-world-age-renaming.md) | World ages are kept up to a strictly increasing renaming: where the version advances and in what order, not by how much | cases 0001, 0005 |
| [0009](0009-own-entries.md) | An entry eval answers itself gives no number of its own that depends on handles or versions: such a number is the binding's answer, in every evaluator | 1; case 0007 |

Still to come, each a case here: the I/O treatment, and the form of `Reenter`.
