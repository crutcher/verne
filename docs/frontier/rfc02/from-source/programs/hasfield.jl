# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0693 is one program asking for hasfield.
# which on the original calls selected runtime_internals.jl:467.

# The argument type has fields of different sizes.
struct Record
    a::Bool
    b::Int64
    c::Int32
    d::UInt8
    e::Float64
end

# base/ctypes.jl:35
const Cint = Int32

# base/runtime_internals.jl:1329-1331
function fieldindex(T::DataType, name::Symbol, err::Bool=true)
    return err ? _fieldindex_maythrow(T, name) : _fieldindex_nothrow(T, name)
end

# base/runtime_internals.jl:1339-1343
# In Main, @_total_meta → Base.@_total_meta.
function _fieldindex_nothrow(T::DataType, name::Symbol)
    Base.@_total_meta
    @noinline
    return Int(ccall(:jl_field_index, Cint, (Any, Any, Cint), T, name, false)+1)
end

# base/runtime_internals.jl:467
hasfield(T::Type, name::Symbol) = fieldindex(T, name, false) > 0

# Calls
println(hasfield(Record, :a))
println(hasfield(Record, :b))
println(hasfield(Record, :c))
println(hasfield(Record, :d))
println(hasfield(Record, :e))
