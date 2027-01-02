# Dispatch: a survey of Julia 1.14, and M7's model

The issue is #637, under M7 (#26). This page records how Julia 1.14.0-rc1 orders methods by
specificity, picks the method a call runs, and reports a call it can't resolve. It covers the
Stage A types of `crates/verne/types`, which have no type variables. [`world-age.md`](world-age.md)
covers which methods a call can see, and this page starts from those candidates.

The page draws on the 1.14.0-rc1 source (`src/subtype.c`, `src/gf.c`, `base/errorshow.jl`),
with approximate line numbers. Every rule below was probed under 1.14.0-rc1, and `ms(a, b)`
stands for `Base.morespecific(a, b)`.

## Facts about 1.14's types that matter here

- **`Type{T}` is a datatype of its own** (`Core.TypeEq`), under `Core.AnyType` with every kind.
  So `Type{Int} <: DataType` is false. `Type{Int}` beats `DataType` in specificity only through a
  rule of its own (rule 5 below).
- **Method signatures are tuples:** `Tuple{typeof(f), A, B}`. `Union{}` never appears in one, but
  `Type{Union{}}` can.

## Specificity

### The entry point (`jl_type_morespecific`, subtype.c:7820)

```
ms(a, b) = ¬OD(a, b) ∧ ¬(b <: a) ∧ (a <: b ∨ ms_(a, b))
```

- **`OD` ("obviously disjoint")** is a loose test. It holds for two distinct concrete types, for
  nominal types with unrelated names, and for `Union{}` against anything but `Any`. It doesn't hold
  for tuples of different lengths.
- **Recursion** goes to `ms_` (`type_morespecific_`), never back through the two `<:` tests.
- **Strict subtyping is enough** for signatures: `a <: b` and not `b <: a` give `ms(a, b)`. The
  one exception is `Union{}` (`ms(Union{}, Int)` is 0), which no signature contains.
- **It isn't necessary.** Many pairs that `<:` leaves unordered are ordered, and some of them are
  disjoint.

### `ms_(a, b)`, restricted to Stage A (subtype.c:7587–7818)

The rules apply in order:

1. If `a === b`, the answer is 0.
2. **Two tuples.** The bottom-first rule comes first. At the leftmost position where exactly one
   side is `Type{Union{}}` (or a union of such), that side wins. The positions are the declared
   ones, with a `Vararg` counted once and not expanded. Otherwise the answer is `tuple_ms(a, b)`,
   below.
3. If `a` is `Any`, 0. If `b` is `Any`, 1.
4. **`a` a union:**
   - if `b <: a`, the answer is 0;
   - otherwise, if some member of `a` beats `b`, the answer is 1, unless `b` is a union with a
     member that beats `a`;
   - otherwise 0.
5. **`a = Type{T}`:**
   - against `TypeofBottom`, 0;
   - `Type{Union{}}` beats anything `<: Type`;
   - any other `Type{T}` beats every kind, even one `T` isn't of: `Type{Int}` beats `Union`.
6. **`b` a union:** if `a` beats some member of `b`, the answer is `¬ms_(b, a)`. Otherwise 0.
7. **Two `Type{}`s:** 0. Only the entry's `<:` tests, or rule 2, order them.
8. **Two nominal types:** 1 exactly when `b` is a proper ancestor of `a`.
   - `TypeofBottom` beats every kind.

### `tuple_ms(c, p)` (subtype.c:7375–7446)

The elements are compared position by position. A `Vararg` element stands at every position from
its own on.

```
tuple_ms(c, p):
  if |p| = 0: 0
  if |c| = 0: 1
  some := false
  for i = 0, 1, …:
    if both end in Vararg and i is past both declared lengths: stop
    ce, pe := the elements at i (none past a fixed end)
    if ce is none: if pe is none, stop; else return 1     -- c ended first: c wins
    if pe is none: if c is fixed and ¬some, return 0; else stop
    if ms_(pe, ce): return 0                              -- p is ahead somewhere
    if both are in their Vararg tails and some: return 1  -- tails may then be disjoint
    if ms_(ce, pe): some := true
    else if ¬(ce <: pe): return 0                         -- every position: ahead, or under
  if both end in Vararg and |c| > |p|: return 1           -- more declared elements wins
  if c ends in Vararg, p doesn't, and ¬some: return 0
  return some
```

