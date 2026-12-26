# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0469 is one program asking for Base.Meta.isunaryoperator.
# which on the original calls selected meta.jl:86.

# base/ctypes.jl:35
const Cint = Int32

# base/meta.jl:86
isunaryoperator(s::Symbol) = ccall(:jl_is_unary_operator, Cint, (Cstring,), s) != 0

# Calls
println(isunaryoperator(:x))
println(isunaryoperator(:+))
println(isunaryoperator(:!))
println(isunaryoperator(:*))
println(isunaryoperator(:sin))
println(isunaryoperator(:in))
