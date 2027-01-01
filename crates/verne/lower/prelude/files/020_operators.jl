# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/operators.jl:59-59
(<:)

#@ base/operators.jl:68-68
>:

#@ base/operators.jl:86-86
supertype(T::DataType) = (@_total_meta; T.super)

#@ base/operators.jl:87-87
supertype(T::UnionAll) = (@_foldable_meta; UnionAll(T.var, supertype(T.body)))

#@ base/operators.jl:89-89
supertype(::TypeEq) = Core.AnyType

#@ base/operators.jl:183-183
signequal(x, y) = signbit(x)::Bool == signbit(y)::Bool

#@ base/operators.jl:184-184
signless(x, y) = signbit(x)::Bool & !signbit(y)::Bool

#@ base/operators.jl:186-186
isequal(x::AbstractFloat, y::AbstractFloat) = (isnan(x) & isnan(y)) | signequal(x, y) & (x == y)::Bool

#@ base/operators.jl:187-187
isequal(x::Real,          y::AbstractFloat) = (isnan(x) & isnan(y)) | signequal(x, y) & (x == y)::Bool

#@ base/operators.jl:188-188
isequal(x::AbstractFloat, y::Real         ) = (isnan(x) & isnan(y)) | signequal(x, y) & (x == y)::Bool

#@ base/operators.jl:223-223
function isless end

#@ base/operators.jl:225-225
isless(x::AbstractFloat, y::AbstractFloat) = (!isnan(x) & (isnan(y) | signless(x, y))) | (x < y)

#@ base/operators.jl:226-226
isless(x::Real,          y::AbstractFloat) = (!isnan(x) & (isnan(y) | signless(x, y))) | (x < y)

#@ base/operators.jl:227-227
isless(x::AbstractFloat, y::Real         ) = (!isnan(x) & (isnan(y) | signless(x, y))) | (x < y)

#@ base/operators.jl:233-234
isless(a::Tuple{BitInteger, BitInteger}, b::Tuple{BitInteger, BitInteger}) =
    isless(a[1], b[1]) | (isequal(a[1], b[1]) & isless(a[2], b[2]))

#@ base/operators.jl:280-280
isgreater(x, y) = isunordered(x) || isunordered(y) ? isless(x, y) : isless(y, x)

#@ base/operators.jl:294-294
isunordered(_) = false

#@ base/operators.jl:295-295
isunordered(x::AbstractFloat) = isnan(x)

#@ base/operators.jl:296-296
isunordered(::Missing) = true

#@ base/operators.jl:299-299
==(T::TypeVar, S::Type) = false

#@ base/operators.jl:300-300
==(T::Type, S::TypeVar) = false

#@ base/operators.jl:352-352
const ≡ = ===

#@ base/operators.jl:374-374
const ≢ = !==

#@ base/operators.jl:453-453
const ≤ = <=

#@ base/operators.jl:490-490
isless(x::Real, y::Real) = x<y

#@ base/operators.jl:511-511
cmp(x, y) = isless(x, y) ? -1 : ifelse(isless(y, x), 1, 0)

#@ base/operators.jl:519-519
cmp(<, x, y) = (x < y) ? -1 : ifelse(y < x, 1, 0)

#@ base/operators.jl:522-522
cmp(x::Integer, y::Integer) = ifelse(isless(x, y), -1, ifelse(isless(y, x), 1, 0))

#@ base/operators.jl:540-540
max(x, y) = ifelse(isless(y, x), x, y)

#@ base/operators.jl:558-558
min(x,y) = ifelse(isless(y, x), y, x)

#@ base/operators.jl:573-573
minmax(x,y) = isless(y, x) ? (y, x) : (x, y)

#@ base/operators.jl:590-590
identity(@nospecialize x) = x

#@ base/operators.jl:592-592
+(x::Number) = x

#@ base/operators.jl:593-593
*(x::Number) = x

#@ base/operators.jl:594-594
(&)(x::Integer) = x

#@ base/operators.jl:595-595
(|)(x::Integer) = x

#@ base/operators.jl:596-596
xor(x::Integer) = x

#@ base/operators.jl:598-598
const ⊻ = xor

#@ base/operators.jl:599-599
const ⊼ = nand

#@ base/operators.jl:600-600
const ⊽ = nor

#@ base/operators.jl:607-607
afoldl(op, a) = a