Some consequences, all probed:
- **Same fixed length:** `c` wins when no position has `p` ahead, each position has `c` ahead or
  under, and some position has `c` ahead. For example, `Tuple{Union{Int,String}}` beats
  `Tuple{Integer}`, by rule 4. `Tuple{Int,Any}` and `Tuple{Any,Int}` are unordered.
- **A `Vararg` against a fixed tuple:** `Tuple{Vararg{Int}}` beats `Tuple{Any,Any}`, though
  neither is `<:` the other.
- **The shorter fixed tuple wins** when it reaches its end unbeaten: `Tuple{Int}` beats
  `Tuple{Any,Int}`. These pairs are disjoint, so dispatch never meets them, but they are in the
  relation.
- **Two `Vararg`s:** once `c` is ahead, the tails may be disjoint. `Tuple{Int,Vararg{String}}`
  beats `Tuple{Any,Vararg{Int}}`.

### Properties

- **Irreflexive:** no exceptions over 388, 953 and 2,115 Stage A types.
- **Asymmetric:** no exceptions in the same universes. The C asserts it (subtype.c:7406).
- **Not transitive, even in Stage A.** In the 388-type universe, 2,036 triples with a common
  point break it. Two examples:
  - `Tuple{Vararg{Integer}}` ≻ `Tuple{Any}` ≻ `Tuple{Any,Vararg{Int}}`, with the ends unordered.
  - `String` ≻ `Union{Int,String}` ≻ `Integer`, with `String` and `Integer` unordered.

  Every violation left the ends unordered, and no probe found a cycle. The known cycle
  (test/specificity.jl:211) needs a type variable. gf.c:5794 says it outright: "ambiguity is not
  transitive, since morespecific is not transitive".

## Dispatch

### What a call runs

`jl_apply_generic` → `jl_lookup_generic_` → `_gf_invoke_lookup` (gf.c:5546) calls `ml_matches`
with `lim = 1` and `include_ambiguous = 0`. If the result isn't exactly one method, it throws
`MethodError`. Specificity between methods is computed when each method is inserted, as
"interference" sets (gf.c:3816), and the matches are sorted with a Tarjan SCC pass. The header
comment of `sort_method_matches` (gf.c:6047) gives the rule:

> Dispatch selects a match only when it is morespecific than every other applicable match, so a
> call is ambiguous whenever no match beats all the others.

The working spec, for a concrete call type `CT` in world `w`:
- **The applicable methods** are those with `CT <: sig` that are live in `w`.
- **No method:** none is applicable.
- **The call runs `m`:** `m` is applicable, and `m` beats every other applicable method.
- **Ambiguous:** some are applicable, and none of them beats all the others.

We fuzzed this spec against Julia: random generic functions of 2 to 6 methods over Stage A
signatures, with random calls. Over 36,000 calls (about 7,050 resolved, 380 ambiguous and the
rest with no method), it disagreed with Julia **0 times**.

Non-transitivity reaches calls. Take these three methods:

```julia
p(xs::Integer...) = :a
p(x) = :b
p(x, ys::Int...) = :c
```

Here `a ≻ b ≻ c`, but `a` and `c` are unordered. So `p(1)` is ambiguous, while `p("s")` runs `b`
and `p()` runs `a`.

### Runtime ambiguity is a `MethodError`

The runtime doesn't distinguish "no method" from "ambiguous": both throw the same `MethodError`.
The difference is made when the error is printed. `showerror` queries again with
`include_ambiguous = true`, and if more than one method comes back, prints the ambiguity.

### The messages, exactly (`julia file.jl`, without color)

**Ambiguous** (`f(::Int,::Any) = 1; f(::Any,::Int) = 2; f(1, 1)`):

```
ERROR: LoadError: MethodError: f(::Int64, ::Int64) is ambiguous.

Candidates:
  f(::Any, ::Int64)
    @ Main /…/amb.jl:2
  f(::Int64, ::Any)
    @ Main /…/amb.jl:1

Possible fix, define
  f(::Int64, ::Int64)
```

- **The candidates** are the applicable methods, in match order. In this probe that is the reverse
  of definition order.
- **The location lines** are indented 4 spaces.
- **"Possible fix, define"** prints the intersection of the candidates' signatures when that
  intersection is a tuple more specific than every candidate. Otherwise the message says: "To
  resolve the ambiguity, try making one of the methods more specific, or adding a new method more
  specific than any of the existing applicable methods."

