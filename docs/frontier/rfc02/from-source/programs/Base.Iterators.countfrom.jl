# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0413 is one program asking for Base.Iterators.countfrom.
# which on the original calls selected iterators.jl:765.

# base/iterators.jl:743-746
struct Count{T,S}
    start::T
    step::S
end

# base/promotion.jl:441
promote(x::T, y::T, zs::T...) where {T} = (x, y, zs...)

# base/iterators.jl:765
countfrom(start::Number, step::Number)   = Count(promote(start, step)...)

# Calls
v0 = countfrom(1, 2)
println((v0.start, v0.step))
v1 = countfrom(0, 0)
println((v1.start, v1.step))
v2 = countfrom(-1, 3)
println((v2.start, v2.step))
v3 = countfrom(7, -4)
println((v3.start, v3.step))
v4 = countfrom(100, 5)
println((v4.start, v4.step))