#@ base/operators.jl:608-648
function afoldl(op, a, bs...)
    @_terminates_locally_meta
    l = length(bs)
    i =  0; y = a;            l == i && return y
    #@nexprs 31 i -> (y = op(y, bs[i]); l == i && return y)
    i =  1; y = op(y, bs[i]); l == i && return y
    i =  2; y = op(y, bs[i]); l == i && return y
    i =  3; y = op(y, bs[i]); l == i && return y
    i =  4; y = op(y, bs[i]); l == i && return y
    i =  5; y = op(y, bs[i]); l == i && return y
    i =  6; y = op(y, bs[i]); l == i && return y
    i =  7; y = op(y, bs[i]); l == i && return y
    i =  8; y = op(y, bs[i]); l == i && return y
    i =  9; y = op(y, bs[i]); l == i && return y
    i = 10; y = op(y, bs[i]); l == i && return y
    i = 11; y = op(y, bs[i]); l == i && return y
    i = 12; y = op(y, bs[i]); l == i && return y
    i = 13; y = op(y, bs[i]); l == i && return y
    i = 14; y = op(y, bs[i]); l == i && return y
    i = 15; y = op(y, bs[i]); l == i && return y
    i = 16; y = op(y, bs[i]); l == i && return y
    i = 17; y = op(y, bs[i]); l == i && return y
    i = 18; y = op(y, bs[i]); l == i && return y
    i = 19; y = op(y, bs[i]); l == i && return y
    i = 20; y = op(y, bs[i]); l == i && return y
    i = 21; y = op(y, bs[i]); l == i && return y
    i = 22; y = op(y, bs[i]); l == i && return y
    i = 23; y = op(y, bs[i]); l == i && return y
    i = 24; y = op(y, bs[i]); l == i && return y
    i = 25; y = op(y, bs[i]); l == i && return y
    i = 26; y = op(y, bs[i]); l == i && return y
    i = 27; y = op(y, bs[i]); l == i && return y
    i = 28; y = op(y, bs[i]); l == i && return y
    i = 29; y = op(y, bs[i]); l == i && return y
    i = 30; y = op(y, bs[i]); l == i && return y
    i = 31; y = op(y, bs[i]); l == i && return y
    for i in (i + 1):l
        y = op(y, bs[i])
    end
    return y
end

#@ base/operators.jl:651-661 made 656
+(a, b, c, xs...) = begin
        @inline
        afoldl(+, (a + b) + c, xs...)
    end

#@ base/operators.jl:651-661 made 656
+%(a, b, c, xs...) = begin
        @inline
        afoldl(+%, (a +% b) +% c, xs...)
    end

#@ base/operators.jl:651-661 made 656
*(a, b, c, xs...) = begin
        @inline
        afoldl(*, (a * b) * c, xs...)
    end

#@ base/operators.jl:651-661 made 656
*%(a, b, c, xs...) = begin
        @inline
        afoldl(*%, (a *% b) *% c, xs...)
    end

#@ base/operators.jl:651-661 made 656
|(a, b, c, xs...) = begin
        @inline
        afoldl(|, (a | b) | c, xs...)
    end

#@ base/operators.jl:651-661 made 656
xor(a, b, c, xs...) = begin
        @inline
        afoldl(xor, xor(xor(a, b), c), xs...)
    end

#@ base/operators.jl:651-661 made 656
min(a, b, c, xs...) = begin
        @inline
        afoldl(min, min(min(a, b), c), xs...)
    end

#@ base/operators.jl:651-661 made 656
max(a, b, c, xs...) = begin
        @inline
        afoldl(max, max(max(a, b), c), xs...)
    end

#@ base/operators.jl:651-661 made 656
kron(a, b, c, xs...) = begin
        @inline
        afoldl(kron, kron(kron(a, b), c), xs...)
    end

#@ base/operators.jl:663-663
function kron! end

#@ base/operators.jl:665-665
const var"'" = adjoint

#@ base/operators.jl:694-694
\(x,y) = adjoint(adjoint(y)/adjoint(x))

#@ base/operators.jl:720-725
function <<(x::Integer, c::Integer)
    @inline
    typemin(Int) <= c <= typemax(Int) && return x << (c % Int)
    (x >= 0 || c >= 0) && return zero(x) << 0  # for type stability
    oftype(x, -1)
end

