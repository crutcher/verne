# dispatch: method tables, and the entry a call runs

Julia 1.14's dispatch (#640, M7; the survey and design are `docs/design/dispatch.md`), over Stage A
signatures and `where` signatures (#1234). A method table is a list of entries, each a signature's
handle, in [`types`](../types)' Stage A store or in its open store (base's `TyRef`), and the worlds it
is live in. `dispatch` gives what a call of a given type, in a given world, runs:
- **`Runs(k)`** gives the applicable entry that beats every other applicable one.
  `static_slots` gives one optional value for each outer method parameter.
- **`NoMethod`:** no entry applies;
- **`Ambiguous(app)`:** some apply, but none beats all the others;
- **`GaveUp`:** whether an entry applies, or which of two applicable ones beats, can't be decided
  (RFC 01's refusal): never a wrong method.

Whether a call is under a `where` signature is `types::grefute::sub_closed`'s verdict: `Yes` with a
witness for membership, a proved `No`, or a give-up. Two signatures are compared by `sub_open` both ways,
then `types::gspecific::more_specific_g`; two Stage A ones as before.

Specificity isn't transitive, so the claims don't assume an order: they say exactly what each answer
means (`lemmas/Dispatch.antt`).

A leaf cache of its answers (#352), keyed by the call's type and world, gives a call exactly what
`dispatch` gives, for as long as the store, the declarations and the table it holds for stay the same
(`lemmas/Cache.antt`).

The world frame (#2111): an entry born after world `w`, appended as `define` appends it, changes no
dispatch in `w` (`lemmas/Frame.antt`). So a claim about a call in world `w` survives later definitions.

The function frame (#3782): an entry that a call misses by its function, its number of arguments, or an
argument outside its type or its variable's upper bound changes no dispatch of that call, in any
world. Such a type or bound is closed or a type name's, like `Ptr`. The other bounds of its `where` can't change that (`types`' `shape_out`).

- **Done:** the spec, the code proved equal to it, and the three claims (#640, layer 3a); the
  difftest against Julia's method tables (layer 3b).
- **Done:** the leaf cache, its spec as a `PSt`, and the claim that a call through it gets the search's
  answer (#352, layer 1); [`dispatch_bench`](bench) times both.
- **Done:** `eval` calls through the cache, kept in its `Defs` (#352, layer 3).
- **Done:** `where` signatures (#1234, layer 2): `Entry.sig` is a `TyRef`, applicability a verdict,
  specificity three-valued, `GaveUp`, and `static_slots`. A missing slot stops a read in `eval`
  (R1506). A body that ignores it can still run.
- **Next:** keep answers across a grown store (the store frame) and over a world range, and a key that
  skips interning the call's type (see the follow-ups on #352).

**Use it when** a call has to pick a method from a table of signatures.
**Not for** a method's own code, or running it: `eval` does that (#641).

## What it offers

| Item | What it gives |
|---|---|
| `Entry` | A table's entry: `sig`, the signature's handle, a `TyRef` (a tuple type in the Stage A store, `TyA`, or a `where` signature in the open store, `TyG`); `method`, an index the caller keeps; `live`, the worlds it is live in, a `Range` (#2874). |
| `Range` | A run of worlds (#2874): `first`, and `last` (`None`: every later one). `covers(r, w)` is `specs.covers`; the binding store's partitions (#2875) share it. |
| `Dispatched` | `Runs(k)`, an index into the table; `NoMethod`; `Ambiguous(app)`, the applicable entries' indices, in order; `GaveUp`. |
| `dispatch(store, decls, g, table, w, ct)` | What a call of type `ct` in world `w` runs (`specs.dispatch`), as above; `g` is the open store the `TyG` signatures are in. Requires a well-formed store (`types::well_formed`) of at most 2^32 nodes. Each open question works on a copy of the store, so the answer is a function of the stores as they are. |
| `covers(r, w)`, `live(w, e)`, `verdict(store, decls, g, w, ct, e, bd)`, `applicable(…)` | Covers world `w`; live in world `w`, its range covering it; the call's verdict for the entry (`specs.verdict`: `No` where it isn't live, else `<:` for a Stage A signature and `sub_closed` for an open one); applicable, its verdict `Yes` (`specs.applicable`). `bd` is the store's `types::subtype::bound` (required: `bd ≡ sa.bound store`), which `dispatch` computes once per call, since it reads every node. |
| `static_slots(&mut store, decls, g, w, ct, e)` | One optional type per outer binder, outermost first (#1485). They are the values that the call was accepted with (`static_slots` in [`GRefute.antt`](../types/specs/GRefute.antt), #4268). A membership witness may fill a hole with bottom. Only a determined bottom, such as the payload of `Type{Union{}}`, is readable. A closed signature has no slots. |
| `dispatch_open(store, decls, g, table, w, q, p, ct)` | What a call with the open type `q` (a `UnionAll`: `Q(1, 2)` for a parametric struct's wrapper, `f(Q)` beside `f(::Type{Q})`) at position `p` of its type runs (`specs.dispatch_open`, #1503): `ct` is the call's type with `q` looked up as its kind, and each open signature's element at `p` is read by hand against `Type{Q}` (`open_sig`; the code's section head says why each answer is Julia's), the rest as `dispatch` does; `None` if the store isn't well formed. No cache. Its laws are `dispatch`'s (`dispatch_o-runs`, `-none`, `-gave-up` in `lemmas/Dispatch.antt`). |
| `static_slots_o(&mut store, decls, g, w, q, p, ct, e)` | `static_slots` for such a call: where the entry's element at `p` is `Type{Q}` itself, its signature's with that element read as `UnionAll` (`rekeyed`). |
| `Cache`, `new_cache()`, `SLOTS` | A leaf cache (#352): `SLOTS` (1024) slots, each an `Option<Hit>`; a call's type picks its slot (`ct % SLOTS`). `noted` is one call type that the cache's owner knows something more of (#4644). `new_cache` is empty (`specs.empty_cache`), and holds for any store, declarations and table (`empty-ok`). |
| `Hit` | A cached answer: `ct`, the call's type; `world`; `entry`, the index of the entry it runs, or `None` where no method applies; `params`, that entry's static parameters for the call, once they are solved for (#4643). |
| `dispatch_cached(store, decls, g, table, w, ct, &mut cache)` | What a call runs, through the cache (`specs.through`): its hit, or else `dispatch`'s answer, which it then holds if it runs a method or none applies; `None` if the store isn't well formed. While the cache holds (`specs.CacheOk`), that is `dispatch`'s answer after the store's check (`through-search`), and the cache still holds after (`keeps-through`). Requires a store of at most 2^32 nodes. |
| `probe(&cache, w, ct)`, `remember(&mut cache, w, ct, k)` | Its two steps: what the cache holds for a call (`specs.probe`); the cache holding that the call runs `k`, or, for `None`, that no method applies (`specs.remember`). |
| `held_params(&cache, w, ct, k)`, `hold_params(&mut cache, w, ct, k, params)` | The static parameters held for a call that runs entry `k` (`specs.held_params`), which are `static_slots`' answer (`held-solved`), and holding them (`specs.hold_params`), which its owner does only where solving added nothing to the store (`hold-ok`). |
| `beats3(store, decls, g, e, f, bd)`, `beats(…)` | Julia's `jl_method_morespecific` (`specs.beats3`): `e`'s signature more specific (`types::specific::more_specific`, or `more_specific_g` where either is open), or, between type-equal signatures, `e` defined in a later world; `None` where an open comparison gives up. `beats` reads a give-up as `false`; dispatch asks it only where none gave up. |

## Specs

| File | What it defines |
|---|---|
| [`Lib.antt`](specs/Lib.antt) | `covers`, `since` and `first_of` (a `Range`, #2874), `live`, `sig_verdict`, `verdict`, `applicable`, `static_params`, `static_slots`, `sig_node` (a Stage A signature's node, for messages); `sub3`, `g_of`, `open_beats`, `sig_beats`, `beats3`, `beats`; by index, `verdict_at`, `applicable_at`, `beats3_at`, `beats_at`; `applicables` (the applicable entries' indices), `any_gave_up`, `settled` (no comparison of two applicable entries gave up), `wins` (beats every other of a list), `first_winner`, `decide`; `dispatch_all`, a call's answer with every entry asked, and `dispatch`, the same answer with only the entries asked that the call's function can reach (`near`); the open-type call's `elem_of`, `proper`, `other_out`, `closed_out`, `callee_apart`, `arity_out`, `rekey`, `rekeyed`, `rest_out`, `open_sig`, `verdict_o`, `applicables_o`, `dispatch_o`, `dispatch_open`, `static_slots_o` (#1503). |
| [`Near.antt`](specs/Near.antt) | Which entries those are (#4424): `hits`, in one pass over the store, the handles that cover the type of the call's function; `sure_miss`, an entry whose first slot isn't among them; `tree` and `look`, a list read at an index in some 24 steps. One dispatch over the 2,779 entries of the prelude then costs the checker under half a million steps, where asking every entry took 3 to 10 million. `slot_misses` is the test as the code asks it (#1175), with no pass over the store: `cover` of an entry's first slot for the function's atom, `closed_fun` for a Stage A signature and `open_fun` for an open one. |
| [`Lib.antt`](specs/Lib.antt), the cache | `hit`, `slot_of`, `empty_cache`, `answer`, `probe`, `remember`, `learn`, `held_params`, `hold_params`; `through`, a call through the cache as a `PSt Cache (Option Dispatched)` (facts' `PlainState`); `CacheOk`, the cache holding for a store, declarations and table (opaque: its laws are below). |
| [`Lemmas/Cache`](lemmas/Cache.antt) | The cache's claims: `through-search` (a call through a cache that holds gets `dispatch`'s answer), `keeps-through` (the cache holds after, in facts' `Keeps` form), `through-ok` (both); `empty-ok`, `probe-hit` (a hit is the search's answer, in a well-formed store), `remember-ok`, `learn-ok`; `held-solved` (static parameters held are what solving gives) and `hold-ok`, #4643. |
| [`Lemmas/Chosen`](lemmas/Chosen.antt) | What a chosen entry says about the call (#4391): `runs-applicable`, `runs-live`, `runs-yes`; `runs-below` (its signature is a closed type `h`, so `is_sub` puts the call's type below `h`), `runs-open` (a signature with binders: `subG`, as `sub_closed-ok` has it); `call-of-decl` (at a column whose declared type has no subtypes, types' `Leaf`, the argument is of that declaration), `call-slot` (so `typeof_in` gives that type, unless it is a kind). |
| [`Lemmas/Dispatch`](lemmas/Dispatch.antt) | The claims: `dispatch-runs` (the entry run is applicable, and beats every other applicable entry), `dispatch-none` (none applicable), `dispatch-ambiguous` (the entries given are the applicable ones, at least one, none beating every other), each where no verdict and no comparison gave up; `dispatch-gave-up` (an entry's verdict gave up, or two applicable entries' comparison did); `closed-decided` (a table of Stage A signatures never gives up: dispatch decides it as before); `static_params-env` (the static parameters are the verdict's). With `app-below`, `app-at` (an index is among `applicables` exactly when its entry is applicable), `fw-some`, `fw-none`, `wins-at`, `decide-runs`, `decide-none`, `decide-amb`. `sig_slots-prefix`, `static_slots-prefix`: an entry's static parameters keep every handle of the store (#4389). |
| [`Lemmas/Frame`](lemmas/Frame.antt) | The world frame (#2111, Juliette's Lemma 4.4): `world-frame` (an entry whose first world is after `w`, appended, changes no dispatch in `w`), `world-frame-all` (any number of them). `function-frame` and `function-frame-all`: the same in every world for entries that the call misses by function or number of arguments (`misses`, `misses-no`), by `no-frame`. With `late-not-applicable`, `late-no`, `gave-snoc`, `settled-snoc`, `apps-snoc`, `apps-below`, `beats-snoc`, `wins-snoc`, `fw-snoc`, `decide-snoc`, `get-snoc`. |
| [`Lemmas/Near`](lemmas/Near.antt) | `dispatch-all`: `dispatch` is `dispatch_all`, for every store, table, world and type, with nothing assumed of them. The claims about `dispatch` are proved of `dispatch_all` and carried over by it. `sure-no` (an entry left out has the verdict `No`), by `look-at`, `closed-miss` and `open-miss`. `slot-missed`: the same of the code's test, `slot_misses` (`src/near.rt`), which `scan` asks before an entry's verdict; `marked-none` and `marked-set`, that the answers it keeps, one for each first slot, stay right. |
| [`Lemmas/Renaming`](lemmas/Renaming.antt) | Worlds renamed by a strictly increasing map (#3540, layer A1; facts' `Mono`): `rn_last`, `rn_range`, `rn_entry`, `rn_table` (each `live` range's worlds renamed, by `map`), `rn_table-++`; reads commute: `covers-rn` (`covers (rn_range σ r) (σ w) ≡ covers r w`), `live-rn`, `first_of-rn`, `since-rn`; the identity renames nothing (`rn_range-id`, `rn_table-id`). Dispatch under a renaming (layer A2b): `dispatch-rn` (`dispatch … (rn_table σ t) (σ w) ct ≡ dispatch … t w ct`: what a call runs holds indices, which a renaming keeps), by `verdict-rn`, `applicable-rn`, `applicables-rn`, `any_gave_up-rn`, `beats3-rn` (the later of two type-equal signatures by `mono-ltb`), `beats-rn`, `beats3_at-rn`, `beats3_at-rn-fn`, `beats_at-rn`, `settled_from-rn`, `settled-rn`, `wins-rn`, `first_winner-rn`, `decide-rn`; and `static_params-rn`, `static_slots-rn`. |

## How it is checked

- **Proofs:** each function is proved equal to its spec, and the three claims are proved of the
  spec. The crate is `#![total]`. `<:` is `types::fast::is_subtype_fast_bd`, which is `is_sub` in a
  well-formed store (`fast-is_sub`), given the store's bound.
- **The cache's planted bugs,** each refused by the build: a hit that ignores the world
  (`probe-hit`'s proof fails); an ambiguity held as a hit (`learn-ok`'s).
- **Planted bugs,** each refused by the build: a type-equal tie going to the earlier entry; an
  entry not live in its first world; the first applicable entry taken as the winner; a false
  `dispatch-none`.
- **Tests** (`src/tests.rt`): `dispatches_as_julia`, with `p(xs::Integer...)`, `p(x)` and
  `p(x, ys::Int...)`. `p(1)` is ambiguous, though `p(x)` applies too and lies between the other two
  in specificity. The test also checks `p(1.0)`, `p()`, `p(1.0, 2)`, `p(1, 2)` and
  `p(nothing, nothing)`, and that nothing is live before the methods' world.
  `redefinition_wins_by_world`: the newer of two type-equal entries wins, and the older still runs
  in the world before. `where_signatures_dispatch_as_julia` (#1234): `q(x::Integer)` beside
  `q(x::AbstractVector{T}) where T` (`q(1:2)` runs the second with `T = Int64`, `q(1)` the first,
  `q(1.0)` none); `r(x::Int64)` beside `r(x::T) where T<:Integer`, in both orders of definition;
  `v(x::T, y::T) where T` beside `v(x::Int64, y)`; and a give-up where Julia finds no method. Each case
  is as Julia 1.14.0-rc1 answers it, or a give-up, which the test names.
- **Mutants:** `bun tools/typescript/src/mutants.ts dispatch --all` (#1484): 50 of 50 killed. Each function is
  proved equal to its spec, so a mutant that changes what it returns fails its proof; the rest fail
  the tests. `tests/mutants/dispatch.txt` is empty of survivors and puts the crate in presubmit's
  sample.
- **Against Julia** (layer 3b): `tools/typescript/src/difftest.ts types`, op `dispatch`, through `types`' driver.
  - **Each case:** a table of 1 to 4 signatures and a call.
  - **The oracle** defines each signature, in order, as a method of a fresh function. It finds the
    call's method with `which`, and tells ambiguity from no method as `showerror` does.
  - **The generator** makes later signatures mutations, repeats (redefinitions) or reversals of
    earlier ones, and numeric-tower pairs `(x, y)`, `(y, x)`. It reads calls off a signature most
    often.
  - **The spread:** of 3,000 cases, about 1,000 run a method, 350 are ambiguous, and 1,600 find
    none. 5,000 cases agree.
  - **Plants it catches,** in spec and code together: the older of two type-equal entries winning
    (329 of 3,000 differ), and an ambiguity running the first applicable entry (386).
  - **`where` signatures** (#1234): op `wdispatch`, a `where` signature (drawn as `subenv`'s) and 0
    to 2 others after it, often the call's own type, so that specificity decides. Julia's side defines
    the `where` method from an expression that names its variables, and gives the static parameters
    with `jl_type_intersection_with_env`. Of 15,000 cases (seeds 1 to 3), none differs; about 1 in 5
    is refused: a give-up, or a body with a union with `Any`, which Julia simplifies.
  - **Not covered:** calls with type values (`f(Int)`). In 1.14 `Type{Int} <: DataType` is false,
    yet such a call reaches `f(::DataType)`: that is for the calls layer (#641). Older worlds are
    covered only by the tests.

## Pitfalls

- **A law that runs a call should compute `dispatch`, not `dispatch_all`.** They are equal (`dispatch-all`), but `dispatch_all`
  asks for the whole of subtyping at each entry, so its cost grows with the table times the store.
- **A cache holds for one store, one list of declarations and one table.** Its owner keeps that
  (`CacheOk`), and empties it (`new_cache`) when any of them changes: a grown store can change
  `is_sub`'s answers on old handles in the model, since the store's length sets its fuel. Use the
  conditions for closed subtyping below to transport an individual test. The key's world
  is exact: an answer found in world 3 isn't used in world 4.

- **`Ambiguous` gives every applicable entry, not Julia's candidate list.** Julia's message lists
  only the entries that aren't dominated: `p(1)` lists `a` and `c`, not `b`. `MethodError`'s
  messages (#642) choose them.

## Calls in a larger program

A definition can add types, declarations, signatures and methods. The growth lemmas (#3782) say when a call keeps its
pick. Each entry of the table owes one fact, and `Pick` makes a dispatch of them.

| entry | lemma | what it asks |
|---|---|---|
| old, with a closed signature | `Lift.keep-closed` | nothing beyond `Grown` |
| old, missed by the call | `Lift.keep-missed` | `missed` is `true` in the old program |
| old, `f(x::T) where {L <: T <: U}`, and it applies | `Positive.keep` | nominal callee, a firm argument (`firm`: no union in it, so a tuple counts), closed bounds, the argument strictly above `L` |
| new, missed by the call | `Lift.add-missed` | `missed` is `true` in the new program |

- `missed` is `misses` of `Frame`: the call has another function, another number of arguments, or an argument outside
  its type or its variable's upper bound, where that is closed or a type name's, like `Ptr`. A type as argument at
  `::Type{T}` counts too. It is computed.
  `Miss.misses-more` carries it from the old program to every larger one, whatever the other bounds are.
- `Pick.single` takes a call with one applicable method, and `Compare.several` one with several, if each two of them
  are closed and one is below the other (`chain`, computed once). `Pick.frame` is the general form: it needs that the
  applicable methods compare as before.
- `Examples.kept` and `Examples.open-kept` use all of it: a call of `f` keeps its method after
  `k(x::T) where {T <: B}`, whose bound is itself a `where` type.
- `Overloads.kept` and `Overloads.open-kept` do it for one function: `f((q,))` keeps its method, the first of
  `f(x::Tuple{Q})` and `f(x)`, after `f(x::T) where {T <: Q}` and `f(x::T) where {T <: P}`, `P` a type name; and
  `f(x::T) where T` does after the first of them.

**Open:** a new method that misses the call only by the parameters of a type, as `Vector{T}` where both are vectors;
two applicable methods of which neither is below the other, or one is open; and an old open method that applies and
isn't of the form above.
