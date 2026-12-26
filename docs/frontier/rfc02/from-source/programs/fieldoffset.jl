# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0703 is one program asking for fieldoffset.
# which on the original calls selected runtime_internals.jl:1276.

# The argument type has fields of different sizes.
struct Record
    a::Bool
    b::Int64
    c::Int32
    d::UInt8
    e::Float64
end

# base/ctypes.jl:59
const Csize_t = UInt

# base/ctypes.jl:35
const Cint = Int32

# base/runtime_internals.jl:1276
# In Main, @_foldable_meta → Base.@_foldable_meta.
fieldoffset(x::DataType, idx::Integer) = (Base.@_foldable_meta; ccall(:jl_get_field_offset, Csize_t, (Any, Cint), x, idx))

# Calls
println(fieldoffset(Record, 1))
println(fieldoffset(Record, 5))
println(fieldoffset(Record, 2))
println(fieldoffset(Record, 4))
println(fieldoffset(Record, 3))
