# types_driver_unproved: types built and printed, a line at a time

Builds types from small programs with [`types`](..)' normal forms, and prints them, for the
differential test against Julia ([`tools/typescript/src/difftest.ts`](../../../../tools/typescript/src/difftest.ts) `types`, #561).
The normal forms (`normal::union_of`, `normal::tuple_of`) and the printing (`show::show_type`) are
proved; this driver is unproved because it only reads and writes.

## Running it

```sh
bazel build //crates/verne/types/driver:types_driver_unproved
printf 'normal %s\n' 000111 | bazel-bin/crates/verne/types/driver/types_driver_unproved
```

- **Input:** `normal p`, `idem p`, `sub p`, `ms p`, `dispatch p`, `typeof p`, `vhash p`, `gthash p`, `flags p`, `thash p`, `layout p`, `subenv p`, `wdispatch p`, `subopen p` or `gnorm p`, a program as its bytes in hex, two digits to a byte (`driver::hex_bytes`, #1657): a leading `00` is a byte of the program (`Int64`), an odd number of digits reads as if led by `0`, and a program that isn't hex is answered `error`. Each byte is:
  - a leaf, 0 to 15: `Int64`, `Int8`, `Float64`, `Bool`, `Nothing`, `Real`, `Integer`, `Signed`,
    `Any`, `Union{}`, `Number`, `DataType`, `Union`, `UnionAll`, `Core.TypeEq`, `Core.TypeofBottom`;
  - 66: `UnitRange{Int64}`;
  - 64: `Type{t}` of the top `t` (#562). As in Julia, `Type{Type{Union{}}}` is built as
    `Type{Core.TypeofBottom}`, the equal type its cache gives back;
  - `16 + n` (n from 1 to 4): the union of the top `n`;
  - `32 + n` (n up to 4): the tuple of the top `n`;
  - `48 + n` (n up to 3): the tuple of the top `n` and a `Vararg` of the one above them.

  An operation without enough operands is skipped.
- **`subenv p`** (#1230): `p` is `n` (1 or 2), each binder's bounds outermost first (0 none, 1
  `<:Integer`, 2 `>:Integer`), a program for `a` as above (its top type), the byte 255, and a program for
  the body of `b`: leaves, `80 + k` for binder `k` (outermost is 0), unions (`16 + m`, m from 2 to
  4), tuples (`32 + m`), `Vararg` tuples (`48 + m`), `Type{top}` (64, #1240) and `AbstractVector{top}`
  (96). An open union is built as Julia builds it, flattened and sorted, and is `Any` where a
  member is, before the diagonal rule counts occurrences (#1485); but the binders are indices by
  then, so no member is dropped for lying below another's bound, as the evaluator's `union_g` does.
  It prints `yes` and the readable values that
  `gsearch::static_slots` finds, outermost first, each in hex; `no` where its
  refutation shows `a <: b` false (#1487); `refused` where it gives up or any slot is missing. It prints `error` for a program it can't
  read. Julia's side gives the static parameters of a method with signature `b`
  called at `a` (`jl_type_intersection_with_env`), `no` where `a <: b` is false, and `open` where Julia
  leaves a parameter undefined (`f(::Tuple{T,T}) where T>:Integer` at `(1, true)`). The comparison
  accepts any answer to `open`. Where such a union has lost a parameter's last occurrence, the
  driver can still answer `no`, but refuses to give values.
- **`wdispatch p`** (#1234): `p` is `n` (1 or 2), each binder's bounds (as `subenv`'s), `m`, a program
  as above whose top type is a call's and the `m` below it signatures, the byte 255, and a body as
  `subenv`'s: the `where` signature `body where T1, …`. The table is the `where` signature (entry 0,
  live from world 1), then the others in order (entry `k` from world `k + 1`), and the call is in world
  `m + 1`. It prints `runs k` (`dispatch::dispatch`), and for entry 0 its static parameters
  (`dispatch::static_slots`), each in hex; `none`; `ambiguous`; `refused` where dispatch gives up, or
  where the body isn't a tuple or a union in it has lost a parameter's last occurrence. It prints `bad` where a signature or the call isn't a tuple.
  Julia's side defines the methods in the same order, the `where` one from an expression that names its
  variables, and finds the call's with `which`; `ambiguous` where no method is found but one has the
  call's type under its signature, and `open` where a static parameter is left undefined.
- **`subopen p`** (#1385, #1386): `p` is a left side, the byte 255, and a right side. A side is `n` (1 or 2 on
  the left, 0 to 2 on the right), each binder's bounds outermost first (as `subenv`'s, and 3 for
  `Int64<:T<:Int64`), and an open program for its body (as `subenv`'s body). It prints `yes` where
  `gsearch::search_open` shows `a <: b`, `refused` where it gives up, `error` for a program it can't
  read. Julia's side gives `yes` or `no` for `a <: b`. An open program may hold inner binders (#1518):
  `112 + c` opens one with bound code `c`, 79 is the innermost open one, and 127 closes it over the top
  (`top where U`); one left open makes the program unreadable. The declarations hold
  `AbstractVector{L}` and `AbstractVector{AbstractVector{L}}` for `L` among `Int64`, `Integer`, `Bool`
  and `Float64` (made by `instantiate`), so their closings find an instance.
- **`subinner p`** (#1518): `subopen` by another name, so that `difftest.ts types --only subinner` runs
  the generator aimed at inner ∀s (`gen_subinner_program`).
- **`subarm p`** (#1518): `subopen` by another name, for the generator aimed at Julia's ∀ arm split
  (`gen_subarm_program`). Bound codes 4, 5 and 6 are `<:Union{Int64,Float64}`, `<:Union{DataType,UnionAll}`
  and `<:Union{Int64,Bool,Float64}`, for outer and inner binders alike.
- **`gnorm p`** (#1370, #1369): `p` is `n` (1 to 3) free variables `T1`…, each one's bound code (0
  none, 1 `<:Integer`, 2 `>:Integer`, 3 `Int64<:T<:Int64`, 4 `<:Int64`, 5 `<:Union{}`, 6 `<:` the
  variable before it), and a program built with Julia's constructors over the open store: leaves (and
  66), `80 + k` for variable `k`, unions of 2 to 4 (`gunion::union_g`), tuples and `Vararg` tuples
  (`gsettle::apply_tuple_g`), `Type{top}` (64, `typeof_g`), `AbstractVector{top}` (96,
  `gsettle::apply_g`) and `top where T{k+1}` (`112 + k`, `gstore::union_all`). Applying a type
  normalizes its parameters (`gsettle::normalize_g`, Julia's `normalize_unionalls`). It prints the top
  as Julia does, in hex (`gshow::show_open`); `error` where Julia throws or the program doesn't read;
  `refused` where a step declines. Julia's type caches give the first spelling of `==` parameters to
  every later one, so Julia's side runs each case in a fresh process (`gnorm_case.jl`), as the driver
  starts each from fresh stores.
- **Output:** for `layout`, the top type's `SIZE ALIGN POINTERS OFFSET,…`, or `none`. For `thash` (#1610), the top type's `objectid`, `jl_type_hash` and `hash`, in decimal (`typehash::type_oid`, `type_key`, `hash_type`). For `flags`, the top type's `isconcretetype`, `isdispatchtuple` and `isbitstype` as three
  digits (`1` for true). For `dispatch` (#640), `p`'s first byte is `n` and the rest a program: its top type is a call's, and the `n` below it the signatures of a table, defined in order (entry `k` live from world `k + 1`, the call in world `n + 1`); `runs k`, `none` or `ambiguous` (`dispatch::dispatch`), `bad` where a signature or the call isn't a tuple. For `typeof` (#652), `p` builds a value instead: bytes 0 to 4 push `1`, `1.0`, `true`, `nothing` and `1:3`, 5 to 9 the types `Int64`, `Union{}`, `Union{Bool, Int64}`, `Type{Int64}` and `Tuple{Int64}` (#1004), and `32 + n` makes a tuple of the top `n`; its type as `show_type` prints it, in hex (`typeof_value`). For `vhash` (#1652), `p` builds a value as for `typeof`, with more leaves (10 `-1`, 11 `false`, 12 `-0.0`, 13 `:a`, 14 `+`, 15 `P(1, true)`, 16 `R(1, 2.0)`, 17 `E()`, 18 `U(1)`, 19 `U(nothing)`, 20 `1.5`, 21 `:b`, of immutable structs of `Main` declared alike in `types.jl`) and byte 40 wrapping the top in `Q(x)`, a field of type `Any`; its `objectid`, `hash(v)` and `hash(v, 7)` in decimal, a hash Verne doesn't model (a range's) `none` (`valuehash::value_oid`, `value_hash1`, `value_hash`). For `gthash` (#1652), `p` is `n` (1 or 2), the binders' bound codes (as `subenv`'s), and an open body: leaves but `Union{}`, binder `k`'s variable (80 + k), tuples (32 + m), `Vararg` tuples (48 + m), `Type{top}` (64) and `AbstractVector{top}` (96), a part with closed parts made closed; the `UnionAll`'s `objectid`, `jl_type_hash` and `hash` in decimal (`ghash::g_oid`, `g_type_key`, `g_hash`), `error` for any other byte. For `ms`, two digits: whether the type below the top is more specific than the top, then the reverse (`more_specific`, #638), `short` for fewer than two types. For `sub`, `true` or `false` for whether the type below the top is `<:` the top
  (`is_subtype`), `short` for fewer than two types. For `idem`, `same` if normalizing the top union's components again gives it back, else `differs`; Julia's side compares by `===`, so the two agree where re-normalizing changes a union (#588). For `normal`, the top type as Julia prints it, in hex; `error` where Julia throws ("Tuple field type
  cannot be Union{}"); `empty` for no type.

## How it is checked

- **Tests** (`src/tests.rt`, #1189): `main` is a thin host over `respond`, the driver's answer to its
  whole input, and the tests check `respond` on cases from the regression file, against what the driver
  wrote for them when the difftest agreed with Julia.
- **Unproved:** it only parses the programs and writes the answers. What it prints comes from
  `static_slots` and `refute_closed` (for `subenv`), `search_open` (for `subopen`), `apply_g`, `apply_tuple_g`, `union_g` and `show_open` (for `gnorm`), `union_of`, `tuple_of`, `show_type`, `is_subtype_fast` (for `sub`), `more_specific` (for `ms`), `dispatch::dispatch` (for `dispatch`; with `dispatch::static_slots`, for `wdispatch`), the flags and `isbits`, the type-hash rule (for `thash`), values' `objectid` and `hash` (for `vhash`), `UnionAll`s' (for `gthash`), each proved to its spec.
- **Against Julia:** `tools/typescript/src/difftest.ts types` compares every answer with Julia's. Its programs come from
  `tools/typescript/lib/difftest_gens/types.ts` (#1986), checked by `tools/typescript/src/difftest_gens.test.ts`. A driver that
  mapped `Real` to `Integer` made 181 of 1,000 cases differ.
