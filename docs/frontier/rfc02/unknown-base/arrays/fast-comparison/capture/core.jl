# The Julia source of the replacement for sum(a) > t. The proofs are about the machine code that rc1 makes from it, not about this text.

# Is every number below 16 in magnitude? It works on the bits. With the sign bit gone, adding the constant sets bit 63 exactly for 16 or
# more, an infinity or a NaN.
@noinline function bounded(a::Vector{Float64})
    mask = UInt64(0)
    @inbounds @simd for i in eachindex(a)
        w = reinterpret(UInt64, a[i])
        mask |= (w & 0x7fffffffffffffff) + 0x3fd0000000000000
    end
    mask & 0x8000000000000000 == 0
end

# x is the fast sum. 1 is true, 2 is false, and 0 is "too close, ask the ordered sum".
@noinline function decide(n::Int, x::Float64, t::Float64)
    d = x - t
    if !(-Inf < t < Inf && -Inf < d < Inf)
        return 0
    end
    r = n <= 4096 ? 0x1p-25 : n <= 1048576 ? 0x1p-17 : 0x1p-5
    d > r ? 1 : d < -r ? 2 : 0
end

# The four calls stay calls, so that install.jl can compare each address with the function that it has read.
@noinline function gate(a::Vector{Float64}, t::Float64)
    n = length(a)
    if n <= 4294967296 && bounded(a)
        x = Base.@noinline sum(a)
        result = decide(n, x, t)
        result == 0 || return result == 1
    end
    y = Base.@noinline Direct.fallback(a)
    y > t
end
