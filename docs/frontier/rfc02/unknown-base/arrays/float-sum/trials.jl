# Ask Julia at -O1 for sum(A) and reduce(+, A), and write each answer, bit by bit, as an equation with the answer that the theorem gives
# for the definition. The definition has one NaN, so all of Julia's count as that one. At length 0 there is no vector to give.
include("../trials.jl")
const S = 0x9e3779b97f4a7c15
bits(x) = isnan(x) ? 0x7ff8000000000000 : reinterpret(UInt64, x)
spread(i) = (S * UInt64(i)) >> 7 + UInt64(1000) << 52
signed(i) = spread(i) + (iseven(i) ? UInt64(0) : UInt64(1) << 63)
const TOP, TINY = floatmax(), nextfloat(0.0)
const SHORT = [
    [-0.0], [0.0, -0.0], [Inf, 1.0, -Inf], [1.0, NaN], [TOP, TOP, -TOP], [TOP, -TOP, TOP], [TINY, -TINY, TINY],
    [TINY, floatmin(), -prevfloat(floatmin())],
    [0x1p53, 1.0, 1.0], [0x1p54, 1.0, -0x1p54], [0.1, 0.2, 0.3, -0.6], [-1.0, 1e300, 1e-300]]
const LENGTHS = (0, 1, 2, 3, 14, 15, 16, 17, 31, 1023, 1024, 1025, 1026, 2048, 2049)
function ask()
    total = 0
    open("src/FloatTrials.antt", "w") do io
        println(io, """
            -- What Julia $VERSION answered at -O1, written by trials.jl.
            from Prim.Native.Nat use ◌+◌, ◌*◌, ◌/◌, ◌^◌, ◌-◌
            from std.List use [], ◌∷◌
            from std.Path use refl, ◌≡◌
            from openbase.Told use given
            from openbase.Vector use Data, raw
            from openbase.Whole use ordered
            from openbase.Sum use id
            from openbase.Step use add
            use openbase.Choice as C

            abbrev spread : Data
            spread i = raw ($S * i) / 128 + 1000 * 2 ^ 52
            abbrev signed : Data
            signed i = spread i + (i - i / 2 * 2) * 2 ^ 63
            """)
        for n in LENGTHS
            asked = [("(λ _. $(bits(1.0)))", ones(n)), ("(λ _. $(bits(-0.0)))", fill(-0.0, n)), ("(λ _. $(bits(TINY)))", fill(TINY, n)),
                ("spread", [reinterpret(Float64, spread(i)) for i in 0:n-1]), ("signed", [reinterpret(Float64, signed(i)) for i in 0:n-1])]
            if 0 < n <= 31
                for some in SHORT
                    a = Float64[some[mod1(i, length(some))] for i in 1:n]
                    push!(asked, ("(given [ $(join(bits.(a), ", ")) ])", a))
                end
            end
            for (words, a) in asked, call in (n == 0 ? (sum,) : (sum, a -> reduce(+, a)))
                total += 1
                println(io, "pub trial$total : ordered id add $n $words ≡ $(Int128(bits(call(copy(a)))))\ntrial$total = refl")
            end
        end
        a = zeros(66)
        a[3], a[4], a[35] = 0x1p54, 1.0, -0x1p54
        for call in (sum, a -> reduce(+, a))
            total += 1
            println(io, "pub trial$total : ordered id add 66 C.far ≡ $(Int128(bits(call(a))))\ntrial$total = refl")
        end
    end
    println("$total calls in Julia at -O1, at lengths from 0 to 2,049")
end
ask()
