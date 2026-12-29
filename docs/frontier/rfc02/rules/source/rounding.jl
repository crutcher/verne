# Independent check. 256 bits suffice to separate a non-tie from
# the rounding midpoint for ratios of two 64-bit integers.
include(joinpath(@__DIR__, "nearest.jl"))
function test()
    values = Int64[0, 1, 2, 3, 7, typemin(Int64), typemax(Int64)]
    for i in 3:62, j in -3:3
        push!(values, (1 << i) + j, -(1 << i) + j)
    end
    count = 0
    setprecision(256) do
        for n in values, d in values
            d >= 0 && !(n == 0 && d == 0) || continue
            x = n // d
            expected = Float64(BigFloat(n) / BigFloat(d))
            isequal(Float64(x), expected) || error("Mismatch for $x")
            count += 1
        end
    end
    println(count, " exact comparisons to a high precision reference")
end
test()
