# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/div.jl:77-77
div(a, b) = div(a, b, RoundToZero)

#@ base/div.jl:198-198
fld(a, b) = div(a, b, RoundDown)

#@ base/div.jl:245-245
cld(a, b) = div(a, b, RoundUp)

#@ base/div.jl:254-254
fld1(a, b) = cld(a, b)

#@ base/div.jl:275-275
divrem(x, y) = divrem(x, y, RoundToZero)

#@ base/div.jl:389-389
fldmod(x, y) = divrem(x, y, RoundDown)

#@ base/div.jl:434-434
fld(a::T, b::T) where {T<:Union{Integer,AbstractFloat}} = div(a, b, RoundDown)

#@ base/div.jl:435-435
cld(a::T, b::T) where {T<:Union{Integer,AbstractFloat}} = div(a, b, RoundUp)

#@ base/div.jl:440-440
fld(x::Real, y::Real) = div(promote(x, y)..., RoundDown)

#@ base/div.jl:441-441
cld(x::Real, y::Real) = div(promote(x, y)..., RoundUp)

#@ base/div.jl:442-442
fld(x::Signed, y::Unsigned) = div(x, y, RoundDown)

#@ base/div.jl:443-443
fld(x::Unsigned, y::Signed) = div(x, y, RoundDown)

#@ base/div.jl:444-444
cld(x::Signed, y::Unsigned) = div(x, y, RoundUp)

#@ base/div.jl:445-445
cld(x::Unsigned, y::Signed) = div(x, y, RoundUp)

#@ base/div.jl:446-446
fld(x::T, y::T) where {T<:Real} = throw(MethodError(div, (x, y, RoundDown)))

#@ base/div.jl:447-447
cld(x::T, y::T) where {T<:Real} = throw(MethodError(div, (x, y, RoundUp)))

#@ base/div.jl:494-495
_sdiv_nocheck(x::T, y::T) where {T<:BitSigned} =
    Core.sizeof(Int) == 4 && T === Int128 ? div(x, y) : sdiv_int(x, y)
