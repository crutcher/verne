# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/promotion.jl:411-415
function _promote(x, y, zs...)
    @inline
    R = promote_typeof(x, y, zs...)
    return (convert(R, x), convert(R, y), convert(Tuple{Vararg{R}}, zs)...)
end

#@ base/promotion.jl:420-420
promote() = ()

#@ base/promotion.jl:421-421
promote(x) = (x,)

#@ base/promotion.jl:423-428
function promote(x, y)
    @inline
    px, py = _promote(x, y)
    not_sametype((x,y), (px,py))
    px, py
end

#@ base/promotion.jl:429-434
function promote(x, y, z)
    @inline
    px, py, pz = _promote(x, y, z)
    not_sametype((x,y,z), (px,py,pz))
    px, py, pz
end

#@ base/promotion.jl:435-439
function promote(x, y, z, a...)
    p = _promote(x, y, z, a...)
    not_sametype((x, y, z, a...), p)
    p
end

#@ base/promotion.jl:441-441
promote(x::T, y::T, zs::T...) where {T} = (x, y, zs...)

#@ base/promotion.jl:443-443
not_sametype(x::T, y::T) where {T} = sametype_error(x)

#@ base/promotion.jl:445-445
not_sametype(x, y) = nothing

#@ base/promotion.jl:447-452
function sametype_error(input)
    @noinline
    error("promotion of types ",
          join(map(x->string(typeof(x)), input), ", ", " and "),
          " failed to change any arguments")
end

#@ base/promotion.jl:454-454
+(x::Number, y::Number) = +(promote(x,y)...)

#@ base/promotion.jl:455-455
*(x::Number, y::Number) = *(promote(x,y)...)

#@ base/promotion.jl:456-456
-(x::Number, y::Number) = -(promote(x,y)...)

#@ base/promotion.jl:457-457
/(x::Number, y::Number) = /(promote(x,y)...)

#@ base/promotion.jl:459-459
+%(x::Number, y::Number) = +%(promote(x,y)...)

#@ base/promotion.jl:460-460
*%(x::Number, y::Number) = *%(promote(x,y)...)

#@ base/promotion.jl:461-461
-%(x::Number, y::Number) = -%(promote(x,y)...)

#@ base/promotion.jl:507-507
^(x::Number, y::Number) = ^(promote(x,y)...)

#@ base/promotion.jl:509-509
fma(x::Number, y::Number, z::Number) = fma(promote(x,y,z)...)

#@ base/promotion.jl:510-514
function muladd(a::Number, b::Number, c::Number)
    _a, _b, _c = promote(a, b, c)
    ((a === false) || (b === false)) && return _c
    return muladd(_a, _b, _c)
end

#@ base/promotion.jl:516-516
==(x::Number, y::Number) = (==)(promote(x,y)...)

#@ base/promotion.jl:517-517
<( x::Real, y::Real)     = (< )(promote(x,y)...)

#@ base/promotion.jl:518-518
<=(x::Real, y::Real)     = (<=)(promote(x,y)...)

#@ base/promotion.jl:520-520
rem(x::Real, y::Real) = rem(promote(x,y)...)

#@ base/promotion.jl:521-521
mod(x::Real, y::Real) = mod(promote(x,y)...)

#@ base/promotion.jl:522-522
mod1(x::Real, y::Real) = mod1(promote(x,y)...)

#@ base/promotion.jl:523-523
fld1(x::Real, y::Real) = cld(promote(x,y)...)

#@ base/promotion.jl:525-525
max(x::Real, y::Real) = max(promote(x,y)...)

#@ base/promotion.jl:526-526
min(x::Real, y::Real) = min(promote(x,y)...)

#@ base/promotion.jl:527-527
minmax(x::Real, y::Real) = minmax(promote(x, y)...)

#@ base/promotion.jl:529-532
function TupleOrBottom(tt...)
    any(p -> p === Union{}, tt) && return Union{}
    return Tuple{tt...}
end

#@ base/promotion.jl:641-645
function promote_op(f, S::Type...)
    argT = TupleOrBottom(S...)
    argT === Union{} && return Union{}
    return _return_type(f, argT)
end

#@ base/promotion.jl:650-650
no_op_err(name, T) = error(name," not defined for ",T)

#@ base/promotion.jl:651-651
(+)(x::T, y::T) where {T<:Number} = no_op_err("+", T)

#@ base/promotion.jl:652-652
(*)(x::T, y::T) where {T<:Number} = no_op_err("*", T)

#@ base/promotion.jl:653-653
(-)(x::T, y::T) where {T<:Number} = no_op_err("-", T)

#@ base/promotion.jl:654-654
(/)(x::T, y::T) where {T<:Number} = no_op_err("/", T)

#@ base/promotion.jl:655-655
(^)(x::T, y::T) where {T<:Number} = no_op_err("^", T)

#@ base/promotion.jl:657-657
fma(x::T, y::T, z::T) where {T<:Number} = no_op_err("fma", T)

#@ base/promotion.jl:658-658
fma(x::Integer, y::Integer, z::Integer) = x*y+z

#@ base/promotion.jl:659-659
muladd(x::T, y::T, z::T) where {T<:Number} = x*y+z

#@ base/promotion.jl:661-661
(&)(x::T, y::T) where {T<:Integer} = no_op_err("&", T)

#@ base/promotion.jl:662-662
(|)(x::T, y::T) where {T<:Integer} = no_op_err("|", T)

#@ base/promotion.jl:663-663
xor(x::T, y::T) where {T<:Integer} = no_op_err("xor", T)

#@ base/promotion.jl:665-665
(==)(x::T, y::T) where {T<:Number} = x === y

#@ base/promotion.jl:666-666
(< )(x::T, y::T) where {T<:Real} = no_op_err("<" , T)

#@ base/promotion.jl:667-667
(<=)(x::T, y::T) where {T<:Real} = (x == y) | (x < y)

#@ base/promotion.jl:669-669
rem(x::T, y::T) where {T<:Real} = no_op_err("rem", T)

#@ base/promotion.jl:670-670
mod(x::T, y::T) where {T<:Real} = no_op_err("mod", T)

#@ base/promotion.jl:672-672
min(x::Real) = x

#@ base/promotion.jl:673-673
max(x::Real) = x

#@ base/promotion.jl:674-674
minmax(x::Real) = (x, x)

#@ base/promotion.jl:676-676
max(x::T, y::T) where {T<:Real} = ifelse(y < x, x, y)

#@ base/promotion.jl:677-677
min(x::T, y::T) where {T<:Real} = ifelse(y < x, y, x)

#@ base/promotion.jl:678-678
minmax(x::T, y::T) where {T<:Real} = y < x ? (y, x) : (x, y)

#@ base/promotion.jl:680-680
flipsign(x::T, y::T) where {T<:Signed} = no_op_err("flipsign", T)
