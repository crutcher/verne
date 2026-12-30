# A foreign call with a bits argument (#2479): `GC.enable`'s (`gcutils.jl:149`), whose `Bool` rc2's lowering
# passes through Base's `cconvert` and `unsafe_convert` (`essentials.jl:739`, `:742`, in the prelude). rc2's
# methods of them that the prelude lacks, `cconvert(::Type{<:Ptr}, x)` among them, don't take `Int32` (#3455),
# so the call reaches the binding, which doesn't bind `jl_gc_enable` yet (#2483).
# Lifted by: #2483
println(1)
println(ccall(:jl_gc_enable, Int32, (Int32,), true))
