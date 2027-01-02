# The small prelude (#2065): the reference Julia's own text, each block pinned to its lines by the `#@` line
# above it. Checked by tools/typescript/src/prelude.ts --check; see ../README.md.

#@ base/operators.jl:181-181
isequal(x, y) = (x == y)::Bool # all `missing` cases are handled in missing.jl

#@ base/operators.jl:323-323
!=(x, y) = !(x == y)

#@ base/operators.jl:325-325
const ≠ = !=

#@ base/operators.jl:402-402
<(x, y) = isless(x, y)

#@ base/operators.jl:428-428
>(x, y) = y < x

#@ base/operators.jl:452-452
<=(x, y) = (x < y) | (x == y)

#@ base/operators.jl:484-484
>=(x, y) = (y <= x)

#@ base/operators.jl:486-486
const ≥ = >=

#@ base/operators.jl:1269-1269
!=(x) = Fix2(!=, x)

#@ base/operators.jl:1282-1282
>=(x) = Fix2(>=, x)

#@ base/operators.jl:1308-1308
>(x) = Fix2(>, x)

#@ base/operators.jl:1070-1070
function ∘ end

#@ base/operators.jl:1103-1108
struct ComposedFunction{O,I} <: Function
    outer::O
    inner::I
    ComposedFunction{O, I}(outer, inner) where {O, I} = new{O, I}(outer, inner)
    ComposedFunction(outer, inner) = new{Core.Typeof(outer),Core.Typeof(inner)}(outer, inner)
end

#@ base/operators.jl:1110-1110 positional
(c::ComposedFunction)(x...) = call_composed(unwrap_composed(c), x, ())

#@ base/operators.jl:1111-1112
unwrap_composed(c::ComposedFunction) = (unwrap_composed(c.outer)..., unwrap_composed(c.inner)...)
unwrap_composed(c) = (maybeconstructor(c),)

#@ base/operators.jl:1113-1114 positional
call_composed(fs, x, kw) = (@inline; fs[1](call_composed(tail(fs), x, kw)))
call_composed(fs::Tuple{Any}, x, kw) = kw === () ? fs[1](x...) : fs[1](x...; kw...)

#@ base/operators.jl:1116-1116
struct Constructor{F} <: Function end

#@ base/operators.jl:1117-1117 positional
(::Constructor{F})(args...) where {F} = (@inline; F(args...))

#@ base/operators.jl:1118-1119
maybeconstructor(::Type{F}) where {F} = Constructor{F}()
maybeconstructor(f) = f

#@ base/operators.jl:1121-1123
∘(f) = f
∘(f, g) = ComposedFunction(f, g)
∘(f, g, h...) = ∘(f ∘ g, h...)

#@ base/operators.jl:1167-1168
!(f::Function) = (!) ∘ f
!(f::ComposedFunction{typeof(!)}) = f.inner #allows !!f === f
