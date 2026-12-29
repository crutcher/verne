# The small prelude (#2065): the reference Julia's own text, each block pinned to its lines by the `#@` line
# above it. Checked by tools/typescript/src/prelude.ts --check; see ../README.md. `unsafe_load` through a
# pointer into a heap cell (#3380): `pointerref` is eval's. `unsafe_store!` (pointer.jl:178) waits on a
# method with a default argument and a `where` clause (#3539).

#@ base/pointer.jl:151-151
unsafe_load(p::Ptr, i::Integer=1) = pointerref(p, Int(i), 1)
