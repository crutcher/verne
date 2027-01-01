# A constructor that the program adds to a struct with parameters, and a default constructor of two parameters, each
# from a field of its own (#1237).
struct Pt{T}
    x::T
    y::T
end
Pt(x::Int) = Pt{Int}(x, x)
println(Pt(3).y)
struct Two{A, B}
    a::A
    b::B
end
t = Two(1, 2.0)
println(t.a, " ", t.b)
println(typeof(t))
struct Interval{T}
    lo::T
    hi::T
end
Interval(hi) = Interval(hi - hi, hi)
Interval{T}(a, b, c) where {T} = Interval{T}(a, c)
println(Interval(3).hi)
println(Interval{Int}(1, 2, 3).hi)
