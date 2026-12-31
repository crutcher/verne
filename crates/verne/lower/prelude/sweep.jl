# See README.md. Read exactly the bytes produced for the prelude.
module Candidate
include(ARGS[1])
end

module Sites
# Number the Horner steps in source order, four groups of 3,4,4,3.
# A set bit asks for two roundings. No @fastmath or muladd is involved.
const mask = Ref(0)
@inline site(i, a, b, c) = ((mask[] >> (i-1)) & 1) == 0 ? fma(a,b,c) : a*b+c
let i = 0
    source = replace(read(ARGS[1], String), "Core.Intrinsics.fma_float(" =>
        _ -> "site($(i += 1), ")
    @assert i == 14
    Base.include_string(@__MODULE__, source)
end
end

bits(x) = reinterpret(UInt64, x)
asfloat(u) = reinterpret(Float64, u)
diff(a,b) = bits(a) != bits(b)
@assert diff(1.0, nextfloat(1.0)) && diff(-0.0, 0.0)
const edge = Float64(pi)/4
const firstpair = asfloat(0x3fe921fc00000000)
const afterpair = asfloat(0x3ff921fb00000000)
# Reproducible samples, no dependence on a library's random sequence.
step(u) = u * 0x5851f42d4c957f2d + 0x14057b7ef767814f
function sample(u, pair)
    t = Float64(u >> 11) * 0x1p-53
    a = pair ? min(prevfloat(afterpair), firstpair + t*(afterpair-firstpair)) : t*edge
    isodd(u) ? -a : a
end
function edges()
    xs = Float64[]
    for x in (0.0, nextfloat(0.0), floatmin(), sqrt(eps()), sqrt(eps()/2),
              0.5, prevfloat(edge), firstpair, 1.0, prevfloat(afterpair))
        for v in (prevfloat(x), x, nextfloat(x))
            if abs(v) < edge || firstpair <= abs(v) < afterpair
                push!(xs, v, -v)
            end
        end
    end
    unique(xs)
end
function check(x)
    s, c = sin(x), cos(x)
    a, b = Candidate.sin(x), Candidate.cos(x)
    if diff(s,a) || diff(c,b)
        error("x=$x want $(bits(s)), $(bits(c)) got $(bits(a)), $(bits(b))")
    end
    s,c
end
function sweep(n, pair)
    u = UInt64(4031)
    counts = zeros(Int, 7)
    doubles = zeros(Int, 2)
    for j in 1:n
        u = step(u)
        x = sample(u, pair)
        s,c = check(x)
        for i in 1:7
            index = pair ? (i <= 4 ? i+3 : i+7) : (i <= 3 ? i : i+4)
            Sites.mask[] = 1 << (index-1)
            counts[i] += i <= 3 + (pair ? 1 : 0) ? diff(s,Sites.sin(x)) : diff(c,Sites.cos(x))
        end
        Sites.mask[] = (1 << 14) - 1
        doubles[1] += diff(s,Sites.sin(x))
        doubles[2] += diff(c,Sites.cos(x))
    end
    println(pair ? "pair" : "scalar", " n=", n, " mismatches=0,0 flips=", counts, " split=", doubles)
end
function corpus(dir)
    xs = edges()
    u = UInt64(4031)
    for i in 1:512
        u = step(u)
        push!(xs, sample(u, i > 384))
    end
    open(joinpath(dir, "angles.jl"), "w") do src
        open(joinpath(dir, "want"), "w") do want
            println(src, "word(x) = Core.Intrinsics.bitcast(Int64, x)")
            println(src, "trig(x) = println((word(sin(x)), word(cos(x))))")
            for x in xs
                println(src, "trig(", x, ")")
                println(want, (reinterpret(Int64,sin(x)),reinterpret(Int64,cos(x))))
            end
        end
    end
    println(length(xs), " pairs")
end
if length(ARGS) == 2
    corpus(ARGS[2])
else
    foreach(check, edges())
    println(length(edges()), " boundary pairs, mismatches=0")
    sweep(1_000_000, false)
    sweep(1_000_000, true)
end
