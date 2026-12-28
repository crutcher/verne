# A foreign call with a bits argument (#2479): `GC.enable`'s (`gcutils.jl:149`), whose `Bool` rc2's lowering
# passes through Base's `cconvert` and `unsafe_convert`. Verne doesn't hold them yet (dispatch gives up on
# their `::Type{T}` signatures, #3398), so the call refuses there (with no code yet), before it reaches the binding, which
# doesn't bind `jl_gc_enable` yet either (#2483).
# Lifted by: #3398, #2483
println(1)
println(ccall(:jl_gc_enable, Int32, (Int32,), true))
