# Operators of Base extended to a struct with parameters (#1237): no method of Base may take it instead.
struct Interval{T}
    lo::T
    hi::T
end
Interval(x) = Interval(x, x)
println(Interval(3).hi)
