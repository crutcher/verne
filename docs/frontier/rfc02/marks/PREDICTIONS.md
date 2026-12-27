# Predictions, made before any attempt

Which of the 33 marks that promise "never throws" and take an `Any` or a `Type` are false on
1.14.0-rc2? Written from the names, the signatures and what I remember of Base, before opening the
bodies in rc2 and before running anything. The number is how likely I think it is that the mark is
false for some argument the signature allows. "Expected false" means 50 or more.

**Known false already** (not counted as predictions): `merge_types`, `_has_ancestor_typename`,
`typeintersect`, `morespecific`, `_compute_eltype`, `__safe_setindex!(::Vector{Any}, …)`,
`__unsafe_string!(_, ::Symbol, _)`.

| Mark | False? | Why |
|---|---|---|
| `typejoin(Any, Any)` | 90 | long code over the fields of types; a value that isn't a type, or a type with free variables, will reach a field it doesn't have |
| `__unsafe_string!(Any, ::String, ::Integer)` | 95 | the sister of a known one: it calls the buffer's own `pointer` |
| `init_hamt(Any, Any, Any, Any)` | 90 | it builds a node for key and value of the given types, so it converts; a wrong key or an own `convert` throws |
| `log_proc1`, `Float64` | 70 | a table read without a bounds check, with an index made from an argument; an argument that the caller never passes gives an index outside |
| `log_proc1`, `Float32` | 70 | the same |
| `isbitstype` | 60 | not by an error: the answer changes. While a type is being defined its flags aren't set yet; a call at that time is folded and stays wrong |
| `issingletontype` | 60 | the same, and the layout may not be there |
| `datatype_ismutationfree` | 50 | the same |
| `datatype_isidentityfree` | 50 | the same |
| `datatype_hashiddenfields` | 50 | the same |
| `allocatedinline` | 50 | the same |
| `objectid` | 50 | not by an error: for a mutable object it's the address, and a folded answer that is stored in a package's image is wrong in the next session |
| `==(Type, Type)` | 50 | the C code for subtyping substitutes into types and can throw, as #1148 did on rc1 |
| `argument_datatype` | 35 | in 1.14 `Type{T}` is no `DataType` any more, and the result is asserted to be one |
| `argument_datatypename` | 25 | the same |
| `_typeof_captured_variable` | 15 | it makes a `Type{t}`, which checks what `t` is |
| `supertype(DataType)` | 15 | the field isn't set while the type is being defined, but a program hardly gets hold of the type so early |
| `_jl_type_hash` | 10 | C, made for any type |
| `_fieldindex_nothrow` | 5 | made not to throw, and tried in the trial |
| `ismutable`, `ismutabletype`, `isstructtype`, `isprimitivetype`, `isabstracttype`, `isconcretetype`, `isdispatchtuple` | 5 each | they unwrap, ask whether it's a `DataType`, and read a flag that is set when the type is made |

Expected false: 13 of 26.

# Second prediction: by the rule, for the other marks

Written after the 33 marks above were tried, and before any of the marks below was. The rule
(`rule.jl`, its output in `out/1.14.0-rc2/RULE.tsv`) was made from what the 33 showed, so only the
marks below test it.

**The rule.** A mark on a function is suspect when the promise relies on a call to a public function
which a program can extend for a type of its own: `getproperty(::Type{Mine}, name)`,
`convert(Mine, x)`, `pointer(::Mine, i)`. The mark stays when the method is added. That the compiler
derives the same effect without the mark is no defence, because it does so in Base's own world.
Suspect too, for "no error": an assertion or a type application on a value which the signature
doesn't guarantee.

It says `extensible` for these marks outside the 33. Expected, by the rule and by what each promises:

