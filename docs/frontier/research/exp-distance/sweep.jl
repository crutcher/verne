# Try to break the bounds: the largest distance between exp(x) or exp2(x) and the true value, over millions of inputs.
# The true value comes from BigFloat (MPFR, 160 bits). Nothing in the proof uses this file.
#
#   julia -O2 --startup-file=no --threads=4 [-C x86-64] sweep.jl MILLIONS exp|exp2
#
# Every input goes through the function that Julia loaded. In a process with a fused multiply-add it also
# goes through `formula` below, once for each of the 128 ways to round at the seven places.
using Random, Printf
const X = Float64
const N = round(Int, parse(Float64, ARGS[1]) * 10^6)
setprecision(BigFloat, 160)
const TWO = ARGS[2] == "exp2"
@assert TWO || ARGS[2] == "exp"
const BASE = TWO ? Val(2) : Val(:ℯ)
const NORMAL, SUBNORMAL = TWO ? (0.5385, 0.76925) : (0.54, 0.77)     # what is proved
if TWO
    @noinline loaded(x::X) = Base.exp2(x)
    exact(x) = exp2(x)
else
    @noinline loaded(x::X) = Base.exp(x)
    exact(x) = exp(x)
end

const INV = Base.Math.LogBo256INV(BASE, X)
const HI = Base.Math.LogBo256U(BASE, X)
const LO = Base.Math.LogBo256L(BASE, X)
const MAGIC = Base.Math.MAGIC_ROUND_CONST(X)
const SUB = Base.Math.SUBNORM_EXP(BASE, X)
const OVER = Base.Math.MAX_EXP(BASE, X)
const UNDER = Base.Math.MIN_EXP(BASE, X)

# base/special/exp.jl:207-233 with the choice at each muladd written out. Bit i of c is place i: the index,
# two steps of the remainder, three of the polynomial, the table. A set bit rounds once.
@inline mad(c, i, x, y, z) = (c >> i) & 1 == 1 ? Base.fma_float(x, y, z) : x * y + z
@inline function parts(c, x)
    n = mad(c, 0, x, INV, MAGIC)
    N = reinterpret(UInt64, n) % Int32
    n -= MAGIC
    r = mad(c, 2, n, LO, mad(c, 1, n, HI, x))
    high, low = Base.Math.table_unpack(N)
    p = mad(c, 5, r, mad(c, 4, r, mad(c, 3, r, P[4], P[3]), P[2]), P[1])
    high, mad(c, 6, high, r * p, low), N >> 8
end
@inline function formula(c, x)
    high, s, k = parts(c, x)
    y = s + high
    if !(abs(x) <= SUB)
        x >= OVER && return Inf
        x <= UNDER && return 0.0
        k <= -53 && return reinterpret(X, (((k + 53) % UInt64) << 52) + reinterpret(UInt64, y)) * 0x1p-53
    end
    reinterpret(X, (Int64(k) << 52) + reinterpret(Int64, y))
end
# The four coefficients, from the installed source, expm1b_kernel.
const P = let text = read(Base.find_source_file("special/exp.jl"), String)
    m = match(Regex("expm1b_kernel\\(::Val\\{" * (TWO ? "2" : ":ℯ") * "\\}, x::Float64\\)\\s*\\n\\s*return x \\* evalpoly\\(x, \\(([^)]*)\\)\\)"), text)
    Tuple(parse.(X, split(m[1], ","; keepempty=false)))
end
@assert length(P) == 4
# The first input whose result depends on a choice, from src/Witness.antt.
TWO || @assert formula(0, reinterpret(X, 0x3fd592ff2a01625a)) === reinterpret(X, 0x3ff669fbcc140be7)
TWO || !Base.Core.Intrinsics.have_fma(X) || @assert formula(1, reinterpret(X, 0x3fd592ff2a01625a)) === reinterpret(X, 0x3ff669fbcc140be8)

# The unit: the smallest 2^i * 2^-1074 with e <= 2^53 units, for the exact result e.
unit(e) = max(exponent(e) - 52, -1074)
error_of(y, e, u) = X(ldexp(BigFloat(y) - e, -u))

mutable struct Worst
    error::X
    x::X
    choice::Int
end
note!(w::Worst, err, x, c) = abs(err) > abs(w.error) && (w.error = err; w.x = x; w.choice = c; true)

const HARDWARE = Base.Core.Intrinsics.have_fma(X)
const OWN = HARDWARE ? 127 : 0       # what the loaded method does, by the theorem
function measure(xs)
    chunks = collect(Iterators.partition(eachindex(xs), cld(length(xs), 4 * Threads.nthreads())))
    results = map(chunks) do chunk
        Threads.@spawn begin
            own, all = Worst(0.0, 0.0, OWN), Worst(0.0, 0.0, 0)
            for i in chunk
                x = xs[i]
                e = exact(BigFloat(x)); u = unit(e)
                y = loaded(x)
                y === formula(OWN, x) || error("the formula differs from the loaded method at ", x)
                err = error_of(y, e, u)
                note!(own, err, x, OWN)
                if HARDWARE
                    seen, last = y, err
                    for c in 0:127
                        z = formula(c, x)
                        if z !== seen
                            seen, last = z, error_of(z, e, u)
                        end
                        note!(all, last, x, c)
                    end
                end
            end
            own, all
        end
    end
    pairs = fetch.(results)
    pick(f) = argmax(w -> abs(w.error), map(f, pairs))
    pick(first), pick(last)
