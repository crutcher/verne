# Two calls to the installed exp and a few boundary checks. The
# BigFloat values describe the witness errors. No proof uses them.
@assert VERSION == v"1.14.0-rc2" && Sys.WORD_SIZE == 64
@assert rounding(Float64) == RoundNearest && !get_zero_subnormals()
bits(y) = reinterpret(UInt64, y)
hex(y) = string(bits(y); base=16, pad=16)

# Keep inputs behind a call boundary to avoid folding these exp calls.
@noinline measured(x::Float64) = Base.exp(x)

function witness(xbits, expected, lo, hi)
    x = reinterpret(Float64, xbits)
    y = measured(x)
    @assert bits(y) == expected
    err = (BigFloat(y) - exp(BigFloat(x))) / BigFloat(eps(y))
    @assert lo < err < hi
    println("0x", hex(x), " -> 0x", hex(y), "   signed error ", Float64(err), " ulp")
end

setprecision(BigFloat, 256) do
    witness(0x3fd592ff2a01625a, 0x3ff669fbcc140be7, -0.499, -0.498)
    witness(0xc086232bdd7e3708, 0x000ffffff90b947e, 0.7501, 0.7503)
end

base = Val(:ℯ)
lo = Base.Math.MIN_EXP(base, Float64)
mid = Base.Math.SUBNORM_EXP(base, Float64)
hi = Base.Math.MAX_EXP(base, Float64)
@assert measured(lo) === 0.0
@assert measured(nextfloat(lo)) === nextfloat(0.0)
@assert 0 < measured(prevfloat(-mid)) < floatmin(Float64)
@assert isfinite(measured(-mid)) && floatmin(Float64) <= measured(-mid)
@assert isfinite(measured(prevfloat(hi)))
@assert measured(hi) === Inf
for x in (lo, nextfloat(lo), prevfloat(-mid), -mid, mid, nextfloat(mid), prevfloat(hi), hi)
    println("exp(", x, ") = ", measured(x))
end
