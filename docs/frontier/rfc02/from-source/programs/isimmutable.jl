# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0229 is one program asking for isimmutable.
# which on the original calls selected deprecated.jl:421.

# base/runtime_internals.jl:840
# In Main, @_total_meta → Base.@_total_meta.
ismutable(@nospecialize(x)) = (Base.@_total_meta; (typeof(x).name::Core.TypeName).flags & 0x2 == 0x2)

# base/deprecated.jl:421
isimmutable(@nospecialize(x)) = !ismutable(x)

# Calls
println(isimmutable(0))
println(isimmutable(1))
println(isimmutable(-1))
println(isimmutable(2))
println(isimmutable(-7))
println(isimmutable(42))
println(isimmutable(typemin(Int)))
println(isimmutable(typemax(Int)))
