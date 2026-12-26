# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0223 is one program asking for rad2deg.
# which on the original calls selected math.jl:238.

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/mathconstants.jl:13
Base.@irrational π        pi

# base/mathconstants.jl:59
π, const pi = π

# base/math.jl:213-215
function _180_over_pi(z::AbstractFloat)
    180 / oftype(z, pi)
end

# base/math.jl:238
rad2deg(z::AbstractFloat) = z * _180_over_pi(z)

# Calls
println(rad2deg(0.0))
println(rad2deg(-0.0))
println(rad2deg(1.0))
println(rad2deg(-3.14))
println(rad2deg(1.5707963267948966))
println(rad2deg(3.141592653589793))
