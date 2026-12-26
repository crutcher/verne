# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0697 is one program asking for ismutable.
# which on the original calls selected runtime_internals.jl:840.

# base/runtime_internals.jl:840
# In Main, @_total_meta → Base.@_total_meta.
ismutable(@nospecialize(x)) = (Base.@_total_meta; (typeof(x).name::Core.TypeName).flags & 0x2 == 0x2)

# Calls
println(ismutable(0))
println(ismutable(1))
println(ismutable(-1))
println(ismutable(2))
println(ismutable(-7))
println(ismutable(42))
println(ismutable(typemin(Int)))
println(ismutable(typemax(Int)))