**No method**, with candidates (`g(::Int,::Int)`, `g(::String)`, `g(::Integer,::AbstractString,z)`,
`g(::Any,::Float64)`; called as `g(1, "a")`):

```
ERROR: LoadError: MethodError: no method matching g(::Int64, ::String)
The function `g` exists, but no method is defined for this combination of argument types.

Closest candidates are:
  g(::Integer, ::AbstractString, !Matched::Any)
   @ Main /…/noms.jl:3
  g(::Int64, !Matched::Int64)
   @ Main /…/noms.jl:1
  g(::Any, !Matched::Float64)
   @ Main /…/noms.jl:4
  ...
```

- **The candidates come from** `show_method_candidates` (errorshow.jl:669–880).
- **Each method is scored** position by position, up to the shorter of the call's and the
  method's arity:
  - if the prefixes up to that position are disjoint, the position prints as `!Matched::T`, and the
    method's own type stands in for the argument's from then on;
  - otherwise it prints as `::T` and counts as a match;
  - a `Vararg` takes the rest and prints as `::T...`;
  - parameters past the call's arity print as `!Matched::T`.
- **The score** is `-(2 × matches + (nargs < 2 ? 1 : 0))`. A stable sort by score is applied to
  `methods(f)`'s order, which isn't definition order.
- **verne's order (#690):** by score, then definition order (`eval/specs/Closest.antt`). Julia breaks
  ties by its method table's typemap walk, which hashes each method's first argument type; modelling
  that would serve only this message. Reports where the tie order differs are known differences
  (`tests/conformance/reports/function_closest_tie.jl`).
