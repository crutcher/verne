# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/fastmath.jl:102-125
function make_fastmath(expr::Expr)
    if expr.head === :quote
        return expr
    elseif expr.head === :call && expr.args[1] === :^
        ea = expr.args
        if length(ea) >= 3 && isa(ea[3], Int)
            # mimic Julia's literal_pow lowering of literal integer powers
            return Expr(:call, :(Base.FastMath.pow_fast), make_fastmath(ea[2]), Val(ea[3]))
        end
    end
    op = get(rewrite_op, expr.head, :nothing)
    if op !== :nothing
        var = expr.args[1]
        rhs = expr.args[2]
        if isa(var, Symbol)
            # simple assignment
            expr = :($var = $op($var, $rhs))
        end
        # It is hard to optimize array[i += 1] += 1
        # and array[end] += 1 without bugs. (#47241)
        # We settle for not optimizing the op= call.
    end
    Base.exprarray(make_fastmath(expr.head), Base.mapany(make_fastmath, expr.args))
end

#@ base/fastmath.jl:126-132
function make_fastmath(symb::Symbol)
    fast_symb = get(fast_op, symb, :nothing)
    if fast_symb === :nothing
        return symb
    end
    :(Base.FastMath.$fast_symb)
end

#@ base/fastmath.jl:133-133
make_fastmath(expr) = expr

#@ base/fastmath.jl:163-163
const FloatTypes = Union{Float16,Float32,Float64}

#@ base/fastmath.jl:165-165
sub_fast(x::FloatTypes) = neg_float_fast(x)

#@ base/fastmath.jl:167-167
add_fast(x::T, y::T) where {T<:FloatTypes} = add_float_fast(x, y)

#@ base/fastmath.jl:168-168
sub_fast(x::T, y::T) where {T<:FloatTypes} = sub_float_fast(x, y)

#@ base/fastmath.jl:169-169
mul_fast(x::T, y::T) where {T<:FloatTypes} = mul_float_fast(x, y)

#@ base/fastmath.jl:170-170
div_fast(x::T, y::T) where {T<:FloatTypes} = div_float_fast(x, y)

#@ base/fastmath.jl:171-171
max_fast(x::T, y::T) where {T<:FloatTypes} = max_float_fast(x, y)

#@ base/fastmath.jl:172-172
min_fast(x::T, y::T) where {T<:FloatTypes} = min_float_fast(x, y)

#@ base/fastmath.jl:173-173
minmax_fast(x::T, y::T) where {T<:FloatTypes} = (min_fast(x, y), max_fast(x, y))

#@ base/fastmath.jl:180-180
eq_fast(x::T, y::T) where {T<:FloatTypes} = eq_float_fast(x, y)

#@ base/fastmath.jl:181-181
ne_fast(x::T, y::T) where {T<:FloatTypes} = ne_float_fast(x, y)

#@ base/fastmath.jl:182-182
lt_fast(x::T, y::T) where {T<:FloatTypes} = lt_float_fast(x, y)

#@ base/fastmath.jl:183-183
le_fast(x::T, y::T) where {T<:FloatTypes} = le_float_fast(x, y)

#@ base/fastmath.jl:184-184
gt_fast(x, y) = lt_fast(y, x)

#@ base/fastmath.jl:185-185
ge_fast(x, y) = le_fast(y, x)

#@ base/fastmath.jl:187-187
isinf_fast(x) = false

#@ base/fastmath.jl:188-188
isfinite_fast(x) = true

#@ base/fastmath.jl:189-189
isnan_fast(x) = false

#@ base/fastmath.jl:190-190
issubnormal_fast(x) = false

#@ base/fastmath.jl:246-252 made 250 in FastMath
abs_fast(xs...) = abs(xs...)

#@ base/fastmath.jl:246-252 made 250 in FastMath
abs2_fast(xs...) = abs2(xs...)

#@ base/fastmath.jl:246-252 made 250 in FastMath
conj_fast(xs...) = conj(xs...)

#@ base/fastmath.jl:246-252 made 250 in FastMath
inv_fast(xs...) = inv(xs...)

#@ base/fastmath.jl:246-252 made 250 in FastMath
sign_fast(xs...) = sign(xs...)

#@ base/fastmath.jl:254-265 made 258 in FastMath
sub_fast(xs...) = -((xs...))

#@ base/fastmath.jl:254-265 made 260 in FastMath
sub_fast(x::Number, y::Number, zs::Number...) = sub_fast(promote(x, y, zs...)...)

