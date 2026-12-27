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
