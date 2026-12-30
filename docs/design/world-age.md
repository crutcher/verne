# World age: a survey of Julia 1.14, and M7's model

The issue is #351, under M7 (#26). This page records how Julia 1.14.0-rc1 decides which methods and
global bindings a call can see. It follows from the 1.14.0-rc1 source (`src/gf.c`, `src/toplevel.c`,
`src/interpreter.c`, `src/module.c`, `src/method.c`), from JuliaLowering as 1.14 ships it, and from
Belyakova et al., *World Age in Julia* (OOPSLA 2020; "Juliette"). Each behaviour quoted below was
probed under 1.14.0-rc1. Line numbers are approximate. The sections on what advances the world, on
binding partitions and on a top-level `catch` were corrected on 2026-12-25 (#1456) from RFC 07's
review (#948, section 7 of `docs/frontier/reviews/07/README.md` on branch `rfc/07`): each of their
claims is followed by its probe and the output 1.14.0-rc1 gives (rerun through
`tools/shell/julia_probe.sh`; world numbers vary from run to run). The probes this page adds to the
review's (`partitions.jl`, `struct_new.jl`, `latestworlds.jl`, and `export` in the table) are on
#1456, whole, with their output.

## Juliette, the reference semantics

The state is a method table and a term. There is no counter: a world is a frozen copy of the table,
written into the term as `⦇e⦈_M`.
- **Defining a method** extends the table (E-MD).
- **A call in global context** snapshots the current table (E-CallGlobal).
- **A call inside a snapshot** dispatches in it (E-CallLocal). Among methods with type-equal
  signatures, the newest wins (`latest`).
- **`eval` and `invokelatest`** wrap their call in a fresh snapshot.

The paper proves progress and determinism, and the soundness of the compiler's table optimizations.
An interpreter needs only the first two. Its nine litmus tests (Appendix A) are good seeds for
conformance.

Juliette idealizes 1.14 in three ways:
- **It has no globals or `const`s.** 1.14 gives bindings world ranges too (below).
- **It snapshots at every call in global context.** 1.14 snapshots at the start of each top-level
  statement and at each `latestworld`. So `begin Core.eval(Main, :(ce(x::String) = 2)); ce("s") end`
  throws a `MethodError` in 1.14, but `@eval`, which lowering follows with a `latestworld`, works.
- **It doesn't narrow a redefined method's range.** Neither does 1.14: the old entry keeps
  `max_world = ∞`, and the newer one wins through its later `primary_world`.

## What 1.14 does

- **One global counter `W`** (`jl_world_counter`). A change is installed at `W+1`, and then `W`
  becomes `W+1`.
- **Each method entry** carries `min_world` (its birth, `primary_world`) and `max_world` (`∞`, or set
  by `delete_method`). A lookup in world `w` keeps the entries with `min ≤ w ≤ max`.
- **What advances `W`,** counted by reading `Base.get_world_counter()` before and after each statement
  (RFC 07's `world_bumps.jl`). A statement repeated unchanged advances nothing, except a `struct`:

  | Statement | Worlds |
  |---|---|
  | `const a = 1`: new; again, an `egal` value; another value | 1; 0; 1 |
  | `Core.declare_const(Main, :a, 3)`; again, `egal` | 1; 0 |
  | `global g1`; again | 1; 0 |
  | the first assignment to a global (`g2 = 1`, or `g1 = 1` after `global g1`); a later one | 1; 0 |
  | `global g3::Int`; again; `g3 = 1` after it | 1; 0; 0 |
  | `global g4::Int = 1` | 2 |
  | a new function's first method (`f1() = 1`, or `function f2 end`); a redefined or added method | 2; 1 |
  | `f3(x = 1) = x` (two methods); `f4(; k = 1) = k` (a keyword sorter); `macro mm() 1 end` | 3; 5; 2 |
  | a closure at top level (`h1 = x -> x`), new | 3 |
  | `struct S1; x::Int; end`: new; the same again; another (`x::Any`: one less, new) | 4; 2; 3 |
  | `abstract type A1 end`: new; again; another (`<: Real`) | 2; 0; 1 |
  | `primitive type P1 8 end`: new; again | 2; 0 |
  | `import Base.Meta`; again | 1; 0 |
  | `export e1`; again (#1456's probe) | 1; 0 |
  | `module M2 end`; `module M1; export e1; const e1 = 1; end` | 1; 3 |
  | `using .M1`; again | 1; 0 |
  | a block of locals; a call | 0; 0 |

  So a `struct` declared again with the same text still advances it, for its constructors, and an
  `abstract type` or `primitive type` declared again doesn't. `delete_method` also advances it.
- **Binding partitions.** A binding has one value cell and a chain of partitions, newest first
  (`src/julia.h`), each `[min_world, max_world] ↦ (kind, restriction)`. The kinds are: a constant
  (`const`, a function, a type, a module, an import, a name resolved by `using`), whose restriction is
  its value; a global, assigned or declared with a type, whose restriction is the declared type; one
  declared by a bare `global x`, a guard, an ambiguous `using` and a constant with no value, which
  read as undefined (but a declared one reads the cell once a value is assigned, as rc2 does: `module
  A; global z; end; begin; A.z = 8; println(A.z); end` prints 8, #3812); an import of another binding; and a backdated constant. So only the kind, a
  constant's value and a global's declared type have a world range. **A plain global's value has
  none:** a read gives the one cell, in any world (`src/module.c`). Redefining a `const` closes the
  old partition and opens a new one, so code running in an older world keeps the old value. A gap in
  the chain means "not resolved yet", and the `using` list fills it. The first constant of a name
  turns every older guard of it into a backdated constant, back to world 0. Each is seen through a
  `catch` (below), which runs in an older world (RFC 07's `try_world.jl`, and #1456's
  `partitions.jl`):

  ```julia
  const c = 1
  try; global const c = 2; error("stop"); catch; println(c); end    # 1: a constant's value has a range
  v = 1
  try; global v = 2; error("stop"); catch; println(v); end          # 2: a global's value hasn't
  try; global z = 1; error("stop"); catch; println(@isdefined(z)); end   # false: its kind has
  try; global gt::Int; error("stop"); catch; println(Core.get_binding_type(Main, :gt)); end  # Any
  println(Core.get_binding_type(Main, :gt))                         # Int64: a declared type has
  try; global const nc = 7; error("stop"); catch; println(nc); end  # 7, after `WARNING: Detected access
                                                                    # to binding `Main.nc` in a world prior
                                                                    # to its definition world.`
  ```

  The last is a backdated constant read without `eval`. A function first made in the `try` reads the
  same way, and then its call is a `MethodError` (`The applicable method may be too new`).
- **A redefined `struct` is another type** when any of these differ: a field's name, a field's type,
  mutability, the supertype, a type parameter's name, or how many fields every constructor sets (`new`
  with fewer arguments). A field whose type was itself redefined counts, though the text is the same.
  Another inner constructor doesn't, nor `Int64` for `Int` (`src/datatype.c`, `src/builtins.c`; #1456's
  `struct_new.jl` tries each). Old instances then print as `@world(S, a:b)`, and an old binding
  of the type (`Q = P` before the redefinition) still constructs the old type: `typeof(Q(1)) === Q`
  (RFC 07's `old_worlds.jl`, 4, and `show_old.jl`: `println(p)` gives `@world(P, 44544:44547)(1)`).
- **The current world `cw`** is per task. Every change to it is scoped, so it is in effect per frame,
  with one exception, an exception caught at top level:
  - it is `W` at the start of each top-level statement, and after a `latestworld` in top-level code;
  - `Core.eval` and `invokelatest` run at `W`, and `invoke_in_world(w)` runs at `min(w, W)`; each
    restores `cw` after;
  - a new task inherits its creator's `cw`;
  - inside a call, `cw` never changes;
  - **entering a `try` saves `cw`, and an exception restores it** (`src/rtutils.c`,
    `src/interpreter.c`); leaving the `try` normally doesn't. So at top level, the `catch`, a `finally`
    that an exception runs, and the rest of the statement see the constants, methods, types and new
    globals from before the `try`, until the next `latestworld`, which lowering puts before a global
    assignment, a definition and a closure. Julia 1.12.6, 1.13.5 and 1.14.0-rc1 do this under both
    lowerers, and 1.10 and 1.11 didn't (the review's runs; rc1's default lowerer rerun for #1456). Probes (RFC 07's `try_world.jl` and `old_worlds.jl`, rc1's output
    after each `#`):

    ```julia
    const c = 1
    try; global const c = 2; error("stop"); catch; println(c); end  # 1
    println(c)                                                      # 2: the next statement
    f() = 1
    try; global f() = 2; error("stop"); catch; println(f()); end    # 1
    begin
        try; global const c = 3; error("stop"); catch; end
        println(c)                                                  # 2: after the try, same statement
    end
    begin
        try; global const c = 4; catch; end
        println(c)                                                  # 4: the try ended normally
    end
    try
        try; global const c = 5; error("stop"); finally; println(c); end   # 4: a finally
    catch; end
    struct P; x::Int; end
    try; struct P; x::Int; y::Int; end; error("stop"); catch; println(fieldcount(P)); end  # 1
    f() = 1; v = 0
    try; global f() = 2; error("stop"); catch; print(f()); global v = 5; println(f()); end  # 1, then 2
    h(x) = 1
    k() = [h(x) for x in Int[]]
    try; global h(x) = 1.5; error("stop"); catch; println(typeof(k())); end  # Vector{Int64}
    println(typeof(k()))                                            # Vector{Float64}
    ```

    Inference answers in that world too, as the last pair shows.
- **What reads `cw`:** generic dispatch, `Core.invoke`, global reads (`isdefinedglobal`,
  `setglobal!`), and the `world` field of `MethodError` and `UndefVarError`.

**Where JuliaLowering emits `latestworld`:**
- after every method definition (a new function's has two: after its binding, after its method);
- after every `const`, and after a `global` declaration (an assignment's implicit one included);
- three times in a `struct`: after its weak `global`, after its `const`, after its constructors;
- twice in an `abstract type` or `primitive type`: after the weak `global`, after the `const`;
- three times in a closure at top level;
- after each import path, and none for `export`;
- after a nested `toplevel`.

Counted in `Meta.lower(Main, ex)` under 1.14.0-rc1 (#1456's `latestworlds.jl`): `struct S; x::Int;
end` 3, `abstract type A end` 2, `primitive type P 8 end` 2, `const c = 1` 1, `global g` 1, `g2 = 1` 1,
`f() = 1` 2, `h = x -> x` 3, `import Base.Meta` 1, `export e` 0.

`include(…)`, `@eval` and hoisted closure types get `latestworld_if_toplevel`, which is dropped
outside top-level code. A call to `eval`, `Core.eval` or `include_string` gets none.

**What a conformance test can pin** (outputs as 1.14.0-rc1 prints them):
- **Defining and calling in one statement:** `begin f1() = 1; f1() end` gives `1`.
- **A method added by `@eval` inside a call, then called in that call:**
  ```
  ERROR: LoadError: MethodError: no method matching cm(::Float64)
  The applicable method may be too new: running in world age …, while current world is ….
  ```
  The candidate list then marks it `(method too new to be called from this world context.)`.
  The message names the worlds, so a test pins its shape, not its numbers. Rendered inside the
  same statement, the second line differs, so a test renders it from a later one.
- **Reading a global that `eval` made inside the same call:** `UndefVarError: …` with `The binding
  may be too new: running in world age …`.
- **A function binding made by `eval` and read from an older world** succeeds with a `WARNING:
  Detected access to binding … in a world prior to its definition world.` (a backdated const).
  Upstream says this will become an error.
- **The const-redefinition block** prints `1 2 2 3` inside one top-level statement (a `begin` block;
  at the top level, where each statement starts in the newest world, it prints `1 2 3 3`). Verne holds it
  to rc2 in `tests/conformance/run/const_redefinition_world.jl` (#2877). Its statements are:
  - `const c5 = 1`, then print;
  - `const c5 = 2`, then print;
  - `Core.declare_const(Main, :c5, 3)`, then print;
  - `Core.@latestworld`, then print.
- **`invokelatest` and `invoke_in_world`** see the latest world and the given one.

## M7's model

M7 follows 1.14: an explicit counter and ranges, not Juliette's snapshots. Deletion and binding
partitions need the ranges, and the messages print world numbers.

- **State:** the binding store, eval's `Store` (ADR 0010 case 0001, #2868), and each frame's handle into
  it. Every law below is a law of the store, stated and proved there.
  - the counter `W`: the store's version, read by `newest` and changed only by `append`, which is one
    version on (`specs/Store.antt`, #2873);
  - method entries `{signature, method, min, max = ∞}`, `min` the version the definition's `append`
    made;
  - binding partitions per name, `[min, max] ↦ kind and restriction` (a constant's value, a global's
    declared type), and each global's one value cell, which has no range (the shape is in since
    #2875: `Process.antt`'s `Global`). Since #2876 a change of the newest partition (a new binding,
    another kind, a constant's value that isn't `egal`, another declared type) closes it at the
    stamp `w` and opens a new one at `w+1` (`rebind_at`), and the process's writers advance `W`
    by exactly that (`Process.bump`); a write to the cell alone advances nothing. A typed `Any`
    global and a plain assigned one are the same kind, as in 1.14. `Base.get_world_counter()`
    reads `W` (`Reflect.world_call`). A type's declaration declares a new name weakly first, as 1.14
    lowers it (`Process.cur_declare_const`, but a closure's type); a module's standard names are bound
    from world 0 on (`Process.module_put_initial`, as `jl_set_initial_const`); an `export` that declares
    a name advances `W` once for the statement, `public` not at all; a new `using` entry advances it,
    one world for the statement with the name it binds. `tests/conformance/run/world_count_*.jl` hold
    the table's rows to rc2, but a parametric struct's (its constructors aren't methods in Verne's
    table, so it counts 2, not 4) and `primitive type`'s (not supported yet). An assignment that makes a new binding also moves the frame's
    `cw` to the new `W` (`EvalIr.after_bind`, `Reval.bind_moved`, the tree's `set_global`): 1.14's
    lowering declares the global and emits `latestworld` before such an assignment, so the code after
    it reads the binding. A declaration (`declare_global`, `const`, a type) moves nothing: lowered code
    reads what it made only after `latestworld`, as 1.14's does. Known difference: 1.14 declares the
    global before it evaluates the right-hand side, Verne after;
  - each frame's current world `cw`: `Frame.at`, a version handle, at most `W` (#2878). The tree
    evaluator's `State.at` and lowering's `reval`'s `RState.at` are the same handle.
- **`latestworld`** sets `cw := W`, in top-level code only. That is its whole effect, and M5's
  lowered code, which defines nothing, needn't emit it. M7's lowering emits it where
  JuliaLowering does, and for `Core.@latestworld` (#2877; in a function, 1.14's "only allowed at top
  level" error). `Core.declare_const(M, :x, v)` binds a constant as `const` does but emits no
  `latestworld`: the machine runs it as a declaration (`EvalIr.declare_const_call`), and the tree
  evaluators refuse it (R4124).
- **A top-level statement** starts with `cw := W`. A call keeps its caller's `cw`. A top-level `try`
  saves `cw`, and an exception it catches restores it.
- **`invokelatest`** runs at `W`, and **`invoke_in_world(w)`** at `min(w, W)`. Both restore `cw`
  after.
- **Dispatch in world `w`:**
  - the candidates are the entries with `min ≤ w ≤ max` whose signature the argument types are
    under;
  - the unique most specific one is chosen, the later `min` winning between type-equal signatures;
  - no candidate, or no unique best, raises `MethodError` with `w`.
- **A global read in `w`** uses the partition that covers `w`. A guard raises `UndefVarError` with
  `w`. Verne reads Main's globals so (`find_at`, #2877): the machine at its frame's version, `reval`
  at its state's, through `EvalIr.read_global`; the machine reads Base's own bindings and a module's
  so too (`read_base`, `read_user`, #3373), and an assignment checks the binding's kind at the same
  version (`assignable`, the machine's `store` and `reval`'s `store_global`, #3373). The tree
  evaluator `eval` holds only plain globals,
  one cell in every version.
- **The laws, as laws of the store** (#2880): eval's `lemmas/WorldAge.antt` proves that versions only
  grow (`newest-grows`, `put_defined-made`), that a definition fixes the past (no dispatch and no
  binding read at the newest version or before changes: `define-past`, `put_defined-reads`), that
  dispatch reads a view (dispatch's `world-frame`), and that a plain global's value has no version
- **World numbers are kept up to a strictly increasing renaming** (ADR 0010
  [case 0008](../../adr/0010-foreign-call-environment/0008-world-age-renaming.md)): Verne keeps where
  the counter advances and in what order, not by how much per construct. Dispatch and reads depend
  only on the order. The raw number is the environment binding's answer to `get_world_counter` and
  `tls_world_age` (both `ccall`s), so #2876's counts are one valid numbering, conformance compares
  world numbers only by their order, and a new definition form needs no count audit against rc2.
  (`plain-cell`). Over every run of the machine (#3375), a run invariant (`lemmas/Aged.antt`, kept by
  every step in `AgedRun.antt`) gives the rest at the run's end: no range is ahead of the store
  (`run-ranges`, `run-globals`), a frame's handle is at most `W` (`run-handle`), and the later `min`
  wins between type-equal signatures (`run-newest-wins`, `run-older-loses`). `reval` keeps the same
  invariant (lower's `reval-aged`). Eval's ledger rows are `eval.world-age-laws` and
  `eval.world-age-run`.
- **A backdated const read from an older world:** verne refuses it (#5), not warns. It is the
  case upstream says will become an error, and a refusal is never a wrong answer.
- **A dispatch cache** (#352) is keyed by world, or by a validity range, as `_gf_invoke_lookup`'s
  is.
- **Deferred:**
  - invalidation and backedges, which are a compiler's concern;
  - code-instance ranges;
  - precompile worlds;
  - opaque closures;
  - generated functions.
