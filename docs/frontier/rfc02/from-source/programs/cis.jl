# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0222 is one program asking for cis.
# which on the original calls selected complex.jl:589.

# base/complex.jl:13-16
struct Complex{T<:Real} <: Number
    re::T
    im::T
end

# base/mathconstants.jl:13
Base.@irrational π        pi

# base/mathconstants.jl:59
π, const pi = π

# base/float.jl:3
const IEEEFloat = Union{Float16, Float32, Float64}

# base/math.jl:75-86
function evalpoly(x, p::Tuple)
    if @generated
        N = length(p.parameters::Core.SimpleVector)
        ex = :(p[end])
        for i in N-1:-1:1
            ex = :(muladd(x, $ex, p[$i]))
        end
        ex
    else
        _evalpoly(x, p)
    end
end

# base/math.jl:90-98
function _evalpoly(x, p)
    Base.require_one_based_indexing(p)
    N = length(p)
    ex = p[end]
    for i in N-1:-1:1
        ex = muladd(x, ex, p[i])
    end
    ex
end

# base/float.jl:492
# In Main, muladd_float → Core.Intrinsics.muladd_float.
muladd(x::T, y::T, z::T) where {T<:IEEEFloat} = Core.Intrinsics.muladd_float(x, y, z)

# base/math.jl:157-160
macro horner(x, p...)
     xesc, pesc = esc(x), esc.(p)
    :(invoke(evalpoly, Tuple{Any, Tuple}, $xesc, ($(pesc...),)))
end

# base/float.jl:692
# In Main, abs_float → Core.Intrinsics.abs_float.
abs(x::IEEEFloat) = Core.Intrinsics.abs_float(x)

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/float.jl:717
isinf(x::IEEEFloat) = abs(x) === oftype(x, Inf)

# base/float.jl:702
isnan(x::AbstractFloat) = (x != x)::Bool

# base/number.jl:364
zero(::Type{T}) where {T<:Number} = convert(T,0)

# base/number.jl:405
one(::Type{T}) where {T<:Number} = convert(T,1)

# base/special/trig.jl:4-10
struct DoubleFloat64
    hi::Float64
    lo::Float64
end
struct DoubleFloat32
    hi::Float64
end

# base/special/trig.jl:56-61
const DS1 = -1.66666666666666324348e-01
const DS2 = 8.33333333332248946124e-03
const DS3 = -1.98412698298579493134e-04
const DS4 = 2.75573137070700676789e-06
const DS5 = -2.50507602534068634195e-08
const DS6 = 1.58969099521155010221e-10

# base/special/trig.jl:75-81
@inline function sin_kernel(y::Float64)
    y² =  y*y
    y⁴ =  y²*y²
    r  =  @horner(y², DS2, DS3, DS4) + y²*y⁴*@horner(y², DS5, DS6)
    y³ =  y²*y
    y+y³*(DS1+y²*r)
end

# base/special/trig.jl:122-127
const DC1 = 4.16666666666666019037e-02
const DC2 = -1.38888888888741095749e-03
const DC3 = 2.48015872894767294178e-05
const DC4 = -2.75573143513906633035e-07
const DC5 = 2.08757232129817482790e-09
const DC6 = -1.13596475577881948265e-11

# base/special/trig.jl:142-149
@inline function cos_kernel(y::Float64)
    y² = y*y
    y⁴ = y²*y²
    r  = y²*@horner(y², DC1, DC2, DC3) + y⁴*y⁴*@horner(y², DC4, DC5, DC6)
    half_y² = 0.5*y²
    w  = 1.0-half_y²
    w + (((1.0-w)-half_y²) + (y²*r))
end

# base/special/trig.jl:211
@inline sincos_kernel(y::Union{Float32, Float64, DoubleFloat32, DoubleFloat64}) = (sin_kernel(y), cos_kernel(y))

# base/special/trig.jl:174-200
function sincos(x::T) where T<:Union{Float32, Float64}
    if abs(x) < T(pi)/4
        if x == zero(T)
            return x, one(T)
        end
        return sincos_kernel(x)
    elseif isnan(x)
        return x, x
    elseif isinf(x)
        return throw_finite_domainerror(:sincos, x)
    end
    n, y = rem_pio2_kernel(x)
    n = n&3
    # calculate both kernels at the reduced y...
    si, co = sincos_kernel(y)
    # ... and use the same selection scheme as above: (sin, cos, -sin, -cos) for
    # sin and (cos, -sin, -cos, sin) for cos
    if n == 0
        return si, co
    elseif n == 1
        return co, -si
    elseif n == 2
        return -si, -co
    else
        return -co, si
    end
end

# base/complex.jl:589-592
function cis(theta::Real)
    s, c = sincos(theta)
    Complex(c, s)
end

# Calls
v0 = cis(0.0)
println((v0.re, v0.im))
v1 = cis(-0.0)
println((v1.re, v1.im))
v2 = cis(1e-16)
println((v2.re, v2.im))
v3 = cis(0.2)
println((v3.re, v3.im))
v4 = cis(-0.25)
println((v4.re, v4.im))
v5 = cis(0.75)
println((v5.re, v5.im))
v6 = cis(NaN)
println((v6.re, v6.im))
