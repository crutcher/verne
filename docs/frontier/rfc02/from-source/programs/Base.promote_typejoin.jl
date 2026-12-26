# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0586 is one program asking for Base.promote_typejoin.
# which on the original calls selected promotion.jl:198.

# base/promotion.jl:25-35
# In Main, @_foldable_meta → Base.@_foldable_meta, @_nothrow_meta → Base.@_nothrow_meta, @_nospecializeinfer_meta → Base.@_nospecializeinfer_meta.
function _has_ancestor_typename(@nospecialize(a), name::Core.TypeName)
    Base.@_foldable_meta
    Base.@_nothrow_meta
    Base.@_nospecializeinfer_meta
    a = a::DataType
    while true
        a.name === name && return true
        a === Any && return false
        a = supertype(a)::DataType
    end
end

# base/runtime_internals.jl:1105
isTypeEq(@nospecialize t) = isa(t, TypeEq)

# base/runtime_internals.jl:1112
isTypeEgal(@nospecialize t) = isa(t, Core.TypeEgal)

# base/operators.jl:86
# In Main, @_total_meta → Base.@_total_meta.
supertype(T::DataType) = (Base.@_total_meta; T.super)

# base/promotion.jl:37-160
# In Main, @_foldable_meta → Base.@_foldable_meta, @_nothrow_meta → Base.@_nothrow_meta, @_nospecializeinfer_meta → Base.@_nospecializeinfer_meta, inferencebarrier → Base.inferencebarrier.
function typejoin(@nospecialize(a), @nospecialize(b))
    Base.@_foldable_meta
    Base.@_nothrow_meta
    Base.@_nospecializeinfer_meta
    if isa(a, TypeVar)
        return typejoin(a.ub, b)
    elseif isa(b, TypeVar)
        return typejoin(a, b.ub)
    elseif a === b
        return a
    elseif !isa(a, Type) || !isa(b, Type)
        return Any
    elseif a <: b
        return b
    elseif b <: a
        return a
    elseif isa(a, UnionAll)
        return UnionAll(a.var, typejoin(a.body, b))
    elseif isa(b, UnionAll)
        return UnionAll(b.var, typejoin(a, b.body))
    elseif isa(a, Union)
        return typejoin(typejoin(a.a, a.b), b)
    elseif isa(b, Union)
        return typejoin(a, typejoin(b.a, b.b))
    elseif isTypeEgal(a) || isTypeEgal(b)
        a = isTypeEgal(a) ? typeof(type_parameter(a)) : a
        b = isTypeEgal(b) ? typeof(type_parameter(b)) : b
        return typejoin(a, b)
    elseif isTypeEq(a) || isTypeEq(b)
        # At least one operand is a `Type{X}` kind. We have already ruled out
        # `a <: b`, `b <: a`, and any `UnionAll`/`Union`/`TypeVar`. The least supertype
        # of a `Type{X}` kind is the abstract `Type`, so widen each kind to `Type` and
        # join the two by subtyping. We compare directly instead of recursing through
        # `typejoin`, because `Type === (Type{T} where T)` would re-enter this branch and
        # not terminate.
        a = isTypeEq(a) ? Type : a
        b = isTypeEq(b) ? Type : b
        return a <: b ? b :
               b <: a ? a : Any
    end
    # a and b are DataTypes
    # We have to hide Constant info from inference, see #44390
    a, b = Base.inferencebarrier(a)::DataType, Base.inferencebarrier(b)::DataType
    if a.name === Tuple.name
        if !(b.name === Tuple.name)
            return Any
        end
        ap, bp = a.parameters, b.parameters
        lar = length(ap)
        lbr = length(bp)
        if lar == 0
            return Tuple{Vararg{tailjoin(bp, 1)}}
        end
        if lbr == 0
            return Tuple{Vararg{tailjoin(ap, 1)}}
        end
        laf, afixed = full_va_len(ap)
        lbf, bfixed = full_va_len(bp)
        if laf < lbf
            if isvarargtype(ap[lar]) && !afixed
                c = Vector{Any}(undef, laf)
                c[laf] = Vararg{typejoin(unwrapva(ap[lar]), tailjoin(bp, laf))}
                n = laf-1
            else
                c = Vector{Any}(undef, laf+1)
                c[laf+1] = Vararg{tailjoin(bp, laf+1)}
                n = laf
            end
        elseif lbf < laf
            if isvarargtype(bp[lbr]) && !bfixed
                c = Vector{Any}(undef, lbf)
                c[lbf] = Vararg{typejoin(unwrapva(bp[lbr]), tailjoin(ap, lbf))}
                n = lbf-1
            else
                c = Vector{Any}(undef, lbf+1)
                c[lbf+1] = Vararg{tailjoin(ap, lbf+1)}
                n = lbf
            end
        else
            c = Vector{Any}(undef, laf)
            n = laf
        end
        for i = 1:n
            ai = ap[min(i,lar)]; bi = bp[min(i,lbr)]
            ci = typejoin(unwrapva(ai), unwrapva(bi))
            c[i] = i == length(c) && (isvarargtype(ai) || isvarargtype(bi)) ? Vararg{ci} : ci
        end
        return Tuple{c...}
    elseif b.name === Tuple.name
        return Any
    end
    while !(b === Any)
        if _has_ancestor_typename(a, b.name)
            while !(a.name === b.name)
                a = supertype(a)::DataType
            end
            aprimary = a.name.wrapper
            # join on parameters
            n = length(a.parameters)
            if n == 0
                return aprimary
            end
            vars = []
            for i = 1:n
                ai, bi = a.parameters[i], b.parameters[i]
                if ai === bi || (isa(ai,Type) && isa(bi,Type) && ai <: bi && bi <: ai)
                    aprimary = aprimary{ai}
                else
                    aprimary = aprimary::UnionAll
                    # pushfirst!(vars, aprimary.var)
                    _growbeg!(vars, 1)
                    vars[1] = aprimary.var
                    aprimary = aprimary.body
                end
            end
            for v in vars
                aprimary = UnionAll(v, aprimary)
            end
            return aprimary
        end
        b = supertype(b)::DataType
    end
    return Any
end

# base/essentials.jl:1531
struct Missing end

# base/essentials.jl:1540
const missing = Missing()

# base/essentials.jl:7
const Bottom = Union{}

# base/promotion.jl:166-177
# In Main, @_foldable_meta → Base.@_foldable_meta, @_nospecializeinfer_meta → Base.@_nospecializeinfer_meta.
function typesplit(@nospecialize(a), @nospecialize(b))
    Base.@_foldable_meta
    Base.@_nospecializeinfer_meta
    if a <: b
        return Bottom
    end
    if isa(a, Union)
        return Union{typesplit(a.a, b),
                     typesplit(a.b, b)}
    end
    return a
end

# base/promotion.jl:198-207
function promote_typejoin(@nospecialize(a), @nospecialize(b))
    c = typejoin(_promote_typesubtract(a), _promote_typesubtract(b))
    return Union{a, b, c}
end
_promote_typesubtract(@nospecialize(a)) =
    a === Any ? a :
    a >: Union{Nothing, Missing} ? typesplit(a, Union{Nothing, Missing}) :
    a >: Nothing ? typesplit(a, Nothing) :
    a >: Missing ? typesplit(a, Missing) :
    a

# Calls
println(promote_typejoin(Int, Int))
println(promote_typejoin(Int, Float64))
println(promote_typejoin(Int, Bool))
println(promote_typejoin(Int, String))
println(promote_typejoin(Bool, Bool))
