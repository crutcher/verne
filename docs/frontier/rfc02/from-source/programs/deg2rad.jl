# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0440 is one program asking for deg2rad.
# which on the original calls selected math.jl:255.

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/mathconstants.jl:13
Base.@irrational π        pi

# base/mathconstants.jl:59
π, const pi = π

# base/math.jl:216-218
function _pi_over_180(z::AbstractFloat)
    oftype(z, pi) / 180
end

# base/float.jl:367
float(x) = AbstractFloat(x)

# base/math.jl:255
deg2rad(z::Real) = deg2rad(float(z))

# base/math.jl:253
deg2rad(z::AbstractFloat) = z * _pi_over_180(z)

# Calls
println(deg2rad(0))
println(deg2rad(-90))
println(deg2rad(45))
println(deg2rad(180))
println(deg2rad(360))
println(deg2rad(720))
