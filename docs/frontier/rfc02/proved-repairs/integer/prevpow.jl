# For positive x the quotient k satisfies a^k ≤ 2^(k*b) ≤ x,
# where b is the number of bits in a-1.
function prevpow(a::Int64, x::Int64)
    x < 1 && throw(DomainError(x, "`x` must be ≥ 1."))
    a == 2 && return _prevpow2(x)
    a <= 1 && throw(DomainError(a, "`a` must be greater than 1."))
    k = div(top_set_bit(x) - 1, top_set_bit(a - 1))
    p = a^k
    @assume_effects :terminates_locally while true
        q, overflow = mul_with_overflow(p, a)
        (overflow || q > x) && return p
        p = q
    end
end
