# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/math.jl:1326-1332 made 1329 in Math
sin(a::Float16) = Float16(sin(Float32(a)))

#@ base/math.jl:1326-1332 made 1329 in Math
cos(a::Float16) = Float16(cos(Float32(a)))

#@ base/math.jl:1326-1332 made 1329 in Math
tan(a::Float16) = Float16(tan(Float32(a)))

#@ base/math.jl:1326-1332 made 1329 in Math
asin(a::Float16) = Float16(asin(Float32(a)))

#@ base/math.jl:1326-1332 made 1329 in Math
acos(a::Float16) = Float16(acos(Float32(a)))

#@ base/math.jl:1326-1332 made 1329 in Math
atan(a::Float16) = Float16(atan(Float32(a)))

#@ base/math.jl:1326-1332 made 1329 in Math
cosh(a::Float16) = Float16(cosh(Float32(a)))

#@ base/math.jl:1326-1332 made 1329 in Math
tanh(a::Float16) = Float16(tanh(Float32(a)))

#@ base/math.jl:1326-1332 made 1329 in Math
asinh(a::Float16) = Float16(asinh(Float32(a)))

#@ base/math.jl:1326-1332 made 1329 in Math
acosh(a::Float16) = Float16(acosh(Float32(a)))

#@ base/math.jl:1326-1332 made 1329 in Math
atanh(a::Float16) = Float16(atanh(Float32(a)))

#@ base/math.jl:1326-1332 made 1329 in Math
log(a::Float16) = Float16(log(Float32(a)))

#@ base/math.jl:1326-1332 made 1329 in Math
log2(a::Float16) = Float16(log2(Float32(a)))

#@ base/math.jl:1326-1332 made 1329 in Math
log10(a::Float16) = Float16(log10(Float32(a)))

#@ base/math.jl:1326-1332 made 1329 in Math
log1p(a::Float16) = Float16(log1p(Float32(a)))

#@ base/math.jl:1339-1339
atan(a::Float16,b::Float16) = Float16(atan(Float32(a),Float32(b)))

#@ base/math.jl:1340-1340
sincos(a::Float16) = Float16.(sincos(Float32(a)))

