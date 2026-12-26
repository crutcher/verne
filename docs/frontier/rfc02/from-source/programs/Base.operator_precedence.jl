# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0738 is one program asking for Base.operator_precedence.
# which on the original calls selected show.jl:1705.

# base/ctypes.jl:35
const Cint = Int32

# base/show.jl:1705
operator_precedence(s::Symbol) = Int(ccall(:jl_operator_precedence, Cint, (Cstring,), s))

# Calls
println(operator_precedence(:x))
println(operator_precedence(:+))
println(operator_precedence(:!))
println(operator_precedence(:*))
println(operator_precedence(:sin))
println(operator_precedence(:in))
