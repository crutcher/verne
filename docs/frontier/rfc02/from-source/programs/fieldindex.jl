# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0706 is one program asking for fieldindex.
# which on the original calls selected runtime_internals.jl:1329.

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

# base/runtime_internals.jl:1333-1337
# In Main, @_foldable_meta → Base.@_foldable_meta.
function _fieldindex_maythrow(T::DataType, name::Symbol)
    Base.@_foldable_meta
    @noinline
    return Int(ccall(:jl_field_index, Cint, (Any, Any, Cint), T, name, true)+1)
end

# base/runtime_internals.jl:1329-1331
function fieldindex(T::DataType, name::Symbol, err::Bool=true)
    return err ? _fieldindex_maythrow(T, name) : _fieldindex_nothrow(T, name)
end

# Calls
println(fieldindex(Record, :a))
println(fieldindex(Record, :b))
println(fieldindex(Record, :c))
println(fieldindex(Record, :d))
println(fieldindex(Record, :e))
