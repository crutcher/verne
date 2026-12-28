# Two comparisons with Julia. First, searchsortedfirst(A, x) against the laws of the theorems, written in Julia, with a sorted vector that
# is made in another way than in Proxy.antt. Then a few of Julia's answers, and the words of that vector, become equations in
# src/Trials.antt, which AnTT checks.

# The halving, as in Search.cut.
function halving(a, x)
    i, k = 0, length(a)
    while k > 0
        m = i + k ÷ 2
        i, k = a[m + 1] < x ? (m + 1, k - (k ÷ 2 + 1)) : (i, k ÷ 2)
    end
    i + 1
end

# The sorted vector with the same answers, from the top down: each half gets the limits that the pivots above it set.
function limited!(b, lo=1, hi=length(b), least=typemin(Int64), most=typemax(Int64))
    lo > hi && return b
    m = lo + (hi - lo + 1) ÷ 2
    b[m] = clamp(b[m], least, most)
    limited!(b, lo, m - 1, least, b[m])
    limited!(b, m + 1, hi, b[m], most)
end

# xs is in order, and holds every word of a.
function check(a, xs)
    b = limited!(copy(a))
    @assert issorted(b)
    before = 0
    everywhere = 0
    for x in xs
        j = searchsortedfirst(a, x)
        @assert j == halving(a, x) == searchsortedfirst(b, x)
        @assert 1 <= j <= length(a) + 1 && before <= j
        @assert (j == 1 || a[j - 1] < x) && (j > length(a) || a[j] >= x)
        splits = all((a[i] < x) == (i < j) for i in eachindex(a))
        @assert splits == issorted(a .>= x)
        everywhere += splits
        before = j
    end
    @assert (everywhere == length(xs)) == issorted(a)
    length(xs), everywhere
end

function laws()
    searches, everywhere = 0, 0
    for n in 0:8, words in Iterators.product(ntuple(_ -> -1:1, n)...)
        (searches, everywhere) = (searches, everywhere) .+ check(Int64[words...], -2:2)
    end
    lo, hi = typemin(Int64), typemax(Int64)
    probes = [lo, lo + 1, -1, 0, 1, hi - 1, hi]
    for a in (probes, reverse(probes), [hi, lo], Int64[], [lo], [hi])
        (searches, everywhere) = (searches, everywhere) .+ check(a, probes)
    end
    println("$searches searches in Julia follow the laws. In $everywhere of them the answer splits the whole vector")
end

function answers()
    bits(x) = string(reinterpret(UInt64, x))
    lo, hi = typemin(Int64), typemax(Int64)
    equations = 0
    open("src/Trials.antt", "w") do io
        println(io, """
            -- What Julia $VERSION answered, written by trials.jl.
            from Prim.Native.Nat use ℕ
            from native.Bool use eqb
            from std.Bool use cond
            from std.Path use refl, ◌≡◌
            from julia.Rows use int
            from openbase.Vector use Data
            from openbase.Entry use enter
            from openbase.Search use exact
            from openbase.Proxy use proxy
            from openbase.Cuts use returns
            from openbase.Reach use Ends""")
        for (t, (a, x)) in enumerate(((Int64[], 1), ([5, 1, 6], 2), ([5, 1, 6], 7), ([3, 1], 2), ([3, 1], 1),
                ([lo, lo, 0, hi], lo), ([lo, -1, hi, hi], hi), ([hi, -1, lo], -1)))
            n, z = length(a), bits(x)
            words = foldr((i, rest) -> "cond (eqb i $(i - 1)) $(bits(a[i])) ($rest)", 1:n; init="0")
            println(io, """

                abbrev vec$t : Data
                vec$t i = $words

                -- searchsortedfirst($a, $x)
                pub answer$t : Ends (enter $n vec$t $z) (returns (enter $n vec$t $z) (int $(searchsortedfirst(a, x))))
                answer$t = exact $n vec$t $z refl""")
            for (i, v) in enumerate(limited!(copy(a)))
                println(io, "\npub sorted$(t)_$i : proxy $n vec$t $(i - 1) ≡ $(bits(v))\nsorted$(t)_$i = refl")
                equations += 1
            end
            equations += 1
        end
    end
    println("$equations equations compare the theorems with Julia")
end

laws()
answers()
