# The small prelude (#2065): the reference Julia's own text, each block pinned to its lines by the `#@` line
# above it. Checked by tools/typescript/src/prelude.ts --check; see ../README.md. `unsafe_load` through a
# pointer into a heap cell (#3380): `pointerref` is eval's. `C_NULL` is the null pointer, which every
# evaluator makes without the binding (#3380 K3). Held back:
# - the `convert`s (:23-30): a method of `convert` here makes it a partial function, and its unheld
#   `convert(::Type{Union{}}, x...)` (essentials.jl:474) is a Vararg signature, which
#   tools/julia/prelude_methods.jl's table can't hold;
# - `isequal` (:307): the host's `isequal` answers first and refuses a pointer, so the method is never reached;
# - `isless`, `==`, `<`, `+`, `-`, `unsigned` and `signed` (:308-320): they call `UInt(p)`, `Int(p)` or
#   `y % UInt`, and boot.jl:1189-1195's constructors of a builtin type are refused (R1513, #2910);
# - `-%` (:312-313), which is not held, and `unsafe_store!` (:178), which waits on a method with a default
#   argument and a `where` clause (#3539).
# essentials.jl:741's `cconvert` and :743-744's `unsafe_convert` for a `Ptr` wait too: with them, dispatch
# can't decide a call of either (R1580), and the prelude stops before its end.

#@ base/pointer.jl:18-18
const C_NULL = bitcast(Ptr{Cvoid}, 0)

#@ base/pointer.jl:151-151
unsafe_load(p::Ptr, i::Integer=1) = pointerref(p, Int(i), 1)