#@ base/fastmath.jl:254-265 made 263 in FastMath
(sub_fast(x::T, ys::T...) where T <: Number) = -(x, ys...)

#@ base/fastmath.jl:254-265 made 258 in FastMath
div_fast(xs...) = (/)(xs...)

#@ base/fastmath.jl:254-265 made 260 in FastMath
div_fast(x::Number, y::Number, zs::Number...) = div_fast(promote(x, y, zs...)...)

#@ base/fastmath.jl:254-265 made 263 in FastMath
(div_fast(x::T, ys::T...) where T <: Number) = /(x, ys...)

#@ base/fastmath.jl:254-265 made 258 in FastMath
eq_fast(xs...) = (==)(xs...)

#@ base/fastmath.jl:254-265 made 260 in FastMath
eq_fast(x::Number, y::Number, zs::Number...) = eq_fast(promote(x, y, zs...)...)

#@ base/fastmath.jl:254-265 made 263 in FastMath
(eq_fast(x::T, ys::T...) where T <: Number) = ==(x, ys...)

#@ base/fastmath.jl:254-265 made 258 in FastMath
ne_fast(xs...) = (!=)(xs...)

#@ base/fastmath.jl:254-265 made 260 in FastMath
ne_fast(x::Number, y::Number, zs::Number...) = ne_fast(promote(x, y, zs...)...)

#@ base/fastmath.jl:254-265 made 263 in FastMath
(ne_fast(x::T, ys::T...) where T <: Number) = !=(x, ys...)

#@ base/fastmath.jl:254-265 made 258 in FastMath
lt_fast(xs...) = (<)(xs...)

#@ base/fastmath.jl:254-265 made 260 in FastMath
lt_fast(x::Number, y::Number, zs::Number...) = lt_fast(promote(x, y, zs...)...)

#@ base/fastmath.jl:254-265 made 263 in FastMath
(lt_fast(x::T, ys::T...) where T <: Number) = <(x, ys...)

#@ base/fastmath.jl:254-265 made 258 in FastMath
le_fast(xs...) = (<=)(xs...)

#@ base/fastmath.jl:254-265 made 260 in FastMath
le_fast(x::Number, y::Number, zs::Number...) = le_fast(promote(x, y, zs...)...)

#@ base/fastmath.jl:254-265 made 263 in FastMath
(le_fast(x::T, ys::T...) where T <: Number) = <=(x, ys...)

#@ base/fastmath.jl:254-265 made 258 in FastMath
cmp_fast(xs...) = cmp(xs...)

#@ base/fastmath.jl:254-265 made 260 in FastMath
cmp_fast(x::Number, y::Number, zs::Number...) = cmp_fast(promote(x, y, zs...)...)

#@ base/fastmath.jl:254-265 made 263 in FastMath
(cmp_fast(x::T, ys::T...) where T <: Number) = cmp(x, ys...)

#@ base/fastmath.jl:254-265 made 258 in FastMath
rem_fast(xs...) = rem(xs...)

#@ base/fastmath.jl:254-265 made 260 in FastMath
rem_fast(x::Number, y::Number, zs::Number...) = rem_fast(promote(x, y, zs...)...)

#@ base/fastmath.jl:254-265 made 263 in FastMath
(rem_fast(x::T, ys::T...) where T <: Number) = rem(x, ys...)

#@ base/fastmath.jl:254-265 made 258 in FastMath
minmax_fast(xs...) = minmax(xs...)

#@ base/fastmath.jl:254-265 made 260 in FastMath
minmax_fast(x::Number, y::Number, zs::Number...) = minmax_fast(promote(x, y, zs...)...)

#@ base/fastmath.jl:254-265 made 263 in FastMath
(minmax_fast(x::T, ys::T...) where T <: Number) = minmax(x, ys...)

#@ base/fastmath.jl:267-291 made 270 in FastMath
add_fast(x) = +x

#@ base/fastmath.jl:267-291 made 272 in FastMath
add_fast(x, y) = x + y

#@ base/fastmath.jl:267-291 made 274 in FastMath
add_fast(x::Number, y::Number) = add_fast(promote(x, y)...)

#@ base/fastmath.jl:267-291 made 277 in FastMath
(add_fast(x::T, y::T) where T <: Number) = x + y

#@ base/fastmath.jl:267-291 made 281 in FastMath
add_fast(a, b, c, xs...) = begin
        @inline
        afoldl(add_fast, add_fast(add_fast(a, b), c), xs...)
    end