| Marks | Expected | Why |
|---|---|---|
| `fieldcount`, `fieldtypes`, `isconst` (2), `isfieldatomic` (2), the 8 readers of a layout (`datatype_alignment` … `datatype_layoutsize`) | false, reachable | they read `T.name`, `T.layout` … by `getproperty`; a method for one's own type that has an effect, or answers by a state, is folded away |
| `array_subpadding`, `struct_subpadding`, `packedsize`, `has_bit_padding` | false, reachable | through `fieldcount` and `datatype_*`; by `reinterpret` |
| `supertype(::UnionAll)`, `unwrap_unionall`, `rewrap_unionall` (2), `typesplit`, `typejoin` (2), `typejoin_union_tuple`, `tailjoin` | false, reachable | the same, by `.body` and `.var` of a parametric type of one's own, or by `.super` |
| `_front_type`, `tuple_type_tail`, `tuple_type_cons`, `parameter_upper_bound`, `isvatuple` | false | the same, by `.parameters`; for a tuple type or a deprecated function, so far from a usual program |
| `getindex(T, vals...)` | false, reachable | known, #2890 |
| `lessrational` | false, reachable | known, #2889 |
| `KeyValue.set(dict, key, val)` without types, `HAMT` from a pair | false, reachable | `convert` to the key's or value's type is the program's |
| `KeyValue.set(dict, key)` , `KeyValue.set(dict, key::K, val::V)`, `KeyValue.set(dict, key::K)` | not false | the `convert` there is to types of Base |
| `hash_bytes` (3), `memcpy`, `memmove`, `memset`, `memcmp`, `unsafe_copyto!` | false by the text only | "ends always": an endless `iterate`, `length` or `convert` of one's own; a loop doesn't show |
| `merge_fallback`, `diff_types`, `diff_fallback` | not false | the open call is `setindex!` on Base's own `Vector{Any}` |
| `two_mul`, `fma` | not false | only for Base's own floats |
| `_growbeg!`, `_growend!`, `_growat!`, `_insert!`, `path` | not false | they promise only no undefined behaviour, and the open call is on an error's way or can't touch the bounds |
| `chomp` | not false | only for `String` and `SubString{String}` |

And of the marks where the rule says something else, none is false in a way that a program can reach.

# Third prediction: what repairs the 68 false rows

Written before any change to Julia. The repairs: (a) delete the mark; (b) `getfield(T, :name)` for
`T.name` everywhere, and keep the mark; (c) both together; (d) neither, the row needs something else.
"Repairs" means that the program gives the right answer, compiled and interpreted. "Without a loss"
means that inference finds every promised effect by itself, for all argument types of the signature.

| Rows | Which | (a) alone | (b) alone | Mark can go after (b) |
|---|---|---|---|---|
| 21 | `ismutable`, `ismutabletype`, `datatype_hashiddenfields`, `isstructtype`, `isprimitivetype`, `isbitstype`, `isdispatchtuple`, `datatype_ismutationfree`, `datatype_isidentityfree`, `isconcretetype`, `isabstracttype`, `supertype(::DataType)`, `typejoin` of three and more (2), `typesplit`, `rewrap_unionall` (2), `isconst` and `isfieldatomic` by name, `ispacked`, `datatype_pointerfree` | no: the lost error comes back, but `ismutable(Circle())` still throws | yes | yes |
| 28 | the other rows that are false only by `getproperty`: the readers of a layout, `fieldcount`, `fieldtypes`, `typejoin(a, b)`, `issingletontype`, the paddings, the tuple functions, `unwrap_unionall`, `supertype(::UnionAll)` and so on | no | yes | no: a loop, a read through a pointer or an open call is in the way |
| 2 | `_has_ancestor_typename`, `_compute_eltype` | no | only that part; the assertion still throws | no |
| 17 | not by `getproperty`: `merge_types`, `typeintersect`, `morespecific`, `fieldoffset`, `getindex(T, vals...)`, `rationalize`, `lessrational`, `init_hamt`, `HAMT`, `KeyValue.set`, `__unsafe_string!` (2), `__safe_setindex!`, `__safe_getindex`, `log_proc1` (2), `hash_bytes` | with a loss, so (d): a weaker mark or another body | no | no |

So (b) repairs 49 of 68, and of these the mark can go in 21. Neither repairs 19.

**Marks that can go, false or not:** about 26 of the 183 marked methods: the 21, and `unsafe_codepoint`,
`rand_uniform_max_int32`, `fullname`, `pow_body(x, n::Integer)` or its like, one `hash_bytes`.
`__safe_getindex` can go too, and stays unsafe, since the compiler believes `getfield(t, i, false)`.

**Costs:** no effect lost in more than 1 of 100 of the methods' compiled signatures, and those with
an argument that is known only as `Any`, where a chain of calls becomes too long to follow. System
image and loading time the same within 1 of 100. Invalidations by one `getproperty(::Type{Mine}, ::Symbol)`:
from more than 1,000 methods to less than a tenth of that by (b); the second commit changes nothing there.

**Tests:** nothing new fails.

**Outside `base/`:** `Compiler/` is clean of the `getproperty` kind, since its own `getproperty` is
`getfield`. In `stdlib/` fewer than 10 suspects.

## What came of the third prediction

`getfield` for `T.name` repaired the 49 rows as expected, and invalidations fell from 6,305 code instances
to 0. Only 15 marks can go, not 26: a recursive function had proved itself by its own mark (5), and 7
functions lose `:nothrow` where inference knows the argument better than by its declared type. The scripts are
in `repair/`: `free.jl` and `narrow.jl` find these two cases.
