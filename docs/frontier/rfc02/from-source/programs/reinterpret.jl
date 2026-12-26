# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0261 is one program asking for reinterpret.
# which on the original calls selected essentials.jl:787.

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

# Calls
println(reinterpret(Float32, UInt32(0)))
println(reinterpret(Float32, UInt32(1)))
println(reinterpret(Float32, UInt32(3)))
println(reinterpret(Float32, UInt32(2147483648)))
println(reinterpret(Float32, UInt32(4294967295)))
