# `new(xs...)`: a splat among `new`'s values (#1704).
struct S
    a::Int
    b::Int
    S(xs...) = new(xs...)
end
println(S(1, 2))