- **What verne leaves out, for now:** keywords (`; k`), which verne can't define yet; `convert`, `getindex` and `setindex!`'s special case, and the constructor hint, for
  functions verne's programs can't add methods to; and some of a builtin's candidates. A builtin's are Julia's own, scored and in its
  table's order, from Base's methods as `tools/julia/base_methods.jl` tabulates them (eval's
  `Candidates`, #1675, #1682), for one or two arguments of the kinds Verne has (and more, where the list is
  the first two's); a call whose list names a standard library's file, whose place is a path in Julia's
  installation (`1 - 'a'`), prints no block, and given a string or a character is refused. A call of a type that Base may have a
  constructor for, and Verne lacks, isn't supported when dispatch finds no method (#1052), but for a
  type under `Number` (a union of number types too) or a tuple type, with one argument, which is `convert(T, x)`
  (eval's `ctor_convert`, #1104, #2344).
- **Scoring per position:** Julia intersects the prefixes of the signature and the call's types up to
  each position. verne's signatures have no type variables and an argument's type is concrete, so
  that intersection is empty exactly when the argument's type isn't under the parameter, which is
  what verne tests.
- **The first 3 are printed,** then `  ...` if any remain. Methods with no match count too.
- **The location lines** are indented 3 spaces.
- **A function with no methods** gets the two header lines and no candidate block.

## Redefining a method

Take a method whose signature is type-equal to an existing one's, such as `r(::Int)` twice, or
`s(::Union{Int,String})` then `s(::Union{String,Int})`.
- **Both entries stay live** (`max_world = ∞`), and the new one's `min_world` is the new world.
- **The new one wins** through the tie-break in `jl_method_morespecific`: between type-equal
  signatures, the later `primary_world` wins.
- **In the old world**, only the old one is live (`invoke_in_world`).
- **`methods(r)` shows 1**, because the beaten method is sorted out.
- **The overwrite warning** prints only under `--warn-overwrite=yes`. During precompilation,
  overwriting is an error.
- **Deleting a method** (`Base.delete_method`) is different: it sets the entry's `max_world`.

## M7's model

### Specificity, in `crates/verne/types`

- **The spec.** `more_specific store ds a b` in `specs/Specific.antt` transcribes the rules above
  over the store's handles: the entry point, `ms_` and `tuple_ms`. Its fuel is `deep store`, as
  for `is_sub`.
  - Its `<:` is `is_sub`, so it differs from Julia only where `is_sub` does (ADR 0001).
  - It isn't a cleaner order. The relation isn't transitive, and dispatch's answers depend on
    exactly where it isn't (`p(1)` above), so the model has to be Julia's rule, case for case.
- **The checks.** A transcription can only be checked against what it transcribes, so the
  evidence is the difftest:
  - a driver prints `more_specific` for pairs of type expressions;
  - `tools/typescript/src/difftest.ts` compares them with `Base.morespecific`, over a generator of Stage A
    types (tuples, `Vararg`s, unions, `Type{}` and kinds) and the survey's hand-picked cases.
- **The theorems**, for what dispatch relies on:
  - irreflexive;
  - asymmetric;
  - for tuples, `is_sub a b` and not `is_sub b a` give `more_specific a b`.

  Transitivity isn't claimed: it's false.
- **The code.** `specific.rt`, proved equal to the spec, as `subtype.rt` is to `is_sub`.
- **Done (#638):** the spec, the code, and the difftest's op `ms`.
  - **Julia's `<:` departures carry through.** Where ADR 0001's case 0005 changes the answer, the
    oracle answers by Julia's rules with the fixed `<:` (`tools/julia/difftest/specificity.jl`). That
    model agreed with `Base.morespecific` on 300,000 pairs when given Julia's `<:`.
  - **`<:` is the faster decision.** It is `is_sub` in a well-formed store, so `more_specific`
    requires one (`well_formed`).
  - **Nested `Vararg`s against a union are slow in `<:` itself** (#644).

### The method table and dispatch

- **A table entry** is `{sig, method, live}`, `live` a `Range` `{first, last}` (#2874; `min` and `max` in
  `world-age.md`).
- **Between entries,** `beats e f` is `more_specific e.sig f.sig`, or type-equal signatures where
  `e.min > f.min` (the redefinition tie-break).
- **`dispatch table w ct`** filters the entries live in `w` with `is_sub ct e.sig`. It returns the
  one that beats every other, `Ambiguous` (with the applicable entries) if there are some but none
  does, and `NoMethod` if there are none.
- **The claims,** replacing SPEC.md's, which assumed a transitive order:
  - **runs `e`:** `e` is applicable in `w`, and beats every other applicable entry;
  - **`NoMethod`:** no entry is applicable;
  - **`Ambiguous`:** some entry is applicable, and none beats every other.

  SPEC.md's old ambiguity claim was "at least two applicable methods are each not less specific
  than every other". It is false for `p(1)` above: of `a`, `b` and `c`, only `a` is beaten by
  nothing.
- **A cache** (#352) must return what the search returns, keyed as `world-age.md` says. See
  [The cache](#the-cache-352) below.
- **Done (#640, layer 3a):** `crates/verne/dispatch`, with `beats` and `dispatch` as above, the code proved
  equal to them, and the claims proved (`dispatch-runs`, `dispatch-none`, `dispatch-ambiguous`).
  `Ambiguous` carries every applicable entry. The message's candidate list, which Julia trims to
  the undominated ones, is #642's.
- **Done (#640, layer 3b):** the difftest's op `dispatch`, against tables defined in Julia, in the
  newest world. A call with a type value is left out: in 1.14, `f(Int)` reaches `f(::DataType)`,
  though `Type{Int} <: DataType` is false. That is for the calls layer (#641).

### The cache (#352)

Surveyed in the 1.14.0-rc1 source (`src/gf.c`). A generic call goes through three tiers before the search:
- **`call_cache`** (gf.c:5339, `jl_lookup_generic_`): 4,096 slots shared by every function, four of them
  hashed from the call site. A slot holds a method-table entry. It is matched against the arguments'
  types one by one (`sig_match_fast`), without building the call's tuple type, and against the entry's
  `min_world` and `max_world`. Only leaf signatures go in, at a slot picked at random among the four.
- **The `leafcache`** (gf.c:1680, `lookup_leafcache`): a dictionary from a dispatch tuple type, which is
  concrete and so hash-consed, to a chain of entries, each with a world range. A call builds its tuple
  type, hashes it by identity, and walks the chain for an entry live in its world. The chain is
  type-equal to the key, so no `<:` is asked.
- **`mt->cache`**, a typemap of entries by type, searched by subtyping.

A miss runs the search (`jl_mt_assoc_by_type`) and adds what it finds. Adding a method that shadows
others ends every leafcache entry's range at the new world and empties it (`invalidate_leafcache`,
gf.c:3099, called from `jl_method_table_insert`): "very cheap, so we don't mind being very conservative".
Errors aren't cached: a `MethodError` is thrown from the search, and its message asks again.

Verne's cache, in `crates/verne/dispatch`:
- **One tier, the leafcache's key in `call_cache`'s shape.** The key is the call's type, whose handle
  identifies it because the store is interned, and the call's world. A cache is `SLOTS` (1024) slots,
  and the type's handle modulo `SLOTS` picks one, so a lookup is one comparison. A slot holds an
  answer that runs a method, or that no method applies (#1175). An ambiguity and a search that gave up
  aren't held.
- **The static parameters, beside the method** (#4643). An entry of Julia's caches names a
  `MethodInstance`, whose `sparam_vals` are solved for once. A slot holds a `where` method's from the first
  time that solving for them adds no type to the store; a parameter the call doesn't determine is held as such.
- **The world is exact.** An answer found in world `w` holds for `w`. Julia's entries carry a range,
  which a later layer could compute from the table's `min` and `max`, if worlds that change without a
  new method (a new global) make it worth it.
- **The claim** (`lemmas/Cache.antt`): while the cache holds for the store, the declarations and the
  table (`CacheOk`), a call through it (`through`, a `PSt` of facts' `PlainState`) gets exactly the
  search's answer after the store's check, and the cache holds after (facts' `Keeps`). Static parameters
  it holds are what solving for them gives, which leaves the store as it is (`held-solved`, `hold-ok`).
- **Invalidation.** The cache's owner (`eval`'s `Defs`) empties it when the store, the declarations
  or the table change, as `invalidate_leafcache` empties its own. It can't yet keep answers across a
  grown store: the store's length sets `is_sub`'s fuel in the model, so that old handles' answers
  survive is RFC 11's store frame (`SameBelow`, forecast at 850 to 1,450 lines of `types` lemmas). A
  call that interns no new node leaves the store as it was, so a loop's calls hit.
- **Speed:** `crates/verne/dispatch/bench`. The search for the survey's `p(1.0)` took 687 ns at O3, the
  store's check included, and a hit 1.9 ns.

### Calls

Surveyed for #641 (Julia 1.14.0-rc1 source, every claim probed):

- **The lookup type** of a call (`jl_inst_arg_tuple_type`, jltypes.c) is `Tuple{typeof(f),
  typeof(x)…}`, except for type values:
  - a type value `T` gives `Core.TypeEgal{T}`, a third type object beside `TypeEq` under
    `Core.AnyType`, whose only instance is `T` itself (by `===`);
  - `Union{}` gives `TypeofBottom`;
  - a type with free type variables gives `Type{T}`;
  - a type inside a tuple isn't looked up so: the tuple is a value, of type `Tuple{DataType, Int64}`.
    `f(x::Tuple{Type{Int}, Int})` never takes `(Int, 1)`.
- **How `TypeEgal{A}` subtypes** (subtype.c): it is under `TypeEgal{B}` when `A === B`, and under
  `Type{B}` when `A == B`. Anything else holds when `typeof(A)` does. So `f(Int)` reaches
  `f(::DataType)`, though `Type{Int} <: DataType` is false.
- **Lowering:**
  - In 1.14 `Meta.lower` uses JuliaLowering. Neither lowerer emits `method` statements any more:
    both call the builtin `Core.define_method`.
  - `define_method(Main, :f)` declares the function.
  - `define_method(Main, f, svec(svec(TypeEqOf(f), T…), svec(), line), body)` adds a method. The
    body's `CodeInfo` has slot 1 `#self#`, then the arguments.
  - A `latestworld` follows each.
- **Each definition advances the world counter by one:** a new function binding, each method, and
  each new global. In Verne the counter is the store's version (`Store.version`, #2873), and
  `store::append` is the only code that advances it.
- **The interpreter** gives a method call a fresh frame: slot 1 is the function, then the
  arguments, with a `Vararg`'s packed into a tuple. The callee runs in the caller's world, and
  `latestworld` acts only at top level.
- **Builtins:**
  - **Core builtins** (`tuple`, `===`, …) have one method each, `Tuple{typeof(f), Vararg}`, so
    dispatch never fails on them. Their errors come from their own checks: the wrong number of
    arguments is an `ArgumentError`.
  - **`+`, `length` and `println`** are generic functions whose methods call intrinsics.
- **A type takes methods** (`jl_check_gf`, method.c): `function P end` and `P(x) = …` over a constant
  that is a type (or a singleton's instance) add to it, where any other value is "cannot define
  function P; it already has a value". An outer constructor is such a method, of the lookup type
  `TypeEgal{P}`. `(::Type{P})(x) = …` is a call method whose callee's type is `Type{P}`; it lands in
  the same table, so either form adds a constructor. As built (#1056, #1700): `binding_case` lets a
  constant type take methods, and `define_typed` defines a call method on `Type{P}` as one of `P`'s
  (`callee_node`'s `TypeEgal{P}`); lowering defines an inner constructor so. A singleton's instance, and `Type{Any}`, aren't supported yet.
- **Main doesn't extend Base implicitly.** `+(x::Int, y::String) = 1` in Main makes a new
  `Main.:+`, after which `1 + 2` throws `MethodError`. Extending needs `Base.:+` or `import`.

M7's model:
- **A value's type:** `typeof_value`, a handle in the store.
  - `Int64`, `Float64`, `Bool`, `Nothing`, a tuple of its elements' types, and `UnitRange{Int64}`
    (a nominal type for now).
  - Each function gets a declaration of its own, under a new `Function`.
  - A type value gives its kind (`DataType`, …). The type a call looks it up by, `lookup_type`, is
    `TypeEgal{T}` (#655: the node in #680; the values in 4e-2). `isa` and `convert` use that too, and
    the two differ nowhere else: a type inside a tuple has its kind in both (#1004).
- **Type values** (4e-2): `Value::Type(handle, shown)`, the handle in the process's store, which
  starts `seeded` (each builtin at its own index, then `Any`) so that reading a name needs no
  interning; `===` compares handles. A name Main can see gives one: `Int`, `UInt`, `Any`, and the
  builtins Julia prints without `Core.`. A `MethodError` names it `::Core.TypeEgal{T}`, as 1.14 does.
- **The builtins become functions, each with one `Tuple{typeof(f), Vararg{Any}}` entry,** as Core
  registers its builtins. As built (#667): each operation's function is a value, `function d NAME`,
  with aliases sharing one (`÷ === div`); its declaration `typeof(NAME)` is seeded after types'
  builtins, under `Core.Builtin` for `===`, `tuple` and `getfield` and `Function` for the rest.
  `:` is the value `Colon()`, of type `Colon`. A call of a global of Main reads its value and calls
  it; a type that converts (`Float64`, `Int64`, `Bool`) runs its conversion. A call of a builtin's
  value runs its operation by name, without dispatch: its only method would be
  `Tuple{typeof(f), Vararg{Any}}`, which every call matches, and Main can't add methods to Base's
  functions implicitly, so this is observably the same. Their bodies are the host operations, which keep deciding their own
  `MethodError`s. This stays faithful because a program can't extend Base's functions implicitly
  (above).
- **The IR gets statements for `define_method` and `latestworld`,** one for one with 1.14's
  output, not a model of `svec` and `CodeInfo` values.
  A method's body sits in a table of bodies beside the code, and `DefineMethod` names it by
  index, so `Stmt` and `CodeInfo` aren't mutually recursive (#654).
- **A call** reads its callee as a value, builds the lookup type and dispatches in its world. It
  runs a host operation, or the method's `CodeInfo` in a new frame, with fuel and a depth limit that
  gives `StackOverflowError`. As built (#654): the bodies are the program's (`run_program`), not the
  process's, so a method's entry names one by index; the callee shares the caller's process and
  world; the depth is 100,000, which the binary's 1 GiB session stack allows with margin (#663; Julia 1.14's
  compiled code goes past 500,000); and each call runs with
  the fuel its caller has left (#664).
- **`MethodError` messages** follow the formats above, with Verne's locations. Ambiguity is
  decided when the error is printed, as in 1.14. The candidate list, with its scores and
  `!Matched`, is a layer of its own (#642), and it prints a type-valued argument as
  `::Core.TypeEgal{X}`.

### Out of scope for M7

- type variables and `where` (M9);
- `invoke`;
- deleting methods;
- the overwrite warning;
- `Vararg{T, N}`;
- the interference sets, which are an optimization of the rule above;
- `call_cache`'s matching of arguments' types without building the call's tuple type, and the
  `mt->cache` typemap.

## The layers

*Task list frozen at 2026-12-28; the plan is [#26](https://github.com/crutcher/verne/issues/26)'s sub-issues.*

1. **Specificity, spec and difftest** (`crates/verne/types`): `specs/Specific.antt`, a driver, and the
   difftest against `Base.morespecific`.
2. **Specificity, code and theorems:** `specific.rt` proved equal to the spec; irreflexive,
   asymmetric, and strict subtyping on tuples.
3. **The table and `dispatch`:** spec, code, the three claims, and SPEC.md's claims replaced;
   a difftest of dispatch against Julia over random method tables, as the survey's fuzz did.
4. **Values' types and calls** (#641), as a stack:
   - **4a:** `typeof_value`, `Function`, and the functions' declarations;
   - **4b:** functions as values, and the builtins through dispatch, with nothing observable
     changing;
   - **4c:** `define_method` and `latestworld` in the IR and eval, with frames, fuel and the depth
     limit;
   - **4d:** lowering function definitions, with conformance programs. As built (#656): calls of
     Main's names with Base's builtins behind them; lowering reads a call's callee of Main into a
     statement of its own first, as 1.14 does, once the builtins were values (#667); `function`
     forms through desugaring, scopes (a body is a hard scope in an id space of its own, `#self#`
     first) and linearizing to 1.14's statements, each body its own `CodeInfo`, numbered across the
     program; a program's bodies an `Option` (none before its first definition, when lowering's
     theorem holds; some after, when a call dispatches even with no methods); and Julia's errors for a
     definition over a value, an assignment to a function's name and a repeated parameter. The
     ambiguity's message is #642's;
   - **4e:** `TypeEgal` (#680), type values and calls with them (#682), types read as values by `define_method` (#683), and `Type{T}` and `Type` in signatures: lowering emits `Core.apply_type(Main.Type, Main.T)` as 1.14 does, and eval interns `Type{T}` (4e-3b). `Type` alone is `Core.AnyType`'s handle, and a call with it as a value isn't supported (`UnionAll` isn't modelled).
5. **`MethodError` messages:** no method and ambiguous, then the closest candidates.
6. **Signature reach** (#739), as layers:
   - **6a:** `Union{…}` and `Tuple{…}` of names as parameter types. Desugaring's `PType` is a name or
     `H{T…}` (`tcurly`), with `H` one of `Type` (one parameter), `Union` and `Tuple`. Lowering emits
     `Core.apply_type(Main.H, Main.T…)`, as 1.14 does. Eval's `apply_type` builds `Union` through
     `union_of` (normal form) and `Tuple` through `tuple_of`. `Tuple` is a value: the seeded store
     has `Tuple{Vararg{Any}}` after `Any`;
   - **6b:** defaults. `f(a, b = 1, c = b + 1)` is `f(a)`, `f(a, b)` and `f(a, b, c)`, as 1.14 lowers
     it. A shorter method calls `#self#`, slot 1, with every parameter, as 1.14 does (#745): each missing
     default but the last is a `let`'s variable (a later one sees it, its own value doesn't), and the last
     is the call's last argument. The method's global name wouldn't
     do: a parameter may have that name (`f(f, y = 2) = f + y`). And `#self#` is a written contract that
     the method is recursive (JuliaLowering marks the slot `called`). Without it, an analysis has to
     prove that fact (dispatch, the binding's stability), possibly only at run time. With it, an
     optimizer can consider recursion's rewrites, such as tail calls into loops. A required parameter
     after a default is refused;
   - **6c:** `Vararg` parameters. `ys...` and `ys::T...`, the last parameter, desugar to the
     `PType`s `tva_any` and `tva T`. Lowering sets the body's `isva` (Julia's `CodeInfo.isva`).
     `define_method` makes the signature `Tuple{…, Vararg{T}}` from the last type, and `apply` packs
     the arguments past the fixed ones into a tuple for the last slot (`args_for`). A `Vararg` that
     isn't last is refused, and so is a `Vararg` with defaults. The closest candidates list `Vararg`
     methods (#762): the rest prints `::T...` if every argument past the fixed ones is under `T`,
     `!Matched::T...` if not, and `T...` when the call has just the fixed ones. Each argument past
     them under `T` counts as a match;
   - **since:** a curly inside a curly (#764), and curly types as values
     (`println(Union{Int, Bool})`), which waited on #740 since they reach lowering's refinement
     theorem; both run.
