# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0470 is one program asking for Base.Meta.isbinaryoperator.
# which on the original calls selected meta.jl:101.

# base/ctypes.jl:35
const Cint = Int32

# base/meta.jl:60
_isoperator(s) = ccall(:jl_is_operator, Cint, (Cstring,), s) != 0

# base/meta.jl:86-87
isunaryoperator(s::Symbol) = ccall(:jl_is_unary_operator, Cint, (Cstring,), s) != 0
is_unary_and_binary_operator(s::Symbol) = ccall(:jl_is_unary_and_binary_operator, Cint, (Cstring,), s) != 0

# base/meta.jl:101-104
function isbinaryoperator(s::Symbol)
    return _isoperator(s) && (!isunaryoperator(s) || is_unary_and_binary_operator(s)) &&
        s !== Symbol("'")
end

# Calls
println(isbinaryoperator(:x))
println(isbinaryoperator(:+))
println(isbinaryoperator(:!))
println(isbinaryoperator(:*))
println(isbinaryoperator(:sin))
println(isbinaryoperator(:in))