end

# How far the sum is from the true value before its last rounding, in units. The proof allows 0.04.
function before(c, x)
    high, s, k = parts(c, x)
    e = exact(BigFloat(x))
    X(ldexp(ldexp(BigFloat(high) + BigFloat(s), Int(k)) - e, -unit(e)))
end

const rng = Xoshiro(3157)
const L = TWO ? big"1.0" / 256 : log(big(2)) / 256
inside(x) = -SUB <= x < OVER
shift(x, n) = reinterpret(X, reinterpret(Int64, x) + n)
finish(name, bound, xs) = begin
    seconds = @elapsed ((own, all) = measure(xs))
    @printf("%-34s %8d inputs  bound %.5f  loaded method %.6f at %s", name, length(xs), bound, abs(own.error), repr(own.x))
    HARDWARE && @printf("  worst of the 128 %.6f at %s", abs(all.error), repr(all.x))
    @printf("  (%.0f s)\n", seconds)
    own.error, all.error, bound
end

println(ARGS[2], ", julia ", VERSION, ", ", HARDWARE ? "with" : "without", " a fused multiply-add; the loaded method equals the formula with all seven ",
    HARDWARE ? "once" : "twice")
found = []

# 1. Anywhere in the ordinary range, and small numbers of every size.
xs = [-SUB + rand(rng) * (OVER + SUB) for _ in 1:N÷4]
append!(xs, [rand(rng, (-1, 1)) * ldexp(1 + rand(rng), rand(rng, -60:8)) for _ in 1:N÷8])
push!(found, finish("anywhere", NORMAL, filter(inside, xs)))

# 2. Around the points where the table index changes, a few floats to either side.
xs = [shift(X((rand(rng, -261600:262100) + big"0.5") * L), rand(rng, -20:20)) for _ in 1:N÷4]
push!(found, finish("where the table index changes", NORMAL, filter(inside, xs)))

# 3. Where the sum is worst before its last rounding. A result comes near the bound if it is also near a tie.
#    Try each row of the table at 256 remainders, and around both of its ends for 40 powers of two.
const TRIED = [0; 127; [1 << i for i in 0:6]; [127 - (1 << i) for i in 0:6]]
point(j, t, k) = X((256k + j + t - big"0.5") * L)
score(x) = maximum(abs(before(c, x)) for c in TRIED)
cells = [(j, i) for j in 0:255 for i in 0:255]
inner = zeros(length(cells))
Threads.@threads for n in eachindex(cells)
    inner[n] = score(point(cells[n][1], (cells[n][2] + 0.5) / 256, 0))
end
ends = zeros(256)
powers = rand(rng, -1000:1000, 40)
Threads.@threads for j in 0:255
    ends[j+1] = maximum(score(shift(point(j, 0, k), s)) for k in powers for s in -3:3)
end
worst_cells = cells[sortperm(inner; rev=true)[1:400]]
worst_ends = sortperm(ends; rev=true)[1:12] .- 1
@printf("before the last rounding, sampled: at most %.4f units inside the rows, %.4f at their ends (the proof allows 0.04)\n", maximum(inner), maximum(ends))
xs = [(c = rand(rng, worst_cells); point(c[1], (c[2] + rand(rng)) / 256, rand(rng, -1000:1000))) for _ in 1:N÷2]
append!(xs, [shift(point(rand(rng, worst_ends), 0, rand(rng, -1000:1000)), rand(rng, -500:500)) for _ in 1:N÷2])
push!(found, finish("worst rows and their ends", NORMAL, filter(inside, xs)))

# 4. Where the result is rounded twice, near zero. Half of them where the first unit is largest.
xs = [shift(-SUB, rand(rng, 1:10^9)) for _ in 1:N÷4]
append!(xs, [-SUB - rand(rng)^2 * 0.7 for _ in 1:N÷4])
append!(xs, [UNDER + rand(rng) * (-SUB - UNDER) for _ in 1:N÷8])
push!(xs, reinterpret(X, TWO ? 0xc08ff00b3c00164e : 0xc086232bdd7e3708))   # the proved witnesses
push!(found, finish("subnormal results", SUBNORMAL, filter(x -> UNDER < x < -SUB, xs)))

# 5. The four cutoffs and what lies beyond.
@assert loaded(OVER) === Inf && loaded(floatmax(X)) === Inf && isfinite(loaded(prevfloat(OVER)))
@assert loaded(UNDER) === 0.0 && loaded(-floatmax(X)) === 0.0 && loaded(nextfloat(UNDER)) === nextfloat(0.0)
@assert loaded(Inf) === Inf && loaded(-Inf) === 0.0 && isequal(loaded(NaN), NaN)
@assert exact(BigFloat(OVER)) >= big(2)^1024 && exact(BigFloat(UNDER)) <= big(2.0)^-1075
broken = any(max(abs(a), abs(b)) > bound for (a, b, bound) in found)
println(broken ? "A BOUND IS BROKEN" : "no input is beyond its bound")
exit(broken ? 1 : 0)
