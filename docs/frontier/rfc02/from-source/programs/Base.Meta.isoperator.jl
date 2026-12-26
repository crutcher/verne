# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0468 is one program asking for Base.Meta.isoperator.
# which on the original calls selected meta.jl:73.

# base/ctypes.jl:35
const Cint = Int32

# base/meta.jl:60
_isoperator(s) = ccall(:jl_is_operator, Cint, (Cstring,), s) != 0

# base/pointer.jl:60
unsafe_convert(::Type{Ptr{UInt8}}, x::Symbol) = ccall(:jl_symbol_name, Ptr{UInt8}, (Any,), x)

# base/boot.jl:608
const Cvoid = Nothing

# base/pointer.jl:18
# In Main, bitcast → Core.Intrinsics.bitcast.
const C_NULL = Core.Intrinsics.bitcast(Ptr{Cvoid}, 0)

# base/c.jl:94-97
function unsafe_string(p::Union{Ptr{UInt8},Ptr{Int8}})
    p == C_NULL && throw(ArgumentError("cannot convert NULL to string"))
    ccall(:jl_cstr_to_string, Ref{String}, (Ptr{UInt8},), p)
end

# base/strings/string.jl:175
# In Main, @assume_effects → Base.@assume_effects, String → Core.String.
Base.@assume_effects :total Core.String(s::Symbol) = unsafe_string(unsafe_convert(Ptr{UInt8}, s))

# base/meta.jl:117-120
function ispostfixoperator(s::Union{Symbol,AbstractString})
    s = String(s)::String
    return startswith(s, '\'') && all(is_op_suffix_char, SubString(s, 2))
end

# base/meta.jl:58
is_op_suffix_char(c::AbstractChar) = isvalid(c) && ccall(:jl_op_suffix_char, Cint, (UInt32,), c) != 0

# base/meta.jl:73
isoperator(s::Union{Symbol,AbstractString}) = _isoperator(s) || ispostfixoperator(s)

# Calls
println(isoperator(:x))
println(isoperator(:+))
println(isoperator(:!))
println(isoperator(:*))
println(isoperator(:sin))
println(isoperator(:in))