#@ base/fastmath.jl:267-291 made 286 in FastMath
add_fast(a::Number, b::Number, c::Number, xs::Number...) = add_fast(promote(a, b, c, xs...)...)

#@ base/fastmath.jl:267-291 made 289 in FastMath
(add_fast(a::T, b::T, c::T, xs::T...) where T <: Number) = begin
        @inline
        afoldl(add_fast, add_fast(add_fast(a, b), c), xs...)
    end

#@ base/fastmath.jl:267-291 made 270 in FastMath
mul_fast(x) = (*)(x)

#@ base/fastmath.jl:267-291 made 272 in FastMath
mul_fast(x, y) = x * y

#@ base/fastmath.jl:267-291 made 274 in FastMath
mul_fast(x::Number, y::Number) = mul_fast(promote(x, y)...)

#@ base/fastmath.jl:267-291 made 277 in FastMath
(mul_fast(x::T, y::T) where T <: Number) = x * y

#@ base/fastmath.jl:267-291 made 281 in FastMath
mul_fast(a, b, c, xs...) = begin
        @inline
        afoldl(mul_fast, mul_fast(mul_fast(a, b), c), xs...)
    end

#@ base/fastmath.jl:267-291 made 286 in FastMath
mul_fast(a::Number, b::Number, c::Number, xs::Number...) = mul_fast(promote(a, b, c, xs...)...)

#@ base/fastmath.jl:267-291 made 289 in FastMath
(mul_fast(a::T, b::T, c::T, xs::T...) where T <: Number) = begin
        @inline
        afoldl(mul_fast, mul_fast(mul_fast(a, b), c), xs...)
    end

#@ base/fastmath.jl:267-291 made 270 in FastMath
min_fast(x) = min(x)

#@ base/fastmath.jl:267-291 made 272 in FastMath
min_fast(x, y) = min(x, y)

#@ base/fastmath.jl:267-291 made 274 in FastMath
min_fast(x::Number, y::Number) = min_fast(promote(x, y)...)

#@ base/fastmath.jl:267-291 made 277 in FastMath
(min_fast(x::T, y::T) where T <: Number) = min(x, y)

#@ base/fastmath.jl:267-291 made 281 in FastMath
min_fast(a, b, c, xs...) = begin
        @inline
        afoldl(min_fast, min_fast(min_fast(a, b), c), xs...)
    end

#@ base/fastmath.jl:267-291 made 286 in FastMath
min_fast(a::Number, b::Number, c::Number, xs::Number...) = min_fast(promote(a, b, c, xs...)...)

#@ base/fastmath.jl:267-291 made 289 in FastMath
(min_fast(a::T, b::T, c::T, xs::T...) where T <: Number) = begin
        @inline
        afoldl(min_fast, min_fast(min_fast(a, b), c), xs...)
    end

#@ base/fastmath.jl:267-291 made 270 in FastMath
max_fast(x) = max(x)

#@ base/fastmath.jl:267-291 made 272 in FastMath
max_fast(x, y) = max(x, y)

#@ base/fastmath.jl:267-291 made 274 in FastMath
max_fast(x::Number, y::Number) = max_fast(promote(x, y)...)

#@ base/fastmath.jl:267-291 made 277 in FastMath
(max_fast(x::T, y::T) where T <: Number) = max(x, y)

#@ base/fastmath.jl:267-291 made 281 in FastMath
max_fast(a, b, c, xs...) = begin
        @inline
        afoldl(max_fast, max_fast(max_fast(a, b), c), xs...)
    end

#@ base/fastmath.jl:267-291 made 286 in FastMath
max_fast(a::Number, b::Number, c::Number, xs::Number...) = max_fast(promote(a, b, c, xs...)...)

#@ base/fastmath.jl:267-291 made 289 in FastMath
(max_fast(a::T, b::T, c::T, xs::T...) where T <: Number) = begin
        @inline
        afoldl(max_fast, max_fast(max_fast(a, b), c), xs...)
    end

#@ base/fastmath.jl:300-303
@inline function pow_fast(x::T, y::Integer) where T <: Base.IEEEFloat
    z = y % Int32
    z == y ? pow_fast(x, z) : x^y
end

#@ base/fastmath.jl:307-307
pow_fast(x::FloatTypes, ::Val{p}) where {p} = pow_fast(x, p) # inlines already via llvm.powi
