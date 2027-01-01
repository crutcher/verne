# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/rem2pi.jl:2-2
const pi1o2_h  = 1.5707963267948966     # convert(Float64, pi * BigFloat(1/2))

#@ base/special/rem2pi.jl:3-3
const pi1o2_l  = 6.123233995736766e-17  # convert(Float64, pi * BigFloat(1/2) - pi1o2_h)

#@ base/special/rem2pi.jl:5-5
const pi2o2_h  = 3.141592653589793      # convert(Float64, pi * BigFloat(1))

#@ base/special/rem2pi.jl:6-6
const pi2o2_l  = 1.2246467991473532e-16 # convert(Float64, pi * BigFloat(1) - pi2o2_h)

#@ base/special/rem2pi.jl:8-8
const pi3o2_h  = 4.71238898038469       # convert(Float64, pi * BigFloat(3/2))

#@ base/special/rem2pi.jl:9-9
const pi3o2_l  = 1.8369701987210297e-16 # convert(Float64, pi * BigFloat(3/2) - pi3o2_h)

#@ base/special/rem2pi.jl:11-11
const pi4o2_h  = 6.283185307179586      # convert(Float64, pi * BigFloat(2))

#@ base/special/rem2pi.jl:12-12
const pi4o2_l  = 2.4492935982947064e-16 # convert(Float64, pi * BigFloat(2) - pi4o2_h)

#@ base/special/rem2pi.jl:133-133
rem2pi(x::Float32, r::RoundingMode) = Float32(rem2pi(Float64(x), r))

#@ base/special/rem2pi.jl:134-134
rem2pi(x::Float16, r::RoundingMode) = Float16(rem2pi(Float64(x), r))

#@ base/special/rem2pi.jl:135-135
rem2pi(x::Int32, r::RoundingMode) = rem2pi(Float64(x), r)

#@ base/special/rem2pi.jl:138-142
function rem2pi(x::Integer, r::RoundingMode)
    fx = float(x)
    fx == x || throw(ArgumentError(LazyString(typeof(x), " argument to rem2pi is too large: ", x)))
    rem2pi(fx, r)
end
