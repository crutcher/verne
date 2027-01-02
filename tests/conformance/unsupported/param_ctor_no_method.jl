# `Bd("a")` for `struct Bd{T<:Real}`: no method of `Type{Bd}` takes it, and rc2's `MethodError` lists
# the closest candidates, the outer default constructor `Bd(x::T) where T<:Real`, which Verne doesn't
# print for open signatures yet (#2537): refused, R1593.
# Lifted by: #2537
struct Bd{T<:Real}
    x::T
end
println(Bd(1))
try
    Bd("a")
catch e
    println(e isa MethodError)
end
