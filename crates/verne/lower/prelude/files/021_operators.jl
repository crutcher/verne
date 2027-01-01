# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/operators.jl:1123-1123
∘(f, g, h...) = ∘(f ∘ g, h...)

#@ base/operators.jl:1167-1167
!(f::Function) = (!) ∘ f

#@ base/operators.jl:1245-1245
isequal(x) = Fix2(isequal, x)

#@ base/operators.jl:1256-1256
==(x) = Fix2(==, x)

#@ base/operators.jl:1295-1295
<=(x) = Fix2(<=, x)

#@ base/operators.jl:1321-1321
<(x) = Fix2(<, x)

#@ base/operators.jl:1352-1352
splat(f) = Splat(f)

#@ base/operators.jl:1368-1371
struct Splat{F} <: Function
    f::F
    Splat(f) = new{Core.Typeof(f)}(f)
end

#@ base/operators.jl:1372-1372
(s::Splat)(args) = s.f(args...)

#@ base/operators.jl:1401-1401
unsplat(f) = f ∘ tuple

#@ base/operators.jl:1402-1402
unsplat(s::Splat) = s.f

#@ base/operators.jl:1403-1403
splat(f::ComposedFunction{<:Any,typeof(tuple)}) = f.outer

#@ base/operators.jl:1424-1424
tap(f) = x -> (f(x); x)

#@ base/operators.jl:1439-1439
in(x) = Fix2(in, x)

#@ base/operators.jl:1441-1441
in(x, itr::Any) = any(==(x), itr)

#@ base/operators.jl:1445-1445
in(x, itr::Tuple) = _in_tuple(x, itr)

#@ base/operators.jl:1449-1457
function _in_tuple(x, @nospecialize(itr::Tuple), result = false)
    @inline
    isempty(itr) && return result
    v = (itr[1] == x)
    if v === true
        return true
    end
    return _in_tuple(x, tail(itr), result | v)
end

#@ base/operators.jl:1462-1462
const ∈ = in

#@ base/operators.jl:1463-1463
∉(x, itr) = !∈(x, itr)

#@ base/operators.jl:1464-1464
∉(itr) = Fix2(∉, itr)

#@ base/operators.jl:1472-1472
∋(itr, x) = in(x, itr)

#@ base/operators.jl:1483-1483
∋(x) = Fix2(∋, x)

#@ base/operators.jl:1485-1485
∌(itr, x) = !∋(itr, x)

#@ base/operators.jl:1486-1486
∌(x) = Fix2(∌, x)