#@ base/math.jl:1342-1352 made 1346 in Math
function sin(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(sin, (x,)))
    return sin(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
sin(::Missing) = missing

#@ base/math.jl:1342-1352 made 1346 in Math
function cos(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(cos, (x,)))
    return cos(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
cos(::Missing) = missing

#@ base/math.jl:1342-1352 made 1346 in Math
function tan(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(tan, (x,)))
    return tan(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
tan(::Missing) = missing

#@ base/math.jl:1342-1352 made 1346 in Math
function asin(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(asin, (x,)))
    return asin(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
asin(::Missing) = missing

#@ base/math.jl:1342-1352 made 1346 in Math
function atan(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(atan, (x,)))
    return atan(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
atan(::Missing) = missing

#@ base/math.jl:1342-1352 made 1346 in Math
function acos(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(acos, (x,)))
    return acos(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
acos(::Missing) = missing

#@ base/math.jl:1342-1352 made 1346 in Math
function sinh(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(sinh, (x,)))
    return sinh(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
sinh(::Missing) = missing

#@ base/math.jl:1342-1352 made 1346 in Math
function cosh(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(cosh, (x,)))
    return cosh(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
cosh(::Missing) = missing

#@ base/math.jl:1342-1352 made 1346 in Math
function tanh(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(tanh, (x,)))
    return tanh(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
tanh(::Missing) = missing

#@ base/math.jl:1342-1352 made 1346 in Math
function asinh(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(asinh, (x,)))
    return asinh(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
asinh(::Missing) = missing

#@ base/math.jl:1342-1352 made 1346 in Math
function acosh(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(acosh, (x,)))
    return acosh(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
acosh(::Missing) = missing

#@ base/math.jl:1342-1352 made 1346 in Math
function atanh(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(atanh, (x,)))
    return atanh(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
atanh(::Missing) = missing

#@ base/math.jl:1342-1352 made 1346 in Math
function exp(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(exp, (x,)))
    return exp(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
exp(::Missing) = missing

#@ base/math.jl:1342-1352 made 1346 in Math
function exp2(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(exp2, (x,)))
    return exp2(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
exp2(::Missing) = missing

#@ base/math.jl:1342-1352 made 1346 in Math
function exp10(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(exp10, (x,)))
    return exp10(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
exp10(::Missing) = missing

#@ base/math.jl:1342-1352 made 1346 in Math
function expm1(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(expm1, (x,)))
    return expm1(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
expm1(::Missing) = missing

#@ base/math.jl:1342-1352 made 1346 in Math
function log(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(log, (x,)))
    return log(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
log(::Missing) = missing

#@ base/math.jl:1342-1352 made 1346 in Math
function log2(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(log2, (x,)))
    return log2(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
log2(::Missing) = missing

#@ base/math.jl:1342-1352 made 1346 in Math
function log10(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(log10, (x,)))
    return log10(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
log10(::Missing) = missing

#@ base/math.jl:1342-1352 made 1346 in Math
function log1p(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(log1p, (x,)))
    return log1p(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
log1p(::Missing) = missing

#@ base/math.jl:1342-1352 made 1346 in Math
function exponent(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(exponent, (x,)))
    return exponent(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
exponent(::Missing) = missing

#@ base/math.jl:1342-1352 made 1346 in Math
function sqrt(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(sqrt, (x,)))
    return sqrt(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
sqrt(::Missing) = missing

#@ base/math.jl:1342-1352 made 1346 in Math
function cbrt(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(cbrt, (x,)))
    return cbrt(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
cbrt(::Missing) = missing

#@ base/math.jl:1342-1352 made 1346 in Math
function sinpi(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(sinpi, (x,)))
    return sinpi(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
sinpi(::Missing) = missing

#@ base/math.jl:1342-1352 made 1346 in Math
function cospi(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(cospi, (x,)))
    return cospi(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
cospi(::Missing) = missing

#@ base/math.jl:1342-1352 made 1346 in Math
function sincospi(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(sincospi, (x,)))
    return sincospi(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
sincospi(::Missing) = (missing, missing)

#@ base/math.jl:1342-1352 made 1346 in Math
function tanpi(x::Real)
    xf = float(x)
    xf isa typeof(x) && throw(MethodError(tanpi, (x,)))
    return tanpi(xf)
end

#@ base/math.jl:1342-1352 made 1351 in Math
tanpi(::Missing) = missing

#@ base/math.jl:1354-1358 made 1355 in Math
atan(::Missing, ::Missing) = missing

#@ base/math.jl:1354-1358 made 1356 in Math
atan(::Number, ::Missing) = missing

#@ base/math.jl:1354-1358 made 1357 in Math
atan(::Missing, ::Number) = missing

#@ base/math.jl:1354-1358 made 1355 in Math
hypot(::Missing, ::Missing) = missing

#@ base/math.jl:1354-1358 made 1356 in Math
hypot(::Number, ::Missing) = missing

#@ base/math.jl:1354-1358 made 1357 in Math
hypot(::Missing, ::Number) = missing

#@ base/math.jl:1354-1358 made 1355 in Math
log(::Missing, ::Missing) = missing

#@ base/math.jl:1354-1358 made 1356 in Math
log(::Number, ::Missing) = missing

#@ base/math.jl:1354-1358 made 1357 in Math
log(::Missing, ::Number) = missing

#@ base/math.jl:1360-1360
exp2(x::AbstractFloat) = 2^x

#@ base/math.jl:1361-1361
exp10(x::AbstractFloat) = 10^x

#@ base/math.jl:1362-1362
fourthroot(::Missing) = missing
