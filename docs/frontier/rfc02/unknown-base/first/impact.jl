# Predictions from the first observed plans. The checker must establish
# the exact agreement set, including wraparound, at a free input i.
const predictions = Dict(
    "01_ordinary.jl" => "eqb (bits i) 9",
    "02_restore.jl"  => "false",
    "04_snapshot.jl" => "eqb (bits i) 36",
    "08_shadow.jl"   => "false",
    "10_branch.jl"   => "eqb (bits i) 89",
    "12_return.jl"   => "false",
    "13_rare.jl"     => "not (eqb (bits i) $(bits(-37)))",
)

function impact(io, j, rhs)
    println(io, """
    impact$j : (i : ℕ) →
      agree (direct $fuel i pinned w$j) (direct $fuel i eager w$j) ≡ $rhs
    unfolding agree play
    impact$j i =
      rw (← sound i $fuel pinned w$j, ← sound i $fuel eager w$j,
          export$(j)pinned, export$(j)eager) grind""")
end
