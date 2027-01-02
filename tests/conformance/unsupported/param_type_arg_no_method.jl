# `f(Q)` beside only `f(::Type{P})`: no method takes the open type `Q`, and rc2's `MethodError` lists the
# closest candidates, which Verne doesn't print for open signatures yet (#2537): refused, R1594.
# Lifted by: #2537
struct P{T}
    x::T
end
struct Q{T}
    y::T
end
f(::Type{P}) = 7
println(f(P))
try
    f(Q)
catch e
    println(e isa MethodError)
end
