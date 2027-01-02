# A point with arithmetic of its own (#1237).
struct Point{T<:Number}
    x::T
    y::T
end
Base.:+(a::Point, b::Point) = Point(a.x + b.x, a.y + b.y)
Base.:-(a::Point, b::Point) = Point(a.x - b.x, a.y - b.y)
Base.:*(k::Number, a::Point) = Point(k * a.x, k * a.y)
dot(a::Point, b::Point) = a.x * b.x + a.y * b.y
p = Point(1, 2); q = Point(3, 4)
println(p + q); println(q - p); println(3 * p); println(dot(p, q))
println(p == Point(1, 2)); println(Point(1.5, 2.5) + Point(0.5, 0.5))
