# A replacement library method for the rulebook experiment. The host
# is a fresh process. Install this before taking the library snapshot.
# Every nonzero finite Int64 ratio is normal in Float64. Normalize to
# 53 significant bits, keeping the full remainder for a single rounding.
function Base.Float64(x::Rational{Int64})
    n, d = x.num, x.den
    d == 0 && return n < 0 ? -Inf : Inf
    n == 0 && return 0.0
    a, b = UInt128(unsigned(abs(n))), UInt128(d)
    e = leading_zeros(b) - leading_zeros(a)
    if e >= 0 ? a < b << e : a << (-e) < b
        e -= 1
    end
    # The shifted numerator is below 2^53 times the denominator.
    # The largest denominator is below 2^63, so 128 bits suffice.
    if e <= 52
        a <<= 52 - e
    else
        b <<= e - 52
    end
    q = div(a, b)
    twice = (a % b) << 1
    if twice > b || (twice == b && isodd(q))
        q += UInt128(1)
    end
    # Add the hidden bit as part of q. A carry increments the exponent.
    bits = UInt64(q) + (UInt64(e + 1022) << 52)
    reinterpret(Float64, n < 0 ? bits | (UInt64(1) << 63) : bits)
end
