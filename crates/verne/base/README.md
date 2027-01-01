# base: Julia's values and builtins

The values the interpreter holds and the builtin functions over them (#23): the values and outcomes
(#285), and the builtins with contracts (#287). M4's values are `Int64`, `Float64`, `Bool` and
`Nothing`, and M5 adds `Tuple` (#378) and `UnitRange{Int64}` (#338), and M7 a function (#653); a builtin gives a value or throws an exception. The interpreter (`crates/verne/eval`, #286)
depends on this crate.

**Use it when** you need a Julia value as the interpreter holds it, or the outcome of evaluating.

**Not for** a `Float64`'s printing (#289), calling a builtin by its name (`crates/verne/eval`), or types
beyond M4's (M6 extends these).

## Modules

| Module | What it holds |
|---|---|
| `float64` | `Float64` arithmetic (`specs/Float64.antt`): `fadd`, `fsub`, `fmul`, `fdiv` (IEEE binary64, round to nearest, through `MaybeNan<f64>`) and `fneg`, with NaN bits as Julia gives them on x86: an invalid operation gives the default NaN `0xfff8000000000000`, a NaN operand propagates (the first, quieted), and negation flips the sign bit. `feq`, `flt`, `fle` are IEEE's comparisons; `to_float` is `Float64(i)` (rounded to nearest), and `to_int` is `Int64(x)`, exact or `InexactError`. `int_lt_float`, `float_lt_int` and `int_eq_float` compare an `Int64` with a `Float64` exactly, as Julia does (`2^53 + 1 != Float64(2^53)`). `frem` is Julia's `rem`, exact (the magnitudes' remainder at 2^-1074, through `nat`'s `ratio_to_f64_bits`), with NaN for an infinite `x` or a NaN or zero `y`; `fround` is `round` (`rint_llvm`), ties to even, a NaN quieted; `copysign`; and `fmod` is Julia's `mod` built from `frem` (#323). The intrinsics (#1539, ADR 0008), each `Core.Intrinsics`' function as the reference compiles it, on bits: `fsqrt` (`sqrt_llvm`), `fabs` (`abs_float`), `fceil`, `ffloor`, `ftrunc` (`ceil_llvm`, `floor_llvm`, `trunc_llvm`; through `julia1`, a one-operand NaN rule), `fptosi` (`typemin(Int64)` out of range, as x86's `cvttsd2si`), `to_word` and `of_word` (`bitcast`), `fptrunc` (`fptrunc(Float32, x)`, as a Float32's pattern: no value holds a Float32 yet); and `ffma` (`fma_float`: `a * b + c` exact, rounded once, as RattleIeee's `mul_add`, with the first NaN operand quieted, `julia3`), `fmuladd` (`muladd_float`, fused as the reference compiles a lone call) and `have_fma` (true). `ffma` never takes the host's `mul_add`: with an infinite factor the host's `*` and `+` give the exact product and sum, and with finite operands the sum is exact on `Nat`s, in units of 2^-2148, rounded by `ratio_to_f64_bits`. `is_finite` is `isfinite` (#793). |
| `int64` | `Int64` builtins on two's complement words (`specs/Int64.antt`): `add`, `sub`, `mul`, `neg` wrap; `div`, `fld`, `cld`, `remainder`, `modulo` give an `Outcome`, `DivideError` on a zero divisor and on `typemin ÷ -1` for `div`, `fld` and `cld` (whose `rem` and `mod` are 0); `less`; `band`, `bor`, `bxor`, `bnot`; `shl`, `sshr` (`>>`), `ushr` (`>>>`) by any `Int64` count, a negative one shifting the other way. |
| `word` | Julia's integer intrinsics and its methods on a `BitInteger`, generic over the width (`specs/Intrinsics.antt`, #1645). `Word` is the class of the five unsigned words `u8`…`u128` that hold the ten fixed-width integers (`UInt8` and `Int8` are both a `u8`, as in Julia, where only the intrinsic called tells them apart; the functions take `signed` where it matters): its ghost members `bits` and `word`, and the hardware's operations at one width (`add_int`, `sub_int`, `mul_int`, `neg_int`, `udiv_int`, `urem_int`, `ult_int`, the bit operations, `shl_by`/`lshr_by` below the width, `is_neg`, `mag`, `of_signed`, `wide`/`narrow` through `u128`, and `fits_unsigned`/`fits_signed`), each instance stamped by one macro and proved at its width by the default tactic. Written once over any `Word` and proved once: `shl_int`, `lshr_int`, `ashr_int` by any count, `sdiv_int`, `srem_int`, `div`, `rem`, `fld`, `cld`, `modulo` (`None` where Julia throws `DivideError`), `less`, `shl`/`shr`/`ushr` by a count of any integer type as its sign and magnitude, `value` (a word's sign and magnitude), `wrap` (`rem(x, T)`) and `convert` (`None` where Julia throws `InexactError`). Each instance's contract states what generic code needs (`mag`'s `nonzero`), so no proof reasons about `2 ^ bits` itself. |
| `ints` | Julia's methods on two integers of any of the ten types or `Bool` (#1645, layer 3), each operand its width (1 for `Bool`), signedness and word (`n.operand`): `arith` (`+ - * & | ⊻` at the promoted type, both operands wrapped), `divs` (`div rem fld cld mod`: Julia's own methods for a `Signed` and an `Unsigned` operand, `mixed_divs`, else at the promoted type; `None` for `DivideError`), `lt` and `eq` (by value), `shift` (of the shifted word's type, by a count of any type), `unary` (`-x`, `~x`), `convert_at`, `value_of`, `wrap_at` and `to_int64` (`Int64(x)`, `None` for `InexactError`). Each finds its result's width and runs `word`'s generic method at that `Word`. |
| `int_power` | `^` (`specs/IntPower.antt`, #940), called with values: `pow` of `Int64`s, which wraps (`power`, by squaring), 1 or -1 to a negative power, and a `DomainError` with Julia's text for any other base; `bool_pow` of a `Bool` by an `Int64`, a `Bool`. A literal exponent is another function's in Julia, `Base.literal_pow`, which differs for a negative one (`2^-1` is `0.5`): lowering refuses those until it has it. |
| `pow` | `fpow(x, n)`: Julia's `x^n` for a `Float64` and an `Int64` word, to the last bit (`specs/Pow.antt`, #793): compensated power by squaring, for `-2^12 <= n <= 3 * 2^13`. `None` means **not covered**: any other `n`, where Julia calls `pow_large_int`. See [Powers](#powers). |
| `print` | Julia's `print` of an `Int64` (`print_int`: a `-`, then the decimal magnitude, `push_decimal`), a `Bool` (`print_bool`) and `nothing` (`print_nothing`), a `Char`'s bytes (`print_char`, `char_bytes`: its top byte, then each next one while a byte below it is set, as Julia's `write(io, ::Char)`, #744), as bytes after what an output `Vec` holds (`specs/Print.antt`). A `Float64` (`print_float`): `NaN` whatever its sign, then the sign, then `Inf`, `0.0`, or its shortest digits (`shortest`) laid out as Julia's `writeshortest` does (`layout`): plain while the decimal point is from 3 places left of the first digit to 6 right (`0.0001`, `123456.789`, `100000.0`), and otherwise `d.ddde±x` (`1.0e6`, `1.5e-7`). `push_escape_raw`: Julia's `escape_raw_string`, for a name printed as `var"…"` (a run of backslashes before a `"` or the end doubled, the `"` escaped). Integers of every width (#1645): `print_word`, a word of its width, signed or not, in decimal (`push_decimal_wide`, forty digits of fuel for 128 bits); `show_hex`, `0x` and a hex digit for each four bits, as `show` writes an unsigned word. A `BigInt` (#1450): `print_bigint`, a `-` and then the magnitude in decimal (`push_decimal_nat`, a digit of fuel for each bit). |
| `objectid` | Julia's `objectid` recipe for types and immutable values, the word-level parts (`specs/ObjectId.antt`, #1610), ported from the C at v1.14.0-rc1: `bswap64`, `bitmix` (hashing.h), `int32hash` (hashing.c), `bits_hash` (builtins.c: 1, 2 and 4 bytes through `int32hash`, 1 byte sign-extended as an `int8_t`, 2 not, as `jl_load_unaligned_i16` reads a `uint16_t`; 8 bytes through `int64hash`, others through `memhash`), `typename_hash(lo, name)` (datatype.c:85: from the module's `build_id.lo`, 0 for names `jl_init_types` makes), `typekey_hash`'s steps `key_mix`, `key_finish`, `nonzero` and `VARARG_KEY`, with `typekey_hash` of a parameter list (jltypes.c:2062-2085), `union_key`, `typeegal_key`, `value_key` (`type_hash`'s other cases), `svec_fold` (`hash_svec`), `datatype_oid` (a `DataType` with no cached hash) and `immut_id_`'s cases `immut_empty`, `immut_bits`, `immut_fields`. The types crate folds these over a type. Exact where the build id is 0, Profile where it comes from the build-id table (ADR 0008). |
| `hashing` | Julia's `hash` (`specs/Hashing.antt`, #1543), ported from base/hashing.jl at v1.14.0-rc1 (RFC 09: observable algorithms verbatim): `mix` (`hash_mix`), `hash_uint64` (`hash` of a `UInt64`, and of an `Int64` by its word), `hash_bool`, `hash_bytes` (rapidhash over a byte slice, the `AbstractArray{UInt8}` method) and `hash_integer` (of a sign and a `Nat` magnitude: the magnitude's little-endian bytes, at least one, the sign xored into the seed); across the numeric tower, `hash_float64` (`hash` of a `Float64`), `decompose_float64` and `hash_real` (the generic `hash(x::Real)` on a `decompose` of any size, which `BigInt`, `Rational` and `BigFloat` share, so that equal numbers hash alike; `hash_real_small` for parts of 128 bits). `HASH_SEED` is the seed `hash(x)` uses. `symbol_id` is `objectid` of a `Symbol` from its name's bytes (the hash `jl_symbol` stores: MurmurHash3_x64_128's `memhash`, then `int64hash`, src/symbol.c), which is also its one-argument `hash`; `hash_symbol` is `hash(s, h)` (#1609). The folds of collections (#2040, docs/design/collections.md §5.1): `hash_char`, `hash_string` (the pointer method, the same function as `hash_bytes`), `hash_tuple`, `hash_pair` and `hash_named_tuple` over an `ElemHash` (each element hashed by the caller's rule), and `hash_dict` and `hash_set` over their entries' words, with the seeds `TUPLEHASH_SEED`, `PAIR_SEED`, `HASHA_SEED` and `HASHS_SEED`. `hash` of numbers, characters, strings, symbols and tuples of them is Exact (ADR 0008), so `Dict` order with such keys follows from it. |
| `slot_table` | `Dict`'s open-addressing table (`specs/SlotTable.antt`, #2042, docs/design/collections.md §5.2), transcribed from base/dict.jl at v1.14.0-rc1: a `Table` of slot bytes (0 empty, 0x7f a tombstone, else `0x80` with the hash's top 7 bits), entry handles and Julia's counters (`ndel`, `count`, `age`, `idxfloor`, `maxprobe`, `popcursor`); `hashindex`, `shorthash7`, `tablesz` (`_tablesz`), `find` (`ht_keyindex`), `probe` (`ht_keyindex2_shorthash!`, with its second loop up to `maxallowed`), `rehash` (`rehash!`), `insert` (`setindex!`: growth when `(count + ndel) * 3 > sz * 2`), `delete` and `delete_at` (`_delete!`, which clears the tombstones before an emptied slot), `skip_deleted`, `pop` (`pop!`), `empty` (`empty!`) and `sizehint` (`sizehint!`). Keys enter as their `hash` words; the caller's `EntryHash` and `EntryMatch` give an entry's hash and compare keys. So the slot layout, and with it iteration order, is Julia's for any key whose `hash` is: Exact for numbers, characters, strings, symbols and tuples of them (ADR 0008). |
| `shortest` | `shortest(bits)`: a positive finite `Float64`'s shortest decimal, as Julia's Ryu (`Base.Ryu.reduce_shortest`) gives it: the digits (a `Nat`) and the decimal exponent plus 400 (`specs/Shortest.antt`). An exact search over `Nat`, everything scaled by 2^1077 · 10^400: from 10^309 down, the first power of ten at which the float's floor or ceiling lies in its rounding interval (ends included when the significand is even; lopsided at a binade's first float), the nearer of the two, ties to even. Powers of ten above the interval's top are passed by comparison alone. Printing's digits (#289). |
| `values` | `Value` (`Int(u64)`, an `Int64` as its two's complement word; `Float(f64)`; `Bool`; `Nothing`; `Tuple(Vec<Value>)`, modelled as `specs.tuple (specs.of_list xs)`; `Range(first, last)`, a `UnitRange{Int64}`, its last `first - 1` when empty; `Function(decl, name)`, a function: the declaration of its type, `typeof(f)`, and its name, `===` by the declaration, printed as the name; a name of Base's own source or a user module's is qualified, `Base.tail`, `Main.M.f` (#2353): `fn_qualified` tells it (`fn_in_base` for Base's), `fn_bare` gives the bare name `print` and a `MethodError` write, and `fn_home` the module a method's location names, `Main` for a bare one; `Type(handle, shown)`, a type (#655): its handle, a `TyRef` (#1236): `TyA(h)` in the process's Stage A store, which starts as `types::type_of::seeded`, or `TyG(h, kind, free)` in its open store (a `UnionAll` such as `Vector`, a `TypeVar`, `Tuple{T}`), with its kind (`OpenKind`: `Var`, `Data`, `Union`, `TypeEq`, `All`, as `typeof` answers in 1.14, with `AllEq(t)` for a `UnionAll` equal as a type to Stage A's `t`, #3670) and whether a free variable occurs in it, which `types::gnodes::open_ref` reads off its node when it is made (#2518); and how Julia prints it, boxed so that a `Value` stays small; `===` by the handle (`same_ref`), its `type_of` its kind (`DataType`, `Union`, …, `kind_text`, #1004; an open one's by the kind it carries, `open_kind_text`), made at Stage A by `stage_type(h, shown)` and its `lookup_of` `Core.TypeEgal{shown}` (`Type{shown}` for an open one with a free variable, `TypeVar` for a variable, as rc1 writes them); `Instance(decl, name, fields)`, an immutable struct's instance (#740): its type's declaration, the name Julia prints, and its fields' values as a tuple, the two boxed so that a `Value` stays small, `===` by the declaration and the fields, its `type_of` the name; `Symbol(name)`, a symbol (#740): its name's bytes, boxed, `===` by the name (`same_bytes`), its `type_of` `Symbol`; `Ref(decl, cell, name)`, a mutable struct's instance (#740): its type's declaration, its cell in the process's heap (which holds its fields), and its type's name, `===` by the cell; `Str(bytes)`, a `String` (#744): its bytes, any bytes, boxed, `===` by the bytes (`same_bytes`), its `type_of` `String`, made by `string(bytes)` and read by `str_bytes(v)` outside `base`, so that M8 can move the bytes to its heap (RFC 09); `Char(c)`, a `Char` (#744): its bytes left-aligned in 32 bits, cut at the width `utf8::decode` gives, invalid and overlong ones kept (Julia's layout, never a code point), `===` by the word, its `type_of` `Char`; the integers of every other width (#1645), `UInt8(w)`, `Int8(w)`, `UInt16`, `Int16`, `UInt32`, `Int32` and `UInt64` each as its word, and `Int128(hi, lo)` and `UInt128(hi, lo)` as a word's two halves (`wide`, `halves`: a `u128` would make a `Value` 16-aligned and every `Exception` and `Outcome` 80 bytes, not 64, as `values_stay_small` checks), each modelled as `specs.fixed K w`, `===` by the word, its `type_of` its type's name; `typed` gives an integer value's width, signedness and word, and `of_typed` makes one, cut to its width; `BigInt(x)`, a `BigInt` (#1450): a `bigint::BigInt`, boxed so that a `Value` stays small, modelled as `specs.bigint` of its integer, its `type_of` `BigInt`; rc1's is a mutable object, `===` by address, but `specs.identical` compares two by their integers (the maintainer's decision on #1450, option (B)); `BigFloat(x)`, a `BigFloat` (#1450): a `bigfloat::BigFloat`, boxed, modelled as `specs.bigfloat` of its `Mp`, its `type_of` `BigFloat`, `===` by its contents (`same_mp`: the same precision and value) under the same decision, printed by `print_bigfloat` (numtext's `text_within`), and where rc1 differs it is a known difference), `Undef`, an unset field's slot (#3214, `specs.undef`): only ever in a struct's fields, where `new` given fewer values than fields leaves it; printed `#undef`, `===` to itself, no `type_of` a frame reads (a field read gives `UndefRefError` for it, eval's `read_slot`); `Ptr(decl, offset, (cell, name))`, a `Ptr{T}` (#3380, `specs.ptr`): its type's declaration, its byte offset, and, boxed, the heap cell it points into (none for a pointer into no cell) and its type's name, `===` by type, cell and offset (`handle_code`: 0 for no cell, the cell plus one), its `type_of` the name, with a written `Clone` (proved equal to the original) and `PartialEq` (`==` is `same`, so tests compare floats by their bits), `Exception` (M4's: `DivideError`, `InexactError`, `MethodError(name, arguments)`, `UndefVarError(name, scope)` (`VarScope`: a global of `Main`, a local, #570, a declared global of `Main` with no value, #2525, or a global of a module the program made, `Module(shown, declared)`, #2353), `TypeError`, `StackOverflowError`, `Unsupported` for what M4 doesn't support yet, and `BoundsError` for an index out of range, #378, and `TypeErrorIn(where, context, expected, got)`, Julia's general `TypeError`, each part boxed, #768, and `FieldError(type, field, fields)`, Julia's `FieldError`, its fields empty when the type has none, boxed, #740, and `DomainError(value, message)`, #940, and `StringIndexError(string, index)`, Julia's, for an index inside a character, #1581, and `InexactTo(function, type, value)`, Julia's `InexactError` whose type isn't its function's name (`trunc(UInt32, -1)`), `InvalidCharError(word)` and `CodePointError(u)`, #1643; `ConstructError(name, args)`, a builtin type's `MethodError`, which Julia writes as a constructor's, #1649; `MethodInstance(type, arguments, (candidates, name, hint))`, a call of an instance, or any value that isn't a function or a type (#1801), with no method (`not_callable` gives it where there are no methods to look up), its type as `show` writes it, a closure's name or nothing, and rc1's hint (1 an array's, 2 a number's), boxed, #1661; `ArgumentError(message)`, Julia's `ArgumentError`, #2341; `OverflowError(message)`, Julia's `OverflowError`, #2612; `Thrown(value)`, a value a program threw, `throw(v)`, kept as thrown and boxed, of kind `Thrown`, which `exception_value` gives back (`specs.exception_value`, what `the_exception` will read, #2732, #1637: none yet for Verne's own exceptions, and never for a refusal or `Exhausted`); `UndefRef`, Julia's `UndefRefError`, a read of an unset field, #3214; `SystemError(prefix, errno)`, Julia's `SystemError`, what failed and the error number, #2355; `ForeignUnbound(global, entry)`, a foreign call or global no environment binds, #2083: not Julia's, a refusal of kind `Unsupported` that names the entry, empty for a computed pointer; `Refused(code)`, a refusal of kind `Unsupported` at a site that names itself, #2544: its code, which `tests/refusals/registry.tsv` ties to the issues that lift it, and which the cli prints as `[Rcode]`), (`TypeError` carries the non-`Bool` value, `InexactError` the conversion's name and the value, `BoundsError` the collection and the indices as values (each an integer, or a range of positions, #425), and `MethodError` the function's name and the arguments, #367) with a written `Clone` (proved equal to the original) and `type_name` (its type's name, `specs.type_name`, which the difftest driver and the conformance checker print, #385), `Outcome` (`Ok(value)` or `Thrown(exception)`), each with a `Model` to its spec type; `same`, Julia's `===` (`specs.identical`: a float by its bits, two `BigInt`s by their integers and two `BigFloat`s by their contents, #1450's option (B)); `type_of`, a value's Julia type as Julia writes it (`Tuple{Int64, Float64}`, `UnitRange{Int64}`; `specs.type_of`, #367; a function's `typeof(f)`, but `Colon` for `Colon()`, `function_type`, #2556); `lookup_of`, the type by which a call looks it up, as a `MethodError` lists its arguments' (`specs.lookup_of`, #1004); and `Show` for each, for tests. |

## Specs

| File | What it defines |
|---|---|
| [`Float64.antt`](specs/Float64.antt) | `default_nan`, `quiet`, `julia` and `julia1` (an operation's NaN bits from its operands and IEEE's result), each operation, `is_finite`, the intrinsics with the NaN rules and their class (Profile, Exact), the comparisons (the mixed ones by the algorithm they run, and `exact_int`, an Int64's exact value as a float, against which `proofs/Mixed.antt` proves them), and the conversions (`to_int` in the operations the code uses: in range, and the cast toward zero rounding back to `x`). |
| [`Int64.antt`](specs/Int64.antt) | The `Int64` builtins over words: `is_neg`, `mag`, `of_signed`, the quotient and remainder toward zero, and each builtin. |
| [`Intrinsics.antt`](specs/Intrinsics.antt) | Julia's integer intrinsics over a width `n` (`M`, `H`, `is_neg`, `mag`, `of_signed`, `add_int` … `ashr_int`, `trunc_int`, `zext_int`, `sext_int`) and its methods over `n` and a signedness (`no_quotient`, `rounded`, `div`, `rem`, `fld`, `cld`, `modulo`, `less`, `right`, `shl`, `shr`, `ushr`, `sign`, `magnitude`, `wrap`, `fits`, `convert`). `Int64.antt`'s are these at 64 bits, signed (`proofs/Intrinsics.antt`, by `refl`). Across types (#1645, layer 3): `width`, `operand`, `wider`, `promoted`, `mixed`, `at`, `arith_int`, `arith`, `divs_int`, `mixed_divs`, `divs_signed`, `divs`, `below`, `same`, `lt`, `eq`, `shift_int`, `shift`, `unary`. |
| [`IntPower.antt`](specs/IntPower.antt) | `power` (`x ^ p % 2^64`), `power_message` and `power_error` (`throw_domerr_powbysq`'s `DomainError`), `pow` and `bool_pow` (#940). |
| [`Pow.antt`](specs/Pow.antt) | `fpow`, a transcription of `^(::Float64, ::Integer)` and `pow_body` (`base/special/pow.jl:58-70`, `:126-152` at `v1.14.0-rc1`): `covered` (the range), `loop` with `sq_hi`, `sq_lo`, `odd_hi` and `odd_lo` (one pass), `last_muladd`, `finish`, `inv_lo` and `pow_body`. |
| [`Print.antt`](specs/Print.antt) | `decimal` (with `decimal_go`, the digits by fuel), `print_int`, `print_bool`, `print_nothing`, and for floats `zeros`, `layout` and `print_float`; `escape_raw` (`escape_raw_go`, from a run of backslashes). For every width (#1645): `decimal_wide`, `print_word`, `hex_char`, `hex_digits`, `show_hex`, `show_unsigned`. For a `BigInt` (#1450): `decimal_nat`, `print_big`. |
| [`Shortest.antt`](specs/Shortest.antt) | `field`, `binade`, `significand`, `unit`, `value`, `low_end`, `high_end`, `inside`, `ten`, `at` (the candidate at a power of ten), `search`, `shortest`. |
| [`ObjectId.antt`](specs/ObjectId.antt) | `objectid`'s word-level recipe, transcribed with line numbers: `W32`, `bsw` and `bswap64`, `bitmix`, `w32add`, `int32hash` (`i32h1`-`i32h6`), `sext32`, `bits_hash`, `typename_hash`, `key_mix`, `vararg_key`, `nonzero`, `key_finish`, `key_fold`, `typekey_hash`, `union_key`, `typeegal_key`, `value_key`, `svec_fold`, `datatype_oid`, `immut_empty`, `immut_bits`, `immut_fields`. |
| [`Hashing.antt`](specs/Hashing.antt) | Julia's `hash` on words, transcribed with line numbers: the seed and secrets, `mix`, `mix_linear`, `finalizer` (`fin1`-`fin3`), `hash_uint64`, `hash_bool`; rapidhash's `le` (bytes little-endian), `rounds`, `after_rounds`, `tail_seed`, `finish`, `hash_short`, `hash_long`, `hash_bytes`; `le_bytes`, `bit_len` (`top_set_bit`, through `log2`), `byte_count`, `hash_integer`; floats' fields, `int_word` (a whole float as its word, through `up` and `down`), `hash_float64`, `decompose`; `tz`, `real_pow`, `float_bits` (a value's `Float64` bits, exact), `int_path`, `hash_tail`, `generic`, `unit_den`, `hash_real`; `max_bits` (2^62, a magnitude's bound); symbols (#1609): `wadd`, `wmul`, `rotl`, MurmurHash3's `fmix64`, `mm_k1`, `mm_k2`, `mm_h1`, `mm_h2`, `mm_blocks`, `mm_tail1`, `mm_tail2`, `mm_final` and `memhash`, `int64hash` (`ih1`-`ih7`), `symbol_id` (`hash_symbol` in symbol.c) and `hash_symbol`; the folds of collections (#2040): `char_add` and `hash_char`, `hash_string`, `tuplehash_seed`, `tuple_rest` and `tuple_hash`, `pair_seed` and `pair_hash`, `named_tuple_hash`, `xor_all`, `hasha_seed` and `dict_hash`, `hashs_seed` and `set_hash`. |
| [`SlotTable.antt`](specs/SlotTable.antt) | `Dict`'s table, transcribed from dict.jl with line numbers: the bytes (`deleted`, `filled`), `inc` (`age` wraps), `succ_w`, `at` (slot `j`, 0 past the end), `nxt`, `prv`, `hashindex`, `shorthash7`, `grow` and `tablesz`, `max_slots` (2^40, the largest table), `maxallowed`, the record `Tab` and `fresh`, `kept`, `pack`, `pack_pop`; `find_from` and `find`; `probe2`, `probe1` and `probe`; `place`, `move`, `moves`, `blank` and `rehash`; `put`, `settle`, `added`, `first_put`, `regrow`, `insert_at`, `insert_f`, `tries` and `insert`; `clear_back`, `delete_at`, `delete`; `skip_from`, `skip`, `pop_at`, `pop`, `empty`, `hint_size` and `sizehint`. |
| [`Lib.antt`](specs/Lib.antt) | `Value` and `Values` (a `mutual` pair, since AnTT's data types can't hold a `List Value`: `tuple : Values → Value`, with `of_list` and `to_list`; a float is Rattle's IEEE `Float`, which `f64` is), `size` and `sizes` (a measure for recursion over values), `signed` (the `Int64` a word stands for), `identical` and `identical_all` (`===`, elementwise on tuples), `Exception` and `type_name`, `Outcome` (`OutcomeP A` is facts' `Step Exception A`, #864: `ok` and `thrown` are `done` and `stop` re-exported under the evaluators' names; a Rattle `ghost` import takes them only as `done` and `stop`). `IntKind` (the nine fixed-width integer types other than `Int64`, #1645) with `kind_bits`, `kind_signed`, `kind_code` and `kind_name`, and `Value`'s `fixed k w`; `kind_of`, `of_typed` and `typed`, an integer value as base's `ints` takes it (a width, 1 for `Bool`, a signedness and a word). |

## Powers

`fpow` isn't correctly rounded, since Julia's `x^n` isn't (#917): it is rc1's result, bit for bit. Julia
writes three `muladd`s there and lets the compiler choose, site by site, whether each rounds once
(fused) or twice. The spec pins each to rc1's choice, measured on 10^6 inputs (RFC 08's fusion map, #929):

| Site in `pow.jl` | rc1 | Here | Results of the 10^6 that move if flipped |
|---|---|---|---|
| `err`, in the loop (`:140`) | either | `ffma` | 0 |
| `err`, after the loop (`:149`) | either | `ffma` | 0 |
| the final one (`:151`) | unfused | `last_muladd` | 128,078 |

Verne copies rc1 at the final one too ([ADR 0008](../../../adr/0008-fidelity-contract/README.md),
decision 4), though #917 proposes that Julia fuse it. `last_muladd` is one line in `specs/Pow.antt` and
the same line in `src/pow.rt`: `ffma x y err` in both would fuse it. A new Julia version may choose
differently, so rerun the sweep (below) at each bump.

`fpow`'s NaNs are rc1's to the bit, though `ffma` of several NaN operands is Any (`specs/Float64.antt`)
and the loop does meet it when `x` is a NaN. What `ffma` gives reaches the result only through `err`,
which `finish` uses only when it is finite; any NaN on the way makes `err` a NaN, whatever its payload.
The result is then `x * y`, and `x` and `y` come from `fmul` and `fdiv` alone.

Not here: `x^n` outside the range (`pow_large_int`), `x^y` for a `Float64` `y`, and a literal exponent,
which Julia lowers to `literal_pow` (`x^-1` is then `inv(x)`, not `fpow(x, -1)`).

## Lemmas

[`lemmas/Elements.antt`](lemmas/Elements.antt), exported as `Rattle.base.specs.Lemmas.Elements` for
the crates built on base: `element_is_smaller` (an element of a tuple is smaller than the tuple, by
`size`), which ends recursion over a tuple's elements (eval's `print_value`).

[`lemmas/ReadsBack.antt`](lemmas/ReadsBack.antt), exported as `Rattle.base.specs.Lemmas.ReadsBack`
(#322): `shortest-in-interval` (the shortest digits are inside the float's rounding interval) and
`reads-back` (a value `num / den` inside a positive finite float's interval has `round binary64 false
num den ≡ of_bits binary64 b`), with `near-rounds` (rounding to nearest, ties to even, of a quotient
within half a unit) and the cases of the bits (`bits-normal`, `bits-edge` at the bottom of a binade,
`bits-low` for the first binade and the subnormals). eval's `prints-back` builds on it.

[`lemmas/SlotMap.antt`](lemmas/SlotMap.antt), exported as `Rattle.base.specs.Lemmas.SlotMap` for
`Dict` (#2160): what `specs/SlotTable.antt`'s table means as a collection. Slots round the table, `pos`
and `dist` (with `pos-zero`, `pos-dist`, `nxt-pos`); `find-sound` (a found slot is full and its entry
passes the test) and, in a well-formed table, `find-complete` (a full slot whose entry passes the test
and has the hash is found), from `find_from-sound` and `find_from-reach`. `Wf hs t`, the table's
invariant: an entry for each slot, at most `max_slots` slots, `count` the full slots (`nfull`),
`idxfloor` in range with no full slot below it, and each full slot `placed` (its byte is its entry's
short hash, it is at most `maxprobe` steps from its `home` slot, and no slot on the way is empty);
`fresh-wf`, `empty-wf`. Iteration: `fulls` (the full slots in order), `skip_from-fulls`, `fulls-head`,
`fulls-rising` (each slot once), `fulls-sound`, `fulls-complete`; `walk` (`skip_deleted` from a slot,
then from the slot after each slot met), `walk-all` (from slot 1 it meets `fulls`) and `walk-floor`
(from `idxfloor` too, in a well-formed table).

[`lemmas/SlotRehash.antt`](lemmas/SlotRehash.antt), exported as `Rattle.base.specs.Lemmas.SlotRehash`
(#2160, part 2): `rehash-wf` (a `rehash` into a table with room for every entry keeps `Wf`) and
`rehash-holds` (it keeps exactly the entries `holds` finds in full slots). On the way: `fill-placed`
(an entry written into a slot that isn't full, with its short hash, reached from its home slot over
slots that aren't empty, leaves every full slot placed), `place-finds` (`place` stops at the first
empty slot), `Moving` (the table `rehash` fills: no tombstones, `count` the full slots, each placed)
with `blank-moving`, `fill-moving`, `moved-moving`, `move-moving` and `moves-moving`, and the entries'
side, `moved-holds`, `move-holds-at`, `moves-holds` (`held_in`: the old slots' entries); slot helpers
`pos-range`, `dist-pos`, `pos-before`, `at-set-same`, `at-set-ne`, `keep-nonzero`, `nfull-set`,
`nfull-le`, `nfull-lt`, `cnt` and `cnt-all`, `tablesz-ge`.

[`lemmas/SlotInsert.antt`](lemmas/SlotInsert.antt), exported as `Rattle.base.specs.Lemmas.SlotInsert`
(#2160, part 3): `insert-law` (and `insert-ok`, for any number of tries): `insert` of an entry whose
hash is the key's into a well-formed table gives a well-formed table, and `ins_ok` says what it holds.
With `Added`, the old entries and the new one, and no entry held before passed the test with the hash
(`plus`, `absent`). With `Existing x`, the same entries (`same`), `x` among them, passing the test.
`probe`'s answers: `probe-free` (`free_at`: a slot that isn't full, reached from the key's home slot
within the new `maxprobe` over slots that aren't empty, from `probe1-free`, `probe2-free` and
`empty-case`), `probe-absent` (after a free answer no full slot holds the key, by `probe1-find` and
`find-complete`), `probe-found`. `put-wf`, `put-holds`, `wf-raise`, `settle-wf` (with `grown-room`
and `tablesz-ge-x`), `rehash-size`, and the branches `ins-at`, `ins-full`, `ins-free-settle`,
`ins-first`.

[`lemmas/SlotDelete.antt`](lemmas/SlotDelete.antt), exported as `Rattle.base.specs.Lemmas.SlotDelete`
(#2160, part 4): `delete-at-law`: `delete_at` of a full slot `j` of a well-formed table gives a
well-formed table that holds exactly the entries of the other full slots (`holds_but`), whether it
leaves a tombstone (`drop-tomb`) or empties the run back from `j` (`drop-clear`: `Cleared` and
`clear-back-inv` say what `clear_back` empties, and `run-blocked` that no probe's way to a full slot
runs into it). `delete-law` (well-formed, holds only what it held) and `delete-gone` (with the key in
the table once, `once`, `find` misses it after). `pop-law`: the entry of a full slot, and the table
without it (`popped`), with `wf-floor` for the moved `idxfloor`; `pop-none`: `pop` gives nothing only
when the table is empty (`floor-empty`). `sizehint-law`: with the count at most `maxv`, the table it
gives is well-formed and holds the same entries (`hint-room`, by `tablesz-min`). Helpers:
`skip-from-law`, `skip-law`, `nxt-prv`, `prv-range`, `nxt-range`, `nxt-ne`, `nfull-same`,
`nfull-drop`, `nfull-zero`, `drop-wf`, `drop-holds`, `grow-min`. Not proved: that `ndel` counts the
tombstones exactly (`Wf` doesn't track it).

## How it is checked

- **Proofs:** `same` returns exactly `specs.identical`. Two planted bugs were refused when it was
  written (floats compared with `==`, which gets NaN and `-0.0` wrong; `nothing` not itself), and
  four for tuples (#378: the first element skipped, a shorter second tuple not checked, a clone
  dropping an element, and a false lemma on lengths). Recursion over a tuple's elements (`same`,
  `clone`, `drop`, `show_value`) ends by `size` (`proofs/Values.antt`). `==`'s laws (symmetric and
  transitive, `proofs/Impls.antt`) are proved by mutual induction in
  [`lemmas/Identical.antt`](lemmas/Identical.antt), exported as `Rattle.base.specs.Lemmas.Identical`,
  with reflexivity, for eval's partitions (#4337).
- **The differential test:** [`tools/typescript/src/difftest.ts`](../../../tools/typescript/src/difftest.ts) `base` runs each `Int64`
  builtin through [`driver`](driver) on edge words and shift counts (small, around 64, negative),
  against Julia's `Int64` ([`tools/julia/difftest/base.jl`](../../../tools/julia/difftest/base.jl)), with
  regressions at `typemin ÷ -1`, zero divisors, the signs of `fld`, `cld` and `mod`, and large shifts.
  The float operations are compared bit for bit, on zeros, infinities, quiet and signalling NaNs
  with payloads and either sign, subnormals and the extremes. Seven planted bugs in `int64`, and five
  in `float64`, were refused by their proofs when they were written.
- **Every width (#1645):** `word`'s generic functions are proved once over any `Word`, and each instance's
  methods at its own width, all by the default tactic. `difftest base` runs the `x` operations on each of the
  ten types against Julia (`xOP kind a b count`: wrapping arithmetic, `div`, `rem`, `mod`, `fld`, `cld`, `<`,
  `==`, the shifts by a signed count, `xconv` for `convert` and `xwrap` for `rem(x, T)`), with regressions at
  typemin ÷ -1 for each signed width, shifts at and past the width, and each type's conversion edges.
  `word/tests.rt` proves edges at build and checks that the `u64` instance read as signed is `int64`'s.
- **Mixed comparisons, exactly (#301):** `proofs/Mixed.antt` proves the algorithm's specs equal to
  IEEE's comparisons with the integer's exact value: for every word `w < 2^64` and every `x` of
  binary64, `int_lt_float w x ≡ lt (exact_int w) x`, `float_lt_int x w ≡ lt x (exact_int w)` and
  `int_eq_float w x ≡ eq (exact_int w) x`. The way: `lt` and `eq` depend only on values (`lt-value`,
  from `below` being unchanged when both sides are scaled); `of_int` of `x` cut toward zero is exact
  (`trunc-value`: `round_whole` when small, `round_exact` when `x` is whole); and the whole part
  `q`, with `q * D ≤ N < q * D + D`, decides the rest (`core-lt`, `core-gt`, `core-eq`). Thirteen
  planted false conclusions and spec bugs were refused (`le` for `lt` at `2^63` among them).
- **Powers (#940):** `power` is proved to be `x ^ p % 2^64` (`proofs/IntPower.antt`: each round keeps
  `y * b ^ k` mod 2^64, `round-odd` and `round-even`), and `DomainError`'s message to be the spec's text.
  `ipow`, `bpow` and `powmsg` (the message) are compared with Julia's `^` called with values.
- **Hashing (#1543):** each function of `hashing` is proved to compute its transcription of hashing.jl
  (`proofs/Hashing.antt`: a byte read from the top down, `le-down`; `Nat::bit_length`'s contract has one
  answer, `bit_len-of`). Two planted bugs were refused (a secret swapped in `tail_seed`'s second mix, bytes
  read in the wrong order). `hashu`, `hashi`, `hashb`, `hashint` (through Julia's `Int64` and `BigInt`
  methods of `hash_integer`) and `hashbytes` (at each of rapidhash's length edges) agree with Julia on
  20,000 cases and 14 regressions; `src/hashing/tests.rt` checks values Julia printed. The numeric tower:
  `hashf`, `decf`, `hashdec` (the generic method on a float's `decompose`, which must equal the float's
  own), `hashrat` (Julia's specialized `Rational{Int64}` method, and `Rational{BigInt}`'s), `hashreal` (any
  `decompose`, powers at each path's edges) and `hashbf` agree with Julia on 40,000 cases over two seeds
  and 9 more regressions; a test checks 2,000 random words three ways (an `Int64` as a `BigInt`, a float's
  `decompose`, `Float64(n)` of an exact `n`).
  Symbols (#1609): `memhash`, `int64hash`, `symbol_id` and `hash_symbol` are proved against their
  transcriptions of symbol.c, hashing.c and MurmurHash3.c by the default tactic, with `mm_body`'s loop
  invariant; three planted bugs were refused (a constant of the body, a rotation in `mm_k2`, a shift in
  `int64hash`). `hashsym` (`objectid` and `hash(s, h)`) agrees with Julia on 22,000 names over two seeds
  (empty, ASCII, UTF-8 and any bytes but NUL, at MurmurHash3's block edges) and 8 regressions.
  The folds of collections (#2040): `hash_char`, `hash_string`, `hash_tuple`, `hash_pair`,
  `hash_named_tuple`, `hash_dict` and `hash_set` are proved against their transcriptions by the default
  tactic (`hash_tuple`'s loop through `tuple_rest`). `hashchar` (valid encodings and any 32 bits),
  `hashstr` (rapidhash's length edges, through Julia's pointer method), `hashtup` (up to 40 `Int64`s,
  past Julia's 32-element loop), `hashpair` (`Int64 => Float64`), `hashset` and `hashdict` (keys that
  repeat) agree with Julia on 40,000 cases over two seeds and 9 regressions; `src/hashing/tests.rt`
  checks values rc1 printed, `(1, 2.5, :a, 'c', "s")` and `(a = 1, b = 2)` among them.
- **Slot table (#2042):** each function of `slot_table` is proved to compute its transcription of dict.jl
  (`proofs/SlotTable.antt`: `grow-stop`, `probe1-empty`, `probe1-hit`, `moves-step` and `moves-advance`),
  with the loop invariants of `tablesz`, `find`, `probe2`, `probe`, `place`, `rehash`, `insert`,
  `clear_back` and `skip_deleted`; growth and retries are bounded (64 tries, tables of at most 2^40 slots),
  so each function ends. `dict` builds a `Dict{Int64,Int}` or `Dict{String,Int}` through up to 240
  insertions, deletions, `sizehint!`s (growing and shrinking), `pop!`s and `empty!`s, and compares the slot
  bytes, the keys in slot order and the counters with Julia's: 40,000 cases over two seeds and 8
  regressions agree; `src/slot_table/tests.rt` checks the layout rc1 printed for the keys 0 to 11, two
  deletions and a `pop!`. Not yet proved: that the table is a finite map (a key found after its insertion,
  absent after its deletion) and that iteration meets each key once; the difftest checks both on its cases.
- **objectid (#1610):** each function of `objectid` is proved to compute its transcription of the C
  (`proofs/ObjectId.antt`: `le_start` reads from the top byte down, `le-down0`), by the default tactic
  and the loop invariants of `bswap64`, `le_start` and the two folds; three planted bugs were refused
  (`typename_hash`'s constant, a shift in `int32hash`, `bswap64`'s byte mask). `src/objectid/tests.rt`
  checks `objectid` of types with no parameters (names `jl_init_types` makes, from build id 0, and
  three Core declares, from Core's), and of `1`, `-7`, `true`, `Int8(-1)` and `nothing`, against
  values rc1 printed. The oracle, `tools/typescript/src/typehash_model.ts`, recomputes all 89 values of two
  recorded rc1 runs.
- **Shortest digits:** `fshort` against Julia's `Base.Ryu.reduce_shortest` agrees on 60,000 floats over three seeds (zeros, subnormals, extremes, NaN payloads skipped) and 20 regressions (2^53 and its neighbours, 1e21 to 1e23, a binade's first float). Seven planted bugs in `shortest` were refused (ties, the lopsided interval, the even ends, the search's start, the skip's guard and its bound).
- **Remainders:** `frem` and `fround` against Julia's `rem` and `round` agree on 40,000 cases and 18 regressions (signed zeros, subnormals, 1e308 rem 1e-308, ties); three planted bugs in `frem` and `fmod` were refused.
- **The intrinsics (#1539):** `fround` (as `frint`), `fsqrt`, `fabs`, `fceil`, `ffloor`, `ftrunc`, `copysign`, `fptosi`, `fptrunc`, `to_word` and `of_word` against `Core.Intrinsics`' functions, compiled, agree on 60,000 cases over three seeds and 36 regressions: NaN payloads of either sign and kind, signed zeros, subnormals, ties and steps either side of whole numbers and halves up to 2^54, fptosi's range ends, and Float32's halfway points, subnormals, overflow and NaN payloads. Each is specified on bits against RattleIeee (`sqrt`, `to_whole`, `rounded binary32`); the host's floor, ceil, trunc, round-to-even and square root give the value, never a NaN's bits.
- **fma (#1539):** `proofs/Fma.antt` proves the exact `Nat` sum to be RattleIeee's `mul_add`: a finite float's value is its pattern's magnitude at 2^-1074 (`bits-value`), IEEE's `round` and `sum` depend only on the ratio they are given (`round-scale`, `sum-scale`), and so `mul_add` of three values is `sum` of the product and the scaled addend over 2^2148 (`mul_add-value`). `ffma`, `fmuladd` and `ftwomul` (`fma(x, y, -(x * y))`, the product's rounding error) against `fma_float` and `muladd_float`, compiled, agree on 90,000 cases over three seeds and 20 regressions: operands near 1 (cancellation), near 2^-511 (subnormal products) and near 2^511 (overflow), NaN payloads, signed zeros, `Inf * 0 + 1` and `1e300 * 1e300 - Inf`. Several NaN operands are Any (which of two NaN factors `vfmadd` gives depends on LLVM's register assignment); the spec gives the first, as the oracle's context does.
- **Powers (#793):** the code is proved equal to the transcription; that the transcription is rc1's `x^n` is
  tested. The sweep of 10^6 inputs against rc1, exponents over the whole covered range, NaNs,
  infinities and subnormals among them, takes about a quarter of an hour, since each `ffma` is exact on
  `Nat`s (presubmit runs a small sample):
  `bun tools/typescript/src/difftest.ts base --only fpow --fuzz 1000000 --seed 793 --chunk 20000`.
  `src/pow/tests.rt` has 44 of RFC 08's inputs with rc1's bits, the range's ends, and #793's two
  last-digit cases. Twenty-two planted bugs were refused while `fpow` stood on an `ffma` of its own: that
  `ffma`'s NaN rule, `is_finite`'s bound, each `muladd` site and `two_mul`'s `fma`, the special
  exponents, `inv`'s low part, the final zero test, the loop's test and parity, and the range's two
  ends. It now stands on #1539's, whose spec is the same.
- **Printing floats:** `printf` against Julia's `string(x)` agrees on 60,000 floats over three seeds (any pattern, and values from 10^-6 to 10^8 where the layout changes) and 18 regressions. Five planted bugs in the layout were refused.
- **Tests:** `src/int_power/tests.rt`: powers that wrap, those of 1, -1, 0 and `Bool`s, and the whole
  message, typemin's too. `src/values/tests.rt`: `same` on NaN, `±0.0`, mixed types, and tuples (element by
  element, lengths, floats at any depth, a tuple against other values); a clone is the same value;
  `Show` of each value and outcome.

## Pitfalls

- **A NaN from `MaybeNan` arithmetic has unspecified bits** (Rattle's model forgets them). Julia's
  `===` and `reinterpret` see the bits, so `float64` makes them itself: never read the bits of a
  NaN that arithmetic gave.

- **`===` is by bits for floats.** `==` is IEEE equality, under which a NaN isn't itself and
  `0.0 == -0.0`; Julia's `===` (and so `same`) is the reverse on both.
- **A type that recurs under a model gets no derived `Clone` or `PartialEq`** (Rattle's rule), so
  `Value`'s are written; `Drop` still derives, and needs `values-Value-impl-Drop-drop-size`. A
  trait method's measure can't be stated over the spec's type, so `Show` calls `show_value`, a free
  function whose measure is `size`.
