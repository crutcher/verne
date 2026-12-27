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
