# A foreign call with a bits argument (#2479): `GC.enable`'s (`gcutils.jl:149`), whose `Bool` rc2's lowering
# passes through Base's `cconvert` and `unsafe_convert` (`essentials.jl:739`, `:742`, in the prelude). The
# prelude holds only some of rc2's methods of each, and by heads alone rc2's `cconvert(::Type{<:Ptr}, x)`
# may take `(Int32, true)`, so the call refuses there (R1584, #3455). Past that it reaches the binding,
# which doesn't bind `jl_gc_enable` yet (#2483).
# Lifted by: #3455, #2483
println(1)
println(ccall(:jl_gc_enable, Int32, (Int32,), true))
