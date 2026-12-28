# What native Julia does with sum(A). It's measured and not proved, on the machine at hand. Run it in a process of its own for each
# optimization level and CPU target. Finite sums are compared as integers in units of 2^-1074.
using InteractiveUtils

function units(x::Float64)
    @assert isfinite(x)
    b = reinterpret(UInt64, abs(x))
    e = Int(b >> 52)
    m = b & ((1 << 52) - 1)
    w = iszero(e) ? BigInt(m) : BigInt(m + (1 << 52)) << (e - 1)
    signbit(x) ? -w : w
end

function measure(label, a)
    exact, mass = big(0), big(0)
    for x in a
        w = units(x)
        exact += w
        mass += abs(w)
    end
    d, n = 0, length(a)
    while n > 1024
        n = cld(n, 2)
        d += 1
    end
    height = min(length(a)-1, 1023+d)
    y = sum(a)
    @assert isfinite(y)
    error = abs(units(y) - exact)
    # Unscaled integers decide. Only the displayed fraction is rounded.
    lhs, rhs = ((big(1) << 53) - 1076) * error, height * mass
    @assert lhs <= rhs
    fraction = iszero(rhs) ? 0.0 : Float64(BigFloat(lhs) / BigFloat(rhs))
    println(label, " n=", length(a), " result=", y, " fraction=", round(fraction; sigdigits=6))
end

function inspect_kernel(f)
    types = Tuple{typeof(f), typeof(Base.add_sum), Vector{Float64}, Int, Int, Int}
    ir = sprint(io -> code_llvm(io, Base.mapreduce_impl, types; debuginfo=:none))
    asm = sprint(io -> code_native(io, Base.mapreduce_impl, types; debuginfo=:none))
    ops = unique(strip(m.match) for m in eachmatch(r"f(?:add|mul) [a-z ]*(?:<\d+ x double>|double)", ir))
    println(f, " block=", Base.pairwise_blocksize(f, Base.add_sum),
            " IR=", join(ops, " | "), " FMA=", occursin(r"vfmadd", asm))
end

function examples()
    biglast = floatmax()
    tiny = nextfloat(0.0)
    a = zeros(66)
    a[3], a[4], a[35] = 0x1p54, 1.0, -0x1p54
    println("permutation sum=", sum(a), " reduce=", reduce(+, a), " foldl=", foldl(+, a))
    a[3], a[4], a[35] = biglast, biglast, -biglast
    print("overflow=", sum(a))
    a[36] = -biglast
    println(" balanced=", sum(a), " explicit infinities=", sum([Inf, -Inf]))
    fill!(a, 0.0)
    a[3] = a[19] = biglast
    a[4] = a[20] = -biglast
    println("finite zero or NaN=", sum(a))
    a[3], a[4] = Inf, -Inf
    print("SIMD infinities=", sum(a))
    a[3], a[4] = NaN, 0.0
    println(" SIMD NaN=", sum(a))
    println("signed zeros empty=", sum(Float64[]), " negative=", sum(fill(-0.0, 66)),
            " mixed=", sum(vcat(0.0, fill(-0.0, 65))))
    @assert sum(fill(tiny, 66)) == 66tiny
    println("subnormal units=", units(sum(fill(tiny, 66))),
            " cancellation=", units(sum(vcat(floatmin(), -prevfloat(floatmin()), zeros(64)))))
    # Each rounded square sum gives the lower value. Only a fused product
    # can retain the extra quarter ulp of the square in position 3.
    s = zeros(16)
    s[1], s[3] = 5 * 0x1p-29, 1 + 0x1p-27
    println("squares separate=", sum(abs2.(s)), " sum(abs2)=", sum(abs2, s),
            " fused=", fma(s[3], s[3], s[1]^2))
    for n in (1, 2, 15, 16, 1023, 1024, 1025, 2048, 2049)
        measure("ties", vcat(0x1p53, ones(n-1)))
    end
    n = 100_000
    measure("midpoint pi", [4.0 / (1.0 + ((i - 0.5) / n)^2) / n for i in 1:n])
    measure("alternating harmonic", [(isodd(i) ? 1 : -1) / i for i in 1:n])
end

@assert VERSION == v"1.14.0-rc1"
println("Julia ", VERSION, " LLVM ", Base.libllvm_version, " rounding=", rounding(Float64),
        " flush=", get_zero_subnormals())
examples()
include("recover.jl")
survey()
inspect_kernel(identity)
inspect_kernel(abs2)
