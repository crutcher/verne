# `P{Int}(1, 2)`: the inner default constructor takes one value, so no method takes the call, and rc2's
# `MethodError` lists the closest candidates, methods of `Type{P{T}}` with open signatures, which Verne
# doesn't print yet (#2537): refused, R1582.
# Lifted by: #2537
struct P{T}
    x::T
end
println(P{Int}(1))
try
    P{Int}(1, 2)
catch e
    println(e isa MethodError)
end
