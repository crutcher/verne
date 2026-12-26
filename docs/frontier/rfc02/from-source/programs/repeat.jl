# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0060 is one program asking for repeat.
# which on the original calls selected strings/substring.jl:287.

# base/int.jl:10-11
const BitSigned32_types      = (Int8, Int16, Int32)
const BitUnsigned32_types    = (UInt8, UInt16, UInt32)

# base/int.jl:14-15
const BitSigned64_types      = (BitSigned32_types..., Int64)
const BitUnsigned64_types    = (BitUnsigned32_types..., UInt64)

# base/int.jl:18-20
const BitSigned_types        = (BitSigned64_types..., Int128)
const BitUnsigned_types      = (BitUnsigned64_types..., UInt128)
const BitInteger_types       = (BitSigned_types..., BitUnsigned_types...)

# base/int.jl:36
const BitInteger       = Union{BitInteger_types...}

# base/Base.jl:87
sizeof(s::String) = Core.sizeof(s)  # needed by gensym as called from simdloop

# base/strings/string.jl:165-167
const _string_n_override = 0x04ee
@eval _string_n(n::Integer) = $(Expr(:foreigncall, QuoteNode(:jl_alloc_string), Ref{String},
    :(Core.svec(Csize_t)), 1, QuoteNode((:ccall, _string_n_override, false)), :(convert(Csize_t, n))))

# base/strings/string.jl:188-189
pointer(s::String) = unsafe_convert(Ptr{UInt8}, s)
pointer(s::String, i::Integer) = pointer(s) + Int(i)::Int - 1

# base/essentials.jl:745
unsafe_convert(::Type{Ptr{UInt8}}, s::String) = ccall(:jl_string_ptr, Ptr{UInt8}, (Any,), s)

# base/strings/substring.jl:287
# In Main, @assume_effects → Base.@assume_effects.
Base.@assume_effects :foldable repeat(s::String, r::BitInteger) = @invoke repeat(s::String, r::Integer)

# base/strings/substring.jl:289-307
function repeat(s::Union{String, SubString{String}}, r::Integer)
    r < 0 && throw(ArgumentError(LazyString("can't repeat a string ", r, " times")))
    r = UInt(r)::UInt
    r == 0 && return ""
    r == 1 && return String(s)
    n = sizeof(s)
    n == 0 && return ""
    r > typemax(UInt) ÷ UInt(n) && throw(OutOfMemoryError())
    out = _string_n(n*r)
    if n == 1 # common case: repeating a single-byte string
        @inbounds b = codeunit(s, 1)
        memset(unsafe_convert(Ptr{UInt8}, out), b, r)
    else
        for i = 0:r-1
            GC.@preserve s out unsafe_copyto!(pointer(out, i*n+1), pointer(s), n)
        end
    end
    return out
end

# base/boot.jl:606
# In Main, String → Core.String.
Core.String(s::String) = s  # no constructor yet

# Calls
println(repeat("", 2))
println(repeat("a", 0))
println(repeat("a", 1))
println(repeat("π", 3))
println(repeat("ab", 2))
