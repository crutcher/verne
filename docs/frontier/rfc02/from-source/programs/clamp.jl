# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0369 is one program asking for clamp.
# which on the original calls selected intfuncs.jl:1493.

# base/intfuncs.jl:1493-1500
function clamp(x, ::Type{T}) where {T<:Integer}
    # delegating to clamp(x, typemin(T), typemax(T)) would promote types
    # this way, we avoid unnecessary conversions
    # think of, e.g., clamp(big(2) ^ 200, Int16)
    lo = typemin(T)
    hi = typemax(T)
    return (x > hi) ? hi : (x < lo) ? lo : convert(T, x)
end

# Calls
println(clamp(0, Int8))
println(clamp(-1, Int8))
println(clamp(-128, Int8))
println(clamp(127, Int8))
println(clamp(128, Int8))
println(clamp(-129, Int8))
println(clamp(10000, Int8))
