# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0301 is one program asking for issubnormal.
# which on the original calls selected float.jl:954.

# base/essentials.jl:544-550
# In Main, @_foldable_meta → Base.@_foldable_meta.
function unwrap_unionall(@nospecialize(a))
    Base.@_foldable_meta
    while isa(a,UnionAll)
        a = a.body
    end
    return a
end

# base/runtime_internals.jl:890-896
# In Main, @_total_meta → Base.@_total_meta.
function isprimitivetype(@nospecialize t)
    Base.@_total_meta
    t = unwrap_unionall(t)
    # TODO: what to do for `Union`?
    isa(t, DataType) || return false
    return (t.flags & 0x0080) == 0x0080
end

# base/essentials.jl:787-794
# In Main, bitcast → Core.Intrinsics.bitcast.
function reinterpret(::Type{Out}, x) where {Out}
    @inline
    if isprimitivetype(Out) && isprimitivetype(typeof(x))
        return Core.Intrinsics.bitcast(Out, x)
    end
    # only available when Base is fully loaded.
    return _reinterpret(Out, x)
end

# base/float.jl:3
const IEEEFloat = Union{Float16, Float32, Float64}

# base/float.jl:101
reinterpret(::Type{Unsigned}, x::Float32) = reinterpret(UInt32, x)

# base/float.jl:114
exponent_mask(::Type{Float32}) =    0x7f80_0000

# base/float.jl:117
significand_mask(::Type{Float32}) = 0x007f_ffff

# base/float.jl:954-957
function issubnormal(x::T) where {T<:IEEEFloat}
    y = reinterpret(Unsigned, x)
    (y & exponent_mask(T) == 0) & (y & significand_mask(T) != 0)
end

# Calls
println(issubnormal(0.0f0))
println(issubnormal(-0.0f0))
println(issubnormal(1.0f0))
println(issubnormal(-1.0f0))
println(issubnormal(1.0f-40))
println(issubnormal(2.5f0))
