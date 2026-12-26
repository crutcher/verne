# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0023 is one program asking for checkindex.
# which on the original calls selected abstractarray.jl:751.

# base/abstractarray.jl:751
checkindex(::Type{Bool}, inds::AbstractUnitRange, i::Real) = (first(inds) <= i) & (i <= last(inds))

# Calls
println(checkindex(Bool, 1:3, 1))
println(checkindex(Bool, 1:3, 3))
println(checkindex(Bool, 1:3, 4))
println(checkindex(Bool, 1:0, 0))
println(checkindex(Bool, -2:2, 0))
