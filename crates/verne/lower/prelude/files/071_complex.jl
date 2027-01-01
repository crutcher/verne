# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/complex.jl:1050-1091
function atanh(z::Complex{T}) where T
    z = float(z)
    Tf = float(T)
    x, y = reim(z)
    ax = abs(x)
    ay = abs(y)
    θ = sqrt(floatmax(Tf))/4
    if ax > θ || ay > θ #Prevent overflow
        if isnan(y)
            if isinf(x)
                return Complex(copysign(zero(x),x), y)
            else
                return Complex(real(inv(z)), y)
            end
        end
        if isinf(y)
            return Complex(copysign(zero(x),x), copysign(oftype(y,pi)/2, y))
        end
        return Complex(real(inv(z)), copysign(oftype(y,pi)/2, y))
    end
    β = copysign(one(Tf), x)
    z *= β
    x, y = reim(z)
    if x == 1
        if y == 0
            ξ = oftype(x, Inf)
            η = y
        else
            ξ = log(sqrt(sqrt(muladd(y, y, 4)))/sqrt(ay))
            η = copysign(oftype(y,pi)/2 + atan(ay/2), y)/2
        end
    else #Normal case
        ysq = ay^2
        if x == 0
            ξ = x
        else
            ξ = log1p(4x/(muladd(1-x, 1-x, ysq)))/4
        end
        η = angle(Complex((1-x)*(1+x)-ysq, 2y))/2
    end
    β * Complex(ξ, η)
end

#@ base/complex.jl:1131-1131
float(z::Complex{<:AbstractFloat}) = z

#@ base/complex.jl:1132-1132
float(z::Complex) = Complex(float(real(z)), float(imag(z)))

#@ base/complex.jl:1134-1134
big(::Type{Complex{T}}) where {T<:Real} = Complex{big(T)}

#@ base/complex.jl:1135-1135
big(z::Complex{T}) where {T<:Real} = Complex{big(T)}(z)

#@ base/complex.jl:1155-1155
complex(A::AbstractArray{<:Complex}) = A

#@ base/complex.jl:1157-1162
function complex(A::AbstractArray{T}) where T
    if !isconcretetype(T)
        error("`complex` not defined on abstractly-typed arrays; please convert to a more specific type")
    end
    convert(AbstractArray{typeof(complex(zero(T)))}, A)
end

#@ base/complex.jl:1166-1166
eps(z::Complex{<:AbstractFloat}) = hypot(eps(real(z)), eps(imag(z)))

#@ base/complex.jl:1168-1168
eps(::Type{Complex{T}}) where {T<:AbstractFloat} = sqrt(2*one(T))*eps(T)
