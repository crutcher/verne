# An inner constructor that checks its arguments, as `Rational`'s does (#1704), beside an outer one.
struct Interval{T<:Real}
    lo::T
    hi::T
    function Interval{T}(lo, hi) where {T<:Real}
        lo <= hi || error("bad interval")
        return new{T}(lo, hi)
    end
end
Interval(a::T, b::T) where {T<:Real} = Interval{T}(a, b)
println(Interval(1, 2))
println(Interval{Float64}(1, 2))
try
    Interval(3, 2)
catch e
    println(e)
end