#@ base/operators.jl:726-732
function <<(x::Integer, c::Unsigned)
    @inline
    if c isa UInt
        throw(MethodError(<<, (x, c)))
    end
    c <= typemax(UInt) ? x << (c % UInt) : zero(x) << UInt(0)
end

#@ base/operators.jl:733-733
<<(x::Integer, c::Int) = c >= 0 ? x << unsigned(c) : x >> unsigned(-c)

#@ base/operators.jl:765-773
function >>(x::Integer, c::Integer)
    @inline
    if c isa UInt
        throw(MethodError(>>, (x, c)))
    end
    typemin(Int) <= c <= typemax(Int) && return x >> (c % Int)
    (x >= 0 || c < 0) && return zero(x) >> 0
    oftype(x, -1)
end

#@ base/operators.jl:774-774
>>(x::Integer, c::Int) = c >= 0 ? x >> unsigned(c) : x << unsigned(-c)

#@ base/operators.jl:803-806
function >>>(x::Integer, c::Integer)
    @inline
    typemin(Int) <= c <= typemax(Int) ? x >>> (c % Int) : zero(x) >>> 0
end

#@ base/operators.jl:807-813
function >>>(x::Integer, c::Unsigned)
    @inline
    if c isa UInt
        throw(MethodError(>>>, (x, c)))
    end
    c <= typemax(UInt) ? x >>> (c % UInt) : zero(x) >>> 0
end

#@ base/operators.jl:814-814
>>>(x::Integer, c::Int) = c >= 0 ? x >>> unsigned(c) : x << unsigned(-c)

#@ base/operators.jl:843-843
const % = rem

#@ base/operators.jl:871-871
const ÷ = div

#@ base/operators.jl:899-899
mod1(x::T, y::T) where {T<:Real} = (m = mod(x, y); iszero(m) ? y : m)

#@ base/operators.jl:928-928
cldmod1(x, y) = (cld(x, y), mod1(x, y))

#@ base/operators.jl:937-937
fldmod1(x, y) = (fld1(x, y), mod1(x, y))

#@ base/operators.jl:960-960
widen(x::T) where {T} = convert(widen(T), x)

#@ base/operators.jl:961-961
widen(x::Type{T}) where {T} = throw(MethodError(widen, (T,)))

#@ base/operators.jl:962-962
widen(x::Type{Union{}}, slurp...) = throw(MethodError(widen, (Union{},)))

#@ base/operators.jl:986-986
|>(x, f) = f(x)

#@ base/operators.jl:988-988
_stable_typeof(x) = typeof(x)

#@ base/operators.jl:989-989
_stable_typeof(::Type{T}) where {T} = @isdefined(T) && !Core.has_free_typevars(T) ? Type{T} : DataType

#@ base/operators.jl:1014-1018
struct Returns{V} <: Function
    value::V
    Returns{V}(value) where {V} = new{V}(value)
    Returns(value) = new{_stable_typeof(value)}(value)
end

#@ base/operators.jl:1070-1070
function ∘ end

#@ base/operators.jl:1103-1108
struct ComposedFunction{O,I} <: Function
    outer::O
    inner::I
    ComposedFunction{O, I}(outer, inner) where {O, I} = new{O, I}(outer, inner)
    ComposedFunction(outer, inner) = new{Core.Typeof(outer),Core.Typeof(inner)}(outer, inner)
end

#@ base/operators.jl:1111-1111
unwrap_composed(c::ComposedFunction) = (unwrap_composed(c.outer)..., unwrap_composed(c.inner)...)

#@ base/operators.jl:1112-1112
unwrap_composed(c) = (maybeconstructor(c),)

#@ base/operators.jl:1113-1113
call_composed(fs, x, kw) = (@inline; fs[1](call_composed(tail(fs), x, kw)))

#@ base/operators.jl:1114-1114
call_composed(fs::Tuple{Any}, x, kw) = fs[1](x...; kw...)

#@ base/operators.jl:1116-1116
struct Constructor{F} <: Function end

#@ base/operators.jl:1118-1118
maybeconstructor(::Type{F}) where {F} = Constructor{F}()

#@ base/operators.jl:1119-1119
maybeconstructor(f) = f

#@ base/operators.jl:1121-1121
∘(f) = f

#@ base/operators.jl:1122-1122
∘(f, g) = ComposedFunction(f, g)
