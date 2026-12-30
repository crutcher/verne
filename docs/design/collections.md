# Collections (M9, #1239): Pair, NamedTuple, Dict, Set, IdDict and hashing

**Status.** This is a needs survey (#1999, split from #1239). No code exists yet for any of these types. The page surveys what Julia 1.14.0-rc1 does, sets that against what Verne has, and orders the work into layers filed as sub-issues of #1239 (§7). Julia sources are from `~/git/julia` at `origin/verne/base-1.14.0-rc1`. The prefixes are:
- **D:** `base/dict.jl`;
- **A:** `base/abstractdict.jl`;
- **H:** `base/hashing.jl`;
- **P:** `base/pair.jl`;
- **N:** `base/namedtuple.jl`;
- **S:** `base/set.jl`;
- **I:** `src/iddict.c`;
- **J:** `src/jltypes.c`;
- **B:** `src/builtins.c`.

Every quoted output comes from a probe on 1.14.0-rc1 run under `tools/shell/probe.sh --mem 1G`. Each probe that matters for order was run twice. `Vector{T}` is out of scope: it belongs to the M8 arrays survey, #1996 (`docs/design/arrays.md`). So are `Base.ImmutableDict`, `WeakKeyDict` and sorting.

## 1. What Julia 1.14 does

### 1.1 `Pair`

- **Definition.** `struct Pair{A,B}; first::A; second::B; end` is in **Core** (`boot.jl:1254-1265`), and C knows it as `jl_pair_type` (J:4507). The untyped constructor is `Pair(a, b) = new{typeof(a),typeof(b)}(a, b)`. Core's typed constructor only asserts the types. Base replaces it (`Base.jl:8-13`) with one that `convert`s each field, so `Pair{Int,Float64}(1, 2)` holds `2.0`.
- **The operator.** `const => = Pair` (P:3), parsed right-associative: `1 => 2 => 3` is `1 => (2 => 3)`.
- **Methods** (P:40-74):
  - `iterate` and `indexed_iterate`, so `(a, b) = p` destructures through `indexed_iterate` and `getfield`;
  - `getindex`, `first`, `last`, `length` (2), `reverse`;
  - `convert` and `promote_rule` between `Pair` types.
- **Equality and order.** `==` and `isequal` compare both fields, combined with `&`. `isless` is lexicographic.
- **Hash.** `hash(p, h) = hash(p.second, hash(p.first, xor(0x94cb2bb20a28ce96, h)))` (P:44-47). Probe: `hash(1=>2) = 12094692282782731084`.
- **Show** (`show.jl:1430-1463`):
  - `1 => (2 => 3)` and `(1 => 2) => 3`: a pair inside a pair is parenthesised on the left only when needed;
  - a pair whose type isn't the one its fields imply prints as a call: `Pair{Int64, Any}(1, 2)`;
  - under `:compact` it prints `1=>2`.

### 1.2 `NamedTuple`

- **Definition.** `NamedTuple{names, T<:Tuple}` is made in C (J:4271-4277). It has no declared fields; its layout is computed when it is instantiated.
- **Instantiation checks** (J:2659-2701), each with its own exact error text, quoted by the probes in #1999's scratch:
  - `names` is not a tuple;
  - a name is not a `Symbol`;
  - a name is repeated;
  - the lengths of `names` and `T` differ.
- **Field lookup.** `jl_field_index` has a special case that finds a field by name (`datatype.c:1887-1911`); `get_fieldtype` is at B:1356-1375. `_apply_iterate` splats a named tuple directly.
- **Constructors.** `boot.jl:1017-1025`, through `splatnew`.
- **Lowering of the literal.** The 1.14 lowerer is JuliaLowering (`Base.jl:333-334`), in `desugaring.jl:1666-1763`.
  - `(a = 1, b = 2)` lowers to `Core.apply_type(Core.NamedTuple, Core.tuple(:a, :b))`, applied to `Core.tuple(1, 2)`.
  - A splatted element or a `k => v` element goes through `Base.merge`.
  - The empty literal is `Core.NamedTuple()`.
  - A repeated name is `syntax: repeated named tuple field name`.
- **Access** (N):
  - `getproperty` is `getfield`;
  - `length` and `iterate` are over the values;
  - `getindex` takes an `Int`, a `Symbol`, a tuple or a vector;
  - a missing name throws `FieldError`: ``type NamedTuple has no field `c`, available fields: `a`, `b` ``;
  - an index out of range throws `BoundsError`, which prints the type as `@NamedTuple{a::Int64, b::String}`.
- **Other generic functions.**
  - `keys`, `values`, and `pairs`, which returns a `Base.Pairs`, an `AbstractDict`.
  - `merge` is a left fold: the rightmost value wins, and the names keep their leftmost order.
  - `structdiff` drops names.
  - Four of these are `@generated` with a plain fallback (the conversion `NT(nt)`, `NamedTuple{names}(nt)`, `merge` and `structdiff`). Their name and type helpers carry `@_total_meta` or `@_foldable_meta`.
- **Keyword arguments.** A method with keywords gets a `Core.kwcall(kws::NamedTuple, f, args...)` method. Its body reads each keyword with `isdefined` and `getfield`. Rest keywords are `pairs(structdiff(kws, NamedTuple{(:a, :b)}))`. A call site builds the named tuple, using `merge` when it splats, then calls `kwcall`.
- **Equality.** `==` and `isequal` require the same names in the same order.
- **Hash.** `hash(x, h) = xor(objectid(_nt_names(x)), hash(Tuple(x), h))` (N:250). The names tuple holds only Symbols, whose `objectid` comes from their text (§1.6), so this hash is a function of the value.
- **Show.**
  - Values print as `(a = 1, b = "x")`, `(a = 1,)` and `NamedTuple()`.
  - A value whose type its fields don't imply prints as `@NamedTuple{a}((1,))`.
  - The type prints as `@NamedTuple{a::Int64}`.

### 1.3 `Dict{K,V}`

**Layout** (D:65-75). `mutable struct Dict{K,V} <: AbstractDict{K,V}`, with nine fields:

| Field | Type | Meaning |
|---|---|---|
| `slots` | `Memory{UInt8}` | per slot: `0x00` empty, `0x7f` deleted, else `0x80` with the top 7 hash bits |
| `keys` | `Memory{K}` | parallel to `slots` |
| `vals` | `Memory{V}` | parallel to `slots` |
| `ndel` | `Int` | tombstones |
| `count` | `Int` | live entries; `length` (D:713) |
| `age` | `UInt` | bumped by every write; checked by `get!` (D:462-469) and `rehash!` (D:185) |
| `idxfloor` | `Int` | a lower bound on the used slots; iteration starts here |
| `maxprobe` | `Int` | the longest probe distance of any key present |
| `popcursor` | `Int` | where `pop!(d)` with no key resumes (D:620-628) |

All three arrays are `Memory`; there is no `Vector` inside.

**Finding a slot.**
- The home slot is `hashindex(key, sz) = ((hash(key) % Int) & (sz-1)) + 1` (D:128-133). This uses the **one-argument** `hash`.
- The metadata byte is `_shorthash7(h) = (h >> 57) % UInt8 | 0x80` (D:123).
- Probing is linear, wrapping round (D:259, D:301).
- **Lookup** (`ht_keyindex`, D:241-263) stops at an empty slot or after `maxprobe` steps. It compares the metadata byte first, then `key === k || isequal(key, k)`.
- **Insert** (`ht_keyindex2_shorthash!`, D:270-322):
  - It remembers the first tombstone and keeps looking for the key.
  - If the key is absent, it reuses that tombstone.
  - Otherwise it probes on past `maxprobe`, up to `max(16, sz >> 6)` steps, and raises `maxprobe` when it finds a slot there.
  - If it finds none, it calls `rehash!(h, count > 64000 ? sz*2 : sz*4)` and retries.

**Growth.**
- `_tablesz(x) = x < 16 ? 16 : 1 << top_set_bit(x-1)` (A:587). So the smallest table has **16 slots**, although the first insert asks for 4 (D:272-275).
- After a new key, if `(count + ndel)*3 > sz*2`, the table is rehashed to `_tablesz(count > 64000 ? count*2 : max(count*4, 4))` (D:327-345). Tombstones count towards the load.
- `rehash!` (D:139-194) reinserts the full slots in old slot order, keeping each one's metadata byte. It recomputes `maxprobe`, resets `ndel`, `idxfloor` and `popcursor`, and bumps `age` twice.
- `sizehint!` rounds `cld(3n, 2)` through `_tablesz` (D:196-204), capped by `max_values(K)` (`abstractset.jl:96-107`). Constructors from a collection with a length call it first (D:93, D:102).
- Probe: the 11th distinct `Int` key moves a 16-slot table to 64 slots (33 > 32).

**Deletion** (`_delete!`, D:631-656).
- If the next slot is empty, the deleted slot becomes `0x00`, and any tombstones just before it become `0x00` as well. Otherwise it becomes the tombstone `0x7f`.
- The table never shrinks. `empty!` keeps the size (D:224-238).

**Overwriting** an existing key stores the new key object as well as the value (D:363-366). Probes: `Dict(1=>:a, 1.0=>:b)` holds the key `1.0`, and `Dict(true=>:t, 1=>:one)` prints `Dict{Integer, Symbol}(1 => :one)`.

**Iteration is slot order** (D:689-710). The state is the next slot index. `keys`, `values` and `pairs` share that order (A:91-95); `pairs(d)` is `d` itself (A:183). Probe:
```
Dict(1=>2, 3=>4, 5=>6, 7=>8, 9=>10)  →  Dict(3 => 4, 1 => 2, 5 => 6, 7 => 8, 9 => 10)
iterate(d) = (3 => 4, 2)   iterate(d, 2) = (1 => 2, 5)
```

Order depends on four things:
1. the hash values;
2. the table size, which construction and `sizehint!` set;
3. the insertion order among keys that collide;
4. the history of deletions.

Two `==` dicts can print differently. Probe, where 6 and 76 share a home slot:
```
fresh, insert 6, 76:            Dict(6 => :b, 76 => :c)
insert 1, 6; delete 1; add 76:  Dict(76 => :c, 6 => :b)      e == f: true   string(e) == string(f): false
```

**Errors**, from probes with `showerror`:
- `KeyError: key "b" not found`.
- `ArgumentError: dict must be non-empty`, from `pop!` of an empty dict.
- `TypeError: -0.0 is not a valid key for type Int64`. This comes from `KeyTypeError`, when `convert(K, k)` succeeds but the result is not `isequal` to `k` (D:347-357).
- `InexactError: Int64(1.5)`, from `convert` itself.
- `ArgumentError: AbstractDict(kv): kv needs to be an iterator of 2-tuples or pairs`.
- `1 in Dict(1=>2)` is an `ErrorException`: `AbstractDict collections only contain Pairs; …`.

**Show** (D:3-23, `show.jl:168-233`, `arrayshow.jl:597-628`).
- `show`, `print`, `string` and `repr` all give `Dict(2 => "b", 1 => "a")`.
- The type parameters are left out only when the dict is non-empty and both `K` and `V` are "implicit" (`typeinfo_prefix`). So `Dict{Any, Any}(:a => "x", 1 => 2)`, and an empty dict always prints as `Dict{Int64, Int64}()`.
- `text/plain` prints `Dict{Int64, String} with 2 entries:`, then one `  k => v` line per entry. Keys are padded only under `:limit`.
- With `:limit`, `show` stops after 10 entries with `…`.
- A dict that contains itself prints `#= circular reference @-1 =#`.
- Untyped construction promotes: `Dict(1=>2, "a"=>3.0)` is a `Dict{Any, Real}` (`grow_to!` and `dict_with_eltype`, A:594-651).

### 1.4 `Set{T}`

- **Representation.** `struct Set{T} <: AbstractSet{T}; dict::Dict{T,Nothing}; end` (S:39-43).
  - `push!(s, x)` is `s.dict[x] = nothing` (S:137), and `in` is `haskey` (S:92).
  - Iteration is the dict's `KeySet` (S:176), so the order is slot order, exactly as for `Dict`.
- **Operations.**
  - `union!` calls `sizehint!(s, length(s) + length(itr); shrink=false)` before pushing (`abstractset.jl:109-116`). So `union(Set([1,2]), Set([3]), [4])` prints `Set([3, 2, 1, 4])`.
  - `union` widens the element type: `union(Set([1]), [2.5])` is `Set([1.0, 2.5])`.
- **Equality and hash.** `==` is `length(a) == length(b) && a ⊆ b` (`abstractset.jl:626`), and `isequal` falls back to it. `hash` XORs `hash(x)` over the elements, starting from `0x852ada37cfe8e0ce` (S:697-704).
- **Show.**
  - Values print as `Set([3, 2, 1])`, `Set(Any[:a, 1])` and `Set{Int64}()`.
  - `text/plain` prints `Set{Int64} with 3 elements:`, then one line per element.
  - `pop!` of an empty set gives `ArgumentError: set must be non-empty`.

### 1.5 `IdDict{K,V}`

- **Representation.** `mutable struct IdDict{K,V}; ht::Memory{Any}; count::Int; ndel::Int; end` (`base/iddict.jl:27-31`). A new one holds 32 entries, keys and values interleaved.
- **Implementation.** Every operation is a C call into `src/iddict.c`, which is included into B:604.
- **Hash and comparison.** The hash is `objectid` (I:8), and the home index is `(hv & (sz-1)) * 2` (I:9). Keys compare with `===` (I:63, I:128).
- **Growth.** There is **no load factor**.
  - The table grows only when an insert finds no slot within `max_probe(sz) = sz <= 1024 ? 16 : sz >> 6` (I:6, I:90-106): ×2 at up to 256 entries or from 2^19, ×4 in between.
  - A long-probe check samples the table (I:151-162, `julia_internal.h:2196-2200`).
  - `setindex!` rehashes when `ndel >= 3/4 * length(ht)` (`iddict.jl:84-87`).
- **Deletion** writes the key `nothing` and a NULL value (I:190-191). This comes from the source; the probe could not show it.
- **Keys and values.** A key of the wrong type is `KeyTypeError` without trying `convert` (`iddict.jl:80`). Values are converted.
- **Order** is slot order by `objectid`. It is stable for Symbols and Strings, but changes every run for mutable keys. Probe, two runs: `[2, 3, 4, 1, 5]` and then `[3, 1, 2, 5, 4]`.

### 1.6 `hash`, by key type

**The two entry points.**
- `hash(x) = hash(x, HASH_SEED)`, where `HASH_SEED = 0xbdd89aa982704029` on 64-bit (H:3, H:40). So the default seed is **not** zero.
- The exception is `hash(x::Symbol) = objectid(x)` (H:296). Dict uses the one-argument form, so Symbol keys skip the seed.

**Per key type.**

| Key type | `hash` | Source |
|---|---|---|
| `Int64`, smaller integers, `Bool` | `hash_uint64(3h - x)` (smaller types and `Bool` via `Int64`) | H:75-77 |
| `UInt64` | `hash_uint64(3h - x)` | H:75 |
| `Float64`, `Float32`, `Float16` | an integer value hashes as that integer; every NaN hashes alike; otherwise by bits (so `0.0` and `-0.0` differ) | H:164-196 |
| `Int128`, `BigInt`, `Rational` | as `Int64`, `UInt64` or `Float64` when representable, else `hash_integer` | H:199-259 |
| `Char` | `hash_finalizer(((c + 0xd4d64234) << 32) ⊻ h)` | `char.jl:265-266` |
| `String`, `SubString` | `hash_bytes` (rapidhash) of the UTF-8 bytes, with `HASH_SECRET` | H:663-668 |
| `Symbol` | `objectid`, which is `inthash(-(memhash(name) ^ …))`, MurmurHash3 with a fixed seed | `symbol.c:23-46` |
| `Tuple` | `hash(t[1], hash(tail(t), h))`, ending in `h ⊻ 0x77cfa1eef01bca90` | `tuple.jl:606-615` |
| `Pair`, `NamedTuple` | §1.1, §1.2 | P:44, N:250 |
| a type | `hash(jl_type_hash(T), h)` | H:44-45, J:2057 |
| anything else (`nothing`, `missing`, structs) | `hash(objectid(x), h)` | H:46 |

**`objectid`** is `jl_object_id_` (B:548-600):
- **Content-based:** a Symbol (its stored hash) and a String (`memhash` of the bytes).
- **Address-based:** any other mutable object.
- **Immutable values:** `immut_id_`, which folds the fields' ids into the type's `dt->hash`.
- **Types:** `dt->hash` is built on `tn->hash = bitmix(bitmix(module.build_id.lo, name.hash), 0xa1ada1da)` (`datatype.c:85`).
- A module's `build_id.lo` is random when the module is made (`module.c:602`). It is fixed in the system image, and new in every run for a module made at run time.

**Three tiers**, confirmed by running each probe twice:
1. **A function of the value**, on every 64-bit build: integers, floats, `Bool`, `Char`, `String`, `Symbol`, and tuples, `Pair`s and `NamedTuple`s of these.
2. **Fixed for one system image**, because it rests on a build id:
   - `hash(T)` for types;
   - `hash(nothing)`, `hash(missing)` and other singletons;
   - the default `hash` of an immutable struct declared in `Main`.
   (Probe: `hash(P(1))` for a `Main` struct was the same in both runs.) That the value differs between *builds* is read from the source; only one build was available to test.
3. **New every run:** mutable objects (address-based), and types declared in a module made at run time (probe: `hash(Foo.Q(1))` changed between runs).

### 1.7 `isequal` and `==` in a Dict

- Keys compare with `===` or `isequal` (D:254, D:296). `isequal` defaults to `==` (`operators.jl:181`), except as follows:
  - floats: `isequal(0.0, -0.0)` is `false` and `isequal(NaN, NaN)` is `true`;
  - `isequal(missing, missing)` is `true` (`missing.jl:80-82`).
- So `Dict(0.0=>:a, -0.0=>:b)` has 2 entries, `Dict(NaN=>:a, 0/0=>:c)` has 1, and `Dict(missing=>1)[missing]` is `1`.
- **Comparing two dicts** (A:507-536):
  - The comparison doesn't depend on order: it walks one side and looks each key up in the other.
  - `==` can return `missing`: `Dict(1=>missing) == Dict(1=>missing)` is `missing`.
  - A `Dict` is never equal to an `IdDict`.
- **Hashing a dict** (A:541-548) XORs `hash(k, hash(v))` over the entries, starting from `0x6d35bb51952d5539`. This is independent of order, but still depends on the hash values.

## 2. Which outputs depend on hash values, and their fidelity classes

**Outputs that follow slot order**, and so the hash values:
- iteration, and everything built on it: `keys`, `values`, `pairs`, `collect`, `first`, `map`, `filter`;
- `show`, `print`, `string` and `display` of `Dict`, `Set`, `KeySet` and `ValueIterator`;
- `pop!(d)` and `pop!(s)` with no key;
- the integer state that `iterate` returns.

**Outputs that don't follow order:** `==`, `isequal`, `length`, `haskey`, `in` and lookups. `hash` of a `Dict` or `Set` is independent of order, but it prints a hash value, so it falls in the key's class below.

The ADR 0008 classes (`fidelity.md:86-89`, and its type-hash rule at `fidelity.md:242-258`), by key type:

| Keys | Hash tier | Class of order-dependent output | How the harness compares |
|---|---|---|---|
| integers, floats, `Bool`, `Char`, `String`, `Symbol`; tuples, `Pair`s and `NamedTuple`s of these | 1 | **Exact** | byte for byte |
| types `jl_init_types` makes (`Int64`, `String`, …), and values whose `objectid` uses only those types | 1 within 1.14 | **Exact** | byte for byte |
| types of a system-image module (including `Core.Pair` and `Base.Dict` as keys), `nothing`, `missing`, immutable structs declared in `Main` | 2 | **Profile** | byte for byte against the profile's output (#1536) |
| mutable structs, and types or structs of a module made at run time | 3 | **Any** | by structure only, through `# compare: structure` (#1537), which sorts the entries of `Dict(…)`, `Set([…])` and `IdDict(…)` |
| `IdDict` with any key whose `objectid` is an address | 3 | **Any** | by structure only |

- **`Main` is a system-image module.** `Main`'s build id was the same in both probe runs. So a struct declared at the top level of a program is Profile, not Any. Only modules a program makes are Any.
- **A user's own `hash` methods.** If a program defines `Base.hash(::T, ::UInt)`, Julia's `Dict` calls it. Verne can't define methods of Base functions until modules (M11; `dispatch.md:360-384`), so such programs are refused at the definition. They never silently use a different hash.

## 3. What Verne has

Verne is at origin/main 40a7b86f.

**Values** (`crates/verne/base/src/values.rt:15-60`).
- Immutable structs are `Instance(decl, name, fields)`, and mutable ones are `Ref(decl, cell, name)` over `Process.heap`. The heap is never collected.
- Symbols and strings are compared by their bytes; there is no interning table.
- `getfield` (op 34) reads tuples by position only. There is no `setfield!`, `fieldnames` or `objectid` builtin.

**Types.**
- `types` can declare `P{X…}` (`structs::instantiate_struct`, #1694). It refuses three things:
  - value parameters;
  - templates that name a declared type;
  - a concrete *builtin* parametric type name, which `templates::instantiate` returns as `Unmade` (`templates.rt:99`).
- `Param` has `IntValue`, `BoolValue` and `SymValue`, but no tuple of symbols. `NamedTuple` needs that.
- In eval, `apply_type` handles only `Type`, `Union` and `Tuple` (`reflect.rt:1098-1126`).
- The open type value and `P{X}` in eval are #1236's PRs #1723 and #1787, and #1702's PRs #1806 and #1863. All are open.

**Hashing** (all in `base` unless named otherwise).
- `base::hashing` (#1543, #1609) is proved and difftested bit for bit. It has:
  - the numeric tower (`hash_uint64`, `hash_real`, `hash_float64`, …);
  - `hash_bytes`, rapidhash, transcribing the `AbstractArray{UInt8}` method;
  - `memhash`, `symbol_id` and `hash_symbol`.
- `base::objectid` (#1610) has C's recipe: `bitmix`, `immut_*`, `datatype_oid`.
- `types::typehash` has `objectid(T)` and `jl_type_hash`, with the Exact, Profile and Any build-id rule (`build_ids.rt`).
- `types::valuehash` (`immut_id_` of values) is PR #1683 (#1652), not merged. The eval builtins `hash` and `objectid` are #1684, blocked by it.
- **Missing:**
  - `hash` of a `Char`;
  - the String method, which is the pointer version of `hash_bytes` (H:666; it must agree with the array version, and a difftest will say whether it does);
  - the tuple fold;
  - `Pair`'s and `NamedTuple`'s formulas;
  - the order-independent `AbstractDict` and `AbstractSet` hashes.
- `isequal` (op 55) answers only for `String` and `Char`; numbers are #1853.

**Generic functions.**
- There is no prelude written in Julia (M11; `SPEC.md:33`). Every Base function is a host builtin in `op_of` (`crates/verne/eval/src/builtins.rt:557`).
- A program cannot add a method to a builtin.
- `for` lowers to `Base.iterate` as 1.14 does. The `iterate` builtin covers ranges, tuples, numbers and strings.

**Keywords.**
- A call with keywords lowers to `Core.kwcall(Core.tuple(vals…), f, pos…)`: a plain tuple stands in for the named tuple (`Lower.antt:286-295`).
- Methods with keyword parameters are #1851 (M7). They need a real `NamedTuple` for `kwcall` and for rest keywords.

**Syntax.** `a => b` parses (`Kind::PairArrow`, `Prec::Pair`), but `=>` is not bound. A literal like `(a = 1,)` is `Unsupported`.

**Programs that declare their own `struct Pair`:** `tests/conformance/run/struct_undefined_field_type.jl` and `reports/struct_constructor_arity.jl`. Julia allows this: a `Main` definition shadows the name `Base` exports, as long as `Main` hasn't yet used it. A built-in `Pair` must keep both programs passing.

**Harness.**
- `# compare:` headers exist, with the classes `exact`, `paths`, `frames`, `worlds`, `gensyms`, `addresses`, `merged` and `float`.
- `structure` is #1537: PRs #1935 and #1936 are open. Its design already includes `Dict(…)`, `Set([…])` and `IdDict(…)` with sorted entries.
- Profiles are #1536: PRs #1933 and #1934 are open.
- The oracles `tools/julia/typehash_probe.jl` and `tools/typescript/src/typehash_model.ts` already print type-keyed `Dict` orders.

## 4. Built in, or loaded from Julia's source

Verne will load Julia's own `pair.jl`, `namedtuple.jl`, `dict.jl`, `set.jl` and `abstractdict.jl` only once the prelude in Julia exists (M11). Until then each type is built in. **The rule:** a built-in version transcribes the Julia code it stands for, closely enough that loading that code later changes no output.

| Type | In Julia | In Verne until M11 | What the built-in must match |
|---|---|---|---|
| `Pair` | a Core struct (`boot.jl`), with methods in Base | a builtin parametric struct declaration in Core; methods as builtins | field names and order; `typeof` from the fields; Base's converting typed constructor; `show`'s forms; the hash formula. The declaration stays built in after M11, as it does in Julia. |
| `NamedTuple` | a C type; methods in Base | a builtin type name with a tuple-of-symbols parameter; methods as builtins | the instantiation errors; field lookup by name; `merge`'s order; the hash formula; `show`'s forms. The type stays built in after M11. |
| `Dict` | a Julia struct over `Memory` | a builtin mutable struct whose table is a host module transcribing D (§5.2) | slot positions, metadata bytes, the 16-slot minimum, both rehash triggers and their sizes, the tombstone rules, `maxprobe`, `idxfloor`, `popcursor`, `age`, and overwriting the key on update. With these, iteration, `show`, `pop!` and `iterate`'s state match. |
| `Set` | a Julia struct over `Dict{T,Nothing}` | the same struct over the built-in `Dict` | that it is a `Dict` underneath, including `union!`'s `sizehint!` |
| `IdDict` | a Julia struct whose operations are C (`iddict.c`) | a builtin mutable struct with a host table transcribing I | the interleaved slots, probe-window growth (no load factor), the long-probe check, and the `ndel` rehash. This stays built in after M11, as the C part does in Julia. |

**Fields until `Memory` exists.** `Dict`'s `slots`, `keys` and `vals` are `Memory` (M8, #1996). Until `Memory{T}` values exist, a built-in `Dict` can't show its fields:
- `fieldnames(Dict)` and `getfield(d, :slots)` are refused as `Unsupported`, not answered differently;
- `fieldnames` and `fieldtypes` give Julia's nine names and types once `Memory` lands (§7, C12).

That changes no output that was ever printed, since the host table already holds the same bytes.

## 5. Shared internals

Following the "design for the full surface" practice, five mechanics are factored out. Each is used by more than one type.

### 5.1 Hash folds (`base::hashing`)

- **What it holds.** One home for every `hash(x, h)` formula over values `base` can see: integers and floats (already there), `Char`, `String`, tuples, `Pair`, `NamedTuple` (given the names' `objectid`), and the order-independent folds for `AbstractDict` and `AbstractSet`.
- **Who calls it.** `Dict`, `Set` and #1684's `hash` builtin all call it. `IdDict` and #1684's `objectid` call `types::valuehash` instead.
- **How each is proved.** Each formula is proved against a transcription of its Julia method, as #1543 did, and difftested bit for bit.

### 5.2 The open-addressing table (`base::slot_table`, new)

**What it is.** A host module and its AnTT spec, transcribing D's table independently of the key type:
- `hashindex`, `_shorthash7` and `_tablesz`;
- probing, insertion with tombstone reuse, and the `maxallowed` probe limit;
- both rehash triggers;
- `rehash!` reinserting in old slot order;
- `_delete!` with the backward tombstone cleanup;
- `sizehint!`, `empty!`, `skip_deleted`, `idxfloor`, `popcursor` and `age`.

**Its interface.** Keys enter as a hash value and an equality oracle. The oracle is a trait with a ghost `eq`, in the Matcher pattern used by `types::normal::isort`, so the table never sees a `Value`.

**The theorems:**
- the table's model is a finite map;
- lookup finds exactly the keys present;
- iteration lists each live slot once, in ascending slot order;
- the slot layout after any sequence of operations equals the transcription's.

The last is the one that makes order Exact.

**Checks.** A slot-order difftest fuzzes sequences of inserts, deletions and `sizehint!` calls over `Int`, `String` and `Symbol` keys. It compares `d.slots`, the key order, and the fields `maxprobe`, `idxfloor` and `ndel` with Julia's.

**Who uses it.** `Dict` and `Set` now. The same model also serves as the spec that `dict.jl` must refine once it is loaded.

### 5.3 The id table (`base::id_table`, new)

The same treatment for I:
- interleaved keys and values;
- the probe window `max_probe`;
- growth by doubling or quadrupling;
- the long-probe sampling check (`jl_table_long_probe`);
- the `ndel` rehash;
- pop writing `nothing` and NULL.

It reuses 5.2's lemmas for linear probing over a power of two. Keys enter as an `objectid` and the `===` oracle. Only `IdDict` uses it, but it is kept separate from 5.2 because I is not D: different growth, a different deletion scheme, no metadata byte.

### 5.4 The dictionary protocol in eval

One implementation of A's generic functions over an internal `DictLike` interface:
- `iterate` with slot state, `length`, `isempty`;
- `get`, `get!`, `haskey`, `getkey`, `getindex` (`KeyError`), `setindex!` (`convert` and the `KeyTypeError` check), `delete!`, `pop!`;
- `keys`, `values` and `pairs` (`KeySet`, `ValueIterator`);
- `merge`, `merge!`, `mergewith!`, `push!(d, p)`, `in(::Pair, d)`;
- `==`, `isequal`, `hash`, `copy`, `empty!`, `sizehint!`, `filter!`.

`Dict`, `IdDict` and `Base.Pairs` (from `pairs(::NamedTuple)`) each implement `DictLike`; `Set` sits on `Dict`. A user's `AbstractDict` subtype needs user methods for `iterate` and `getindex`, so it waits for M11.

### 5.5 Collection printing in `show`

Shared with `Vector` (#1996):
- `typeinfo_prefix`, with its "implicit" element-type rule (`arrayshow.jl:597-628`);
- the `:typeinfo`, `:compact`, `:limit` and `:SHOWN_SET` context, which handles circular references;
- `show_vector`;
- the `text/plain` summary, `"… with N entries"` or `"… with N elements"`.

It is built once, in eval's printing, and used by `Pair`, `NamedTuple`, `Dict`, `Set` and `IdDict`, and later by `Vector`.

## 6. What each needs from M9 and M8

| Type | M9 (#28) | M8 (#27) | Other |
|---|---|---|---|
| `Pair` | a builtin concrete parametric name (C2); `P{X}` values (#1702); printing `P{Int64}(…)` (#1705); `typeof`, `isa` and `fieldtype` of parametric values (#1238). User methods on `Pair{A,B}` need #1706 and #1234. | — | `=>` bound; Main's shadowing of Base names |
| `NamedTuple` | C2, with a tuple-of-symbols parameter | — | lower: the literal (JuliaLowering's rules); `getfield` of instances by name |
| `Dict` | C2; the `Pair` layer; `where` methods only for user code over `Dict{K,V}` (#1234) | heap cells for mutable host values (exists); `Memory{T}` only for its fields (C12, after #1996) | `isequal` on numbers (#1853); `hash` (#1684) |
| `Set` | as `Dict` | as `Dict` | — |
| `IdDict` | as `Dict` | as `Dict` | `objectid` of values (#1652, PR #1683) |

None of the types needs `new{T}` (#1704) while it is built in: the host builds the instance through `instantiate_struct`. Unions of parameters arise only in printing and eltype promotion (`Dict{Any, Real}`, `Set(Real[1])`). Those are `promote_typejoin` on closed types, which `types` already has as union and join.

## 7. The layers

Each layer is one stack, filed as the issue in parentheses. All are sub-issues of #1239, and each has its blocked-by links.

1. **C1 (#2040). base: hash folds for `Char`, `String`, tuples, `Pair`, `NamedTuple` and the order-free dict and set hashes (§5.1).**
   - Crate: `base`.
   - Checks: proofs against transcriptions of H, `char.jl`, `tuple.jl`, P:44 and A:541; a bit-for-bit difftest; the String method's pointer and array forms compared.
   - *Blocked by* none.
2. **C2 (#2041). types: builtin concrete parametric names: `Core.Pair`, `NamedTuple`, `AbstractDict`, `Dict`, `AbstractSet`, `Set`, `IdDict` and `Base.Pairs`.**
   - With supertype chains (`Dict{K,V} <: AbstractDict{K,V}`), field names and field types from templates, and the type-hash rule's module for each (`Core`, `Base`, `jl_init_types`).
   - The `Param` kind for a tuple of symbols; `NamedTuple`'s instantiation checks with J:2659's error texts; printing `@NamedTuple{…}`.
   - Crate: `types`.
   - Checks: types difftest; typehash oracle rows for each new type.
   - *Blocked by* #1702.
3. **C3 (#2042). base: the open-addressing table (§5.2), with its spec, proofs and slot-order fuzz difftest.**
   - Crate: `base`, plus a Julia probe tool under `tools/julia/`.
   - *Blocked by* none.
4. **C4 (#2043). eval: `Pair` and `=>`.**
   - Construction, both constructors, field access, destructuring, `first`, `last`, `reverse`, `==`, `isequal`, `isless`, `hash`, and `show`'s three forms.
   - Main's shadowing of a Base-exported name, so the two programs that declare their own `Pair` still pass.
   - Crates: `eval`, `lower` if `=>` needs a binding.
   - Checks: conformance programs; eval difftest.
   - *Blocked by* C1, C2, #1705, #1238.
5. **C5 (#2044). lower and eval: `NamedTuple` values.**
   - The literal; `getfield` and `getproperty` by name and position; `length`, `iterate`, `getindex`, `keys`, `values`; `==`, `isequal`, `hash`; `show`; the `FieldError` and `BoundsError` texts; the repeated-name syntax error.
   - Crates: `lower`, `eval`.
   - *Blocked by* C1, C2.
6. **C6 (#2045). eval: `merge`, `structdiff`, literal splats and `=>` elements, and `pairs` returning a `Base.Pairs` (§5.4).**
   - Crates: `eval`, `lower`.
   - *Blocked by* C4, C5. #1851's rest keywords need this layer.
7. **C7 (#2046). eval: `kwcall` receives a real `NamedTuple`.**
   - The call site builds `apply_type(NamedTuple, names)(vals)` in place of the plain tuple, and builtins taking keywords read it by name.
   - Crates: `lower`, `eval`.
   - *Blocked by* C5. #1851 can then unpack it.
8. **C8 (#2047). eval: `Dict{K,V}` over C3.**
   - The heap value and constructors, including untyped promotion; the dictionary protocol (§5.4); `iterate`'s slot state.
   - `show`, `print` and `text/plain`, with the shared printing (§5.5); the error texts; `fieldnames` refused until C12.
   - Crates: `eval`, `base`.
   - Checks: conformance programs with `Int`, `String` and `Symbol` keys, compared byte for byte; the slot-order difftest run through eval.
   - *Blocked by* C1, C2, C3, C4, #1684, #1853.
9. **C9 (#2049). eval: `Set{T}` over `Dict{T,Nothing}`.**
   - `push!`, `in`, `delete!`, `pop!`, `union`, `union!`, `intersect`, `setdiff`, `issubset`, `==`, `hash`, `show` and `text/plain`.
   - Crate: `eval`.
   - *Blocked by* C8.
10. **C10 (#2050). base and eval: `IdDict{K,V}`.**
    - The id table (§5.3) with its spec, proofs and order difftest on content-keyed keys; the protocol; `show`.
    - Crates: `base`, `eval`.
    - *Blocked by* C3, C8, #1652.
11. **C11 (#2051). conformance: the collections corpus.**
    - Programs in each class of §2: Exact keys byte for byte; `Main`-struct keys under the rc1 profile; mutable keys and `IdDict` under `# compare: structure`.
    - Moves the `unsupported/` programs that these layers make pass.
    - Crates: `tests/conformance`.
    - *Blocked by* C8, C9, C10, #1536, #1537.
12. **C12 (#2052). eval: `Dict`'s and `IdDict`'s fields as `Memory`.**
    - `fieldnames`, `fieldtypes`, and `getfield(d, :slots)` give Julia's values.
    - Crate: `eval`.
    - *Blocked by* C8, C10, and the `Memory{T}` layer that #1996 files.

**Startable now:** C1 (#2040) and C3 (#2042). Neither waits on the types chain, so they can proceed while #1236, #1702 and #1705 land. The critical path is #1236 → #1702 → C2 → C4 → C8.

## 8. Risks and open questions

- **Builds other than the reference.** Tier 2 hashes (§1.6) were tested on one build only. Their class (Profile) comes from the source and from `fidelity.md`'s rule. C11's profile programs will show whether that holds.
- **`Main` shadowing Base names.** C4 needs a name-resolution rule: a binding `Main` defines shadows an implicit import from Base until `Main` uses the name. If eval's name lookup has no such notion, that is a sub-layer of C4, or an M11 issue to move earlier.
- **A mutable host value in the heap.** `Process.heap` cells hold `fields: Value::Tuple`. A `Dict` whose table is a host structure needs either a new cell kind or a `Value` variant. C8 decides; RFC 09 (strings on the heap) faces the same choice, and the two should agree.
- **`hash` of a String.** #1543's comment says `hash(::String)` waits for M10's strings. C1 replaces that with a difftest of the pointer method against the bytes Verne already holds. If the two methods disagree on some input, C1 transcribes the pointer method separately.
- **`age` and concurrent writes.** `age` is observable only through `get!`'s check and `rehash!`'s assertion. Verne has no tasks, so the assertion can't fire, but `age` is kept so that C12's fields match.
- **The cost of exact layout.** Matching slot order costs nothing extra: the table *is* Julia's algorithm. A faster table would make order Any for every key type and lose the Exact row of §2. So none is planned.
