# Base's files (#4424), one piece after another, each after the line that names it. Generated: don't edit it, and don't
# merge it by hand. `bun tools/typescript/src/renew.ts` writes it again; see README.md.
#@@ 001_essentials.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/essentials.jl:5-5
const Callable = Union{Function,Type}

#@ base/essentials.jl:9-9
blackbox(x) = compilerbarrier(:blackbox, x)

#@ base/essentials.jl:12-12
size(a::Array) = getfield(a, :size)

#@ base/essentials.jl:13-13
length(t::AbstractArray) = (@inline; prod(size(t)))

#@ base/essentials.jl:14-14
size(a::GenericMemory) = (getfield(a, :length),)

#@ base/essentials.jl:15-15
throw_boundserror(A) = (@noinline; throw(BoundsError(A, ())))

#@ base/essentials.jl:16-16
throw_boundserror(A, I) = (@noinline; throw(BoundsError(A, I)))

#@ base/essentials.jl:17-17
throw_boundserror(A, i1, i2, I::Vararg{Any,N}) where {N} = (@noinline; throw(BoundsError(A, (i1, i2, I...))))

#@ base/essentials.jl:18-18
_throw_boundserror_indices(A) = (@noinline; throw(BoundsError(A, ())))

#@ base/essentials.jl:19-19
_throw_boundserror_indices(A, i1, I::Vararg{Any,N}) where {N} = (@noinline; throw(BoundsError(A, (i1, I...))))

#@ base/essentials.jl:389-393
function checkbounds(A::AbstractArray, I...)
    @inline
    checkbounds(Bool, A, I...) || _throw_boundserror_indices(A, I...)
    nothing
end

#@ base/essentials.jl:400-404
function getindex(A::GenericMemory, i::Int)
    @_noub_if_noinbounds_meta
    (@_boundscheck) && checkbounds(A, i)
    memoryrefget(memoryrefnew(A, i, false), default_access_order(A), false)
end

#@ base/essentials.jl:406-406
getindex(A::GenericMemoryRef) = memoryrefget(A, default_access_order(A), @_boundscheck)

#@ base/essentials.jl:471-471
function convert end

#@ base/essentials.jl:474-474
convert(::Type{Union{}}, _...) = throw(ArgumentError("cannot convert a value to Union{} for assignment"))

#@ base/essentials.jl:476-476
convert(::Type{Type}, x::Type) = x # the ssair optimizer is strongly dependent on this method existing to avoid over-specialization

#@ base/essentials.jl:480-480
convert(::Type{String}, x::String) = x

#@ base/essentials.jl:513-513
pairs(::Type{NamedTuple}) = Pairs{Symbol, V, Nothing, NT} where {V, NT <: NamedTuple}

#@ base/essentials.jl:544-550
function unwrap_unionall(@nospecialize(a))
    @_foldable_meta
    while isa(a,UnionAll)
        a = a.body
    end
    return a
end

#@ base/essentials.jl:552-558
function rewrap_unionall(@nospecialize(t), @nospecialize(u))
    @_foldable_meta
    if !isa(u, UnionAll)
        return t
    end
    return UnionAll(u.var, rewrap_unionall(t, u.body))
end

#@ base/essentials.jl:574-582
function rename_unionall(@nospecialize(u))
    if !isa(u, UnionAll)
        return u
    end
    var = u.var::TypeVar
    body = UnionAll(var, rename_unionall(u.body))
    nv = TypeVar(var.name, var.lb, var.ub)
    return UnionAll(nv, body{nv})
end

#@ base/essentials.jl:589-591
function isvarargtype(@nospecialize(t))
    return isa(t, Core.TypeofVararg)
end

#@ base/essentials.jl:593-601
function isvatuple(@nospecialize(t))
    @_foldable_meta
    t = unwrap_unionall(t)
    if isa(t, DataType)
        n = length(t.parameters)
        return n > 0 && isvarargtype(t.parameters[n])
    end
    return false
end

#@ base/essentials.jl:603-606
function unwrapva(@nospecialize(t))
    isa(t, Core.TypeofVararg) || return t
    return isdefined(t, :T) ? t.T : Any
end

#@ base/essentials.jl:617-646
function datatype_min_ninitialized(@nospecialize t0)
    t = unwrap_unionall(t0)
    t isa DataType || return 0
    isabstracttype(t) && return 0
    if t.name === _NAMEDTUPLE_NAME
        names, types = t.parameters[1], t.parameters[2]
        if names isa Tuple
            return length(names)
        end
        t = unwrap_unionall(types)
        t isa DataType || return 0
        t.name === Tuple.name || return 0
    end
    if t.name === Tuple.name
        n = length(t.parameters)
        n == 0 && return 0
        va = t.parameters[n]
        if isvarargtype(va)
            n -= 1
            if isdefined(va, :N)
                va = va.N
                if va isa Int
                    n += va
                end
            end
        end
        return n
    end
    return length(t.name.names) - t.name.n_uninitialized
end

#@ base/essentials.jl:650-650
_tuple_error(T::Type, x) = (@noinline; throw(MethodError(convert, (T, x))))

#@ base/essentials.jl:652-652
convert(::Type{T}, x::T) where {T<:Tuple} = x

#@ base/essentials.jl:718-718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

#@ base/essentials.jl:720-720
unsigned(x::Int) = reinterpret(UInt, x)

#@ base/essentials.jl:721-721
signed(x::UInt) = reinterpret(Int, x)

#@ base/essentials.jl:741-741
cconvert(::Type{<:Ptr}, x) = x # but defer the conversion to Ptr to unsafe_convert

#@ base/essentials.jl:743-743
unsafe_convert(::Type{T}, x::T) where {T<:Ptr} = x  # to resolve ambiguity with the next method
#@@ 002_essentials.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/essentials.jl:744-744
unsafe_convert(::Type{P}, x::Ptr) where {P<:Ptr} = convert(P, x)

#@ base/essentials.jl:751-751
function _reinterpret end

#@ base/essentials.jl:787-794
function reinterpret(::Type{Out}, x) where {Out}
    @inline
    if isprimitivetype(Out) && isprimitivetype(typeof(x))
        return bitcast(Out, x)
    end
    # only available when Base is fully loaded.
    return _reinterpret(Out, x)
end

#@ base/essentials.jl:841-841
sizeof(x) = Core.sizeof(x)

#@ base/essentials.jl:894-894
ifelse(condition::Bool, x, y) = Core.ifelse(condition, x, y)

#@ base/essentials.jl:903-903
esc(@nospecialize(e)) = Expr(:escape, e)

#@ base/essentials.jl:1073-1077
function getindex(A::Array, i::Int)
    @_noub_if_noinbounds_meta
    @boundscheck checkbounds(A, i)
    memoryrefget(memoryrefnew(getfield(A, :ref), i, false), :not_atomic, false)
end

#@ base/essentials.jl:1091-1091
setindex!(A::MemoryRef{T}, x) where {T} = (memoryrefset!(A, convert(T, x), :not_atomic, @_boundscheck); A)

#@ base/essentials.jl:1149-1149
function isassigned end

#@ base/essentials.jl:1169-1172 equal
const Colon = typeof(:)
Colon() = (:)

#@ base/essentials.jl:1211-1211
inferencebarrier(@nospecialize(x)) = compilerbarrier(:type, x)

#@ base/essentials.jl:1235-1239
function isempty(itr)
    d = isdone(itr)
    d !== missing && return d
    iterate(itr) === nothing
end

#@ base/essentials.jl:1263-1263
values(itr) = itr

#@ base/essentials.jl:1267-1267
(+)(x::Int, y::Int) = add_int(x, y)

#@ base/essentials.jl:1268-1268
(-)(x::Int, y::Int) = sub_int(x, y)

#@ base/essentials.jl:1294-1294
!(x::Bool) = not_int(x)

#@ base/essentials.jl:1297-1297
const C_NULL = bitcast(Ptr{Cvoid}, 0)

#@ base/essentials.jl:1551-1551
function popfirst! end

#@ base/essentials.jl:1577-1577
function peek end

#@ base/essentials.jl:1608-1608
isdone(_, _...) = missing

#@ base/essentials.jl:1617-1617
function iterate end

#@ base/essentials.jl:1625-1627
function isiterable(T)::Bool
    return hasmethod(iterate, Tuple{T})
end
#@@ 003_generator.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/generator.jl:63-63
abstract type IteratorSize end

#@ base/generator.jl:64-64
struct SizeUnknown <: IteratorSize end

#@ base/generator.jl:65-65
struct HasLength <: IteratorSize end

#@ base/generator.jl:67-67
struct IsInfinite <: IteratorSize end

#@ base/generator.jl:95-95
IteratorSize(x) = IteratorSize(typeof(x))

#@ base/generator.jl:96-96
IteratorSize(::Type) = HasLength()  # HasLength is the default

#@ base/generator.jl:97-97
IteratorSize(::Type{Union{}}, slurp...) = throw(ArgumentError("Union{} does not have elements"))

#@ base/generator.jl:98-98
IteratorSize(::Type{Any}) = SizeUnknown()

#@ base/generator.jl:100-100
IteratorSize(::Type{<:Tuple}) = HasLength()

#@ base/generator.jl:101-101
IteratorSize(::Type{<:AbstractArray{<:Any,N}})  where {N} = HasShape{N}()

#@ base/generator.jl:104-104
haslength(iter) = IteratorSize(iter) isa Union{HasShape, HasLength}

#@ base/generator.jl:106-106
abstract type IteratorEltype end

#@ base/generator.jl:107-107
struct EltypeUnknown <: IteratorEltype end

#@ base/generator.jl:108-108
struct HasEltype <: IteratorEltype end

#@ base/generator.jl:129-129
IteratorEltype(x) = IteratorEltype(typeof(x))

#@ base/generator.jl:130-130
IteratorEltype(::Type) = HasEltype()  # HasEltype is the default

#@ base/generator.jl:131-131
IteratorEltype(::Type{Union{}}, slurp...) = throw(ArgumentError("Union{} does not have elements"))

#@ base/generator.jl:132-132
IteratorEltype(::Type{Any}) = EltypeUnknown()
#@@ 004_promotion.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/promotion.jl:20-20
typejoin() = Bottom

#@ base/promotion.jl:21-21
typejoin(@nospecialize(t)) = (@_nospecializeinfer_meta; t)

#@ base/promotion.jl:22-22
typejoin(@nospecialize(t), @nospecialize(s), @nospecialize(u)) = (@_foldable_meta; @_nospecializeinfer_meta; typejoin(typejoin(t, s), u))

#@ base/promotion.jl:23-23
typejoin(@nospecialize(t), @nospecialize(s), @nospecialize(u), ts...) = (@_foldable_meta; @_nospecializeinfer_meta; afoldl(typejoin, typejoin(t, s, u), ts...))
#@@ 005_promotion.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/promotion.jl:37-160
function typejoin(@nospecialize(a), @nospecialize(b))
    @_foldable_meta
    @_nothrow_meta
    @_nospecializeinfer_meta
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
    a, b = inferencebarrier(a)::DataType, inferencebarrier(b)::DataType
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

#@ base/promotion.jl:166-177
function typesplit(@nospecialize(a), @nospecialize(b))
    @_foldable_meta
    @_nospecializeinfer_meta
    if a <: b
        return Bottom
    end
    if isa(a, Union)
        return Union{typesplit(a.a, b),
                     typesplit(a.b, b)}
    end
    return a
end
#@@ 006_promotion.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/promotion.jl:198-201
function promote_typejoin(@nospecialize(a), @nospecialize(b))
    c = typejoin(_promote_typesubtract(a), _promote_typesubtract(b))
    return Union{a, b, c}
end

#@ base/promotion.jl:202-207
_promote_typesubtract(@nospecialize(a)) =
    a === Any ? a :
    a >: Union{Nothing, Missing} ? typesplit(a, Union{Nothing, Missing}) :
    a >: Nothing ? typesplit(a, Nothing) :
    a >: Missing ? typesplit(a, Missing) :
    a

#@ base/promotion.jl:209-224
function promote_typejoin_union(::Type{T}) where T
    if T === Union{}
        return Union{}
    elseif T isa UnionAll
        return Any # TODO: compute more precise bounds
    elseif T isa Union
        return promote_typejoin(promote_typejoin_union(T.a), promote_typejoin_union(T.b))
    elseif T isa DataType
        T <: Tuple && return typejoin_union_tuple(T)
        return T
    elseif isType(T)
        return T
    else
        error("unreachable") # not a type??
    end
end

#@ base/promotion.jl:226-253
function typejoin_union_tuple(T::DataType)
    @_foldable_meta
    p = T.parameters::Core.SimpleVector
    lr = length(p)
    if lr == 0
        return Tuple{}
    end
    c = Vector{Any}(undef, lr)
    for i = 1:lr
        pi = p[i]
        U = unwrapva(pi)
        if U === Union{}
            ci = Union{}
        elseif U isa Union
            ci = typejoin(U.a, U.b)
        elseif U isa UnionAll
            return Any # TODO: compute more precise bounds
        else
            ci = promote_typejoin_union(U)
        end
        if i == lr && isvarargtype(pi)
            c[i] = isdefined(pi, :N) ? Vararg{ci, pi.N} : Vararg{ci}
        else
            c[i] = ci
        end
    end
    return Base.rewrap_unionall(Tuple{c...}, T)
end

#@ base/promotion.jl:324-324
function promote_type end

#@ base/promotion.jl:326-326
promote_type()  = Bottom

#@ base/promotion.jl:327-327
promote_type(T) = T

#@ base/promotion.jl:328-328
promote_type(T, S, U) = (@inline; promote_type(promote_type(T, S), U))

#@ base/promotion.jl:329-329
promote_type(T, S, U, V...) = (@inline; afoldl(promote_type, promote_type(T, S, U), V...))

#@ base/promotion.jl:331-331
promote_type(::Type{Bottom}, ::Type{Bottom}) = Bottom

#@ base/promotion.jl:332-332
promote_type(::Type{T}, ::Type{T}) where {T} = T

#@ base/promotion.jl:333-333
promote_type(::Type{T}, ::Type{Bottom}) where {T} = T

#@ base/promotion.jl:334-334
promote_type(::Type{Bottom}, ::Type{T}) where {T} = T

#@ base/promotion.jl:336-344
function promote_type(::Type{T}, ::Type{S}) where {T,S}
    @inline
    # Try promote_rule in both orders. Typically only one is defined,
    # and there is a fallback returning Bottom below, so the common case is
    #   promote_type(T, S) =>
    #   promote_result(T, S, result, Bottom) =>
    #   typejoin(result, Bottom) => result
    promote_result(T, S, promote_rule(T,S), promote_rule(S,T))
end

#@ base/promotion.jl:353-353
function promote_rule end

#@ base/promotion.jl:355-355
promote_rule(::Type, ::Type) = Bottom

#@ base/promotion.jl:358-358
promote_rule(::Type{Bottom}, slurp...) = Bottom

#@ base/promotion.jl:359-359
promote_rule(::Type{Bottom}, ::Type{Bottom}, slurp...) = Bottom # not strictly necessary, since the next method would match unambiguously anyways

#@ base/promotion.jl:360-360
promote_rule(::Type{Bottom}, ::Type{T}, slurp...) where {T} = T

#@ base/promotion.jl:361-361
promote_rule(::Type{T}, ::Type{Bottom}, slurp...) where {T} = T

#@ base/promotion.jl:363-363
promote_result(::Type,::Type,::Type{T},::Type{S}) where {T,S} = (@inline; promote_type(T,S))

#@ base/promotion.jl:366-366
promote_result(::Type{T},::Type{S},::Type{Bottom},::Type{Bottom}) where {T,S} = (@inline; typejoin(T, S))

#@ base/promotion.jl:395-395
function promote end

#@ base/promotion.jl:397-401
function _promote(x::T, y::S) where {T,S}
    @inline
    R = promote_type(T, S)
    return (convert(R, x), convert(R, y))
end

#@ base/promotion.jl:402-402
promote_typeof(x) = typeof(x)

#@ base/promotion.jl:403-403
promote_typeof(x, y) = (@inline; promote_type(typeof(x), typeof(y)))

#@ base/promotion.jl:404-404
promote_typeof(x, y, z) = (@inline; promote_type(typeof(x), typeof(y), typeof(z)))

#@ base/promotion.jl:405-405
promote_typeof(x, y, z, a...) = (@inline; afoldl(((::Type{T}, y) where {T}) -> promote_type(T, typeof(y)), promote_typeof(x, y, z), a...))

#@ base/promotion.jl:406-410
function _promote(x, y, z)
    @inline
    R = promote_typeof(x, y, z)
    return (convert(R, x), convert(R, y), convert(R, z))
end

#@ base/promotion.jl:411-415
function _promote(x, y, zs...)
    @inline
    R = promote_typeof(x, y, zs...)
    return (convert(R, x), convert(R, y), convert(Tuple{Vararg{R}}, zs)...)
end

#@ base/promotion.jl:420-420
promote() = ()
#@@ 007_promotion.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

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
#@@ 008_tuple.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/tuple.jl:24-24
_counttuple(::Type) = nothing

#@ base/tuple.jl:28-28
length(@nospecialize t::Tuple) = nfields(t)

#@ base/tuple.jl:29-29
firstindex(@nospecialize t::Tuple) = 1

#@ base/tuple.jl:30-30
lastindex(@nospecialize t::Tuple) = length(t)

#@ base/tuple.jl:31-31
size(@nospecialize(t::Tuple), d::Integer) = (d == 1) ? length(t) : throw(ArgumentError("invalid tuple dimension $d"))

#@ base/tuple.jl:32-32
axes(@nospecialize t::Tuple) = (OneTo(length(t)),)

#@ base/tuple.jl:33-33
getindex(@nospecialize(t::Tuple), i::Int) = getfield(t, i, @_boundscheck)

#@ base/tuple.jl:34-34
getindex(@nospecialize(t::Tuple), i::Integer) = getfield(t, convert(Int, i), @_boundscheck)

#@ base/tuple.jl:35-35
__safe_getindex(@nospecialize(t::Tuple), i::Int) = (@_nothrow_noub_meta; getfield(t, i, false))

#@ base/tuple.jl:37-37
getindex(t::Tuple, b::AbstractArray{Bool,1}) = length(b) == length(t) ? getindex(t, findall(b)) : throw(BoundsError(t, b))

#@ base/tuple.jl:38-38
getindex(t::Tuple, c::Colon) = t

#@ base/tuple.jl:40-40
get(t::Tuple, i::Integer, default) = i in 1:length(t) ? getindex(t, i) : default

#@ base/tuple.jl:41-41
get(f::Callable, t::Tuple, i::Integer) = i in 1:length(t) ? getindex(t, i) : f()

#@ base/tuple.jl:55-59
function setindex(x::Tuple, v, i::Integer)
    @boundscheck 1 <= i <= length(x) || throw(BoundsError(x, i))
    @inline
    _setindex(v, i, x...)
end

#@ base/tuple.jl:69-73
function iterate(@nospecialize(t::Tuple), i::Int=1)
    @inline
    @_nothrow_meta
    return (1 <= i <= length(t)) ? (t[i], i + 1) : nothing
end

#@ base/tuple.jl:75-75
keys(@nospecialize t::Tuple) = OneTo(length(t))

#@ base/tuple.jl:109-109
function prevind end

#@ base/tuple.jl:143-143
function nextind end

#@ base/tuple.jl:145-145
prevind(@nospecialize(t::Tuple), i::Integer) = Int(i)-1

#@ base/tuple.jl:146-146
nextind(@nospecialize(t::Tuple), i::Integer) = Int(i)+1

#@ base/tuple.jl:148-157
function keys(t::Tuple, t2::Tuple...)
    @inline
    lent = length(t)
    if !all(==(lent) ∘ length, t2)
        let inds = map(only ∘ axes, (t, t2...))
            throw_eachindex_mismatch_indices("indices", inds...)
        end
    end
    Base.OneTo(lent)
end

#@ base/tuple.jl:161-161
indexed_iterate(t::Tuple, i::Int, state=1) = (@inline; (getfield(t, i), i+1))

#@ base/tuple.jl:205-205
function rest end

#@ base/tuple.jl:206-206
rest(t::Tuple) = t

#@ base/tuple.jl:213-213
rest(itr, state...) = Iterators.rest(itr, state...)

#@ base/tuple.jl:247-247
function split_rest end

#@ base/tuple.jl:248-253
function split_rest(itr, n::Int, state...)
    if IteratorSize(itr) == IsInfinite()
        throw(ArgumentError("Cannot split an infinite iterator in the middle."))
    end
    return _split_rest(rest(itr, state...), n)
end

#@ base/tuple.jl:254-254
_split_rest(itr, n::Int) = _split_rest(collect(itr), n)

#@ base/tuple.jl:255-260
function _check_length_split_rest(len, n)
    n < 0 && throw(ArgumentError(LazyString("n cannot be negative: ", n)))
    len < n && throw(ArgumentError(LazyString(
        "The iterator only contains ", len, " elements, but at least ", n, " were requested."
    )))
end

#@ base/tuple.jl:266-266 made 266
_split_tuple(t::Tuple, n::Int, i::Int = 1) = (t[i:n], t[n + 1:end])

#@ base/tuple.jl:268-272 made 268
function split_rest(t::Tuple, n::Int, i = 1)
    _check_length_split_rest((length(t) - Int(i)) + 1, n)
    return _split_tuple(t, length(t) - n, Int(i))
end

#@ base/tuple.jl:275-275
first(::Tuple{}) = throw(ArgumentError("tuple must be non-empty"))

#@ base/tuple.jl:276-276
first(t::Tuple) = t[1]

#@ base/tuple.jl:287-295
function eltype(t::Type{<:Tuple})
    if t <: Tuple{}
        Bottom
    elseif isa(t, _eltype_ntuple_sig_condition)
        _eltype_ntuple(t)
    else
        _compute_eltype(t)
    end
end
#@@ 009_tuple.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/tuple.jl:296-318
function _compute_eltype(@nospecialize t)
    @_total_meta
    has_free_typevars(t) && return Any
    t´ = unwrap_unionall(t)
    # Given t = Tuple{Vararg{S}} where S<:Real, the various
    # unwrapping/wrapping/va-handling here will return Real
    if t´ isa Union
        return promote_typejoin(_compute_eltype(rewrap_unionall(t´.a, t)),
                                _compute_eltype(rewrap_unionall(t´.b, t)))
    end
    p = (t´::DataType).parameters
    length(p) == 0 && return Union{}
    elt = rewrap_unionall(unwrapva(p[1]), t)
    elt isa Type || return Union{} # Tuple{2} is legal as a Type, but the eltype is Union{} since it is uninhabited
    r = elt
    for i in 2:length(p)
        r === Any && return r # if we've already reached Any, it can't widen any more
        elt = rewrap_unionall(unwrapva(p[i]), t)
        elt isa Type || return Union{} # Tuple{2} is legal as a Type, but the eltype is Union{} since it is uninhabited
        r = promote_typejoin(elt, r)
    end
    return r
end

#@ base/tuple.jl:321-321
keytype(@nospecialize t::Tuple) = keytype(typeof(t))

#@ base/tuple.jl:322-322
keytype(@nospecialize T::Type{<:Tuple}) = Int

#@ base/tuple.jl:324-324
valtype(@nospecialize t::Tuple) = valtype(typeof(t))

#@ base/tuple.jl:325-325
valtype(@nospecialize T::Type{<:Tuple}) = eltype(T)

#@ base/tuple.jl:328-328
safe_tail(t::Tuple) = tail(t)

#@ base/tuple.jl:329-329
safe_tail(t::Tuple{}) = ()

#@ base/tuple.jl:349-352
function front(t::Tuple)
    @inline
    _front(t...)
end

#@ base/tuple.jl:353-353
_front() = throw(ArgumentError("Cannot call front on an empty tuple."))

#@ base/tuple.jl:354-354
_front(v) = ()

#@ base/tuple.jl:355-358
function _front(v, t...)
    @inline
    (v, _front(t...)...)
end

#@ base/tuple.jl:363-363
map(f, t::Tuple{})              = ()

#@ base/tuple.jl:364-364
map(f, t::Tuple{Any,})          = (@inline; (f(t[1]),))

#@ base/tuple.jl:365-365
map(f, t::Tuple{Any, Any})      = (@inline; (f(t[1]), f(t[2])))

#@ base/tuple.jl:366-366
map(f, t::Tuple{Any, Any, Any}) = (@inline; (f(t[1]), f(t[2]), f(t[3])))

#@ base/tuple.jl:367-367
map(f, t::Tuple)                = (@inline; (f(t[1]), map(f,tail(t))...))

#@ base/tuple.jl:392-397
function _front_type(@nospecialize T::Type{<:Tuple})
    @_foldable_meta
    (T isa DataType && !isvatuple(T)) || return Tuple
    params = (T::DataType).parameters
    return Tuple{params[1:(length(params)::Int - 1)]...}
end

#@ base/tuple.jl:408-408
map(f, t::Tuple{},        s::Tuple{})        = ()

#@ base/tuple.jl:409-409
map(f, t::Tuple,          s::Tuple{})        = ()

#@ base/tuple.jl:410-410
map(f, t::Tuple{},        s::Tuple)          = ()

#@ base/tuple.jl:411-411
map(f, t::Tuple{Any,},    s::Tuple{Any,})    = (@inline; (f(t[1],s[1]),))

#@ base/tuple.jl:412-412
map(f, t::Tuple{Any,Any}, s::Tuple{Any,Any}) = (@inline; (f(t[1],s[1]), f(t[2],s[2])))

#@ base/tuple.jl:413-416
function map(f, t::Tuple, s::Tuple)
    @inline
    (f(t[1],s[1]), map(f, tail(t), tail(s))...)
end

#@ base/tuple.jl:427-427
tails(ts::Tuple...) = map(tail, ts)

#@ base/tuple.jl:428-428
map(f, ::Tuple{}, ::Tuple{}...) = ()

#@ base/tuple.jl:429-429
anyempty(x::Tuple{}, xs...) = true

#@ base/tuple.jl:430-430
anyempty(x::Tuple, xs...) = anyempty(xs...)

#@ base/tuple.jl:431-431
anyempty() = false

#@ base/tuple.jl:432-436
function map(f, t1::Tuple, t2::Tuple, ts::Tuple...)
    @inline
    anyempty(t1, t2, ts...) && return ()
    (f(heads(t1, t2, ts...)...), map(f, tails(t1, t2, ts...)...)...)
end

#@ base/tuple.jl:448-448
fill_to_length(t::Tuple{}, val, ::Val{1}) = (val,)

#@ base/tuple.jl:449-449
fill_to_length(t::Tuple{Any}, val, ::Val{2}) = (t..., val)

#@ base/tuple.jl:450-450
fill_to_length(t::Tuple{}, val, ::Val{2}) = (val, val)

#@ base/tuple.jl:458-473
function tuple_type_tail(T::Type)
    @_foldable_meta # TODO: this method is wrong (and not :foldable)
    if isa(T, UnionAll)
        return UnionAll(T.var, tuple_type_tail(T.body))
    elseif isa(T, Union)
        return Union{tuple_type_tail(T.a), tuple_type_tail(T.b)}
    else
        T.name === Tuple.name || throw(MethodError(tuple_type_tail, (T,)))
        if isvatuple(T) && length(T.parameters) == 1
            va = unwrap_unionall(T.parameters[1])::Core.TypeofVararg
            (isdefined(va, :N) && isa(va.N, Int)) || return T
            return Tuple{Vararg{va.T, va.N-1}}
        end
        return Tuple{argtail(T.parameters...)...}
    end
end

#@ base/tuple.jl:482-482
_totuple(::Type{Tuple{}}, itr, s...) = ()

#@ base/tuple.jl:484-487
function _totuple_err(@nospecialize T)
    @noinline
    throw(ArgumentError(LazyString("too few elements for tuple type ", T)))
end
#@@ 010_tuple.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/tuple.jl:489-500
function _totuple(::Type{T}, itr, s::Vararg{Any,N}) where {T,N}
    @inline
    y = iterate(itr, s...)
    y === nothing && _totuple_err(T)
    T1 = fieldtype(T, 1)
    y1 = y[1]
    t1 = y1 isa T1 ? y1 : convert(T1, y1)::T1
    # inference may give up in recursive calls, so annotate here to force accurate return type to be propagated
    rT = tuple_type_tail(T)
    ts = _totuple(rT, itr, y[2])::rT
    return (t1, ts...)::T
end

#@ base/tuple.jl:516-516
_totuple(::Type{Tuple}, itr, s...) = (collect(Iterators.rest(itr,s...))...,)

#@ base/tuple.jl:519-519
_totuple(::Type{Tuple}, itr::Array) = (itr...,)

#@ base/tuple.jl:523-523
_totuple(::Type{Tuple}, x::Number) = (x,) # to make Tuple(x) inferable

#@ base/tuple.jl:554-554
filter(f, t::Tuple) = length(t) < 32 ? filter_rec(f, t) : Tuple(filter(f, collect(t)))

#@ base/tuple.jl:558-558
isequal(t1::Tuple, t2::Tuple) = length(t1) == length(t2) && _isequal(t1, t2)

#@ base/tuple.jl:559-559
_isequal(::Tuple{}, ::Tuple{}) = true

#@ base/tuple.jl:572-572
==(t1::Tuple, t2::Tuple) = (length(t1) == length(t2)) && _eq(t1, t2)

#@ base/tuple.jl:573-573
_eq(t1::Tuple{}, t2::Tuple{}) = true

#@ base/tuple.jl:574-574
_eq_missing(t1::Tuple{}, t2::Tuple{}) = missing

#@ base/tuple.jl:575-584
function _eq(t1::Tuple, t2::Tuple)
    eq = t1[1] == t2[1]
    if eq === false
        return false
    elseif ismissing(eq)
        return _eq_missing(tail(t1), tail(t2))
    else
        return _eq(tail(t1), tail(t2))
    end
end

#@ base/tuple.jl:585-592
function _eq_missing(t1::Tuple, t2::Tuple)
    eq = t1[1] == t2[1]
    if eq === false
        return false
    else
        return _eq_missing(tail(t1), tail(t2))
    end
end

#@ base/tuple.jl:606-606
const tuplehash_seed = UInt === UInt64 ? 0x77cfa1eef01bca90 : 0xf01bca90

#@ base/tuple.jl:607-607
hash(::Tuple{}, h::UInt) = h ⊻ tuplehash_seed

#@ base/tuple.jl:608-608
hash(t::Tuple, h::UInt) = hash(t[1], hash(tail(t), h))

#@ base/tuple.jl:617-617
<(::Tuple{}, ::Tuple{}) = false

#@ base/tuple.jl:618-618
<(::Tuple{}, ::Tuple) = true

#@ base/tuple.jl:619-619
<(::Tuple, ::Tuple{}) = false

#@ base/tuple.jl:620-629
function <(t1::Tuple, t2::Tuple)
    a, b = t1[1], t2[1]
    eq = (a == b)
    if ismissing(eq)
        return missing
    elseif !eq
        return a < b
    end
    return tail(t1) < tail(t2)
end

#@ base/tuple.jl:644-644
isless(::Tuple{}, ::Tuple{}) = false

#@ base/tuple.jl:645-645
isless(::Tuple{}, ::Tuple) = true

#@ base/tuple.jl:646-646
isless(::Tuple, ::Tuple{}) = false

#@ base/tuple.jl:653-656
function isless(t1::Tuple, t2::Tuple)
    a, b = t1[1], t2[1]
    isless(a, b) || (isequal(a, b) && isless(tail(t1), tail(t2)))
end

#@ base/tuple.jl:670-670
isempty(x::Tuple{}) = true

#@ base/tuple.jl:671-671
isempty(@nospecialize x::Tuple) = false

#@ base/tuple.jl:686-689
function isassigned(v::Tuple, i::Integer)
    @boundscheck 1 <= i <= length(v) || return false
    true
end

#@ base/tuple.jl:693-693
prod(x::Tuple{}) = 1

#@ base/tuple.jl:717-717
empty(@nospecialize x::Tuple) = ()

#@ base/tuple.jl:722-722
circshift((@nospecialize t::Union{Tuple{},Tuple{Any}}), @nospecialize _::Integer) = t

#@ base/tuple.jl:723-723
circshift(t::Tuple{Any,Any}, shift::Integer) = iseven(shift) ? t : reverse(t)
#@@ 011_traits.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/traits.jl:5-5
abstract type OrderStyle end

#@ base/traits.jl:6-6
struct Ordered <: OrderStyle end

#@ base/traits.jl:7-7
struct Unordered <: OrderStyle end

#@ base/traits.jl:9-9
OrderStyle(instance) = OrderStyle(typeof(instance))

#@ base/traits.jl:10-10
OrderStyle(::Type{<:Real}) = Ordered()

#@ base/traits.jl:11-11
OrderStyle(::Type{<:AbstractString}) = Ordered()

#@ base/traits.jl:12-12
OrderStyle(::Type{Symbol}) = Ordered()

#@ base/traits.jl:13-13
OrderStyle(::Type{<:Any}) = Unordered()

#@ base/traits.jl:14-14
OrderStyle(::Type{Union{}}) = Ordered()

#@ base/traits.jl:15-15
OrderStyle(::Type{Union{}}, slurp...) = throw(MethodError(OrderStyle, (Union{}, slurp...)))

#@ base/traits.jl:23-23
abstract type ArithmeticStyle end

#@ base/traits.jl:24-24
struct ArithmeticRounds <: ArithmeticStyle end     # least significant bits can be lost

#@ base/traits.jl:25-25
struct ArithmeticWraps <: ArithmeticStyle end      #  most significant bits can be lost

#@ base/traits.jl:26-26
struct ArithmeticUnknown <: ArithmeticStyle end

#@ base/traits.jl:28-28
ArithmeticStyle(instance) = ArithmeticStyle(typeof(instance))

#@ base/traits.jl:29-29
ArithmeticStyle(::Type{<:AbstractFloat}) = ArithmeticRounds()

#@ base/traits.jl:30-30
ArithmeticStyle(::Type{<:Integer}) = ArithmeticWraps()

#@ base/traits.jl:31-31
ArithmeticStyle(::Type{<:Any}) = ArithmeticUnknown()

#@ base/traits.jl:32-32
ArithmeticStyle(::Type{Union{}}) = ArithmeticUnknown()

#@ base/traits.jl:33-33
ArithmeticStyle(::Type{Union{}}, slurp...) = throw(MethodError(ArithmeticStyle, (Union{}, slurp...)))

#@ base/traits.jl:66-66
abstract type RangeStepStyle end

#@ base/traits.jl:67-67
struct RangeStepRegular   <: RangeStepStyle end # range with regular step

#@ base/traits.jl:68-68
struct RangeStepIrregular <: RangeStepStyle end # range with rounding error

#@ base/traits.jl:69-69
RangeStepStyle(::Type{Union{}}) = RangeStepIrregular()

#@ base/traits.jl:70-70
RangeStepStyle(::Type{Union{}}, slurp...) = throw(MethodError(RangeStepStyle, (Union{}, slurp...)))

#@ base/traits.jl:72-72
RangeStepStyle(instance) = RangeStepStyle(typeof(instance))
#@@ 012_range.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/range.jl:3-3
(:)(a::Real, b::Real) = (:)(promote(a, b)...)

#@ base/range.jl:5-5
(:)(start::T, stop::T) where {T<:Real} = UnitRange{T}(start, stop)

#@ base/range.jl:7-7
(:)(start::T, stop::T) where {T} = (:)(start, oftype(stop >= start ? stop - start : start - stop, 1), stop)

#@ base/range.jl:10-11
(:)(start::A, step, stop::C) where {A<:Real, C<:Real} =
    (:)(convert(promote_type(A, C), start), step, convert(promote_type(A, C), stop))

#@ base/range.jl:14-14
(:)(a::T, b::T) where {T<:AbstractFloat} = (:)(a, T(1), b)

#@ base/range.jl:16-16
(:)(a::T, b::AbstractFloat, c::T) where {T<:Real} = (:)(promote(a, b, c)...)

#@ base/range.jl:17-17
(:)(a::T, b::AbstractFloat, c::T) where {T<:AbstractFloat} = (:)(promote(a, b, c)...)

#@ base/range.jl:18-18
(:)(a::T, b::Real, c::T) where {T<:AbstractFloat} = (:)(promote(a, b, c)...)

#@ base/range.jl:20-21
(:)(start::T, step::T, stop::T) where {T<:AbstractFloat} =
    _colon(OrderStyle(T), ArithmeticStyle(T), start, step, stop)

#@ base/range.jl:22-23
(:)(start::T, step::T, stop::T) where {T<:Real} =
    _colon(OrderStyle(T), ArithmeticStyle(T), start, step, stop)

#@ base/range.jl:24-24
_colon(::Ordered, ::Any, start::T, step, stop::T) where {T} = StepRange(start, step, stop)

#@ base/range.jl:26-27
_colon(::Ordered, ::ArithmeticRounds, start::T, step, stop::T) where {T} =
    StepRangeLen(start, step, _colon_length(start, step, stop))

#@ base/range.jl:28-29
_colon(::Any, ::Any, start::T, step, stop::T) where {T} =
    StepRangeLen(start, step, _colon_length(start, step, stop))

#@ base/range.jl:30-35
function _colon_length(start, step, stop)
    # avoid computing `stop - start` for empty ranges, but keep the type of the length
    empty = _isemptyrange(start, step, stop)
    len = convert(Integer, fld((empty ? start : stop) - start, step)) + 1
    return empty ? zero(len) : len
end

#@ base/range.jl:37-38
const _RangeWrappingInteger = Union{
    Int8, UInt8, Int16, UInt16, Int32, UInt32, Int64, UInt64, Int128, UInt128}

#@ base/range.jl:40-40
_range_wrapping_add(x::_RangeWrappingInteger, y::_RangeWrappingInteger) = x +% y

#@ base/range.jl:41-41
_range_wrapping_add(x, y) = x + y

#@ base/range.jl:42-42
_range_wrapping_sub(x::_RangeWrappingInteger, y::_RangeWrappingInteger) = x -% y

#@ base/range.jl:43-43
_range_wrapping_sub(x, y) = x - y

#@ base/range.jl:44-44
_range_wrapping_mul(x::_RangeWrappingInteger, y::_RangeWrappingInteger) = x *% y

#@ base/range.jl:45-45
_range_wrapping_mul(x, y) = x * y

#@ base/range.jl:70-70
(:)(start::T, step, stop::T) where {T} = _colon(start, step, stop)

#@ base/range.jl:71-71
(:)(start::T, step, stop::T) where {T<:Real} = _colon(start, step, stop)

#@ base/range.jl:74-77
function _colon(start::T, step, stop::T) where T
    T′ = typeof(start+zero(step))
    StepRange(convert(T′,start), step, convert(T′,stop))
end

#@ base/range.jl:171-171
function range end

#@ base/range.jl:176-176
range(start, stop, length::Integer) = _range(start, nothing, stop, length)

#@ base/range.jl:181-181
_range(start::Nothing, step::Nothing, stop::Nothing, len::Nothing) = range_error(start, step, stop, len)

#@ base/range.jl:182-182
_range(start::Nothing, step::Nothing, stop::Nothing, len::Any    ) = range_length(len)

#@ base/range.jl:183-183
_range(start::Nothing, step::Nothing, stop::Any    , len::Nothing) = range_stop(stop)

#@ base/range.jl:184-184
_range(start::Nothing, step::Nothing, stop::Any    , len::Any    ) = range_stop_length(stop, len)

#@ base/range.jl:185-185
_range(start::Nothing, step::Any    , stop::Nothing, len::Nothing) = range_error(start, step, stop, len)

#@ base/range.jl:186-186
_range(start::Nothing, step::Any    , stop::Nothing, len::Any    ) = range_error(start, step, stop, len)

#@ base/range.jl:187-187
_range(start::Nothing, step::Any    , stop::Any    , len::Nothing) = range_error(start, step, stop, len)

#@ base/range.jl:188-188
_range(start::Nothing, step::Any    , stop::Any    , len::Any    ) = range_step_stop_length(step, stop, len)

#@ base/range.jl:189-189
_range(start::Any    , step::Nothing, stop::Nothing, len::Nothing) = range_error(start, step, stop, len)

#@ base/range.jl:190-190
_range(start::Any    , step::Nothing, stop::Nothing, len::Any    ) = range_start_length(start, len)

#@ base/range.jl:191-191
_range(start::Any    , step::Nothing, stop::Any    , len::Nothing) = range_start_stop(start, stop)

#@ base/range.jl:192-192
_range(start::Any    , step::Nothing, stop::Any    , len::Any    ) = range_start_stop_length(start, stop, len)

#@ base/range.jl:193-193
_range(start::Any    , step::Any    , stop::Nothing, len::Nothing) = range_error(start, step, stop, len)
#@@ 013_range.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/range.jl:194-194
_range(start::Any    , step::Any    , stop::Nothing, len::Any    ) = range_start_step_length(start, step, len)

#@ base/range.jl:195-195
_range(start::Any    , step::Any    , stop::Any    , len::Nothing) = range_start_step_stop(start, step, stop)

#@ base/range.jl:196-196
_range(start::Any    , step::Any    , stop::Any    , len::Any    ) = range_error(start, step, stop, len)

#@ base/range.jl:199-199
range_length(len::Integer) = OneTo(len)

#@ base/range.jl:202-202
range_stop(stop) = range_start_stop(oftype(stop, 1), stop)

#@ base/range.jl:203-203
range_stop(stop::Integer) = range_length(stop)

#@ base/range.jl:205-212
function range_step_stop_length(step, a, len::Integer)
    start = _range_wrapping_sub(a, _range_wrapping_mul(step, len - oneunit(len)))
    if start isa Signed
        # overflow in recomputing length from stop is okay
        return StepRange{typeof(start),typeof(step)}(start, step, convert(typeof(start), a))
    end
    return StepRangeLen{typeof(start),typeof(start),typeof(step)}(start, step, len)
end

#@ base/range.jl:215-223
function range_stop_length(a, len::Integer)
    step = oftype(a - a, 1) # assert that step is representable
    start = _range_wrapping_sub(a, len - oneunit(len))
    if start isa Signed
        # overflow in recomputing length from stop is okay
        return UnitRange(start, oftype(start, a))
    end
    return StepRangeLen{typeof(start),typeof(start),typeof(step)}(start, step, len)
end

#@ base/range.jl:226-234
function range_start_length(a, len::Integer)
    step = oftype(a - a, 1) # assert that step is representable
    stop = _range_wrapping_add(a, len - oneunit(len))
    if stop isa Signed
        # overflow in recomputing length from stop is okay
        return UnitRange(oftype(stop, a), stop)
    end
    return StepRangeLen{typeof(stop),typeof(a),typeof(step)}(a, step, len)
end

#@ base/range.jl:236-236
range_start_stop(start, stop) = start:stop

#@ base/range.jl:238-245
function range_start_step_length(a, step, len::Integer)
    stop = _range_wrapping_add(a, _range_wrapping_mul(step, len - oneunit(len)))
    if stop isa Signed
        # overflow in recomputing length from stop is okay
        return StepRange{typeof(stop),typeof(step)}(convert(typeof(stop), a), step, stop)
    end
    return StepRangeLen{typeof(stop),typeof(a),typeof(step)}(a, step, len)
end

#@ base/range.jl:247-247
range_start_step_stop(start, step, stop) = start:step:stop

#@ base/range.jl:249-276
function range_error(start, step, stop, length)
    hasstart  = start !== nothing
    hasstep   = step  !== nothing
    hasstop   = stop  !== nothing
    haslength = start !== nothing

    hint = if hasstart && hasstep && hasstop && haslength
        "Try specifying only three arguments"
    elseif !hasstop && !haslength
        "At least one of `length` or `stop` must be specified."
    elseif !hasstep && !haslength
        "At least one of `length` or `step` must be specified."
    elseif !hasstart && !hasstop
        "At least one of `start` or `stop` must be specified."
    else
        "Try specifying more arguments."
    end

    msg = """
    Cannot construct range from arguments:
    start = $start
    step = $step
    stop = $stop
    length = $length
    $hint
    """
    throw(ArgumentError(msg))
end

#@ base/range.jl:291-291
RangeStepStyle(::Type{<:AbstractRange}) = RangeStepIrregular()

#@ base/range.jl:292-292
RangeStepStyle(::Type{<:AbstractRange{<:Integer}}) = RangeStepRegular()

#@ base/range.jl:294-294
convert(::Type{T}, r::AbstractRange) where {T<:AbstractRange} = r isa T ? r : T(r)::T

#@ base/range.jl:359-359
_isemptyrange(start, step, stop) = (start != stop) & ((step > zero(step)) != (stop > start))

#@ base/range.jl:398-407
function steprange_last_empty(start::Integer, step, stop)::typeof(stop)
    # empty range has a special representation where stop = start-1,
    # which simplifies arithmetic for Signed numbers
    if step > zero(step)
        last = _range_wrapping_sub(start, oneunit(step))
    else
        last = _range_wrapping_add(start, oneunit(step))
    end
    return last
end

#@ base/range.jl:408-408
steprange_last_empty(start::Bool, step, stop) = start ⊻ (step > zero(step)) # isnegative(step) ? start : !start

#@ base/range.jl:410-410
steprange_last_empty(start, step, stop) = stop

#@ base/range.jl:448-450
unitrange_last(start::Integer, stop::Integer) =
    stop >= start ? stop : convert(typeof(stop),
        _range_wrapping_sub(start, oneunit(_range_wrapping_sub(start, stop))))

#@ base/range.jl:452-454
unitrange_last(start, stop) =
    stop >= start ? convert(typeof(stop), start + floor(stop - start)) :
                    convert(typeof(stop), start - oneunit(start - stop))
#@@ 014_range.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/range.jl:456-456
unitrange(x::AbstractUnitRange) = UnitRange(x) # convenience conversion for promoting the range type

#@ base/range.jl:516-516
oneto(r) = OneTo(r)

#@ base/range.jl:634-635
range_start_stop_length(start, stop, len::Integer) =
    range_start_stop_length(promote(start, stop)..., len)

#@ base/range.jl:636-636
range_start_stop_length(start::T, stop::T, len::Integer) where {T} = LinRange(start, stop, len)

#@ base/range.jl:637-638
range_start_stop_length(start::T, stop::T, len::Integer) where {T<:Integer} =
    _linspace(float(T), start, stop, len)

#@ base/range.jl:641-641
_linspace(::Type{T}, start::Integer, stop::Integer, len::Integer) where T = LinRange{T}(start, stop, len)

#@ base/range.jl:714-714
length(r::AbstractRange) = error("length implementation missing") # catch mistakes

#@ base/range.jl:715-715
size(r::AbstractRange) = (@inline; (length(r),))

#@ base/range.jl:720-720
isempty(r::AbstractUnitRange) = first(r) > last(r)

#@ base/range.jl:745-745
step(r::AbstractUnitRange{T}) where {T} = oneunit(T) - zero(T)

#@ base/range.jl:746-746
step(r::AbstractUnitRange{Bool}) = true

#@ base/range.jl:753-753
step_hp(r::AbstractRange) = step(r)

#@ base/range.jl:777-784
function checked_length(r::AbstractUnitRange{T}) where T
    # compiler optimization: remove dead cases from above
    if isempty(r)
        return Integer(first(r) - first(r))
    end
    a = checked_sub(last(r), first(r))
    return Integer(checked_add(a, oneunit(a)))
end

#@ base/range.jl:803-813
function length(r::AbstractUnitRange{T}) where T
    @inline
    start, stop = first(r), last(r)
    a = oneunit(zero(stop) - zero(start))
    if a isa Signed || stop >= start
        a += stop - start # Signed are allowed to go negative
    else
        a = zero(a) # Unsigned don't necessarily underflow
    end
    return Integer(a)
end

#@ base/range.jl:890-890
minimum(r::AbstractUnitRange) = isempty(r) ? throw(ArgumentError("range must be non-empty")) : first(r)

#@ base/range.jl:891-891
maximum(r::AbstractUnitRange) = isempty(r) ? throw(ArgumentError("range must be non-empty")) : last(r)

#@ base/range.jl:892-892
minimum(r::AbstractRange)  = isempty(r) ? throw(ArgumentError("range must be non-empty")) : min(first(r), last(r))

#@ base/range.jl:893-893
maximum(r::AbstractRange)  = isempty(r) ? throw(ArgumentError("range must be non-empty")) : max(first(r), last(r))

#@ base/range.jl:902-910
function argmin(r::AbstractRange)
    if isempty(r)
        throw(ArgumentError("range must be non-empty"))
    elseif step(r) > 0
        firstindex(r)
    else
        lastindex(r)
    end
end

#@ base/range.jl:919-927
function argmax(r::AbstractRange)
    if isempty(r)
        throw(ArgumentError("range must be non-empty"))
    elseif step(r) > 0
        lastindex(r)
    else
        firstindex(r)
    end
end

#@ base/range.jl:929-929
extrema(r::AbstractRange) = (minimum(r), maximum(r))

#@ base/range.jl:932-932
copy(r::AbstractRange) = r

#@ base/range.jl:944-944
iterate(r::OrdinalRange) = isempty(r) ? nothing : (first(r), first(r))

#@ base/range.jl:955-958
function isassigned(r::AbstractRange, i::Integer)
    i isa Bool && throw(ArgumentError("invalid index: $i of type Bool"))
    firstindex(r) <= i <= lastindex(r)
end

#@ base/range.jl:961-964
function _getindex(v::AbstractRange, i::Integer)
    @boundscheck checkbounds(v, i)
    unsafe_getindex(v, i)
end

#@ base/range.jl:966-966
_in_unit_range(v::UnitRange, val, i::Integer) = i > 0 && val <= v.stop && val >= v.start

#@ base/range.jl:968-972
function _getindex(v::UnitRange{T}, i::Integer) where T
    val = convert(T, v.start + (i - oneunit(i)))
    @boundscheck _in_unit_range(v, val, i) || throw_boundserror(v, i)
    val
end

#@ base/range.jl:974-975
const OverflowSafe = Union{Bool,Int8,Int16,Int32,Int64,Int128,
                           UInt8,UInt16,UInt32,UInt64,UInt128}

#@ base/range.jl:977-981
function _getindex(v::UnitRange{T}, i::Integer) where {T<:OverflowSafe}
    val = v.start + (i - oneunit(i))
    @boundscheck _in_unit_range(v, val, i) || throw_boundserror(v, i)
    val % T
end

#@ base/range.jl:994-994
unsafe_getindex(v::AbstractRange{T}, i::Integer) where T = convert(T, first(v) + (i - oneunit(i))*step_hp(v))

#@ base/range.jl:1001-1001
lerpi(j::Integer, d::Integer, a::T, b::T) where {T<:Number} = T(_lerp(j/d, a, b))

#@ base/range.jl:1003-1009
function _lerp(t, a, b)
    s = one(t)
    a, b = s*a, s*b
    Δ = b - a
    x = ifelse(isfinite(Δ), a + t*Δ, (s-t)*a + t*b)
    return ifelse(t == s, b, x)
end

#@ base/range.jl:1013-1013
getindex(r::AbstractRange, ::Colon) = copy(r)
#@@ 015_range.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/range.jl:1015-1024
function _empty_stop(start, step)
    if step > zero(step)
        stop = start - oneunit(step)
        stop < start && return stop
    else
        stop = start + oneunit(step)
        stop > start && return stop
    end
    throw(OverflowError(LazyString("cannot represent an empty range starting at ", start)))
end

#@ base/range.jl:1026-1039
function getindex(r::AbstractUnitRange, s::AbstractUnitRange{T}) where {T<:Integer}
    @inline
    @boundscheck checkbounds(r, s)

    if T === Bool
        return range(first(s) ? first(r) : last(r), length = last(s))
    else
        f = first(r)
        start = oftype(f, f + first(s) - firstindex(r))
        len = length(s)
        stop = oftype(f, isempty(s) ? _empty_stop(start, step(r)) : _range_wrapping_add(start, len - oneunit(len)))
        return range(start, stop)
    end
end

#@ base/range.jl:1164-1168
function ==(r::T, s::T) where {T<:AbstractRange}
    isempty(r) && return isempty(s)
    _has_length_one(r) && return _has_length_one(s) & (first(r) == first(s))
    (first(r) == first(s)) & (step(r) == step(s)) & (last(r) == last(s))
end

#@ base/range.jl:1170-1174
function ==(r::OrdinalRange, s::OrdinalRange)
    isempty(r) && return isempty(s)
    _has_length_one(r) && return _has_length_one(s) & (first(r) == first(s))
    (first(r) == first(s)) & (step(r) == step(s)) & (last(r) == last(s))
end

#@ base/range.jl:1176-1177
==(r::AbstractUnitRange, s::AbstractUnitRange) =
    (isempty(r) & isempty(s)) | ((first(r) == first(s)) & (last(r) == last(s)))

#@ base/range.jl:1191-1191
_has_length_one(r::OrdinalRange) = first(r) == last(r)

#@ base/range.jl:1192-1192
_has_length_one(r::AbstractRange) = isone(length(r))

#@ base/range.jl:1194-1207
function ==(r::AbstractRange, s::AbstractRange)
    lr = length(r)
    if lr != length(s)
        return false
    elseif iszero(lr)
        return true
    end
    yr, ys = iterate(r), iterate(s)
    while yr !== nothing
        yr[1] == ys[1] || return false
        yr, ys = iterate(r, yr[2]), iterate(s, ys[2])
    end
    return true
end

#@ base/range.jl:1209-1218
function cmp(r1::T, r2::T) where {T <: AbstractRange}
    firstindex(r1) == firstindex(r2) || return cmp(firstindex(r1), firstindex(r2))
    (isempty(r1) || isempty(r2)) && return cmp(isempty(r2), isempty(r1))
    first(r1) != first(r2) && return cmp(first(r1), first(r2))
    # Assume that ranges are monotonic and use the last shared element as a high precision proxy for step.
    n = min(lastindex(r1), lastindex(r2))
    x1, x2 = r1[n], r2[n]
    x1 != x2 && return cmp(x1, x2)
    cmp(length(r1), length(r2))
end

#@ base/range.jl:1223-1223
intersect(r::AbstractUnitRange{<:Integer}, s::AbstractUnitRange{<:Integer}) = max(first(r),first(s)):min(last(r),last(s))

#@ base/range.jl:1225-1225
intersect(i::Integer, r::AbstractUnitRange{<:Integer}) = range(max(i, first(r)), length=in(i, r))

#@ base/range.jl:1227-1227
intersect(r::AbstractUnitRange{<:Integer}, i::Integer) = intersect(i, r)

#@ base/range.jl:1291-1299
function intersect(r1::AbstractRange, r2::AbstractRange)
    # To iterate over the shorter range
    length(r1) > length(r2) && return intersect(r2, r1)

    r1 = unique(r1)
    T = promote_eltype(r1, r2)

    return T[x for x in r1 if x ∈ r2]
end

#@ base/range.jl:1301-1307
function intersect(r1::AbstractRange, r2::AbstractRange, r3::AbstractRange, r::AbstractRange...)
    i = intersect(intersect(r1, r2), r3)
    for t in r
        i = intersect(i, t)
    end
    i
end

#@ base/range.jl:1310-1325
function _findin(r::AbstractRange{<:Integer}, span::AbstractUnitRange{<:Integer})
    fspan = first(span)
    lspan = last(span)
    fr = first(r)
    lr = last(r)
    if isempty(r) || isempty(span) || max(fr, lr) < fspan || min(fr, lr) > lspan
        ifirst, ilast = 1, 0
    elseif step(r) >= 0
        ifirst = searchsortedfirst(r, fspan)
        ilast = searchsortedlast(r, lspan)
    else
        ifirst = searchsortedfirst(r, lspan, Reverse)
        ilast = searchsortedlast(r, fspan, Reverse)
    end
    r isa AbstractUnitRange ? (ifirst:ilast) : (ifirst:1:ilast)
end

#@ base/range.jl:1329-1330
issubset(r::AbstractUnitRange{<:Integer}, s::AbstractUnitRange{<:Integer}) =
    isempty(r) || (first(r) >= first(s) && last(r) <= last(s))

#@ base/range.jl:1334-1334
-(r::OrdinalRange) = range(-first(r), step=negate(step(r)), length=length(r))

#@ base/range.jl:1343-1343
el_same(::Type{T}, a::Type{<:AbstractArray{T,n}}, b::Type{<:AbstractArray{T,n}}) where {T,n}   = a # we assume a === b

#@ base/range.jl:1344-1344
el_same(::Type{T}, a::Type{<:AbstractArray{T,n}}, b::Type{<:AbstractArray{S,n}}) where {T,S,n} = a
#@@ 016_range.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/range.jl:1345-1345
el_same(::Type{T}, a::Type{<:AbstractArray{S,n}}, b::Type{<:AbstractArray{T,n}}) where {T,S,n} = b

#@ base/range.jl:1346-1346
el_same(::Type, a, b) = promote_typejoin(a, b)

#@ base/range.jl:1348-1349
promote_rule(a::Type{UnitRange{T1}}, b::Type{UnitRange{T2}}) where {T1,T2} =
    el_same(promote_type(T1, T2), a, b)

#@ base/range.jl:1361-1362
promote_rule(a::Type{UnitRange{T1}}, ::Type{UR}) where {T1,UR<:AbstractUnitRange} =
    promote_rule(a, UnitRange{eltype(UR)})

#@ base/range.jl:1427-1439
function vcat(rs::AbstractRange{T}...) where T
    n::Int = 0
    for ra in rs
        n = checked_add(n, length(ra))
    end
    a = Vector{T}(undef, n)
    i = 1
    for ra in rs, x in ra
        @inbounds a[i] = x
        i += 1
    end
    return a
end

#@ base/range.jl:1455-1455
collect(r::AbstractRange) = Array(r)

#@ base/range.jl:1457-1457
_reverse(r::OrdinalRange, ::Colon) = (:)(last(r), negate(step(r)), first(r))

#@ base/range.jl:1470-1470
issorted(r::AbstractUnitRange) = true

#@ base/range.jl:1471-1471
issorted(r::AbstractRange) = length(r) <= 1 || step(r) >= zero(step(r))

#@ base/range.jl:1473-1473
sort(r::AbstractUnitRange) = r

#@ base/range.jl:1474-1474
sort!(r::AbstractUnitRange) = r

#@ base/range.jl:1476-1476
sort(r::AbstractRange) = issorted(r) ? r : reverse(r)

#@ base/range.jl:1478-1478
sortperm(r::AbstractUnitRange) = eachindex(r)

#@ base/range.jl:1479-1479
sortperm(r::AbstractRange) = issorted(r) ? (firstindex(r):1:lastindex(r)) : (lastindex(r):-1:firstindex(r))

#@ base/range.jl:1481-1486
function sum(r::AbstractRange{<:Real})
    l = length(r)
    # note that a little care is required to avoid overflow in l*(l-1)/2
    return l * first(r) + (iseven(l) ? (step(r) * (l-1)) * (l>>1)
                                     : (step(r) * l) * ((l-1)>>1))
end

#@ base/range.jl:1488-1496
function _in_range(x, r::AbstractRange)
    isempty(r) && return false
    f, l = first(r), last(r)
    # check for NaN, Inf, and large x that may overflow in the next calculation
    f <= x <= l || l <= x <= f || return false
    iszero(step(r)) && return true
    n = round(Integer, (x - f) / step(r)) + 1
    n >= 1 && n <= length(r) && r[n] == x
end

#@ base/range.jl:1497-1497
in(x::Real, r::AbstractRange{<:Real}) = _in_range(x, r)

#@ base/range.jl:1500-1500
in(x::T, r::AbstractRange{T}) where {T} = _in_range(x, r)

#@ base/range.jl:1502-1502
in(x::Integer, r::AbstractUnitRange{<:Integer}) = (first(r) <= x) & (x <= last(r))

#@ base/range.jl:1504-1507
in(x::Real, r::AbstractRange{T}) where {T<:Integer} =
    isinteger(x) && !isempty(r) &&
    (iszero(step(r)) ? x == first(r) : (x >= minimum(r) && x <= maximum(r) &&
        (mod(convert(T,x),step(r))-mod(first(r),step(r)) == 0)))

#@ base/range.jl:1508-1511
in(x::AbstractChar, r::AbstractRange{<:AbstractChar}) =
    !isempty(r) &&
    (iszero(step(r)) ? x == first(r) : (x >= minimum(r) && x <= maximum(r) &&
        (mod(Int(x) - Int(first(r)), step(r)) == 0)))

#@ base/range.jl:1572-1572
mod(i::Integer, r::AbstractUnitRange{<:Integer}) = mod(i-first(r), length(r)) + first(r)

#@ base/range.jl:1615-1615
logrange(start::Real, stop::Real, length::Integer) = LogRange(start, stop, Int(length))

#@ base/range.jl:1714-1718
function _logrange_extra(a::Real, b::Real, len::Int)
    loga = log(1.0 * a)  # widen to at least Float64
    logb = log(1.0 * b)
    (loga/(len-1), logb/(len-1))
end

#@ base/range.jl:1719-1725
function _logrange_extra(a::Float64, b::Float64, len::Int)
    loga = _log_twice64_unchecked(a)
    logb = _log_twice64_unchecked(b)
    # The reason not to do linear interpolation on log(a)..log(b) in `getindex` is
    # that division of TwicePrecision is quite slow, so do it once on construction:
    (loga/(len-1), logb/(len-1))
end
#@@ 017_error.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/error.jl:33-33
function error end

#@ base/error.jl:192-195
function kwerr(kw, args::Vararg{Any,N}) where {N}
    @noinline
    throw(MethodError(Core.kwcall, (kw, args...), tls_world_age()))
end

#@ base/error.jl:208-211
struct WindowsErrorInfo
    errnum::UInt32
    extrainfo
end

#@ base/error.jl:266-266
_assert_tostring(@nospecialize(msg)) = Core.compilerbarrier(:type, __assert_tostring)(msg)

#@ base/error.jl:267-268
__assert_tostring(msg) = isdefined(Main, :Base) ? Main.Base.string(msg) :
    (Core.println(msg); "Error during bootstrap. See stdout.")
#@@ 018_bool.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/bool.jl:6-6
promote_rule(::Type{Bool}, ::Type{T}) where {T<:Number} = T

#@ base/bool.jl:8-8
typemin(::Type{Bool}) = false

#@ base/bool.jl:9-9
typemax(::Type{Bool}) = true

#@ base/bool.jl:13-13
(~)(x::Bool) = !x

#@ base/bool.jl:14-14
(&)(x::Bool, y::Bool) = and_int(x, y)

#@ base/bool.jl:15-15
(|)(x::Bool, y::Bool) = or_int(x, y)

#@ base/bool.jl:49-49
xor(x::Bool, y::Bool) = (x != y)

#@ base/bool.jl:83-83
nand(x...) = ~(&)(x...)

#@ base/bool.jl:121-121
nor(x...) = ~(|)(x...)

#@ base/bool.jl:123-123
>>(x::Bool, c::UInt) = Int(x) >> c

#@ base/bool.jl:124-124
<<(x::Bool, c::UInt) = Int(x) << c

#@ base/bool.jl:125-125
>>>(x::Bool, c::UInt) = Int(x) >>> c

#@ base/bool.jl:127-127
signbit(x::Bool) = false

#@ base/bool.jl:128-128
sign(x::Bool) = x

#@ base/bool.jl:129-129
abs(x::Bool) = x

#@ base/bool.jl:130-130
abs2(x::Bool) = x

#@ base/bool.jl:131-131
iszero(x::Bool) = !x

#@ base/bool.jl:132-132
isone(x::Bool) = x

#@ base/bool.jl:133-133
ispositive(x::Bool) = x # could use fallback once #21712 is resolved

#@ base/bool.jl:135-135
<(x::Bool, y::Bool) = y&!x

#@ base/bool.jl:136-136
<=(x::Bool, y::Bool) = y|!x

#@ base/bool.jl:140-140
+(x::Bool)  =    Int(x)

#@ base/bool.jl:141-141
+%(x::Bool) =    Int(x)

#@ base/bool.jl:142-142
-(x::Bool)  = -%(Int(x))

#@ base/bool.jl:143-143
-%(x::Bool) = -%(Int(x))

#@ base/bool.jl:145-145
+(x::Bool, y::Bool) = Int(x) +% Int(y)

#@ base/bool.jl:146-146
-(x::Bool, y::Bool) = Int(x) -% Int(y)

#@ base/bool.jl:147-147
+%(x::Bool, y::Bool) = Int(x) +% Int(y)

#@ base/bool.jl:148-148
-%(x::Bool, y::Bool) = Int(x) -% Int(y)

#@ base/bool.jl:149-149
*(x::Bool, y::Bool) = x & y

#@ base/bool.jl:150-150
*%(x::Bool, y::Bool) = x & y

#@ base/bool.jl:151-151
^(x::Bool, y::Bool) = x | !y

#@ base/bool.jl:152-152
^(x::Integer, y::Bool) = ifelse(y, x, one(x))

#@ base/bool.jl:155-157
function +(x::Bool, y::T)::promote_type(Bool,T) where T<:AbstractFloat
    return ifelse(x, oneunit(y) + y, y)
end

#@ base/bool.jl:158-158
+(y::AbstractFloat, x::Bool) = x + y

#@ base/bool.jl:161-163
function *(x::Bool, y::T)::promote_type(Bool,T) where T<:AbstractFloat
    return ifelse(x, y, copysign(zero(y), y))
end

#@ base/bool.jl:164-164
*(y::AbstractFloat, x::Bool) = x * y

#@ base/bool.jl:166-166
div(x::Bool, y::Bool) = y ? x : throw(DivideError())

#@ base/bool.jl:167-167
rem(x::Bool, y::Bool) = y ? false : throw(DivideError())

#@ base/bool.jl:168-168
mod(x::Bool, y::Bool) = rem(x,y)
#@@ 019_number.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/number.jl:6-6
convert(::Type{T}, x::T)      where {T<:Number} = x

#@ base/number.jl:7-7
convert(::Type{T}, x::Number) where {T<:Number} = T(x)::T

#@ base/number.jl:22-22
isinteger(x::Integer) = true

#@ base/number.jl:44-44
iszero(x) = x == zero(x) # fallback method

#@ base/number.jl:66-66
isone(x) = x == one(x) # fallback method

#@ base/number.jl:84-84
isfinite(x::Number) = iszero(x - x)

#@ base/number.jl:86-86
size(x::Number) = ()

#@ base/number.jl:87-87
size(x::Number, d::Integer) = d < 1 ? throw(BoundsError()) : 1

#@ base/number.jl:88-88
axes(x::Number) = ()

#@ base/number.jl:89-89
axes(x::Number, d::Integer) = d < 1 ? throw(BoundsError()) : OneTo(1)

#@ base/number.jl:90-90
eltype(::Type{T}) where {T<:Number} = T

#@ base/number.jl:91-91
ndims(x::Number) = 0

#@ base/number.jl:92-92
ndims(::Type{<:Number}) = 0

#@ base/number.jl:93-93
length(x::Number) = 1

#@ base/number.jl:94-94
firstindex(x::Number) = 1

#@ base/number.jl:95-95
firstindex(x::Number, d::Int) = d < 1 ? throw(BoundsError()) : 1

#@ base/number.jl:96-96
lastindex(x::Number) = 1

#@ base/number.jl:97-97
lastindex(x::Number, d::Int) = d < 1 ? throw(BoundsError()) : 1

#@ base/number.jl:98-98
IteratorSize(::Type{<:Number}) = HasShape{0}()

#@ base/number.jl:99-99
keys(::Number) = OneTo(1)

#@ base/number.jl:101-101
getindex(x::Number) = x

#@ base/number.jl:102-106
function getindex(x::Number, i::Integer)
    @inline
    @boundscheck i == 1 || throw(BoundsError(x, i))
    x
end

#@ base/number.jl:107-111
function getindex(x::Number, I::Integer...)
    @inline
    @boundscheck all(isone, I) || throw(BoundsError(x, I))
    x
end

#@ base/number.jl:112-112
get(x::Number, i::Integer, default) = isone(i) ? x : default

#@ base/number.jl:113-113
get(x::Number, ind::Tuple, default) = all(isone, ind) ? x : default

#@ base/number.jl:114-114
get(f::Callable, x::Number, i::Integer) = isone(i) ? x : f()

#@ base/number.jl:115-115
get(f::Callable, x::Number, ind::Tuple) = all(isone, ind) ? x : f()

#@ base/number.jl:117-117
first(x::Number) = x

#@ base/number.jl:118-118
last(x::Number) = x

#@ base/number.jl:119-119
copy(x::Number) = x # some code treats numbers as collection-like

#@ base/number.jl:143-143
signbit(x::Real) = x < 0

#@ base/number.jl:165-165
ispositive(x::Real) = x > 0

#@ base/number.jl:187-187
isnegative(x::Real) = x < 0

#@ base/number.jl:211-211
sign(x::Number) = iszero(x) ? x/abs(oneunit(x)) : x/abs(x)

#@ base/number.jl:212-212
sign(x::Real) = ifelse(x < zero(x), oftype(one(x),-1), ifelse(x > zero(x), one(x), typeof(one(x))(x)))

#@ base/number.jl:213-213
sign(x::Unsigned) = ifelse(x > zero(x), one(x), oftype(one(x),0))

#@ base/number.jl:214-214
abs(x::Real) = ifelse(signbit(x), -x, x)

#@ base/number.jl:238-238
abs2(x::Number) = abs(x)^2

#@ base/number.jl:239-239
abs2(x::Real) = x*x

#@ base/number.jl:255-255
flipsign(x::Real, y::Real) = ifelse(signbit(y), -x, +x) # the + is for type-stability on Bool

#@ base/number.jl:271-271
copysign(x::Real, y::Real) = ifelse(signbit(x)!=signbit(y), -x, +x)

#@ base/number.jl:273-273
conj(x::Real) = x

#@ base/number.jl:274-274
transpose(x::Number) = x

#@ base/number.jl:275-275
adjoint(x::Number) = conj(x)

#@ base/number.jl:276-276
angle(z::Real) = atan(zero(z), z)

#@ base/number.jl:305-305
inv(x::Number) = one(x)/x

#@ base/number.jl:327-327
widemul(x::Number, y::Number) = widen(x)*widen(y)

#@ base/number.jl:329-329
iterate(x::Number) = (x, nothing)

#@ base/number.jl:330-330
iterate(x::Number, ::Any) = nothing

#@ base/number.jl:331-331
isempty(x::Number) = false

#@ base/number.jl:332-332
in(x::Number, y::Number) = x == y

#@ base/number.jl:334-334
map(f, x::Number, ys::Number...) = f(x, ys...)

#@ base/number.jl:363-363
zero(x::Number) = oftype(x,0)

#@ base/number.jl:364-364
zero(::Type{T}) where {T<:Number} = convert(T,0)

#@ base/number.jl:365-365
zero(::Type{Union{}}, slurp...) = Union{}(0)

#@ base/number.jl:405-405
one(::Type{T}) where {T<:Number} = convert(T,1)

#@ base/number.jl:406-406
one(x::T) where {T<:Number} = one(T)

#@ base/number.jl:407-407
one(::Type{Union{}}, slurp...) = Union{}(1)

#@ base/number.jl:430-430
oneunit(x::T) where {T} = T(one(x))

#@ base/number.jl:431-431
oneunit(::Type{T}) where {T} = T(one(T))

#@ base/number.jl:432-432
oneunit(::Type{Union{}}, slurp...) = Union{}(1)

#@ base/number.jl:452-452
big(::Type{T}) where {T<:Number} = typeof(big(zero(T)))

#@ base/number.jl:453-453
big(::Type{Union{}}, slurp...) = Union{}(0)
#@@ 020_int.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/int.jl:10-10
const BitSigned32_types      = (Int8, Int16, Int32)

#@ base/int.jl:11-11
const BitUnsigned32_types    = (UInt8, UInt16, UInt32)

#@ base/int.jl:12-12
const BitInteger32_types     = (BitSigned32_types..., BitUnsigned32_types...)

#@ base/int.jl:14-14
const BitSigned64_types      = (BitSigned32_types..., Int64)

#@ base/int.jl:15-15
const BitUnsigned64_types    = (BitUnsigned32_types..., UInt64)

#@ base/int.jl:16-16
const BitInteger64_types     = (BitSigned64_types..., BitUnsigned64_types...)

#@ base/int.jl:18-18
const BitSigned_types        = (BitSigned64_types..., Int128)

#@ base/int.jl:19-19
const BitUnsigned_types      = (BitUnsigned64_types..., UInt128)

#@ base/int.jl:20-20
const BitInteger_types       = (BitSigned_types..., BitUnsigned_types...)

#@ base/int.jl:22-22
const BitSignedSmall_types   = Int === Int64 ? ( Int8,  Int16,  Int32) : ( Int8,  Int16)

#@ base/int.jl:23-23
const BitUnsignedSmall_types = Int === Int64 ? (UInt8, UInt16, UInt32) : (UInt8, UInt16)

#@ base/int.jl:24-24
const BitIntegerSmall_types  = (BitSignedSmall_types..., BitUnsignedSmall_types...)

#@ base/int.jl:26-26
const BitSigned32      = Union{BitSigned32_types...}

#@ base/int.jl:27-27
const BitUnsigned32    = Union{BitUnsigned32_types...}

#@ base/int.jl:28-28
const BitInteger32     = Union{BitInteger32_types...}

#@ base/int.jl:30-30
const BitSigned64      = Union{BitSigned64_types...}

#@ base/int.jl:31-31
const BitUnsigned64    = Union{BitUnsigned64_types...}

#@ base/int.jl:32-32
const BitInteger64     = Union{BitInteger64_types...}

#@ base/int.jl:34-34
const BitSigned        = Union{BitSigned_types...}

#@ base/int.jl:35-35
const BitUnsigned      = Union{BitUnsigned_types...}

#@ base/int.jl:36-36
const BitInteger       = Union{BitInteger_types...}

#@ base/int.jl:38-38
const BitSignedSmall   = Union{BitSignedSmall_types...}

#@ base/int.jl:39-39
const BitUnsignedSmall = Union{BitUnsignedSmall_types...}

#@ base/int.jl:40-40
const BitIntegerSmall  = Union{BitIntegerSmall_types...}

#@ base/int.jl:42-42
const BitSigned64T     = Union{Type{Int8}, Type{Int16}, Type{Int32}, Type{Int64}}

#@ base/int.jl:43-43
const BitUnsigned64T   = Union{Type{UInt8}, Type{UInt16}, Type{UInt32}, Type{UInt64}}

#@ base/int.jl:73-73
signed(::Type{Bool}) = Int

#@ base/int.jl:74-74
signed(::Type{UInt8}) = Int8

#@ base/int.jl:75-75
signed(::Type{UInt16}) = Int16

#@ base/int.jl:76-76
signed(::Type{UInt32}) = Int32

#@ base/int.jl:77-77
signed(::Type{UInt64}) = Int64

#@ base/int.jl:78-78
signed(::Type{UInt128}) = Int128

#@ base/int.jl:79-79
signed(::Type{T}) where {T<:Signed} = T

#@ base/int.jl:80-80
signed(::Type{Union{}}, slurp...) = throw(MethodError(signed, (Union{}, slurp...)))

#@ base/int.jl:84-84
(<)(x::T, y::T) where {T<:BitSigned}  = slt_int(x, y)

#@ base/int.jl:86-86
(-)(x::BitInteger)                    = neg_int(x)

#@ base/int.jl:87-87
(-)(x::T, y::T) where {T<:BitInteger} = sub_int(x, y)

#@ base/int.jl:88-88
(+)(x::T, y::T) where {T<:BitInteger} = add_int(x, y)

#@ base/int.jl:89-89
(*)(x::T, y::T) where {T<:BitInteger} = mul_int(x, y)

#@ base/int.jl:91-91
(-%)(x::BitInteger)                    = neg_int(x)

#@ base/int.jl:92-92
(-%)(x::T, y::T) where {T<:BitInteger} = sub_int(x, y)

#@ base/int.jl:93-93
(+%)(x::T, y::T) where {T<:BitInteger} = add_int(x, y)

#@ base/int.jl:94-94
(*%)(x::T, y::T) where {T<:BitInteger} = mul_int(x, y)

#@ base/int.jl:96-96
negate(x) = -x

#@ base/int.jl:97-97
negate(x::Unsigned) = -convert(Signed, x)

#@ base/int.jl:100-100
inv(x::Integer) = float(one(x)) / float(x)

#@ base/int.jl:101-101
(/)(x::T, y::T) where {T<:Integer} = float(x) / float(y)

#@ base/int.jl:103-103
(/)(x::BitInteger, y::BitInteger) = float(x) / float(y)

#@ base/int.jl:123-125
function mul_hi(a::T, b::T) where {T<:Integer}
    ((widen(a)*b) >>> Base.top_set_bit(-1 % T)) % T
end

#@ base/int.jl:127-135
function mul_hi(a::UInt128, b::UInt128)
    shift = sizeof(a)*4
    mask = typemax(UInt128) >> shift
    a1, a2 = a >>> shift, a & mask
    b1, b2 = b >>> shift, b & mask
    a1b1, a1b2, a2b1, a2b2 = a1*b1, a1*b2, a2*b1, a2*b2
    carry = ((a1b2 & mask) + (a2b1 & mask) + (a2b2 >>> shift)) >>> shift
    a1b1 + (a1b2 >>> shift) + (a2b1 >>> shift) + carry
end

#@ base/int.jl:137-141
function mul_hi(a::Int128, b::Int128)
    shift = sizeof(a)*8 - 1
    t1, t2 = (a >> shift) & b % UInt128, (b >> shift) & a % UInt128
    (mul_hi(a % UInt128, b % UInt128) -% t1 -% t2) % Int128
end

#@ base/int.jl:160-160
isodd(n::Number) = isreal(n) && isodd(real(n))

#@ base/int.jl:161-161
isodd(n::Real) = isinteger(n) && !iszero(rem(Integer(n), 2))

#@ base/int.jl:180-180
iseven(n::Number) = isreal(n) && iseven(real(n))
#@@ 021_int.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/int.jl:181-181
iseven(n::Real) = isinteger(n) && iszero(rem(Integer(n), 2))

#@ base/int.jl:183-183
signbit(x::Integer) = x < 0

#@ base/int.jl:184-184
signbit(x::Unsigned) = false

#@ base/int.jl:186-186
isnegative(x::Unsigned) = false

#@ base/int.jl:188-188
flipsign(x::T, y::T) where {T<:BitSigned} = flipsign_int(x, y)

#@ base/int.jl:189-189
flipsign(x::BitSigned, y::BitSigned) = flipsign_int(promote(x, y)...) % typeof(x)

#@ base/int.jl:191-191
flipsign(x::Signed, y::Float16) = flipsign(x, bitcast(Int16, y))

#@ base/int.jl:192-192
flipsign(x::Signed, y::Float32) = flipsign(x, bitcast(Int32, y))

#@ base/int.jl:193-193
flipsign(x::Signed, y::Float64) = flipsign(x, bitcast(Int64, y))

#@ base/int.jl:194-194
flipsign(x::Signed, y::Real)    = flipsign(x, -oftype(x, signbit(y)))

#@ base/int.jl:196-196
copysign(x::Signed, y::Signed)  = flipsign(x, x ⊻ y)

#@ base/int.jl:197-197
copysign(x::Signed, y::Float16) = copysign(x, bitcast(Int16, y))

#@ base/int.jl:198-198
copysign(x::Signed, y::Float32) = copysign(x, bitcast(Int32, y))

#@ base/int.jl:199-199
copysign(x::Signed, y::Float64) = copysign(x, bitcast(Int64, y))

#@ base/int.jl:200-200
copysign(x::Signed, y::Real)    = copysign(x, -oftype(x, signbit(y)))

#@ base/int.jl:231-231
function abs end

#@ base/int.jl:233-233
abs(x::Unsigned) = x

#@ base/int.jl:234-234
abs(x::Signed) = flipsign(x,x)

#@ base/int.jl:236-236
~(n::Integer) = -n-1

#@ base/int.jl:261-261
unsigned(x) = x % typeof(convert(Unsigned, zero(x)))

#@ base/int.jl:262-262
unsigned(x::BitSigned) = reinterpret(typeof(convert(Unsigned, zero(x))), x)

#@ base/int.jl:266-266
maybe_unsigned(x::BitSigned) = unsigned(x)

#@ base/int.jl:267-267
maybe_unsigned(x::Integer) = x # this is necessary to avoid calling unsigned on BigInt

#@ base/int.jl:277-277
signed(x) = x % typeof(convert(Signed, zero(x)))

#@ base/int.jl:278-278
signed(x::BitUnsigned) = reinterpret(typeof(convert(Signed, zero(x))), x)

#@ base/int.jl:280-280
div(x::BitSigned, y::Unsigned) = flipsign(signed(div(unsigned(abs(x)), y)), x)

#@ base/int.jl:281-281
div(x::Unsigned, y::BitSigned) = unsigned(flipsign(signed(div(x, unsigned(abs(y)))), y))

#@ base/int.jl:283-283
rem(x::BitSigned, y::Unsigned) = flipsign(signed(rem(unsigned(abs(x)), y)), x)

#@ base/int.jl:284-284
rem(x::Unsigned, y::BitSigned) = rem(x, unsigned(abs(y)))

#@ base/int.jl:286-289
function divrem(x::BitSigned, y::Unsigned)
    q, r = divrem(unsigned(abs(x)), y)
    flipsign(signed(q), x), flipsign(signed(r), x)
end

#@ base/int.jl:291-294
function divrem(x::Unsigned, y::BitSigned)
    q, r = divrem(x, unsigned(abs(y)))
    unsigned(flipsign(signed(q), y)), r
end

#@ base/int.jl:336-339
function mod(x::T, y::T) where T<:Integer
    y == -1 && return T(0)   # avoid potential overflow in fld
    return x - fld(x, y) * y
end

#@ base/int.jl:342-345
function mod(x::T, y::T) where T<:BitSigned
    r = rem(x, y)
    return r + ifelse(signbit(r ⊻ y) & (r != 0), y, zero(T))
end

#@ base/int.jl:346-350
function mod(x::BitSigned, y::Unsigned)
    remval = rem(x, y) # correct iff  remval>=0
    # the addition re-wraps the negative remainder into the unsigned domain
    return unsigned(remval +% (remval<zero(remval))*y)
end

#@ base/int.jl:351-354
function mod(x::Unsigned, y::Signed)
    remval =  signed(rem(x, y)) #remval>0 so correct iff y>0 or remval==0
    return remval + (!iszero(remval) && y<zero(y))*y
end

#@ base/int.jl:355-355
mod(x::T, y::T) where {T<:Unsigned} = rem(x, y)

#@ base/int.jl:359-359
div(x::T, y::T) where {T<:BitSigned64} = checked_sdiv_int(x, y)

#@ base/int.jl:360-360
rem(x::T, y::T) where {T<:BitSigned64} = checked_srem_int(x, y)

#@ base/int.jl:361-361
div(x::T, y::T) where {T<:BitUnsigned64} = checked_udiv_int(x, y)

#@ base/int.jl:362-362
rem(x::T, y::T) where {T<:BitUnsigned64} = checked_urem_int(x, y)

#@ base/int.jl:385-385
(~)(x::BitInteger)             = not_int(x)

#@ base/int.jl:411-411
(&)(x::T, y::T) where {T<:BitInteger} = and_int(x, y)

#@ base/int.jl:436-436
(|)(x::T, y::T) where {T<:BitInteger} = or_int(x, y)

#@ base/int.jl:437-437
xor(x::T, y::T) where {T<:BitInteger} = xor_int(x, y)

#@ base/int.jl:461-461
bswap(x::Union{Int8, UInt8, Bool}) = x

#@ base/int.jl:462-463
bswap(x::Union{Int16, UInt16, Int32, UInt32, Int64, UInt64, Int128, UInt128}) =
    bswap_int(x)

#@ base/int.jl:479-479
count_ones(x::BitInteger) = (ctpop_int(x) % Int)::Int

#@ base/int.jl:492-492
leading_zeros(x::BitInteger) = (ctlz_int(x) % Int)::Int

#@ base/int.jl:505-505
trailing_zeros(x::BitInteger) = (cttz_int(x) % Int)::Int

#@ base/int.jl:521-521
count_zeros(x::Integer) = count_ones(~x)

#@ base/int.jl:534-534
leading_ones(x::Integer) = leading_zeros(~x)
#@@ 022_int.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/int.jl:547-547
trailing_ones(x::Integer) = trailing_zeros(~x)

#@ base/int.jl:573-573
top_set_bit(x::BitInteger) = 8sizeof(x) - leading_zeros(x)

#@ base/int.jl:577-577
(< )(x::T, y::T) where {T<:BitUnsigned} = ult_int(x, y)

#@ base/int.jl:578-578
(<=)(x::T, y::T) where {T<:BitSigned}   = sle_int(x, y)

#@ base/int.jl:579-579
(<=)(x::T, y::T) where {T<:BitUnsigned} = ule_int(x, y)

#@ base/int.jl:581-581
==(x::BitSigned, y::BitUnsigned) = y == x

#@ base/int.jl:582-582
<(x::BitSigned, y::BitUnsigned) = !(y <= x)

#@ base/int.jl:583-583
<=(x::BitSigned, y::BitUnsigned) = !(y < x)

#@ base/int.jl:585-593 made 586
function ==(x::BitUnsigned, y::BitSigned)
    if Core.sizeof(x) < Core.sizeof(y)
        (typeof(y))(x) == y
    else
        (y >= 0) & (x == unsigned(y) % typeof(x))
    end
end

#@ base/int.jl:585-593 made 586
function <(x::BitUnsigned, y::BitSigned)
    if Core.sizeof(x) < Core.sizeof(y)
        (typeof(y))(x) < y
    else
        (y >= 0) & (x < unsigned(y) % typeof(x))
    end
end

#@ base/int.jl:585-593 made 586
function <=(x::BitUnsigned, y::BitSigned)
    if Core.sizeof(x) < Core.sizeof(y)
        (typeof(y))(x) <= y
    else
        (y >= 0) & (x <= unsigned(y) % typeof(x))
    end
end

#@ base/int.jl:595-598
function max(x::S, y::T) where {S <: BitInteger, T <: BitInteger}
    R = promote_type(S, T)
    ifelse(x < y, y % R, x % R)
end

#@ base/int.jl:600-600
min(x::S, y::BitUnsigned) where S <: BitSigned = ifelse(x < y, x, y % S)

#@ base/int.jl:601-601
min(x::BitUnsigned, y::T) where T <: BitSigned = ifelse(x < y, x % T, y)

#@ base/int.jl:603-603
minmax(x::BitInteger, y::BitInteger) = (min(x, y), max(x, y))

#@ base/int.jl:608-608
>>(x::BitSigned,   y::BitUnsigned) = ashr_int(x, y)

#@ base/int.jl:609-609
>>(x::BitUnsigned, y::BitUnsigned) = lshr_int(x, y)

#@ base/int.jl:610-610
<<(x::BitInteger,  y::BitUnsigned) = shl_int(x, y)

#@ base/int.jl:611-611
>>>(x::BitInteger, y::BitUnsigned) = lshr_int(x, y)

#@ base/int.jl:615-616
>>(x::BitInteger, y::Int) =
    ifelse(0 <= y, x >> unsigned(y), x << unsigned(-y))

#@ base/int.jl:617-618
<<(x::BitInteger, y::Int) =
    ifelse(0 <= y, x << unsigned(y), x >> unsigned(-y))

#@ base/int.jl:619-620
>>>(x::BitInteger, y::Int) =
    ifelse(0 <= y, x >>> unsigned(y), x << unsigned(-y))

#@ base/int.jl:622-638 made 625
rem(x::Int16, ::Type{Int8}) = trunc_int(Int8, x)

#@ base/int.jl:622-638 made 625
rem(x::Int32, ::Type{Int8}) = trunc_int(Int8, x)

#@ base/int.jl:622-638 made 625
rem(x::Int64, ::Type{Int8}) = trunc_int(Int8, x)

#@ base/int.jl:622-638 made 625
rem(x::Int128, ::Type{Int8}) = trunc_int(Int8, x)

#@ base/int.jl:622-638 made 635
rem(x::UInt8, ::Type{Int8}) = bitcast(Int8, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt16, ::Type{Int8}) = trunc_int(Int8, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt32, ::Type{Int8}) = trunc_int(Int8, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt64, ::Type{Int8}) = trunc_int(Int8, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt128, ::Type{Int8}) = trunc_int(Int8, x)

#@ base/int.jl:622-638 made 627
rem(x::Bool, ::Type{Int8}) = convert(Int8, x)

#@ base/int.jl:622-638 made 630
rem(x::Int8, ::Type{Int16}) = sext_int(Int16, x)

#@ base/int.jl:622-638 made 625
rem(x::Int32, ::Type{Int16}) = trunc_int(Int16, x)

#@ base/int.jl:622-638 made 625
rem(x::Int64, ::Type{Int16}) = trunc_int(Int16, x)

#@ base/int.jl:622-638 made 625
rem(x::Int128, ::Type{Int16}) = trunc_int(Int16, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt8, ::Type{Int16}) = convert(Int16, x)

#@ base/int.jl:622-638 made 635
rem(x::UInt16, ::Type{Int16}) = bitcast(Int16, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt32, ::Type{Int16}) = trunc_int(Int16, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt64, ::Type{Int16}) = trunc_int(Int16, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt128, ::Type{Int16}) = trunc_int(Int16, x)

#@ base/int.jl:622-638 made 627
rem(x::Bool, ::Type{Int16}) = convert(Int16, x)

#@ base/int.jl:622-638 made 630
rem(x::Int8, ::Type{Int32}) = sext_int(Int32, x)

#@ base/int.jl:622-638 made 630
rem(x::Int16, ::Type{Int32}) = sext_int(Int32, x)

#@ base/int.jl:622-638 made 625
rem(x::Int64, ::Type{Int32}) = trunc_int(Int32, x)

#@ base/int.jl:622-638 made 625
rem(x::Int128, ::Type{Int32}) = trunc_int(Int32, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt8, ::Type{Int32}) = convert(Int32, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt16, ::Type{Int32}) = convert(Int32, x)

#@ base/int.jl:622-638 made 635
rem(x::UInt32, ::Type{Int32}) = bitcast(Int32, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt64, ::Type{Int32}) = trunc_int(Int32, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt128, ::Type{Int32}) = trunc_int(Int32, x)
#@@ 023_int.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/int.jl:622-638 made 627
rem(x::Bool, ::Type{Int32}) = convert(Int32, x)

#@ base/int.jl:622-638 made 630
rem(x::Int8, ::Type{Int64}) = sext_int(Int64, x)

#@ base/int.jl:622-638 made 630
rem(x::Int16, ::Type{Int64}) = sext_int(Int64, x)

#@ base/int.jl:622-638 made 630
rem(x::Int32, ::Type{Int64}) = sext_int(Int64, x)

#@ base/int.jl:622-638 made 625
rem(x::Int128, ::Type{Int64}) = trunc_int(Int64, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt8, ::Type{Int64}) = convert(Int64, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt16, ::Type{Int64}) = convert(Int64, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt32, ::Type{Int64}) = convert(Int64, x)

#@ base/int.jl:622-638 made 635
rem(x::UInt64, ::Type{Int64}) = bitcast(Int64, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt128, ::Type{Int64}) = trunc_int(Int64, x)

#@ base/int.jl:622-638 made 627
rem(x::Bool, ::Type{Int64}) = convert(Int64, x)

#@ base/int.jl:622-638 made 630
rem(x::Int8, ::Type{Int128}) = sext_int(Int128, x)

#@ base/int.jl:622-638 made 630
rem(x::Int16, ::Type{Int128}) = sext_int(Int128, x)

#@ base/int.jl:622-638 made 630
rem(x::Int32, ::Type{Int128}) = sext_int(Int128, x)

#@ base/int.jl:622-638 made 630
rem(x::Int64, ::Type{Int128}) = sext_int(Int128, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt8, ::Type{Int128}) = convert(Int128, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt16, ::Type{Int128}) = convert(Int128, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt32, ::Type{Int128}) = convert(Int128, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt64, ::Type{Int128}) = convert(Int128, x)

#@ base/int.jl:622-638 made 635
rem(x::UInt128, ::Type{Int128}) = bitcast(Int128, x)

#@ base/int.jl:622-638 made 627
rem(x::Bool, ::Type{Int128}) = convert(Int128, x)

#@ base/int.jl:622-638 made 635
rem(x::Int8, ::Type{UInt8}) = bitcast(UInt8, x)

#@ base/int.jl:622-638 made 625
rem(x::Int16, ::Type{UInt8}) = trunc_int(UInt8, x)

#@ base/int.jl:622-638 made 625
rem(x::Int32, ::Type{UInt8}) = trunc_int(UInt8, x)

#@ base/int.jl:622-638 made 625
rem(x::Int64, ::Type{UInt8}) = trunc_int(UInt8, x)

#@ base/int.jl:622-638 made 625
rem(x::Int128, ::Type{UInt8}) = trunc_int(UInt8, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt16, ::Type{UInt8}) = trunc_int(UInt8, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt32, ::Type{UInt8}) = trunc_int(UInt8, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt64, ::Type{UInt8}) = trunc_int(UInt8, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt128, ::Type{UInt8}) = trunc_int(UInt8, x)

#@ base/int.jl:622-638 made 627
rem(x::Bool, ::Type{UInt8}) = convert(UInt8, x)

#@ base/int.jl:622-638 made 630
rem(x::Int8, ::Type{UInt16}) = sext_int(UInt16, x)

#@ base/int.jl:622-638 made 635
rem(x::Int16, ::Type{UInt16}) = bitcast(UInt16, x)

#@ base/int.jl:622-638 made 625
rem(x::Int32, ::Type{UInt16}) = trunc_int(UInt16, x)

#@ base/int.jl:622-638 made 625
rem(x::Int64, ::Type{UInt16}) = trunc_int(UInt16, x)

#@ base/int.jl:622-638 made 625
rem(x::Int128, ::Type{UInt16}) = trunc_int(UInt16, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt8, ::Type{UInt16}) = convert(UInt16, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt32, ::Type{UInt16}) = trunc_int(UInt16, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt64, ::Type{UInt16}) = trunc_int(UInt16, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt128, ::Type{UInt16}) = trunc_int(UInt16, x)

#@ base/int.jl:622-638 made 627
rem(x::Bool, ::Type{UInt16}) = convert(UInt16, x)

#@ base/int.jl:622-638 made 630
rem(x::Int8, ::Type{UInt32}) = sext_int(UInt32, x)

#@ base/int.jl:622-638 made 630
rem(x::Int16, ::Type{UInt32}) = sext_int(UInt32, x)

#@ base/int.jl:622-638 made 635
rem(x::Int32, ::Type{UInt32}) = bitcast(UInt32, x)

#@ base/int.jl:622-638 made 625
rem(x::Int64, ::Type{UInt32}) = trunc_int(UInt32, x)

#@ base/int.jl:622-638 made 625
rem(x::Int128, ::Type{UInt32}) = trunc_int(UInt32, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt8, ::Type{UInt32}) = convert(UInt32, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt16, ::Type{UInt32}) = convert(UInt32, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt64, ::Type{UInt32}) = trunc_int(UInt32, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt128, ::Type{UInt32}) = trunc_int(UInt32, x)

#@ base/int.jl:622-638 made 627
rem(x::Bool, ::Type{UInt32}) = convert(UInt32, x)

#@ base/int.jl:622-638 made 630
rem(x::Int8, ::Type{UInt64}) = sext_int(UInt64, x)

#@ base/int.jl:622-638 made 630
rem(x::Int16, ::Type{UInt64}) = sext_int(UInt64, x)

#@ base/int.jl:622-638 made 630
rem(x::Int32, ::Type{UInt64}) = sext_int(UInt64, x)

#@ base/int.jl:622-638 made 635
rem(x::Int64, ::Type{UInt64}) = bitcast(UInt64, x)

#@ base/int.jl:622-638 made 625
rem(x::Int128, ::Type{UInt64}) = trunc_int(UInt64, x)
#@@ 024_int.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/int.jl:622-638 made 632
rem(x::UInt8, ::Type{UInt64}) = convert(UInt64, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt16, ::Type{UInt64}) = convert(UInt64, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt32, ::Type{UInt64}) = convert(UInt64, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt128, ::Type{UInt64}) = trunc_int(UInt64, x)

#@ base/int.jl:622-638 made 627
rem(x::Bool, ::Type{UInt64}) = convert(UInt64, x)

#@ base/int.jl:622-638 made 630
rem(x::Int8, ::Type{UInt128}) = sext_int(UInt128, x)

#@ base/int.jl:622-638 made 630
rem(x::Int16, ::Type{UInt128}) = sext_int(UInt128, x)

#@ base/int.jl:622-638 made 630
rem(x::Int32, ::Type{UInt128}) = sext_int(UInt128, x)

#@ base/int.jl:622-638 made 630
rem(x::Int64, ::Type{UInt128}) = sext_int(UInt128, x)

#@ base/int.jl:622-638 made 635
rem(x::Int128, ::Type{UInt128}) = bitcast(UInt128, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt8, ::Type{UInt128}) = convert(UInt128, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt16, ::Type{UInt128}) = convert(UInt128, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt32, ::Type{UInt128}) = convert(UInt128, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt64, ::Type{UInt128}) = convert(UInt128, x)

#@ base/int.jl:622-638 made 627
rem(x::Bool, ::Type{UInt128}) = convert(UInt128, x)

#@ base/int.jl:668-669
bitrotate(x::T, k::Integer) where {T <: BitInteger} =
    (x << ((sizeof(T) << 3 - 1) & k)) | (x >>> ((sizeof(T) << 3 - 1) & -k))

#@ base/int.jl:699-699
rem(x::T, ::Type{T}) where {T<:Integer} = x

#@ base/int.jl:700-700
rem(x::Signed, ::Type{Unsigned}) = x % unsigned(typeof(x))

#@ base/int.jl:701-701
rem(x::Unsigned, ::Type{Signed}) = x % signed(typeof(x))

#@ base/int.jl:702-702
rem(x::Integer, T::Type{<:Integer}) = convert(T, x)  # `x % T` falls back to `convert`

#@ base/int.jl:703-703
rem(x::Integer, ::Type{Bool}) = ((x & 1) != 0)

#@ base/int.jl:704-704
rem(x, ::Type{Union{}}, slurp...) = throw(MethodError(rem, (x, Union{}, slurp...)))

#@ base/int.jl:705-705
mod(x::Integer, ::Type{T}) where {T<:Integer} = rem(x, T)

#@ base/int.jl:706-706
mod(x, ::Type{Union{}}, slurp...) = throw(MethodError(mod, (x, Union{}, slurp...)))

#@ base/int.jl:708-708
unsafe_trunc(::Type{T}, x::Integer) where {T<:Integer} = rem(x, T)

#@ base/int.jl:709-709
unsafe_trunc(::Type{Union{}}, slurp...) = throw(MethodError(unsafe_trunc, (Union{}, slurp...)))

#@ base/int.jl:813-813
promote_rule(::Type{Int16}, ::Union{Type{Int8}, Type{UInt8}}) = Int16

#@ base/int.jl:814-814
promote_rule(::Type{Int32}, ::Union{Type{Int16}, Type{Int8}, Type{UInt16}, Type{UInt8}}) = Int32

#@ base/int.jl:815-815
promote_rule(::Type{Int64}, ::Union{Type{Int16}, Type{Int32}, Type{Int8}, Type{UInt16}, Type{UInt32}, Type{UInt8}}) = Int64

#@ base/int.jl:816-816
promote_rule(::Type{Int128}, ::Union{Type{Int16}, Type{Int32}, Type{Int64}, Type{Int8}, Type{UInt16}, Type{UInt32}, Type{UInt64}, Type{UInt8}}) = Int128

#@ base/int.jl:817-817
promote_rule(::Type{UInt16}, ::Union{Type{Int8}, Type{UInt8}}) = UInt16

#@ base/int.jl:818-818
promote_rule(::Type{UInt32}, ::Union{Type{Int16}, Type{Int8}, Type{UInt16}, Type{UInt8}}) = UInt32

#@ base/int.jl:819-819
promote_rule(::Type{UInt64}, ::Union{Type{Int16}, Type{Int32}, Type{Int8}, Type{UInt16}, Type{UInt32}, Type{UInt8}}) = UInt64

#@ base/int.jl:820-820
promote_rule(::Type{UInt128}, ::Union{Type{Int16}, Type{Int32}, Type{Int64}, Type{Int8}, Type{UInt16}, Type{UInt32}, Type{UInt64}, Type{UInt8}}) = UInt128

#@ base/int.jl:822-822
promote_rule(::Type{UInt8},   ::Type{Int8}  ) = UInt8

#@ base/int.jl:823-823
promote_rule(::Type{UInt16},  ::Type{Int16} ) = UInt16

#@ base/int.jl:824-824
promote_rule(::Type{UInt32},  ::Type{Int32} ) = UInt32

#@ base/int.jl:825-825
promote_rule(::Type{UInt64},  ::Type{Int64} ) = UInt64

#@ base/int.jl:826-826
promote_rule(::Type{UInt128}, ::Type{Int128}) = UInt128

#@ base/int.jl:860-860
function typemin end

#@ base/int.jl:889-889
function typemax end

#@ base/int.jl:891-891
typemin(::Type{Int8  }) = Int8(-128)

#@ base/int.jl:892-892
typemax(::Type{Int8  }) = Int8(127)

#@ base/int.jl:893-893
typemin(::Type{UInt8 }) = UInt8(0)

#@ base/int.jl:894-894
typemax(::Type{UInt8 }) = UInt8(255)

#@ base/int.jl:895-895
typemin(::Type{Int16 }) = Int16(-32768)

#@ base/int.jl:896-896
typemax(::Type{Int16 }) = Int16(32767)

#@ base/int.jl:897-897
typemin(::Type{UInt16}) = UInt16(0)

#@ base/int.jl:898-898
typemax(::Type{UInt16}) = UInt16(65535)

#@ base/int.jl:899-899
typemin(::Type{Int32 }) = Int32(-2147483648)

#@ base/int.jl:900-900
typemax(::Type{Int32 }) = Int32(2147483647)

#@ base/int.jl:901-901
typemin(::Type{UInt32}) = UInt32(0)

#@ base/int.jl:902-902
typemax(::Type{UInt32}) = UInt32(4294967295)

#@ base/int.jl:903-903
typemin(::Type{Int64 }) = -9223372036854775808
#@@ 025_int.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/int.jl:904-904
typemax(::Type{Int64 }) = 9223372036854775807

#@ base/int.jl:905-905
typemin(::Type{UInt64}) = UInt64(0)

#@ base/int.jl:906-906
typemax(::Type{UInt64}) = 0xffffffffffffffff

#@ base/int.jl:907-907 made 907
typemin(::Type{UInt128}) = 0x00000000000000000000000000000000

#@ base/int.jl:908-908 made 908
typemax(::Type{UInt128}) = 0xffffffffffffffffffffffffffffffff

#@ base/int.jl:909-909 made 909
typemin(::Type{Int128}) = -170141183460469231731687303715884105728

#@ base/int.jl:910-910 made 910
typemax(::Type{Int128}) = 170141183460469231731687303715884105727

#@ base/int.jl:911-911
typemin(::Type{Union{}}, slurp...) = throw(MethodError(typemin, (Union{}, slurp...)))

#@ base/int.jl:912-912
typemax(::Type{Union{}}, slurp...) = throw(MethodError(typemax, (Union{}, slurp...)))

#@ base/int.jl:915-915
widen(::Type{Int8}) = Int16

#@ base/int.jl:916-916
widen(::Type{Int16}) = Int32

#@ base/int.jl:917-917
widen(::Type{Int32}) = Int64

#@ base/int.jl:918-918
widen(::Type{Int64}) = Int128

#@ base/int.jl:919-919
widen(::Type{UInt8}) = UInt16

#@ base/int.jl:920-920
widen(::Type{UInt16}) = UInt32

#@ base/int.jl:921-921
widen(::Type{UInt32}) = UInt64

#@ base/int.jl:922-922
widen(::Type{UInt64}) = UInt128

#@ base/int.jl:927-927
widemul(x::Signed,y::Unsigned) = widen(x) * signed(widen(y))

#@ base/int.jl:928-928
widemul(x::Unsigned,y::Signed) = signed(widen(x)) * widen(y)

#@ base/int.jl:930-930
widemul(x::Bool,y::Bool) = x * y

#@ base/int.jl:931-931
widemul(x::Bool,y::Number) = x * y

#@ base/int.jl:932-932
widemul(x::Number,y::Bool) = x * y
#@@ 026_int.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/int.jl:937-1094
if Core.sizeof(Int) == 4
    function widemul(u::Int64, v::Int64)
        local u0::UInt64, v0::UInt64, w0::UInt64
        local u1::Int64, v1::Int64, w1::UInt64, w2::Int64, t::UInt64

        u0 = u & 0xffffffff; u1 = u >> 32
        v0 = v & 0xffffffff; v1 = v >> 32
        w0 = u0 *% v0
        t = reinterpret(UInt64, u1) *% v0 +% (w0 >>> 32)
        w2 = reinterpret(Int64, t) >> 32
        w1 = u0 *% reinterpret(UInt64, v1) +% (t & 0xffffffff)
        hi = u1 *% v1 +% w2 +% (reinterpret(Int64, w1) >> 32)
        lo = (w0 & 0xffffffff) +% (w1 << 32)
        return (Int128(hi) << 64) +% Int128(lo)
    end

    function widemul(u::UInt64, v::UInt64)
        local u0::UInt64, v0::UInt64, w0::UInt64
        local u1::UInt64, v1::UInt64, w1::UInt64, w2::UInt64, t::UInt64

        u0 = u & 0xffffffff; u1 = u >>> 32
        v0 = v & 0xffffffff; v1 = v >>> 32
        w0 = u0 *% v0
        t = u1 *% v0 +% (w0 >>> 32)
        w2 = t >>> 32
        w1 = u0 *% v1 +% (t & 0xffffffff)
        hi = u1 *% v1 +% w2 +% (w1 >>> 32)
        lo = (w0 & 0xffffffff) +% (w1 << 32)
        return (UInt128(hi) << 64) +% UInt128(lo)
    end

    function *(u::Int128, v::Int128)
        u0 = u % UInt64; u1 = Int64(u >> 64)
        v0 = v % UInt64; v1 = Int64(v >> 64)
        lolo = widemul(u0, v0)
        lohi = widemul(reinterpret(Int64, u0), v1)
        hilo = widemul(u1, reinterpret(Int64, v0))
        t = reinterpret(UInt128, hilo) +% (lolo >>> 64)
        w1 = reinterpret(UInt128, lohi) +% (t & 0xffffffffffffffff)
        return Int128(lolo & 0xffffffffffffffff) +% (reinterpret(Int128, w1) << 64)
    end

    function *(u::UInt128, v::UInt128)
        u0 = u % UInt64; u1 = UInt64(u>>>64)
        v0 = v % UInt64; v1 = UInt64(v>>>64)
        lolo = widemul(u0, v0)
        lohi = widemul(u0, v1)
        hilo = widemul(u1, v0)
        t = hilo +% (lolo >>> 64)
        w1 = lohi +% (t & 0xffffffffffffffff)
        return (lolo & 0xffffffffffffffff) +% (UInt128(w1) << 64)
    end

    function _setbit(x::UInt128, i)
        # faster version of `return x | (UInt128(1) << i)`
        j = i >> 5
        y = UInt128(one(UInt32) << (i & 0x1f))
        if j == 0
            return x | y
        elseif j == 1
            return x | (y << 32)
        elseif j == 2
            return x | (y << 64)
        elseif j == 3
            return x | (y << 96)
        end
        return x
    end

    function divrem(x::UInt128, y::UInt128)
        iszero(y) && throw(DivideError())
        if (x >> 64) % UInt64 == 0
            if (y >> 64) % UInt64 == 0
                # fast path: upper 64 bits are zero, so we can fallback to UInt64 division
                q64, x64 = divrem(x % UInt64, y % UInt64)
                return UInt128(q64), UInt128(x64)
            else
                # this implies y>x, so
                return zero(UInt128), x
            end
        end
        n = leading_zeros(y) - leading_zeros(x)
        q = zero(UInt128)
        ys = y << n
        while n >= 0
            # ys == y * 2^n
            if ys <= x
                x -= ys
                q = _setbit(q, n)
                if (x >> 64) % UInt64 == 0
                    # exit early, similar to above fast path
                    if (y >> 64) % UInt64 == 0
                        q64, x64 = divrem(x % UInt64, y % UInt64)
                        q |= q64
                        x = UInt128(x64)
                    end
                    return q, x
                end
            end
            ys >>>= 1
            n -= 1
        end
        return q, x
    end

    function div(x::Int128, y::Int128)
        (x == typemin(Int128)) & (y == -1) && throw(DivideError())
        return Int128(div(BigInt(x), BigInt(y)))::Int128
    end
    div(x::UInt128, y::UInt128) = divrem(x, y)[1]

    function rem(x::Int128, y::Int128)
        return Int128(rem(BigInt(x), BigInt(y)))::Int128
    end

    function rem(x::UInt128, y::UInt128)
        iszero(y) && throw(DivideError())
        if (x >> 64) % UInt64 == 0
            if (y >> 64) % UInt64 == 0
                # fast path: upper 64 bits are zero, so we can fallback to UInt64 division
                return UInt128(rem(x % UInt64, y % UInt64))
            else
                # this implies y>x, so
                return x
            end
        end
        n = leading_zeros(y) - leading_zeros(x)
        ys = y << n
        while n >= 0
            # ys == y * 2^n
            if ys <= x
                x -= ys
                if (x >> 64) % UInt64 == 0
                    # exit early, similar to above fast path
                    if (y >> 64) % UInt64 == 0
                        x = UInt128(rem(x % UInt64, y % UInt64))
                    end
                    return x
                end
            end
            ys >>>= 1
            n -= 1
        end
        return x
    end

    function mod(x::Int128, y::Int128)
        return Int128(mod(BigInt(x), BigInt(y)))::Int128
    end
else
    *(x::T, y::T) where {T<:Union{Int128,UInt128}}  = mul_int(x, y)

    div(x::Int128,  y::Int128)  = checked_sdiv_int(x, y)
    div(x::UInt128, y::UInt128) = checked_udiv_int(x, y)

    rem(x::Int128,  y::Int128)  = checked_srem_int(x, y)
    rem(x::UInt128, y::UInt128) = checked_urem_int(x, y)
end
#@@ 027_int.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/int.jl:1097-1104 made 1098
function +(a::Integer, b::Integer)
    T = promote_typeof(a, b)
    (aT, bT) = (a % T, b % T)
    not_sametype((a, b), (aT, bT))
    return aT + bT
end

#@ base/int.jl:1097-1104 made 1098
function -(a::Integer, b::Integer)
    T = promote_typeof(a, b)
    (aT, bT) = (a % T, b % T)
    not_sametype((a, b), (aT, bT))
    return aT - bT
end

#@ base/int.jl:1097-1104 made 1098
function *(a::Integer, b::Integer)
    T = promote_typeof(a, b)
    (aT, bT) = (a % T, b % T)
    not_sametype((a, b), (aT, bT))
    return aT * bT
end

#@ base/int.jl:1097-1104 made 1098
function (&)(a::Integer, b::Integer)
    T = promote_typeof(a, b)
    (aT, bT) = (a % T, b % T)
    not_sametype((a, b), (aT, bT))
    return aT & bT
end

#@ base/int.jl:1097-1104 made 1098
function |(a::Integer, b::Integer)
    T = promote_typeof(a, b)
    (aT, bT) = (a % T, b % T)
    not_sametype((a, b), (aT, bT))
    return aT | bT
end

#@ base/int.jl:1097-1104 made 1098
function xor(a::Integer, b::Integer)
    T = promote_typeof(a, b)
    (aT, bT) = (a % T, b % T)
    not_sametype((a, b), (aT, bT))
    return xor(aT, bT)
end

#@ base/int.jl:1097-1104 made 1098
function +%(a::Integer, b::Integer)
    T = promote_typeof(a, b)
    (aT, bT) = (a % T, b % T)
    not_sametype((a, b), (aT, bT))
    return aT +% bT
end

#@ base/int.jl:1097-1104 made 1098
function -%(a::Integer, b::Integer)
    T = promote_typeof(a, b)
    (aT, bT) = (a % T, b % T)
    not_sametype((a, b), (aT, bT))
    return aT -% bT
end

#@ base/int.jl:1097-1104 made 1098
function *%(a::Integer, b::Integer)
    T = promote_typeof(a, b)
    (aT, bT) = (a % T, b % T)
    not_sametype((a, b), (aT, bT))
    return aT *% bT
end

#@ base/int.jl:1106-1106
const _mask1_uint128 = (UInt128(0x5555555555555555) << 64) | UInt128(0x5555555555555555)

#@ base/int.jl:1107-1107
const _mask2_uint128 = (UInt128(0x3333333333333333) << 64) | UInt128(0x3333333333333333)

#@ base/int.jl:1108-1108
const _mask4_uint128 = (UInt128(0x0f0f0f0f0f0f0f0f) << 64) | UInt128(0x0f0f0f0f0f0f0f0f)

#@ base/int.jl:1128-1138
function bitreverse(x::BitInteger)
    # TODO: consider using llvm.bitreverse intrinsic
    z = unsigned(x)
    mask1 = _mask1_uint128 % typeof(z)
    mask2 = _mask2_uint128 % typeof(z)
    mask4 = _mask4_uint128 % typeof(z)
    z = ((z & mask1) << 1) | ((z >> 1) & mask1)
    z = ((z & mask2) << 2) | ((z >> 2) & mask2)
    z = ((z & mask4) << 4) | ((z >> 4) & mask4)
    return bswap(z) % typeof(x)
end
#@@ 028_operators.jl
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
#@@ 029_operators.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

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
#@@ 030_operators.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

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

#@ base/operators.jl:1070-1070
function ∘ end

#@ base/operators.jl:1112-1112
unwrap_composed(c) = (maybeconstructor(c),)

#@ base/operators.jl:1113-1113
call_composed(fs, x, kw) = (@inline; fs[1](call_composed(tail(fs), x, kw)))

#@ base/operators.jl:1114-1114
call_composed(fs::Tuple{Any}, x, kw) = fs[1](x...; kw...)

#@ base/operators.jl:1118-1118
maybeconstructor(::Type{F}) where {F} = Constructor{F}()

#@ base/operators.jl:1119-1119
maybeconstructor(f) = f

#@ base/operators.jl:1121-1121
∘(f) = f

#@ base/operators.jl:1122-1122
∘(f, g) = ComposedFunction(f, g)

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

#@ base/operators.jl:1401-1401
unsplat(f) = f ∘ tuple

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
#@@ 031_rounding.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/rounding.jl:129-129
rounds_to_nearest(t::Tuple{Any,Bool}) = rounds_to_nearest(first(t))

#@ base/rounding.jl:130-130
rounds_away_from_zero(t::Tuple{Any,Bool}) = rounds_away_from_zero(t...)

#@ base/rounding.jl:131-131
tie_breaker_is_to_even(t::Tuple{Any,Bool}) = tie_breaker_is_to_even(first(t))

#@ base/rounding.jl:132-132
tie_breaker_rounds_away_from_zero(t::Tuple{Any,Bool}) = tie_breaker_rounds_away_from_zero(t...)

#@ base/rounding.jl:134-134
struct FinalBit end

#@ base/rounding.jl:135-135
struct RoundBit end

#@ base/rounding.jl:136-136
struct StickyBit end

#@ base/rounding.jl:175-187
function from_fenv(r::Integer)
    if r == JL_FE_TONEAREST
        return RoundNearest
    elseif r == JL_FE_DOWNWARD
        return RoundDown
    elseif r == JL_FE_UPWARD
        return RoundUp
    elseif r == JL_FE_TOWARDZERO
        return RoundToZero
    else
        throw(ArgumentError("invalid rounding mode code: $r"))
    end
end

#@ base/rounding.jl:222-222
rounding(::Type{T}) where {T<:Union{Float32,Float64}} = from_fenv(rounding_raw(T))

#@ base/rounding.jl:223-223
rounding(::Type{Union{}}, slurp...) = throw(MethodError(rounding, (Union{}, slurp...)))

#@ base/rounding.jl:247-247
setrounding(f, ::Type{Union{}}, slurp...) = throw(MethodError(setrounding, (f, Union{}, slurp...)))

#@ base/rounding.jl:248-256
function setrounding_raw(f::Function, ::Type{T}, rounding) where T
    old_rounding_raw = rounding_raw(T)
    setrounding_raw(T,rounding)
    try
        return f()
    finally
        setrounding_raw(T,old_rounding_raw)
    end
end

#@ base/rounding.jl:413-413
function round end

#@ base/rounding.jl:444-444
function trunc end

#@ base/rounding.jl:461-461
function floor end

#@ base/rounding.jl:478-478
function ceil end

#@ base/rounding.jl:485-485
trunc(::Type{T}, x) where T = round(T, x, RoundToZero)

#@ base/rounding.jl:486-486
floor(::Type{T}, x) where T = round(T, x, RoundDown)

#@ base/rounding.jl:487-487
 ceil(::Type{T}, x) where T = round(T, x, RoundUp)

#@ base/rounding.jl:488-488
round(::Type{T}, x) where T = round(T, x, RoundNearest)

#@ base/rounding.jl:491-491
_round_convert(::Type{T}, x_integer, x, r) where T = convert(T, x_integer)
#@@ 032_float.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/float.jl:3-3
const IEEEFloat = Union{Float16, Float32, Float64}

#@ base/float.jl:38-38
const Inf64 = bitcast(Float64, 0x7ff0000000000000)

#@ base/float.jl:39-39
const NaN64 = bitcast(Float64, 0x7ff8000000000000)

#@ base/float.jl:41-41
const Inf = Inf64

#@ base/float.jl:63-63
const NaN = NaN64

#@ base/float.jl:100-100
reinterpret(::Type{Unsigned}, x::Float64) = reinterpret(UInt64, x)

#@ base/float.jl:101-101
reinterpret(::Type{Unsigned}, x::Float32) = reinterpret(UInt32, x)

#@ base/float.jl:102-102
reinterpret(::Type{Unsigned}, x::Float16) = reinterpret(UInt16, x)

#@ base/float.jl:103-103
reinterpret(::Type{Signed}, x::Float64) = reinterpret(Int64, x)

#@ base/float.jl:104-104
reinterpret(::Type{Signed}, x::Float32) = reinterpret(Int32, x)

#@ base/float.jl:105-105
reinterpret(::Type{Signed}, x::Float16) = reinterpret(Int16, x)

#@ base/float.jl:107-107
sign_mask(::Type{Float64}) =        0x8000_0000_0000_0000

#@ base/float.jl:108-108
exponent_mask(::Type{Float64}) =    0x7ff0_0000_0000_0000

#@ base/float.jl:109-109
exponent_one(::Type{Float64}) =     0x3ff0_0000_0000_0000

#@ base/float.jl:110-110
exponent_half(::Type{Float64}) =    0x3fe0_0000_0000_0000

#@ base/float.jl:111-111
significand_mask(::Type{Float64}) = 0x000f_ffff_ffff_ffff

#@ base/float.jl:113-113
sign_mask(::Type{Float32}) =        0x8000_0000

#@ base/float.jl:114-114
exponent_mask(::Type{Float32}) =    0x7f80_0000

#@ base/float.jl:115-115
exponent_one(::Type{Float32}) =     0x3f80_0000

#@ base/float.jl:116-116
exponent_half(::Type{Float32}) =    0x3f00_0000

#@ base/float.jl:117-117
significand_mask(::Type{Float32}) = 0x007f_ffff

#@ base/float.jl:119-119
sign_mask(::Type{Float16}) =        0x8000

#@ base/float.jl:120-120
exponent_mask(::Type{Float16}) =    0x7c00

#@ base/float.jl:121-121
exponent_one(::Type{Float16}) =     0x3c00

#@ base/float.jl:122-122
exponent_half(::Type{Float16}) =    0x3800

#@ base/float.jl:123-123
significand_mask(::Type{Float16}) = 0x03ff

#@ base/float.jl:125-125
mantissa(x::T) where {T} = reinterpret(Unsigned, x) & significand_mask(T)

#@ base/float.jl:127-138 made 131
significand_bits(::Type{Float16}) = 10

#@ base/float.jl:127-138 made 132
exponent_bits(::Type{Float16}) = 5

#@ base/float.jl:127-138 made 133
exponent_bias(::Type{Float16}) = 15

#@ base/float.jl:127-138 made 135
exponent_max(::Type{Float16}) = 15

#@ base/float.jl:127-138 made 137
exponent_raw_max(::Type{Float16}) = 31

#@ base/float.jl:127-138 made 131
significand_bits(::Type{Float32}) = 23

#@ base/float.jl:127-138 made 132
exponent_bits(::Type{Float32}) = 8

#@ base/float.jl:127-138 made 133
exponent_bias(::Type{Float32}) = 127

#@ base/float.jl:127-138 made 135
exponent_max(::Type{Float32}) = 127

#@ base/float.jl:127-138 made 137
exponent_raw_max(::Type{Float32}) = 255

#@ base/float.jl:127-138 made 131
significand_bits(::Type{Float64}) = 52

#@ base/float.jl:127-138 made 132
exponent_bits(::Type{Float64}) = 11

#@ base/float.jl:127-138 made 133
exponent_bias(::Type{Float64}) = 1023

#@ base/float.jl:127-138 made 135
exponent_max(::Type{Float64}) = 1023

#@ base/float.jl:127-138 made 137
exponent_raw_max(::Type{Float64}) = 2047

#@ base/float.jl:154-154
function exponent_max end

#@ base/float.jl:162-162
function exponent_raw_max end

#@ base/float.jl:167-167
ieee754_exponent_min(::Type{T}) where {T<:IEEEFloat} = Int(1 - exponent_max(T))::Int

#@ base/float.jl:169-169
exponent_min(T::Union{Type{Float16},Type{Float32},Type{Float64}}) = ieee754_exponent_min(T)

#@ base/float.jl:171-181
function ieee754_representation(
    ::Type{F}, sign_bit::Bool, exponent_field::Integer, significand_field::Integer
) where {F<:IEEEFloat}
    T = uinttype(F)
    ret::T = sign_bit
    ret <<= exponent_bits(F)
    ret |= exponent_field
    ret <<= significand_bits(F)
    ret |= significand_field
    return ret
end

#@ base/float.jl:184-188
function ieee754_representation(
    ::Type{F}, sign_bit::Bool, ::Val{:omega}
) where {F<:IEEEFloat}
    ieee754_representation(F, sign_bit, exponent_raw_max(F) - 1, significand_mask(F))
end

#@ base/float.jl:191-195
function ieee754_representation(
    ::Type{F}, sign_bit::Bool, significand_field::Integer, ::Val{:nan}
) where {F<:IEEEFloat}
    ieee754_representation(F, sign_bit, exponent_raw_max(F), significand_field)
end

#@ base/float.jl:198-202
function ieee754_representation(
    ::Type{F}, sign_bit::Bool, ::Val{:nan}
) where {F<:IEEEFloat}
    ieee754_representation(F, sign_bit, one(uinttype(F)) << (significand_bits(F) - 1), Val(:nan))
end

#@ base/float.jl:205-209
function ieee754_representation(
    ::Type{F}, sign_bit::Bool, ::Val{:inf}
) where {F<:IEEEFloat}
    ieee754_representation(F, sign_bit, false, Val(:nan))
end
#@@ 033_float.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/float.jl:212-216
function ieee754_representation(
    ::Type{F}, sign_bit::Bool, significand_field::Integer, ::Val{:subnormal}
) where {F<:IEEEFloat}
    ieee754_representation(F, sign_bit, false, significand_field)
end

#@ base/float.jl:219-223
function ieee754_representation(
    ::Type{F}, sign_bit::Bool, ::Val{:zero}
) where {F<:IEEEFloat}
    ieee754_representation(F, sign_bit, false, Val(:subnormal))
end

#@ base/float.jl:235-235
uabs(x::Integer) = abs(x)

#@ base/float.jl:236-236
uabs(x::BitSigned) = unsigned(abs(x))

#@ base/float.jl:243-256 made 246
(::Type{Float16})(x::Int8) = sitofp(Float16, x)

#@ base/float.jl:243-256 made 247
promote_rule(::Type{Float16}, ::Type{Int8}) = Float16

#@ base/float.jl:243-256 made 246
(::Type{Float16})(x::Int16) = sitofp(Float16, x)

#@ base/float.jl:243-256 made 247
promote_rule(::Type{Float16}, ::Type{Int16}) = Float16

#@ base/float.jl:243-256 made 246
(::Type{Float16})(x::Int32) = sitofp(Float16, x)

#@ base/float.jl:243-256 made 247
promote_rule(::Type{Float16}, ::Type{Int32}) = Float16

#@ base/float.jl:243-256 made 246
(::Type{Float16})(x::Int64) = sitofp(Float16, x)

#@ base/float.jl:243-256 made 247
promote_rule(::Type{Float16}, ::Type{Int64}) = Float16

#@ base/float.jl:243-256 made 252
(::Type{Float16})(x::Bool) = uitofp(Float16, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float16}, ::Type{Bool}) = Float16

#@ base/float.jl:243-256 made 252
(::Type{Float16})(x::UInt8) = uitofp(Float16, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float16}, ::Type{UInt8}) = Float16

#@ base/float.jl:243-256 made 252
(::Type{Float16})(x::UInt16) = uitofp(Float16, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float16}, ::Type{UInt16}) = Float16

#@ base/float.jl:243-256 made 252
(::Type{Float16})(x::UInt32) = uitofp(Float16, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float16}, ::Type{UInt32}) = Float16

#@ base/float.jl:243-256 made 252
(::Type{Float16})(x::UInt64) = uitofp(Float16, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float16}, ::Type{UInt64}) = Float16

#@ base/float.jl:243-256 made 246
(::Type{Float32})(x::Int8) = sitofp(Float32, x)

#@ base/float.jl:243-256 made 247
promote_rule(::Type{Float32}, ::Type{Int8}) = Float32

#@ base/float.jl:243-256 made 246
(::Type{Float32})(x::Int16) = sitofp(Float32, x)

#@ base/float.jl:243-256 made 247
promote_rule(::Type{Float32}, ::Type{Int16}) = Float32

#@ base/float.jl:243-256 made 246
(::Type{Float32})(x::Int32) = sitofp(Float32, x)

#@ base/float.jl:243-256 made 247
promote_rule(::Type{Float32}, ::Type{Int32}) = Float32

#@ base/float.jl:243-256 made 246
(::Type{Float32})(x::Int64) = sitofp(Float32, x)

#@ base/float.jl:243-256 made 247
promote_rule(::Type{Float32}, ::Type{Int64}) = Float32

#@ base/float.jl:243-256 made 252
(::Type{Float32})(x::Bool) = uitofp(Float32, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float32}, ::Type{Bool}) = Float32

#@ base/float.jl:243-256 made 252
(::Type{Float32})(x::UInt8) = uitofp(Float32, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float32}, ::Type{UInt8}) = Float32

#@ base/float.jl:243-256 made 252
(::Type{Float32})(x::UInt16) = uitofp(Float32, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float32}, ::Type{UInt16}) = Float32

#@ base/float.jl:243-256 made 252
(::Type{Float32})(x::UInt32) = uitofp(Float32, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float32}, ::Type{UInt32}) = Float32

#@ base/float.jl:243-256 made 252
(::Type{Float32})(x::UInt64) = uitofp(Float32, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float32}, ::Type{UInt64}) = Float32

#@ base/float.jl:243-256 made 246
(::Type{Float64})(x::Int8) = sitofp(Float64, x)

#@ base/float.jl:243-256 made 247
promote_rule(::Type{Float64}, ::Type{Int8}) = Float64

#@ base/float.jl:243-256 made 246
(::Type{Float64})(x::Int16) = sitofp(Float64, x)

#@ base/float.jl:243-256 made 247
promote_rule(::Type{Float64}, ::Type{Int16}) = Float64

#@ base/float.jl:243-256 made 246
(::Type{Float64})(x::Int32) = sitofp(Float64, x)

#@ base/float.jl:243-256 made 247
promote_rule(::Type{Float64}, ::Type{Int32}) = Float64

#@ base/float.jl:243-256 made 246
(::Type{Float64})(x::Int64) = sitofp(Float64, x)

#@ base/float.jl:243-256 made 247
promote_rule(::Type{Float64}, ::Type{Int64}) = Float64

#@ base/float.jl:243-256 made 252
(::Type{Float64})(x::Bool) = uitofp(Float64, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float64}, ::Type{Bool}) = Float64

#@ base/float.jl:243-256 made 252
(::Type{Float64})(x::UInt8) = uitofp(Float64, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float64}, ::Type{UInt8}) = Float64
#@@ 034_float.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/float.jl:243-256 made 252
(::Type{Float64})(x::UInt16) = uitofp(Float64, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float64}, ::Type{UInt16}) = Float64

#@ base/float.jl:243-256 made 252
(::Type{Float64})(x::UInt32) = uitofp(Float64, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float64}, ::Type{UInt32}) = Float64

#@ base/float.jl:243-256 made 252
(::Type{Float64})(x::UInt64) = uitofp(Float64, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float64}, ::Type{UInt64}) = Float64

#@ base/float.jl:258-258
promote_rule(::Type{Float64}, ::Type{UInt128}) = Float64

#@ base/float.jl:259-259
promote_rule(::Type{Float64}, ::Type{Int128}) = Float64

#@ base/float.jl:260-260
promote_rule(::Type{Float32}, ::Type{UInt128}) = Float32

#@ base/float.jl:261-261
promote_rule(::Type{Float32}, ::Type{Int128}) = Float32

#@ base/float.jl:262-262
promote_rule(::Type{Float16}, ::Type{UInt128}) = Float16

#@ base/float.jl:263-263
promote_rule(::Type{Float16}, ::Type{Int128}) = Float16

#@ base/float.jl:367-367
float(x) = AbstractFloat(x)

#@ base/float.jl:384-384
float(::Type{T}) where {T<:Number} = typeof(float(zero(T)))

#@ base/float.jl:385-385
float(::Type{T}) where {T<:AbstractFloat} = T

#@ base/float.jl:386-386
float(::Type{Union{}}) = Union{}

#@ base/float.jl:387-387
float(::Type{Union{}}, slurp...) = throw(MethodError(float, (Union{}, slurp...)))

#@ base/float.jl:406-406
function unsafe_trunc end

#@ base/float.jl:408-412 made 410
unsafe_trunc(::Type{Int8}, x::IEEEFloat) = fptosi(Int8, x)

#@ base/float.jl:408-412 made 410
unsafe_trunc(::Type{Int16}, x::IEEEFloat) = fptosi(Int16, x)

#@ base/float.jl:408-412 made 410
unsafe_trunc(::Type{Int32}, x::IEEEFloat) = fptosi(Int32, x)

#@ base/float.jl:408-412 made 410
unsafe_trunc(::Type{Int64}, x::IEEEFloat) = fptosi(Int64, x)

#@ base/float.jl:413-417 made 415
unsafe_trunc(::Type{UInt8}, x::IEEEFloat) = fptoui(UInt8, x)

#@ base/float.jl:413-417 made 415
unsafe_trunc(::Type{UInt16}, x::IEEEFloat) = fptoui(UInt16, x)

#@ base/float.jl:413-417 made 415
unsafe_trunc(::Type{UInt32}, x::IEEEFloat) = fptoui(UInt32, x)

#@ base/float.jl:413-417 made 415
unsafe_trunc(::Type{UInt64}, x::IEEEFloat) = fptoui(UInt64, x)

#@ base/float.jl:419-430
function unsafe_trunc(::Type{UInt128}, x::Float64)
    xu = reinterpret(UInt64,x)
    # use `% Int` instead of `Int(...)` to preserve `:nothrow` (the shifted value
    # fits in 11 bits, but `Int(::UInt64)` would otherwise add a bounds check)
    k = ((xu >> 52) % Int) & 0x07ff - 1075
    xu = (xu & 0x000f_ffff_ffff_ffff) | 0x0010_0000_0000_0000
    if k <= 0
        UInt128(xu >> -k)
    else
        UInt128(xu) << k
    end
end

#@ base/float.jl:431-433
function unsafe_trunc(::Type{Int128}, x::Float64)
    copysign(unsafe_trunc(UInt128,x) % Int128, x)
end

#@ base/float.jl:435-444
function unsafe_trunc(::Type{UInt128}, x::Float32)
    xu = reinterpret(UInt32,x)
    k = Int(xu >> 23) & 0x00ff - 150
    xu = (xu & 0x007f_ffff) | 0x0080_0000
    if k <= 0
        UInt128(xu >> -k)
    else
        UInt128(xu) << k
    end
end

#@ base/float.jl:445-447
function unsafe_trunc(::Type{Int128}, x::Float32)
    copysign(unsafe_trunc(UInt128,x) % Int128, x)
end

#@ base/float.jl:449-449
unsafe_trunc(::Type{UInt128}, x::Float16) = unsafe_trunc(UInt128, Float32(x))

#@ base/float.jl:450-450
unsafe_trunc(::Type{Int128}, x::Float16) = unsafe_trunc(Int128, Float32(x))

#@ base/float.jl:477-477
promote_rule(::Type{Float32}, ::Type{Float16}) = Float32

#@ base/float.jl:478-478
promote_rule(::Type{Float64}, ::Type{Float16}) = Float64

#@ base/float.jl:479-479
promote_rule(::Type{Float64}, ::Type{Float32}) = Float64

#@ base/float.jl:481-481
widen(::Type{Float16}) = Float32

#@ base/float.jl:482-482
widen(::Type{Float32}) = Float64

#@ base/float.jl:485-485
-(x::IEEEFloat) = neg_float(x)

#@ base/float.jl:487-487
+(x::T, y::T) where {T<:IEEEFloat} = add_float(x, y)

#@ base/float.jl:488-488
-(x::T, y::T) where {T<:IEEEFloat} = sub_float(x, y)

#@ base/float.jl:489-489
*(x::T, y::T) where {T<:IEEEFloat} = mul_float(x, y)

#@ base/float.jl:490-490
/(x::T, y::T) where {T<:IEEEFloat} = div_float(x, y)

#@ base/float.jl:492-492
muladd(x::T, y::T, z::T) where {T<:IEEEFloat} = muladd_float(x, y, z)

#@ base/float.jl:498-500
function unbiased_exponent(x::T) where {T<:IEEEFloat}
    return (reinterpret(Unsigned, x) & exponent_mask(T)) >> significand_bits(T)
end

#@ base/float.jl:502-506
function explicit_mantissa_noinfnan(x::T) where {T<:IEEEFloat}
    m = mantissa(x)
    issubnormal(x) || (m |= significand_mask(T) + uinttype(T)(1))
    return m
end
#@@ 035_float.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/float.jl:508-522
function _to_float(number::U, ep) where {U<:Unsigned}
    F = floattype(U)
    S = signed(U)
    epint = unsafe_trunc(S,ep)
    lz::signed(U) = unsafe_trunc(S, Core.Intrinsics.ctlz_int(number) - U(exponent_bits(F)))
    number <<= lz
    epint -= lz
    if epint >= 0
        bits = number & significand_mask(F)
        bits |= ((epint + S(1)) << significand_bits(F)) & exponent_mask(F)
    else
        bits = (number >> -epint) & significand_mask(F)
    end
    return reinterpret(F, bits)
end

#@ base/float.jl:524-588
function rem_internal(x::T, y::T) where {T<:IEEEFloat}
    @_terminates_locally_meta
    xuint = reinterpret(Unsigned, x)
    yuint = reinterpret(Unsigned, y)
    if xuint <= yuint
        if xuint < yuint
            return x
        end
        return zero(T)
    end

    e_x = unbiased_exponent(x)
    e_y = unbiased_exponent(y)
    # Most common case where |y| is "very normal" and |x/y| < 2^EXPONENT_WIDTH
    if e_y > (significand_bits(T)) && (e_x - e_y) <= (exponent_bits(T))
        m_x = explicit_mantissa_noinfnan(x)
        m_y = explicit_mantissa_noinfnan(y)
        d = urem_int((m_x << (e_x - e_y)),  m_y)
        iszero(d) && return zero(T)
        return _to_float(d, e_y - uinttype(T)(1))
    end
    # Both are subnormals
    if e_x == 0 && e_y == 0
        return reinterpret(T, urem_int(xuint, yuint) & significand_mask(T))
    end

    m_x = explicit_mantissa_noinfnan(x)
    e_x -= uinttype(T)(1)
    m_y = explicit_mantissa_noinfnan(y)
    lz_m_y = uinttype(T)(exponent_bits(T))
    if e_y > 0
        e_y -= uinttype(T)(1)
    else
        m_y = mantissa(y)
        lz_m_y = Core.Intrinsics.ctlz_int(m_y)
    end

    tz_m_y = Core.Intrinsics.cttz_int(m_y)
    sides_zeroes_cnt = lz_m_y + tz_m_y

    # n>0
    exp_diff = e_x - e_y
    # Shift hy right until the end or n = 0
    right_shift = min(exp_diff, tz_m_y)
    m_y >>= right_shift
    exp_diff -= right_shift
    e_y += right_shift
    # Shift hx left until the end or n = 0
    left_shift = min(exp_diff, uinttype(T)(exponent_bits(T)))
    m_x <<= left_shift
    exp_diff -= left_shift

    m_x = urem_int(m_x, m_y)
    iszero(m_x) && return zero(T)
    iszero(exp_diff) && return _to_float(m_x, e_y)

    while exp_diff > sides_zeroes_cnt
        exp_diff -= sides_zeroes_cnt
        m_x <<= sides_zeroes_cnt
        m_x = urem_int(m_x, m_y)
    end
    m_x <<= exp_diff
    m_x = urem_int(m_x, m_y)
    return _to_float(m_x, e_y)
end

#@ base/float.jl:590-598
function rem(x::T, y::T) where {T<:IEEEFloat}
    if isfinite(x) && !iszero(x) && isfinite(y) && !iszero(y)
        return copysign(rem_internal(abs(x), abs(y)), x)
    elseif isinf(x) || isnan(y) || iszero(y)  # y can still be Inf
        return T(NaN)
    else
        return x
    end
end

#@ base/float.jl:600-612
function mod(x::T, y::T) where T<:AbstractFloat
    if isinf(y) && isfinite(x)
        return x
    end
    r = rem(x,y)
    if r == 0
        copysign(r,y)
    elseif (r > 0) ⊻ (y > 0)
        r+y
    else
        r
    end
end

#@ base/float.jl:615-615
==(x::T, y::T) where {T<:IEEEFloat} = eq_float(x, y)

#@ base/float.jl:616-616
<( x::T, y::T) where {T<:IEEEFloat} = lt_float(x, y)

#@ base/float.jl:617-617
<=(x::T, y::T) where {T<:IEEEFloat} = le_float(x, y)

#@ base/float.jl:619-619
isequal(x::T, y::T) where {T<:IEEEFloat} = fpiseq(x, y)

#@ base/float.jl:622-627
function _fpint(x)
    @inline
    IntT = inttype(typeof(x))
    ix = reinterpret(IntT, x)
    return ifelse(ix < zero(IntT), ix ⊻ typemax(IntT), ix)
end

#@ base/float.jl:629-634
function isless(a::T, b::T) where T<:IEEEFloat
    @inline
    (isnan(a) || isnan(b)) && return !isnan(a)

    return _fpint(a) < _fpint(b)
end

#@ base/float.jl:649-677 made 652
function ==(x::Float32, y::Int64)
    fy = (Float32)(y)
    ((x == fy) & (fy != 9.223372f18)) & (y == unsafe_trunc(Int64, fy))
end

#@ base/float.jl:649-677 made 656
y::Int64 == x::Float32 = x == y

#@ base/float.jl:649-677 made 658
function <(x::Int64, y::Float32)
    fx = (Float32)(x)
    (fx < y) | (fx == y) & ((fx == 9.223372f18) | (x < unsafe_trunc(Int64, fx)))
end

#@ base/float.jl:649-677 made 662
function <=(x::Int64, y::Float32)
    fx = (Float32)(x)
    (fx < y) | (fx == y) & ((fx == 9.223372f18) | (x <= unsafe_trunc(Int64, fx)))
end

#@ base/float.jl:649-677 made 667
function <(x::Float32, y::Int64)
    fy = (Float32)(y)
    (x < fy) | ((x == fy) & (fy < 9.223372f18)) & (unsafe_trunc(Int64, fy) < y)
end

#@ base/float.jl:649-677 made 671
function <=(x::Float32, y::Int64)
    fy = (Float32)(y)
    (x < fy) | ((x == fy) & (fy < 9.223372f18)) & (unsafe_trunc(Int64, fy) <= y)
end
#@@ 036_float.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/float.jl:649-677 made 652
function ==(x::Float64, y::Int64)
    fy = (Float64)(y)
    ((x == fy) & (fy != 9.223372036854776e18)) & (y == unsafe_trunc(Int64, fy))
end

#@ base/float.jl:649-677 made 656
y::Int64 == x::Float64 = x == y

#@ base/float.jl:649-677 made 658
function <(x::Int64, y::Float64)
    fx = (Float64)(x)
    (fx < y) | (fx == y) & ((fx == 9.223372036854776e18) | (x < unsafe_trunc(Int64, fx)))
end

#@ base/float.jl:649-677 made 662
function <=(x::Int64, y::Float64)
    fx = (Float64)(x)
    (fx < y) | (fx == y) & ((fx == 9.223372036854776e18) | (x <= unsafe_trunc(Int64, fx)))
end

#@ base/float.jl:649-677 made 667
function <(x::Float64, y::Int64)
    fy = (Float64)(y)
    (x < fy) | ((x == fy) & (fy < 9.223372036854776e18)) & (unsafe_trunc(Int64, fy) < y)
end

#@ base/float.jl:649-677 made 671
function <=(x::Float64, y::Int64)
    fy = (Float64)(y)
    (x < fy) | ((x == fy) & (fy < 9.223372036854776e18)) & (unsafe_trunc(Int64, fy) <= y)
end

#@ base/float.jl:649-677 made 652
function ==(x::Float32, y::UInt64)
    fy = (Float32)(y)
    ((x == fy) & (fy != 1.8446744f19)) & (y == unsafe_trunc(UInt64, fy))
end

#@ base/float.jl:649-677 made 656
y::UInt64 == x::Float32 = x == y

#@ base/float.jl:649-677 made 658
function <(x::UInt64, y::Float32)
    fx = (Float32)(x)
    (fx < y) | (fx == y) & ((fx == 1.8446744f19) | (x < unsafe_trunc(UInt64, fx)))
end

#@ base/float.jl:649-677 made 662
function <=(x::UInt64, y::Float32)
    fx = (Float32)(x)
    (fx < y) | (fx == y) & ((fx == 1.8446744f19) | (x <= unsafe_trunc(UInt64, fx)))
end

#@ base/float.jl:649-677 made 667
function <(x::Float32, y::UInt64)
    fy = (Float32)(y)
    (x < fy) | ((x == fy) & (fy < 1.8446744f19)) & (unsafe_trunc(UInt64, fy) < y)
end

#@ base/float.jl:649-677 made 671
function <=(x::Float32, y::UInt64)
    fy = (Float32)(y)
    (x < fy) | ((x == fy) & (fy < 1.8446744f19)) & (unsafe_trunc(UInt64, fy) <= y)
end

#@ base/float.jl:649-677 made 652
function ==(x::Float64, y::UInt64)
    fy = (Float64)(y)
    ((x == fy) & (fy != 1.8446744073709552e19)) & (y == unsafe_trunc(UInt64, fy))
end

#@ base/float.jl:649-677 made 656
y::UInt64 == x::Float64 = x == y

#@ base/float.jl:649-677 made 658
function <(x::UInt64, y::Float64)
    fx = (Float64)(x)
    (fx < y) | (fx == y) & ((fx == 1.8446744073709552e19) | (x < unsafe_trunc(UInt64, fx)))
end

#@ base/float.jl:649-677 made 662
function <=(x::UInt64, y::Float64)
    fx = (Float64)(x)
    (fx < y) | (fx == y) & ((fx == 1.8446744073709552e19) | (x <= unsafe_trunc(UInt64, fx)))
end

#@ base/float.jl:649-677 made 667
function <(x::Float64, y::UInt64)
    fy = (Float64)(y)
    (x < fy) | ((x == fy) & (fy < 1.8446744073709552e19)) & (unsafe_trunc(UInt64, fy) < y)
end

#@ base/float.jl:649-677 made 671
function <=(x::Float64, y::UInt64)
    fy = (Float64)(y)
    (x < fy) | ((x == fy) & (fy < 1.8446744073709552e19)) & (unsafe_trunc(UInt64, fy) <= y)
end

#@ base/float.jl:649-677 made 652
function ==(x::Float32, y::Int128)
    fy = (Float32)(y)
    ((x == fy) & (fy != 1.7014118f38)) & (y == unsafe_trunc(Int128, fy))
end

#@ base/float.jl:649-677 made 656
y::Int128 == x::Float32 = x == y

#@ base/float.jl:649-677 made 658
function <(x::Int128, y::Float32)
    fx = (Float32)(x)
    (fx < y) | (fx == y) & ((fx == 1.7014118f38) | (x < unsafe_trunc(Int128, fx)))
end

#@ base/float.jl:649-677 made 662
function <=(x::Int128, y::Float32)
    fx = (Float32)(x)
    (fx < y) | (fx == y) & ((fx == 1.7014118f38) | (x <= unsafe_trunc(Int128, fx)))
end

#@ base/float.jl:649-677 made 667
function <(x::Float32, y::Int128)
    fy = (Float32)(y)
    (x < fy) | ((x == fy) & (fy < 1.7014118f38)) & (unsafe_trunc(Int128, fy) < y)
end

#@ base/float.jl:649-677 made 671
function <=(x::Float32, y::Int128)
    fy = (Float32)(y)
    (x < fy) | ((x == fy) & (fy < 1.7014118f38)) & (unsafe_trunc(Int128, fy) <= y)
end

#@ base/float.jl:649-677 made 652
function ==(x::Float64, y::Int128)
    fy = (Float64)(y)
    ((x == fy) & (fy != 1.7014118346046923e38)) & (y == unsafe_trunc(Int128, fy))
end

#@ base/float.jl:649-677 made 656
y::Int128 == x::Float64 = x == y

#@ base/float.jl:649-677 made 658
function <(x::Int128, y::Float64)
    fx = (Float64)(x)
    (fx < y) | (fx == y) & ((fx == 1.7014118346046923e38) | (x < unsafe_trunc(Int128, fx)))
end

#@ base/float.jl:649-677 made 662
function <=(x::Int128, y::Float64)
    fx = (Float64)(x)
    (fx < y) | (fx == y) & ((fx == 1.7014118346046923e38) | (x <= unsafe_trunc(Int128, fx)))
end

#@ base/float.jl:649-677 made 667
function <(x::Float64, y::Int128)
    fy = (Float64)(y)
    (x < fy) | ((x == fy) & (fy < 1.7014118346046923e38)) & (unsafe_trunc(Int128, fy) < y)
end
#@@ 037_float.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/float.jl:649-677 made 671
function <=(x::Float64, y::Int128)
    fy = (Float64)(y)
    (x < fy) | ((x == fy) & (fy < 1.7014118346046923e38)) & (unsafe_trunc(Int128, fy) <= y)
end

#@ base/float.jl:649-677 made 652
function ==(x::Float32, y::UInt128)
    fy = (Float32)(y)
    ((x == fy) & (fy != Inf32)) & (y == unsafe_trunc(UInt128, fy))
end

#@ base/float.jl:649-677 made 656
y::UInt128 == x::Float32 = x == y

#@ base/float.jl:649-677 made 658
function <(x::UInt128, y::Float32)
    fx = (Float32)(x)
    (fx < y) | (fx == y) & ((fx == Inf32) | (x < unsafe_trunc(UInt128, fx)))
end

#@ base/float.jl:649-677 made 662
function <=(x::UInt128, y::Float32)
    fx = (Float32)(x)
    (fx < y) | (fx == y) & ((fx == Inf32) | (x <= unsafe_trunc(UInt128, fx)))
end

#@ base/float.jl:649-677 made 667
function <(x::Float32, y::UInt128)
    fy = (Float32)(y)
    (x < fy) | ((x == fy) & (fy < Inf32)) & (unsafe_trunc(UInt128, fy) < y)
end

#@ base/float.jl:649-677 made 671
function <=(x::Float32, y::UInt128)
    fy = (Float32)(y)
    (x < fy) | ((x == fy) & (fy < Inf32)) & (unsafe_trunc(UInt128, fy) <= y)
end

#@ base/float.jl:649-677 made 652
function ==(x::Float64, y::UInt128)
    fy = (Float64)(y)
    ((x == fy) & (fy != 3.402823669209385e38)) & (y == unsafe_trunc(UInt128, fy))
end

#@ base/float.jl:649-677 made 656
y::UInt128 == x::Float64 = x == y

#@ base/float.jl:649-677 made 658
function <(x::UInt128, y::Float64)
    fx = (Float64)(x)
    (fx < y) | (fx == y) & ((fx == 3.402823669209385e38) | (x < unsafe_trunc(UInt128, fx)))
end

#@ base/float.jl:649-677 made 662
function <=(x::UInt128, y::Float64)
    fx = (Float64)(x)
    (fx < y) | (fx == y) & ((fx == 3.402823669209385e38) | (x <= unsafe_trunc(UInt128, fx)))
end

#@ base/float.jl:649-677 made 667
function <(x::Float64, y::UInt128)
    fy = (Float64)(y)
    (x < fy) | ((x == fy) & (fy < 3.402823669209385e38)) & (unsafe_trunc(UInt128, fy) < y)
end

#@ base/float.jl:649-677 made 671
function <=(x::Float64, y::UInt128)
    fy = (Float64)(y)
    (x < fy) | ((x == fy) & (fy < 3.402823669209385e38)) & (unsafe_trunc(UInt128, fy) <= y)
end

#@ base/float.jl:678-689 made 680
x::Float16 == y::Union{Int128, UInt128, Int64, UInt64} = Float64(x) == Float64(y)

#@ base/float.jl:678-689 made 681
x::Union{Int128, UInt128, Int64, UInt64} == y::Float16 = Float64(x) == Float64(y)

#@ base/float.jl:678-689 made 683
x::Union{Float16, Float32} == y::Union{Int32, UInt32} = Float64(x) == Float64(y)

#@ base/float.jl:678-689 made 684
x::Union{Int32, UInt32} == y::Union{Float16, Float32} = Float64(x) == Float64(y)

#@ base/float.jl:678-689 made 686
x::Float16 == y::Union{Int16, UInt16} = Float32(x) == Float32(y)

#@ base/float.jl:678-689 made 687
x::Union{Int16, UInt16} == y::Float16 = Float32(x) == Float32(y)

#@ base/float.jl:678-689 made 680
x::Float16 < y::Union{Int128, UInt128, Int64, UInt64} = Float64(x) < Float64(y)

#@ base/float.jl:678-689 made 681
x::Union{Int128, UInt128, Int64, UInt64} < y::Float16 = Float64(x) < Float64(y)

#@ base/float.jl:678-689 made 683
x::Union{Float16, Float32} < y::Union{Int32, UInt32} = Float64(x) < Float64(y)

#@ base/float.jl:678-689 made 684
x::Union{Int32, UInt32} < y::Union{Float16, Float32} = Float64(x) < Float64(y)

#@ base/float.jl:678-689 made 686
x::Float16 < y::Union{Int16, UInt16} = Float32(x) < Float32(y)

#@ base/float.jl:678-689 made 687
x::Union{Int16, UInt16} < y::Float16 = Float32(x) < Float32(y)

#@ base/float.jl:678-689 made 680
x::Float16 <= y::Union{Int128, UInt128, Int64, UInt64} = Float64(x) <= Float64(y)

#@ base/float.jl:678-689 made 681
x::Union{Int128, UInt128, Int64, UInt64} <= y::Float16 = Float64(x) <= Float64(y)

#@ base/float.jl:678-689 made 683
x::Union{Float16, Float32} <= y::Union{Int32, UInt32} = Float64(x) <= Float64(y)

#@ base/float.jl:678-689 made 684
x::Union{Int32, UInt32} <= y::Union{Float16, Float32} = Float64(x) <= Float64(y)

#@ base/float.jl:678-689 made 686
x::Float16 <= y::Union{Int16, UInt16} = Float32(x) <= Float32(y)

#@ base/float.jl:678-689 made 687
x::Union{Int16, UInt16} <= y::Float16 = Float32(x) <= Float32(y)

#@ base/float.jl:692-692
abs(x::IEEEFloat) = abs_float(x)

#@ base/float.jl:702-702
isnan(x::AbstractFloat) = (x != x)::Bool

#@ base/float.jl:703-703
isnan(x::Number) = false

#@ base/float.jl:705-705
isfinite(x::AbstractFloat) = !(isnan(x - x)::Bool)

#@ base/float.jl:706-706
isfinite(x::Real) = decompose(x)[3] != 0

#@ base/float.jl:707-707
isfinite(x::Integer) = true

#@ base/float.jl:716-716
isinf(x::Real) = !isnan(x) & !isfinite(x)

#@ base/float.jl:717-717
isinf(x::IEEEFloat) = abs(x) === oftype(x, Inf)

#@ base/float.jl:745-745
decompose(x::Integer) = x, 0, 1
#@@ 038_float.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/float.jl:747-756
function decompose(x::Float16)::NTuple{3,Int}
    isnan(x) && return 0, 0, 0
    isinf(x) && return ifelse(x < 0, -1, 1), 0, 0
    n = reinterpret(UInt16, x)
    s = (n & 0x03ff) % Int16
    e = ((n & 0x7c00) >> 10) % Int
    s |= Int16(e != 0) << 10
    d = ifelse(signbit(x), -1, 1)
    s%Int, e - 25 + (e == 0), d
end

#@ base/float.jl:758-767
function decompose(x::Float32)::NTuple{3,Int}
    isnan(x) && return 0, 0, 0
    isinf(x) && return ifelse(x < 0, -1, 1), 0, 0
    n = reinterpret(UInt32, x)
    s = (n & 0x007fffff) % Int32
    e = ((n & 0x7f800000) >> 23) % Int
    s |= Int32(e != 0) << 23
    d = ifelse(signbit(x), -1, 1)
    s%Int, e - 150 + (e == 0), d
end

#@ base/float.jl:769-778
function decompose(x::Float64)::Tuple{Int64, Int, Int}
    isnan(x) && return 0, 0, 0
    isinf(x) && return ifelse(x < 0, -1, 1), 0, 0
    n = reinterpret(UInt64, x)
    s = (n & 0x000fffffffffffff) % Int64
    e = ((n & 0x7ff0000000000000) >> 52) % Int
    s |= Int64(e != 0) << 52
    d = ifelse(signbit(x), -1, 1)
    s, e - 1075 + (e == 0), d
end

#@ base/float.jl:795-795
function precision end

#@ base/float.jl:797-797
_precision_with_base_2(::Type{Float16}) = 11

#@ base/float.jl:798-798
_precision_with_base_2(::Type{Float32}) = 24

#@ base/float.jl:799-799
_precision_with_base_2(::Type{Float64}) = 53

#@ base/float.jl:800-803
function _precision_in_base(p, base::Integer)
    base > 1 || throw(DomainError(base, "`base` cannot be less than 2."))
    return base == 2 ? Int(p) : floor(Int, p / log2(base))
end

#@ base/float.jl:804-804
_precision(x, base::Integer) = _precision_in_base(_precision_with_base_2(x), base)

#@ base/float.jl:805-805
_precision(::Type{T}, base::Integer) where {T} = _precision_in_base(_precision_with_base_2(T), base)

#@ base/float.jl:811-846
function _nextfloat(f::IEEEFloat, dneg::Bool, da::Integer)
    # da must be > 0
    F = typeof(f)
    fumax = reinterpret(Unsigned, F(Inf))
    U = typeof(fumax)

    isnan(f) && return f
    fi = reinterpret(Signed, f)
    fneg = fi < 0
    fu = unsigned(fi & typemax(fi))

    if da > typemax(U)
        fneg = dneg
        fu = fumax
    else
        du = da % U
        if fneg ⊻ dneg
            if du > fu
                fu = min(fumax, du - fu)
                fneg = !fneg
            else
                fu = fu - du
            end
        else
            if fumax - fu < du
                fu = fumax
            else
                fu = fu + du
            end
        end
    end
    if fneg
        fu |= sign_mask(F)
    end
    reinterpret(F, fu)
end

#@ base/float.jl:854-854
nextfloat(f::AbstractFloat, d::Integer) = _nextfloat(f, isnegative(d), uabs(d))

#@ base/float.jl:864-864
nextfloat(x::AbstractFloat) = nextfloat(x, 1)

#@ base/float.jl:872-872
prevfloat(x::AbstractFloat, d::Integer) = _nextfloat(x, ispositive(d), uabs(d))

#@ base/float.jl:880-880
prevfloat(x::AbstractFloat) = nextfloat(x, -1)

#@ base/float.jl:954-957
function issubnormal(x::T) where {T<:IEEEFloat}
    y = reinterpret(Unsigned, x)
    (y & exponent_mask(T) == 0) & (y & significand_mask(T) != 0)
end

#@ base/float.jl:959-959
ispow2(x::AbstractFloat) = !iszero(x) && frexp(x)[1] == 0.5

#@ base/float.jl:960-960
iseven(x::AbstractFloat) = isinteger(x) && (abs(x) > maxintfloat(x) || iseven(Integer(x)))

#@ base/float.jl:961-961
isodd(x::AbstractFloat) = isinteger(x) && abs(x) ≤ maxintfloat(x) && isodd(Integer(x))

#@ base/float.jl:963-984 made 964
typemin(::Type{Float16}) = -Inf16

#@ base/float.jl:963-984 made 965
typemax(::Type{Float16}) = Inf16

#@ base/float.jl:963-984 made 966
typemin(::Type{Float32}) = -Inf32

#@ base/float.jl:963-984 made 967
typemax(::Type{Float32}) = Inf32

#@ base/float.jl:963-984 made 968
typemin(::Type{Float64}) = -Inf

#@ base/float.jl:963-984 made 969
typemax(::Type{Float64}) = Inf

#@ base/float.jl:963-984 made 970
(typemin(x::T) where T <: Real) = typemin(T)

#@ base/float.jl:963-984 made 971
(typemax(x::T) where T <: Real) = typemax(T)

#@ base/float.jl:963-984 made 973
floatmin(::Type{Float16}) = Float16(6.104e-5)

#@ base/float.jl:963-984 made 974
floatmin(::Type{Float32}) = 1.1754944f-38

#@ base/float.jl:963-984 made 975
floatmin(::Type{Float64}) = 2.2250738585072014e-308

#@ base/float.jl:963-984 made 976
floatmax(::Type{Float16}) = Float16(6.55e4)

#@ base/float.jl:963-984 made 977
floatmax(::Type{Float32}) = 3.4028235f38

#@ base/float.jl:963-984 made 978
floatmax(::Type{Float64}) = 1.7976931348623157e308

#@ base/float.jl:963-984 made 980
eps(::Type{Float16}) = Float16(0.000977)

#@ base/float.jl:963-984 made 981
eps(::Type{Float32}) = 1.1920929f-7

#@ base/float.jl:963-984 made 982
eps(::Type{Float64}) = 2.220446049250313e-16
#@@ 039_float.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/float.jl:963-984 made 983
eps() = eps(Float64)

#@ base/float.jl:986-986
eps(x::AbstractFloat) = isfinite(x) ? abs(x) >= floatmin(x) ? ldexp(eps(typeof(x)), exponent(x)) : nextfloat(zero(x)) : oftype(x, NaN)

#@ base/float.jl:988-996
function eps(x::T) where T<:IEEEFloat
    # For isfinite(x), toggling the LSB will produce either prevfloat(x) or
    # nextfloat(x) but will never change the sign or exponent.
    # For !isfinite(x), this will map Inf to NaN and NaN to NaN or Inf.
    y = reinterpret(T, reinterpret(Unsigned, x) ⊻ true)
    # The absolute difference between these values is eps(x). This is true even
    # for Inf/NaN values.
    return abs(x - y)
end

#@ base/float.jl:997-997
eps(::Type{Union{}}, slurp...) = throw(MethodError(eps, (Union{}, slurp...)))

#@ base/float.jl:1020-1020
floatmin(x::T) where {T<:AbstractFloat} = floatmin(T)

#@ base/float.jl:1046-1046
floatmax(x::T) where {T<:AbstractFloat} = floatmax(T)

#@ base/float.jl:1048-1048
floatmin() = floatmin(Float64)

#@ base/float.jl:1049-1049
floatmax() = floatmax(Float64)

#@ base/float.jl:1050-1050
floatmin(::Type{Union{}}, slurp...) = throw(MethodError(floatmin, (Union{}, slurp...)))

#@ base/float.jl:1051-1051
floatmax(::Type{Union{}}, slurp...) = throw(MethodError(floatmax, (Union{}, slurp...)))

#@ base/float.jl:1134-1134
bswap(x::IEEEFloat) = bswap_int(x)

#@ base/float.jl:1137-1137
uinttype(::Type{Float64}) = UInt64

#@ base/float.jl:1138-1138
uinttype(::Type{Float32}) = UInt32

#@ base/float.jl:1139-1139
uinttype(::Type{Float16}) = UInt16

#@ base/float.jl:1140-1140
inttype(::Type{Float64}) = Int64

#@ base/float.jl:1141-1141
inttype(::Type{Float32}) = Int32

#@ base/float.jl:1142-1142
inttype(::Type{Float16}) = Int16

#@ base/float.jl:1144-1144
floattype(::Type{UInt64}) = Float64

#@ base/float.jl:1145-1145
floattype(::Type{UInt32}) = Float32

#@ base/float.jl:1146-1146
floattype(::Type{UInt16}) = Float16

#@ base/float.jl:1147-1147
floattype(::Type{Int64}) = Float64

#@ base/float.jl:1148-1148
floattype(::Type{Int32}) = Float32

#@ base/float.jl:1149-1149
floattype(::Type{Int16}) = Float16

#@ base/float.jl:1177-1177
float(r::UnitRange) = float(r.start):float(last(r))
#@@ 040_checked.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/checked.jl:56-59
if Core.sizeof(Ptr{Cvoid}) == 4
    brokenSignedIntMul = Union{brokenSignedIntMul, Int64}
    brokenUnsignedIntMul = Union{brokenUnsignedIntMul, UInt64}
end
#@@ 041_indices.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/indices.jl:15-15
abstract type IndexStyle end

#@ base/indices.jl:37-37
struct IndexLinear <: IndexStyle end

#@ base/indices.jl:66-66
struct IndexCartesian <: IndexStyle end

#@ base/indices.jl:94-94
IndexStyle(A::AbstractArray) = IndexStyle(typeof(A))

#@ base/indices.jl:95-95
IndexStyle(::Type{Union{}}) = IndexLinear()

#@ base/indices.jl:96-96
IndexStyle(::Type{Union{}}, slurp...) = throw(MethodError(IndexStyle, (Union{}, slurp...)))

#@ base/indices.jl:97-97
IndexStyle(::Type{<:AbstractArray}) = IndexCartesian()

#@ base/indices.jl:98-98
IndexStyle(::Type{<:Array}) = IndexLinear()

#@ base/indices.jl:99-99
IndexStyle(::Type{<:AbstractRange}) = IndexLinear()

#@ base/indices.jl:101-101
IndexStyle(A::AbstractArray, B::AbstractArray) = IndexStyle(IndexStyle(A), IndexStyle(B))

#@ base/indices.jl:102-102
IndexStyle(A::AbstractArray, B::AbstractArray...) = IndexStyle(IndexStyle(A), IndexStyle(B...))

#@ base/indices.jl:103-103
IndexStyle(::IndexLinear, ::IndexLinear) = IndexLinear()

#@ base/indices.jl:104-104
IndexStyle(::IndexStyle, ::IndexStyle) = IndexCartesian()

#@ base/indices.jl:108-108
promote_shape(::Tuple{}, ::Tuple{}) = ()

#@ base/indices.jl:139-142
function promote_shape(a::Tuple{Int,}, b::Tuple{Int,})
    a[1] != b[1] && throw_promote_shape_mismatch(a, b)
    return a
end

#@ base/indices.jl:144-147
function promote_shape(a::Tuple{Int,Int}, b::Tuple{Int,})
    (a[1] != b[1] || a[2] != 1) && throw_promote_shape_mismatch(a, b)
    return a
end

#@ base/indices.jl:149-149
promote_shape(a::Tuple{Int,}, b::Tuple{Int,Int}) = promote_shape(b, a)

#@ base/indices.jl:151-154
function promote_shape(a::Tuple{Int, Int}, b::Tuple{Int, Int})
    (a[1] != b[1] || a[2] != b[2]) && throw_promote_shape_mismatch(a, b)
    return a
end

#@ base/indices.jl:188-190
function promote_shape(a::AbstractArray, b::AbstractArray)
    promote_shape(axes(a), axes(b))
end

#@ base/indices.jl:205-212
function throw_setindex_mismatch(X, I)
    @noinline
    if length(I) == 1
        throw(DimensionMismatch("tried to assign $(length(X)) elements to $(I[1]) destinations"))
    else
        throw(DimensionMismatch("tried to assign $(dims2string(size(X))) array to $(dims2string(I)) destination"))
    end
end

#@ base/indices.jl:214-215
setindex_shape_check(X::AbstractArray, i::Integer) =
    (length(X)==i || throw_setindex_mismatch(X, (i,)))

#@ base/indices.jl:217-217
_shapes_match(::Tuple{}, ::Tuple{}) = true

#@ base/indices.jl:218-218
_shapes_match(a::Tuple, ::Tuple{}) = all(isone, a)

#@ base/indices.jl:219-219
_shapes_match(::Tuple{}, b::Tuple) = all(isone, b)

#@ base/indices.jl:220-220
_shapes_match(a::Tuple, b::Tuple) = first(a) == first(b) && _shapes_match(tail(a), tail(b))

#@ base/indices.jl:227-228
setindex_shape_check(::Any, ::Tuple) =
    throw(ArgumentError("indexed assignment with a single value to possibly many locations is not supported; perhaps use broadcasting `.=` instead?"))

#@ base/indices.jl:243-243
to_index(A, i) = to_index(i)

#@ base/indices.jl:247-247
to_index(A::Array, i::UInt) = reinterpret(Int, i)

#@ base/indices.jl:258-258
to_index(i::Integer) = convert(Int,i)::Int

#@ base/indices.jl:259-259
to_index(i::Bool) = throw(ArgumentError("invalid index: $i of type Bool"))

#@ base/indices.jl:261-261
to_index(I::AbstractArray) = I

#@ base/indices.jl:265-265
to_index(::Colon) = throw(ArgumentError("colons must be converted by to_indices(...)"))

#@ base/indices.jl:266-266
to_index(i) = throw(ArgumentError(LazyString("invalid index: ", limitrepr(i), " of type ", typeof(i))))

#@ base/indices.jl:310-310
to_indices(A, I::Tuple) = (@inline; _to_indices(A, _drop_zerodim(I), I))

#@ base/indices.jl:311-311
to_indices(A, I::Tuple{Any}) = (@inline; to_indices(A, (eachindex(IndexLinear(), A),), I))

#@ base/indices.jl:312-312
_to_indices(A, ::Tuple, I::Tuple) = (@inline; to_indices(A, axes(A), I))

#@ base/indices.jl:313-313
_to_indices(A, J::Tuple{Any}, ::Tuple) = (@inline; to_indices(A, J))

#@ base/indices.jl:314-314
_drop_zerodim(::Tuple{}) = ()

#@ base/indices.jl:315-315
_drop_zerodim(I::Tuple) = (@inline; (I[1], _drop_zerodim(tail(I))...))

#@ base/indices.jl:318-318
to_indices(A, I::Tuple{}) = ()

#@ base/indices.jl:321-321
to_indices(A, inds, ::Tuple{}) = ()

#@ base/indices.jl:490-490
_convert2ind(i::Integer) = oneto(i)

#@ base/indices.jl:491-491
_convert2ind(ind::AbstractUnitRange) = ind
#@@ 042_ntuple.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/ntuple.jl:17-32
@inline function ntuple(f::F, n::Int) where F
    # marked inline since this benefits from constant propagation of `n`
    t = n == 0  ? () :
        n == 1  ? (f(1),) :
        n == 2  ? (f(1), f(2)) :
        n == 3  ? (f(1), f(2), f(3)) :
        n == 4  ? (f(1), f(2), f(3), f(4)) :
        n == 5  ? (f(1), f(2), f(3), f(4), f(5)) :
        n == 6  ? (f(1), f(2), f(3), f(4), f(5), f(6)) :
        n == 7  ? (f(1), f(2), f(3), f(4), f(5), f(6), f(7)) :
        n == 8  ? (f(1), f(2), f(3), f(4), f(5), f(6), f(7), f(8)) :
        n == 9  ? (f(1), f(2), f(3), f(4), f(5), f(6), f(7), f(8), f(9)) :
        n == 10 ? (f(1), f(2), f(3), f(4), f(5), f(6), f(7), f(8), f(9), f(10)) :
        _ntuple(f, n)
    return t
end

#@ base/ntuple.jl:33-33
ntuple(f::F, n::Integer) where F = ntuple(f, convert(Int, n)::Int)

#@ base/ntuple.jl:36-40
function _ntuple(f::F, n::Int) where F
    @noinline
    (n >= 0) || throw(ArgumentError(LazyString("tuple length should be ≥ 0, got ", n)))
    ([f(i) for i = 1:n]...,)
end

#@ base/ntuple.jl:42-46
function ntupleany(f, n)
    @noinline
    (n >= 0) || throw(ArgumentError(LazyString("tuple length should be ≥ 0, got ", n)))
    (Any[f(i) for i = 1:n]...,)
end

#@ base/ntuple.jl:65-72
@inline function ntuple(f::F, ::Val{N}) where {F,N}
    (N::Int >= 0) || throw(ArgumentError(LazyString("tuple length should be ≥ 0, got ", N)))
    if @generated
        :(@ntuple $N i -> f(i))
    else
        Tuple(f(i) for i = 1:(N::Int))
    end
end

#@ base/ntuple.jl:74-85
@inline function fill_to_length(t::Tuple, val, ::Val{_N}) where {_N}
    M = length(t)
    N = _N::Int
    M > N && throw(ArgumentError(LazyString("input tuple of length ", M, ", requested ", N)))
    if @generated
        quote
            (t..., $(fill(:val, (_N::Int) - length(t.parameters))...))
        end
    else
        (t..., fill(val, N-M)...)
    end
end
#@@ 043_iterators.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/iterators.jl:58-58
_min_length(a, b, ::IsInfinite, ::IsInfinite) = min(length(a),length(b)) # inherit behaviour, error

#@ base/iterators.jl:59-59
_min_length(a, b, A, ::IsInfinite) = length(a)

#@ base/iterators.jl:60-60
_min_length(a, b, ::IsInfinite, B) = length(b)

#@ base/iterators.jl:61-61
_min_length(a, b, A, B) = min(length(a),length(b))

#@ base/iterators.jl:63-63
_diff_length(a, b, A, ::IsInfinite) = 0

#@ base/iterators.jl:64-64
_diff_length(a, b, ::IsInfinite, ::IsInfinite) = 0

#@ base/iterators.jl:65-65
_diff_length(a, b, ::IsInfinite, B) = length(a) # inherit behaviour, error

#@ base/iterators.jl:66-69
function _diff_length(a, b, A, B)
    m, n = length(a), length(b)
    return m > n ? m - n : zero(n - m)
end

#@ base/iterators.jl:71-71
and_iteratorsize(isz::T, ::T) where {T} = isz

#@ base/iterators.jl:76-76
and_iteratorsize(a, b) = SizeUnknown()

#@ base/iterators.jl:78-78
and_iteratoreltype(iel::T, ::T) where {T} = iel

#@ base/iterators.jl:79-79
and_iteratoreltype(a, b) = EltypeUnknown()

#@ base/iterators.jl:207-207
enumerate(iter) = Enumerate(iter)

#@ base/iterators.jl:281-281
pairs(::IndexLinear,    A::AbstractArray) = Pairs(A, LinearIndices(A))

#@ base/iterators.jl:285-285
pairs(tuple::Tuple) = Pairs{Int}(tuple, keys(tuple))

#@ base/iterators.jl:288-288
pairs(A::AbstractVector) = pairs(IndexLinear(), A)

#@ base/iterators.jl:291-291
pairs(::IndexCartesian, A::AbstractArray) = Pairs(A, Base.CartesianIndices(axes(A)))

#@ base/iterators.jl:292-292
pairs(A::AbstractArray)  = pairs(IndexCartesian(), A)

#@ base/iterators.jl:379-379
zip(a...) = Zip(a)

#@ base/iterators.jl:385-393
function _zip_min_length(is)
    i = is[1]
    n = _zip_min_length(tail(is))
    if IteratorSize(i) isa IsInfinite
        return n
    else
        return n === nothing ? length(i) : min(n, length(i))
    end
end

#@ base/iterators.jl:394-394
_zip_min_length(is::Tuple{}) = nothing

#@ base/iterators.jl:401-410
function _zip_lengths_finite_equal(is)
    i = is[1]
    if IteratorSize(i) isa Union{IsInfinite, SizeUnknown}
        return (false, nothing)
    else
        m = length(i)
        b, n = _zip_lengths_finite_equal(tail(is))
        return (b && (n === nothing || n == m), m)
    end
end

#@ base/iterators.jl:411-411
_zip_lengths_finite_equal(is::Tuple{}) = (true, nothing)

#@ base/iterators.jl:415-415
_promote_tuple_shape((m,)::Tuple{Integer}, (n,)::Tuple{Integer}) = (min(m, n),)

#@ base/iterators.jl:416-416
_promote_tuple_shape(a, b) = promote_shape(a, b)

#@ base/iterators.jl:417-417
_promote_tuple_shape(a, b...) = _promote_tuple_shape(a, _promote_tuple_shape(b...))

#@ base/iterators.jl:418-418
_promote_tuple_shape(a) = a

#@ base/iterators.jl:433-437
@inline function _zip_any_isdone(is::Tuple, ss::Tuple)
    d1 = isdone(is[1], ss[1]...)
    d1 === true && return true
    return d1 | _zip_any_isdone(tail(is), tail(ss))
end

#@ base/iterators.jl:438-438
@inline _zip_any_isdone(::Tuple{}, ::Tuple{}) = false

#@ base/iterators.jl:448-460
@propagate_inbounds function _zip_iterate_all(is, ss)
    d, ds = _zip_isdone(is, ss)
    d && return nothing
    if _zip_all_missing(ds)
        xs = _zip_iterate_in_order(is, ss)
    else
        xs1 = _zip_iterate_unknown(is, ss, ds)
        xs1 === nothing && return nothing
        xs = _zip_iterate_rest(is, ss, xs1)
    end
    xs === nothing && return nothing
    return (Base.map(first, xs), Base.map(last, xs))
end

#@ base/iterators.jl:462-462
_zip_all_missing(ds::Tuple) = ds[1] === missing && _zip_all_missing(tail(ds))

#@ base/iterators.jl:463-463
_zip_all_missing(::Tuple{}) = true

#@ base/iterators.jl:465-471
@propagate_inbounds function _zip_iterate_in_order(is::Tuple, ss::Tuple)
    x = iterate(is[1], ss[1]...)
    x === nothing && return nothing
    y = _zip_iterate_in_order(tail(is), tail(ss))
    y === nothing && return nothing
    return (x, y...)
end

#@ base/iterators.jl:472-472
_zip_iterate_in_order(::Tuple{}, ::Tuple{}) = ()

#@ base/iterators.jl:474-474
struct _ZipSkip end

#@ base/iterators.jl:478-484
@propagate_inbounds function _zip_iterate_unknown(is::Tuple, ss::Tuple, ds::Tuple)
    x = ds[1] === missing ? iterate(is[1], ss[1]...) : _ZipSkip()
    x === nothing && return nothing
    y = _zip_iterate_unknown(tail(is), tail(ss), tail(ds))
    y === nothing && return nothing
    return (x, y)
end

#@ base/iterators.jl:485-485
_zip_iterate_unknown(::Tuple{}, ::Tuple{}, ::Tuple{}) = ()

#@ base/iterators.jl:487-493
@propagate_inbounds function _zip_iterate_rest(is::Tuple, ss::Tuple, xs::Tuple)
    x = xs[1] isa _ZipSkip ? iterate(is[1], ss[1]...) : xs[1]
    x === nothing && return nothing
    y = _zip_iterate_rest(tail(is), tail(ss), xs[2])
    y === nothing && return nothing
    return (x, y...)
end
#@@ 044_iterators.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/iterators.jl:494-494
_zip_iterate_rest(::Tuple{}, ::Tuple{}, ::Tuple{}) = ()

#@ base/iterators.jl:496-500
function _zip_isdone(is::Tuple, ss::Tuple)
    d = isdone(is[1], ss[1]...)
    d´, ds = _zip_isdone(tail(is), tail(ss))
    return (d === true || d´, (d, ds...))
end

#@ base/iterators.jl:501-501
_zip_isdone(::Tuple{}, ::Tuple{}) = (false, ())

#@ base/iterators.jl:506-506
zip_iteratorsize() = IsInfinite()

#@ base/iterators.jl:507-507
zip_iteratorsize(I) = I

#@ base/iterators.jl:508-508
zip_iteratorsize(a, b) = and_iteratorsize(a,b) # as `and_iteratorsize` but inherit `Union{HasLength,IsInfinite}` of the shorter iterator

#@ base/iterators.jl:509-509
zip_iteratorsize(::HasLength, ::IsInfinite) = HasLength()

#@ base/iterators.jl:511-511
zip_iteratorsize(a::IsInfinite, b) = zip_iteratorsize(b,a)

#@ base/iterators.jl:512-512
zip_iteratorsize(a::IsInfinite, b::IsInfinite) = IsInfinite()

#@ base/iterators.jl:513-513
zip_iteratorsize(a, b, tail...) = zip_iteratorsize(a, zip_iteratorsize(b, tail...))

#@ base/iterators.jl:515-515
zip_iteratoreltype() = HasEltype()

#@ base/iterators.jl:516-516
zip_iteratoreltype(a) = a

#@ base/iterators.jl:517-517
zip_iteratoreltype(a, tail...) = and_iteratoreltype(a, zip_iteratoreltype(tail...))

#@ base/iterators.jl:725-730
function peel(itr)
    y = iterate(itr)
    y === nothing && return y
    val, s = y
    val, rest(itr, s)
end

#@ base/iterators.jl:737-737
rest_iteratorsize(a) = SizeUnknown()

#@ base/iterators.jl:738-738
rest_iteratorsize(::IsInfinite) = IsInfinite()

#@ base/iterators.jl:764-764
countfrom(start::T, step::S) where {T,S} = Count{typeof(start+step),S}(start, step)

#@ base/iterators.jl:765-765
countfrom(start::Number, step::Number)   = Count(promote(start, step)...)

#@ base/iterators.jl:766-766
countfrom(start)                         = Count(start, oneunit(start))

#@ base/iterators.jl:767-767
countfrom()                              = Count(1, 1)

#@ base/iterators.jl:815-815
take(xs, n::Integer) = Take(xs, Int(n))

#@ base/iterators.jl:820-820
take_iteratorsize(a) = HasLength()

#@ base/iterators.jl:821-821
take_iteratorsize(::SizeUnknown) = SizeUnknown()

#@ base/iterators.jl:871-871
drop(xs, n::Integer) = Drop(xs, Int(n))

#@ base/iterators.jl:877-877
drop_iteratorsize(::SizeUnknown) = SizeUnknown()

#@ base/iterators.jl:879-879
drop_iteratorsize(::IsInfinite) = IsInfinite()

#@ base/iterators.jl:928-928
takewhile(pred,xs) = TakeWhile(pred,xs)

#@ base/iterators.jl:976-976
dropwhile(pred,itr) = DropWhile(pred,itr)

#@ base/iterators.jl:1016-1016
findeach(f, it) = (k for (k, v) in pairs(it) if f(v))

#@ base/iterators.jl:1018-1018
findeach(it) = findeach(identity, it)

#@ base/iterators.jl:1058-1058
cycle(xs) = Cycle(xs)

#@ base/iterators.jl:1059-1059
cycle(xs, n::Integer) = flatten(repeated(xs, n))

#@ base/iterators.jl:1083-1083
repeated(x) = Repeated(x)

#@ base/iterators.jl:1111-1111
repeated(x, n::Integer) = take(repeated(x), Int(n))

#@ base/iterators.jl:1148-1148
product(iters...) = ProductIterator(iters)

#@ base/iterators.jl:1154-1154
prod_iteratorsize() = HasShape{0}()

#@ base/iterators.jl:1155-1155
prod_iteratorsize(I) = I

#@ base/iterators.jl:1157-1157
prod_iteratorsize(::HasLength, ::HasLength) = HasShape{2}()

#@ base/iterators.jl:1163-1163
prod_iteratorsize(::IsInfinite, ::IsInfinite) = IsInfinite()

#@ base/iterators.jl:1164-1164
prod_iteratorsize(a, ::IsInfinite) = IsInfinite()

#@ base/iterators.jl:1165-1165
prod_iteratorsize(::IsInfinite, b) = IsInfinite()

#@ base/iterators.jl:1166-1166
prod_iteratorsize(a, b) = SizeUnknown()

#@ base/iterators.jl:1167-1167
prod_iteratorsize(a, b, tail...) = prod_iteratorsize(a, prod_iteratorsize(b, tail...))

#@ base/iterators.jl:1170-1170
_prod_size(::Tuple{}) = ()

#@ base/iterators.jl:1171-1171
_prod_size(t::Tuple) = (_prod_size1(t[1], IteratorSize(t[1]))..., _prod_size(tail(t))...)

#@ base/iterators.jl:1173-1173
_prod_size1(a, ::HasLength) = (length(a),)

#@ base/iterators.jl:1174-1175
_prod_size1(a, A) =
    throw(ArgumentError(LazyString("Cannot compute size for object of type ", typeof(a))))

#@ base/iterators.jl:1178-1178
_prod_indices(::Tuple{}) = ()

#@ base/iterators.jl:1179-1179
_prod_indices(t::Tuple) = (_prod_axes1(t[1], IteratorSize(t[1]))..., _prod_indices(tail(t))...)

#@ base/iterators.jl:1181-1181
_prod_axes1(a, ::HasLength) = (OneTo(length(a)),)

#@ base/iterators.jl:1182-1183
_prod_axes1(a, A) =
    throw(ArgumentError(LazyString("Cannot compute indices for object of type ", typeof(a))))

#@ base/iterators.jl:1198-1198
_prod_eltype(::Type{Tuple{}}) = Tuple{}

#@ base/iterators.jl:1205-1205
@inline _pisdone(::Tuple{}, ::Tuple{}) = true
#@@ 045_iterators.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/iterators.jl:1206-1213
@inline function _pisdone(iters, states)
    iter1 = first(iters)
    done1 = isdone(iter1, first(states)[2]) # check step
    done1 === true || return done1 # false or missing
    done1 = isdone(iter1) # check restart
    done1 === true || return done1 # false or missing
    return _pisdone(tail(iters), tail(states)) # check tail
end

#@ base/iterators.jl:1217-1217
@inline _piterate() = ()

#@ base/iterators.jl:1234-1234
@inline _piterate1(::Tuple{}, ::Tuple{}) = nothing

#@ base/iterators.jl:1235-1248
@inline function _piterate1(iters, states)
    iter1 = first(iters)
    state1, restnext... = states
    next = iterate(iter1, state1[2])
    if next === nothing
        isdone(iter1) === true && return nothing
        restnext = _piterate1(tail(iters), restnext)
        restnext === nothing && return nothing
        next = iterate(iter1)
        next === nothing && return nothing
    end
    next = Pair{fieldtype(typeof(state1), 1), typeof(next[2])}(next[1], next[2])
    return (next, restnext...)
end

#@ base/iterators.jl:1292-1292
flatten(itr) = Flatten(itr)

#@ base/iterators.jl:1308-1308
_flatteneltype(I, ::HasEltype) = IteratorEltype(eltype(I))

#@ base/iterators.jl:1309-1309
_flatteneltype(I, et) = EltypeUnknown()

#@ base/iterators.jl:1317-1317
flatten_iteratorsize(a, b) = SizeUnknown()

#@ base/iterators.jl:1319-1319
_flatten_iteratorsize(sz, ::EltypeUnknown, I) = SizeUnknown()

#@ base/iterators.jl:1320-1320
_flatten_iteratorsize(sz, ::HasEltype, I) = flatten_iteratorsize(sz, eltype(I))

#@ base/iterators.jl:1321-1321
_flatten_iteratorsize(sz, ::HasEltype, ::Type{Tuple{}}) = HasLength()

#@ base/iterators.jl:1325-1325
flatten_length(f, T::Type{Union{}}) = 0

#@ base/iterators.jl:1326-1326
flatten_length(f, ::Type{Union{}}, slurp...) = throw(MethodError(flatten_length, (f, Union{}, slurp...)))

#@ base/iterators.jl:1330-1330
flatten_length(f, ::Type{<:Number}) = length(f.it)

#@ base/iterators.jl:1331-1332
flatten_length(f, T) = throw(ArgumentError(
    "Iterates of the argument to Flatten are not known to have constant length"))

#@ base/iterators.jl:1422-1422
flatmap(f, c...) = flatten(map(f, c...))

#@ base/iterators.jl:1461-1461
partition_iteratorsize(isz) = isz

#@ base/iterators.jl:1483-1483
struct IterationCutShort; end

#@ base/iterators.jl:1590-1590
approx_iter_type(itrT::Type) = _approx_iter_type(itrT, Base._return_type(iterate, Tuple{itrT}))

#@ base/iterators.jl:1593-1597
function doiterate(itr, valstate::Union{Nothing, Tuple{Any, Any}})
    valstate === nothing && return nothing
    _, st = valstate
    return iterate(itr, st)
end

#@ base/iterators.jl:1598-1604
function _approx_iter_type(itrT::Type, vstate::Type)
    vstate <: Union{Nothing, Tuple{Any, Any}} || return Any
    vstate <: Union{} && return Union{}
    itrT <: Union{} && return Union{}
    nextvstate = Base._return_type(doiterate, Tuple{itrT, vstate})
    return (nextvstate <: vstate ? vstate : Any)
end

#@ base/iterators.jl:1660-1660
@propagate_inbounds only(x) = _only(x, iterate)

#@ base/iterators.jl:1662-1672
@propagate_inbounds function _only(x, ::typeof(iterate))
    i = iterate(x)
    @boundscheck if i === nothing
        throw(ArgumentError("Collection is empty, must contain exactly 1 element"))
    end
    (ret, state) = i::NTuple{2,Any}
    @boundscheck if iterate(x, state) !== nothing
        throw(ArgumentError("Collection has multiple elements, must contain exactly 1 element"))
    end
    return ret
end

#@ base/iterators.jl:1674-1679
@inline function _only(x, ::typeof(first))
    @boundscheck if length(x) != 1
        throw(ArgumentError("Collection must contain exactly 1 element"))
    end
    @inbounds first(x)
end

#@ base/iterators.jl:1684-1684
only(x::Tuple{Any}) = x[1]

#@ base/iterators.jl:1685-1687
only(x::Tuple) = throw(
    ArgumentError("Tuple contains $(length(x)) elements, must contain exactly 1 element")
)

#@ base/iterators.jl:1726-1726
pairs(s::AbstractString) = IterableStatePairs(s)

#@ base/iterators.jl:1754-1754
nth(itr, n::Integer) = _nth(IteratorSize(itr), itr, n)

#@ base/iterators.jl:1757-1757
@propagate_inbounds nth(itr::AbstractArray, n::Integer) = itr[begin + Int(n) - 1]

#@ base/iterators.jl:1778-1788
function _nth(::IteratorSize, itr, n::Integer)
    # unrolled version of `first(drop)`
    n > 0 || throw(BoundsError(itr, n))
    y = iterate(itr)
    for _ in 1:n-1
        y === nothing && break
        y = iterate(itr, y[2])
    end
    y === nothing && throw(BoundsError(itr, n))
    y[1]
end

#@ base/iterators.jl:1814-1814
nth(n::Integer) = Base.Fix2(nth, n)
#@@ 046_namedtuple.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/namedtuple.jl:180-180
convert(::Type{NT}, t::Tuple) where {NT<:NamedTuple} = (@inline NT(t))::NT

#@ base/namedtuple.jl:231-231
eltype(::Type{T}) where T<:NamedTuple = nteltype(T)

#@ base/namedtuple.jl:232-232
nteltype(::Type) = Any

#@ base/namedtuple.jl:236-236
keytype(@nospecialize T::Type{<:NamedTuple}) = Symbol

#@ base/namedtuple.jl:239-239
valtype(@nospecialize T::Type{<:NamedTuple}) = eltype(T)

#@ base/namedtuple.jl:256-256
same_names(::NamedTuple...) = false
#@@ 047_anyall.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/anyall.jl:41-41
any(itr) = any(identity, itr)

#@ base/anyall.jl:80-80
all(itr) = all(identity, itr)

#@ base/anyall.jl:115-115
any(f, itr) = _any(f, itr, :)

#@ base/anyall.jl:117-133 made 120
function _any(f, itr::Tuple, ::Colon)
    @_terminates_locally_meta
    anymissing = false
    for x = itr
        v = f(x)
        if ismissing(v)
            anymissing = true
        else
            v && return true
        end
    end
    return if anymissing
            missing
        else
            false
        end
end

#@ base/anyall.jl:117-133 made 120
function _any(f, itr::Any, ::Colon)
    nothing
    anymissing = false
    for x = itr
        v = f(x)
        if ismissing(v)
            anymissing = true
        else
            v && return true
        end
    end
    return if anymissing
            missing
        else
            false
        end
end

#@ base/anyall.jl:152-157
function any(f, itr::Tuple)
    if itr isa NTuple || length(itr) > 32
        return _any(f, itr, :)
    end
    _any_tuple(f, false, itr...)
end

#@ base/anyall.jl:159-167
@inline function _any_tuple(f, anymissing::Bool, x, rest...)
    v = f(x)
    if ismissing(v)
        anymissing = true
    elseif v
        return true
    end
    return _any_tuple(f, anymissing, rest...)
end

#@ base/anyall.jl:168-168
@inline _any_tuple(_, anymissing::Bool) = anymissing ? missing : false

#@ base/anyall.jl:202-202
all(f, itr) = _all(f, itr, :)

#@ base/anyall.jl:204-220 made 207
function _all(f, itr::Tuple, ::Colon)
    @_terminates_locally_meta
    anymissing = false
    for x = itr
        v = f(x)
        if ismissing(v)
            anymissing = true
        else
            v || return false
        end
    end
    return if anymissing
            missing
        else
            true
        end
end

#@ base/anyall.jl:204-220 made 207
function _all(f, itr::Any, ::Colon)
    nothing
    anymissing = false
    for x = itr
        v = f(x)
        if ismissing(v)
            anymissing = true
        else
            v || return false
        end
    end
    return if anymissing
            missing
        else
            true
        end
end

#@ base/anyall.jl:238-243
function all(f, itr::Tuple)
    if itr isa NTuple || length(itr) > 32
        return _all(f, itr, :)
    end
    _all_tuple(f, false, itr...)
end

#@ base/anyall.jl:245-256
@inline function _all_tuple(f, anymissing::Bool, x, rest...)
    v = f(x)
    if ismissing(v)
        anymissing = true
    # this syntax allows throwing a TypeError for non-Bool, for consistency with any
    elseif v
        nothing
    else
        return false
    end
    return _all_tuple(f, anymissing, rest...)
end

#@ base/anyall.jl:257-257
@inline _all_tuple(_, anymissing::Bool) = anymissing ? missing : true
#@@ 048_char.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/char.jl:71-78
function ncodeunits(c::Char)
    u = reinterpret(UInt32, c)
    # We care about how many trailing bytes are all zero
    # subtract that from the total number of bytes
    n_nonzero_bytes = sizeof(UInt32) - div(trailing_zeros(u), 0x8)
    # Take care of '\0', which has an all-zero bitpattern
    n_nonzero_bytes + iszero(u)
end

#@ base/char.jl:98-98
function codepoint end

#@ base/char.jl:100-100
@constprop :aggressive codepoint(c::Char) = UInt32(c)

#@ base/char.jl:108-108
@noinline throw_invalid_char(c::AbstractChar) = throw(InvalidCharError(c))

#@ base/char.jl:109-109
@noinline throw_code_point_err(u::Integer) = throw(CodePointError(u))

#@ base/char.jl:111-117
function ismalformed(c::Char)
    u = bitcast(UInt32, c)
    l1 = leading_ones(u) << 3
    t0 = trailing_zeros(u) & 56
    (l1 == 8) | (l1 + t0 > 32) |
    (((u & 0x00c0c0c0) ⊻ 0x00808080) >> t0 != 0)
end

#@ base/char.jl:119-119
@inline is_overlong_enc(u::UInt32) = (u >> 25 == 0x60) | (u >> 21 == 0x0704) | (u >> 20 == 0x0f08)

#@ base/char.jl:121-124
function isoverlong(c::Char)
    u = bitcast(UInt32, c)
    is_overlong_enc(u)
end

#@ base/char.jl:146-146
ismalformed(c::AbstractChar) = false

#@ base/char.jl:156-156
isoverlong(c::AbstractChar) = false

#@ base/char.jl:183-183
unsafe_codepoint(c::AbstractChar) = UInt32(c)::UInt32

#@ base/char.jl:184-192
@constprop :aggressive @assume_effects :nothrow :foldable function unsafe_codepoint(c::Char)
    u = bitcast(UInt32, c)
    u < 0x80000000 && return u >> 24
    l1 = leading_ones(u)
    t0 = trailing_zeros(u) & 56
    u &= 0xffffffff >> l1
    u >>= t0
    return ((u & 0x0000007f) >> 0) | ((u & 0x00007f00) >> 2) | ((u & 0x007f0000) >> 4) | ((u & 0x7f000000) >> 6)
end

#@ base/char.jl:207-207
function decode_overlong end

#@ base/char.jl:209-209
@constprop :aggressive decode_overlong(c::AbstractChar) = codepoint(c)

#@ base/char.jl:222-222
@constprop :aggressive @noinline UInt32_cold(c::Char) = UInt32(c)

#@ base/char.jl:228-228
@constprop :aggressive @noinline Char_cold(b::UInt32) = Char(b)

#@ base/char.jl:233-233
convert(::Type{AbstractChar}, x::Number) = Char(x) # default to Char

#@ base/char.jl:234-234
convert(::Type{T}, x::Number) where {T<:AbstractChar} = T(x)::T

#@ base/char.jl:235-235
convert(::Type{T}, x::AbstractChar) where {T<:Number} = T(x)::T

#@ base/char.jl:236-236
convert(::Type{T}, c::AbstractChar) where {T<:AbstractChar} = T(c)::T

#@ base/char.jl:237-237
convert(::Type{T}, c::T) where {T<:AbstractChar} = c

#@ base/char.jl:239-239
rem(x::AbstractChar, ::Type{T}) where {T<:Number} = rem(codepoint(x), T)

#@ base/char.jl:241-241
typemax(::Type{Char}) = bitcast(Char, typemax(UInt32))

#@ base/char.jl:242-242
typemin(::Type{Char}) = bitcast(Char, typemin(UInt32))

#@ base/char.jl:244-244
size(c::AbstractChar) = ()

#@ base/char.jl:245-245
size(c::AbstractChar, d::Integer) = d < 1 ? throw(BoundsError()) : 1

#@ base/char.jl:246-246
ndims(c::AbstractChar) = 0

#@ base/char.jl:247-247
ndims(::Type{<:AbstractChar}) = 0

#@ base/char.jl:248-248
length(c::AbstractChar) = 1

#@ base/char.jl:249-249
IteratorSize(::Type{<:AbstractChar}) = HasShape{0}()

#@ base/char.jl:250-250
firstindex(c::AbstractChar) = 1

#@ base/char.jl:251-251
lastindex(c::AbstractChar) = 1

#@ base/char.jl:252-252
getindex(c::AbstractChar) = c

#@ base/char.jl:253-253
getindex(c::AbstractChar, i::Integer) = i == 1 ? c : throw(BoundsError())

#@ base/char.jl:255-255
first(c::AbstractChar) = c

#@ base/char.jl:256-256
last(c::AbstractChar) = c

#@ base/char.jl:257-257
eltype(::Type{T}) where {T<:AbstractChar} = T

#@ base/char.jl:259-259
iterate(c::AbstractChar, done=false) = done ? nothing : (c, true)

#@ base/char.jl:260-260
isempty(c::AbstractChar) = false

#@ base/char.jl:261-261
in(x::AbstractChar, y::AbstractChar) = x == y

#@ base/char.jl:263-263
==(x::Char, y::Char) = bitcast(UInt32, x) == bitcast(UInt32, y)

#@ base/char.jl:264-264
isless(x::Char, y::Char) = bitcast(UInt32, x) < bitcast(UInt32, y)

#@ base/char.jl:265-266
hash(x::Char, h::UInt) =
    hash_finalizer(((bitcast(UInt32, x) +% UInt64(0xd4d64234)) << 32) ⊻ UInt64(h)) % UInt

#@ base/char.jl:269-269
isless(x::AbstractChar, y::AbstractChar) = isless(Char(x)::Char, Char(y)::Char)

#@ base/char.jl:270-270
==(x::AbstractChar, y::AbstractChar) = Char(x)::Char == Char(y)::Char

#@ base/char.jl:271-271
hash(x::AbstractChar, h::UInt) = hash(Char(x)::Char, h)

#@ base/char.jl:272-272
widen(::Type{T}) where {T<:AbstractChar} = T

#@ base/char.jl:274-274
@inline -%(x::AbstractChar, y::AbstractChar) = Int(x) -% Int(y)

#@ base/char.jl:275-275
@inline -(x::AbstractChar, y::AbstractChar) = Int(x) - Int(y)
#@@ 049_char.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/char.jl:276-285
@inline function -%(x::T, y::Integer) where {T<:AbstractChar}
    if x isa Char
        u = Int32((bitcast(UInt32, x) >> 24) % Int8)
        if u >= 0 # inline the runtime fast path
            z = u - y
            return 0 <= z < 0x80 ? bitcast(Char, (z % UInt32) << 24) : Char(UInt32(z))
        end
    end
    return T(Int32(x) - Int32(y))
end

#@ base/char.jl:286-295
@inline function +%(x::T, y::Integer) where {T<:AbstractChar}
    if x isa Char
        u = Int32((bitcast(UInt32, x) >> 24) % Int8)
        if u >= 0 # inline the runtime fast path
            z = u + y
            return 0 <= z < 0x80 ? bitcast(Char, (z % UInt32) << 24) : Char(UInt32(z))
        end
    end
    return T(Int32(x) + Int32(y))
end

#@ base/char.jl:296-296
@inline +%(x::Integer, y::AbstractChar) = y + x

#@ base/char.jl:298-298
-(x::AbstractChar, y::Integer) = x -% y

#@ base/char.jl:299-299
+(x::AbstractChar, y::Integer) = x +% y

#@ base/char.jl:300-300
+(x::Integer, y::AbstractChar) = x +% y
#@@ 050_strings_basic.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/strings/basic.jl:84-84
const CodeunitType = Union{Type{UInt8},Type{UInt16},Type{UInt32}}

#@ base/strings/basic.jl:107-108
@propagate_inbounds codeunit(s::AbstractString, i::Integer) = i isa Int ?
    throw(MethodError(codeunit, (s, i))) : codeunit(s, Int(i)::Int)

#@ base/strings/basic.jl:143-144
@propagate_inbounds isvalid(s::AbstractString, i::Integer) = i isa Int ?
    throw(MethodError(isvalid, (s, i))) : isvalid(s, Int(i)::Int)

#@ base/strings/basic.jl:156-157
@propagate_inbounds iterate(s::AbstractString, i::Integer) = i isa Int ?
    throw(MethodError(iterate, (s, i))) : iterate(s, Int(i)::Int)

#@ base/strings/basic.jl:161-161
eltype(::Type{<:AbstractString}) = Char # some string types may use another AbstractChar

#@ base/strings/basic.jl:178-178
sizeof(s::AbstractString) = ncodeunits(s)::Int * sizeof(codeunit(s)::CodeunitType)

#@ base/strings/basic.jl:179-179
firstindex(s::AbstractString) = 1

#@ base/strings/basic.jl:180-180
lastindex(s::AbstractString) = thisind(s, ncodeunits(s)::Int)

#@ base/strings/basic.jl:181-181
isempty(s::AbstractString) = iszero(ncodeunits(s)::Int)

#@ base/strings/basic.jl:183-183
@propagate_inbounds first(s::AbstractString) = s[firstindex(s)]

#@ base/strings/basic.jl:185-188
function getindex(s::AbstractString, i::Integer)
    @boundscheck checkbounds(s, i)
    @inbounds return isvalid(s, i) ? (iterate(s, i)::NTuple{2,Any})[1] : string_index_err(s, i)
end

#@ base/strings/basic.jl:190-190
getindex(s::AbstractString, i::Colon) = s

#@ base/strings/basic.jl:195-196
getindex(s::AbstractString, v::AbstractVector{Bool}) =
    throw(ArgumentError("logical indexing not supported for strings"))

#@ base/strings/basic.jl:198-200
function get(s::AbstractString, i::Integer, default)
    checkbounds(Bool, s, i) ? (@inbounds s[i]) : default
end

#@ base/strings/basic.jl:204-205
checkbounds(::Type{Bool}, s::AbstractString, i::Integer) =
    1 ≤ i ≤ ncodeunits(s)::Int

#@ base/strings/basic.jl:206-207
checkbounds(::Type{Bool}, s::AbstractString, r::AbstractRange{<:Integer}) =
    isempty(r) || (1 ≤ minimum(r) && maximum(r) ≤ ncodeunits(s)::Int)

#@ base/strings/basic.jl:217-217
string() = ""

#@ base/strings/basic.jl:218-218
string(s::AbstractString) = s

#@ base/strings/basic.jl:227-227
convert(::Type{T}, s::T) where {T<:AbstractString} = s

#@ base/strings/basic.jl:228-228
convert(::Type{T}, s::AbstractString) where {T<:AbstractString} = T(s)::T

#@ base/strings/basic.jl:257-263
function (*)(s1::Union{AbstractChar, AbstractString}, ss::Union{AbstractChar, AbstractString}...)
    if _isannotated(s1) || any(_isannotated, ss)
        annotatedstring(s1, ss...)
    else
        string(s1, ss...)
    end
end

#@ base/strings/basic.jl:265-265
one(::Union{T,Type{T}}) where {T<:AbstractString} = convert(T, "")

#@ base/strings/basic.jl:270-270
_isannotated(S::Type) = S != Union{} && (S <: AnnotatedString || S <: AnnotatedChar)

#@ base/strings/basic.jl:271-271
_isannotated(s) = _isannotated(typeof(s))

#@ base/strings/basic.jl:308-317
function cmp(a::AbstractString, b::AbstractString)
    a === b && return 0
    (iv1, iv2) = (iterate(a), iterate(b))
    while iv1 !== nothing && iv2 !== nothing
        (c, d) = (first(iv1)::AbstractChar, first(iv2)::AbstractChar)
        c ≠ d && return ifelse(c < d, -1, 1)
        (iv1, iv2) = (iterate(a, last(iv1)), iterate(b, last(iv2)))
    end
    return iv1 === nothing ? (iv2 === nothing ? 0 : -1) : 1
end

#@ base/strings/basic.jl:335-335
==(a::AbstractString, b::AbstractString) = cmp(a, b) == 0

#@ base/strings/basic.jl:355-355
isless(a::AbstractString, b::AbstractString) = cmp(a, b) < 0

#@ base/strings/basic.jl:363-363
isless(a::Symbol, b::Symbol) = cmp(a, b) < 0

#@ base/strings/basic.jl:396-396
length(s::AbstractString) = @inbounds return length(s, 1, ncodeunits(s)::Int)

#@ base/strings/basic.jl:398-408
function length(s::AbstractString, i::Int, j::Int)
    @boundscheck begin
        0 < i ≤ ncodeunits(s)::Int+1 || throw(BoundsError(s, i))
        0 ≤ j < ncodeunits(s)::Int+1 || throw(BoundsError(s, j))
    end
    n = 0
    for k = i:j
        @inbounds n += isvalid(s, k)
    end
    return n
end

#@ base/strings/basic.jl:410-411
@propagate_inbounds length(s::AbstractString, i::Integer, j::Integer) =
    length(s, Int(i)::Int, Int(j)::Int)

#@ base/strings/basic.jl:445-445
thisind(s::AbstractString, i::Integer) = thisind(s, Int(i)::Int)

#@ base/strings/basic.jl:447-455
function thisind(s::AbstractString, i::Int)
    z = ncodeunits(s)::Int + 1
    i == z && return i
    @boundscheck 0 ≤ i ≤ z || throw(BoundsError(s, i))
    @inbounds while 1 < i && !(isvalid(s, i)::Bool)
        i -= 1
    end
    return i
end
#@@ 051_strings_basic.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/strings/basic.jl:501-501
prevind(s::AbstractString, i::Integer, n::Integer) = prevind(s, Int(i)::Int, Int(n)::Int)

#@ base/strings/basic.jl:502-502
prevind(s::AbstractString, i::Integer)             = prevind(s, Int(i)::Int)

#@ base/strings/basic.jl:503-503
prevind(s::AbstractString, i::Int)                 = prevind(s, i, 1)

#@ base/strings/basic.jl:505-514
function prevind(s::AbstractString, i::Int, n::Int)
    n < 0 && throw(ArgumentError("n cannot be negative: $n"))
    z = ncodeunits(s)::Int + 1
    @boundscheck 0 < i ≤ z || throw(BoundsError(s, i))
    n == 0 && return thisind(s, i)::Int == i ? i : string_index_err(s, i)
    while n > 0 && 1 < i
        @inbounds n -= isvalid(s, i -= 1)::Bool
    end
    return i - n
end

#@ base/strings/basic.jl:561-561
nextind(s::AbstractString, i::Integer, n::Integer) = nextind(s, Int(i)::Int, Int(n)::Int)

#@ base/strings/basic.jl:562-562
nextind(s::AbstractString, i::Integer)             = nextind(s, Int(i)::Int, 1)

#@ base/strings/basic.jl:563-563
nextind(s::AbstractString, i::Int)                 = nextind(s, i, 1)

#@ base/strings/basic.jl:565-575
function nextind(s::AbstractString, i::Int, n::Int)
    n < 0 && throw(ArgumentError("n cannot be negative: $n"))
    z = ncodeunits(s)::Int
    @boundscheck 0 ≤ i ≤ z || throw(BoundsError(s, i))
    n == 0 && return thisind(s, i)::Int == i ? i : string_index_err(s, i)
    while n > 0 && i < z
        @inbounds n -= isvalid(s, i += 1)::Bool
    end
    # saturate instead of overflowing for huge `n` such as `typemax(Int)`
    return n > typemax(Int) - i ? typemax(Int) : i + n
end

#@ base/strings/basic.jl:582-582
keys(s::AbstractString) = EachStringIndex(s)

#@ base/strings/basic.jl:620-620
isascii(c::Char) = bswap(reinterpret(UInt32, c)) < 0x80

#@ base/strings/basic.jl:621-621
isascii(s::AbstractString) = all(isascii, s)

#@ base/strings/basic.jl:622-622
isascii(c::AbstractChar) = UInt32(c) < 0x80

#@ base/strings/basic.jl:624-630
@inline function _isascii(code_units::AbstractVector{CU}, first, last) where {CU}
    r = zero(CU)
    for n = first:last
        @inbounds r |= code_units[n]
    end
    return 0 ≤ r < 0x80
end

#@ base/strings/basic.jl:633-640
@inline function  _isascii_chunks(chunk_size,cu::AbstractVector{CU}, first,last) where {CU}
    n=first
    while n <= last - chunk_size
        _isascii(cu,n,n+chunk_size-1) || return false
        n += chunk_size
    end
    return  _isascii(cu,last-chunk_size+1,last)
end

#@ base/strings/basic.jl:647-655
function isascii(cu::AbstractVector{CU}) where {CU <: Integer}
    # Note that String and SubString{String} assume this is :nothrow :foldable
    chunk_size = 1024
    chunk_threshold =  chunk_size + (chunk_size ÷ 2)
    first = firstindex(cu);   last = lastindex(cu)
    l = last - first + 1
    l < chunk_threshold && return _isascii(cu,first,last)
    return _isascii_chunks(chunk_size,cu,first,last)
end

#@ base/strings/basic.jl:659-673
function map(f, s::AbstractString)
    out = StringVector(max(4, sizeof(s)::Int÷sizeof(codeunit(s)::CodeunitType)))
    index = UInt(1)
    for c::AbstractChar in s
        c′ = f(c)
        isa(c′, AbstractChar) || throw(ArgumentError(
            "map(f, s::AbstractString) requires f to return AbstractChar; " *
            "try map(f, collect(s)) or a comprehension instead"))
        index + 3 > length(out) && resize!(out, unsigned(2 * length(out)))
        index += __unsafe_string!(out, convert(Char, c′), index)
    end
    resize!(out, index-1)
    sizehint!(out, index-1)
    return String(out)
end

#@ base/strings/basic.jl:675-681
function filter(f, s::AbstractString)
    out = IOBuffer(sizehint=sizeof(s))
    for c in s
        f(c) && write(out, c)
    end
    takestring!(out)
end

#@ base/strings/basic.jl:702-702
first(s::AbstractString, n::Integer) = @inbounds s[1:min(end, nextind(s, 0, n))]

#@ base/strings/basic.jl:721-721
last(s::AbstractString, n::Integer) = @inbounds s[max(1, prevind(s, ncodeunits(s)+1, n)):end]

#@ base/strings/basic.jl:744-744
reverseind(s::AbstractString, i::Integer) = thisind(s, ncodeunits(s)-i+1)

#@ base/strings/basic.jl:759-759
repeat(s::AbstractString, r::Integer) = repeat(String(s)::String, r)

#@ base/strings/basic.jl:774-774
(^)(s::Union{AbstractString,AbstractChar}, r::Integer) = repeat(s, r)

#@ base/strings/basic.jl:829-829
codeunits(s::AbstractString) = CodeUnits(s)

#@ base/strings/basic.jl:831-842
function _split_rest(s::AbstractString, n::Int)
    lastind = lastindex(s)
    i = try
        prevind(s, lastind, n)
    catch e
        e isa BoundsError || rethrow()
        _check_length_split_rest(length(s), n)
    end
    last_n = SubString(s, nextind(s, i), lastind)
    front = s[begin:i]
    return front, last_n
end
#@@ 052_hashing.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/hashing.jl:3-3
const HASH_SEED = UInt == UInt64 ? 0xbdd89aa982704029 : 0xeabe9406

#@ base/hashing.jl:4-9
const HASH_SECRET = (
    0x2d358dccaa6c78a5,
    0x8bb84b93962eacc9,
    0x4b33a62ed433d4a3,
    0xaaaaaaaaaaaaaaaa,
)

#@ base/hashing.jl:40-40
hash(data::Any) = hash(data, HASH_SEED)

#@ base/hashing.jl:45-45
hash(T::Type, h::UInt) = hash(_jl_type_hash(T), h)

#@ base/hashing.jl:46-46
hash(@nospecialize(data), h::UInt) = hash(objectid(data), h)

#@ base/hashing.jl:48-51
function mul_parts(a::UInt64, b::UInt64)
    p = widemul(a, b)
    return (p >> 64) % UInt64, p % UInt64
end

#@ base/hashing.jl:52-52
hash_mix(a::UInt64, b::UInt64) = ⊻(mul_parts(a, b)...)

#@ base/hashing.jl:55-55
hash_mix_linear(x::Union{UInt64, UInt32}, h::UInt) = 3 *% h -% x

#@ base/hashing.jl:56-61
function hash_finalizer(x::UInt64)
    x ⊻= (x >> 32)
    x *%= 0x63652a4cd374b267
    x ⊻= (x >> 33)
    return x
end

#@ base/hashing.jl:63-63
hash_64_64(data::UInt64) = hash_finalizer(data)

#@ base/hashing.jl:64-64
hash_64_32(data::UInt64) = hash_64_64(data) % UInt32

#@ base/hashing.jl:65-65
hash_32_32(data::UInt32) = hash_64_32(UInt64(data))

#@ base/hashing.jl:67-73
if UInt === UInt64
    const hash_uint64 = hash_64_64
    const hash_uint = hash_64_64
else
    const hash_uint64 = hash_64_32
    const hash_uint = hash_32_32
end

#@ base/hashing.jl:75-75
hash(x::UInt64, h::UInt) = hash_uint64(hash_mix_linear(x, h))

#@ base/hashing.jl:76-76
hash(x::Int64, h::UInt) = hash(bitcast(UInt64, x), h)

#@ base/hashing.jl:77-77
hash(x::Union{Bool, Int8, UInt8, Int16, UInt16, Int32, UInt32}, h::UInt) = hash(Int64(x), h)

#@ base/hashing.jl:99-99
codeunits(x::Integer) = IntegerCodeUnits(x)

#@ base/hashing.jl:106-106
utf8units(s::AbstractString) = codeunit(s) <: UInt8 ? codeunits(s) : UTF8Units(s)

#@ base/hashing.jl:147-147
hash_integer(x::Integer, h::UInt) = _hash_integer(x, UInt64(h)) % UInt

#@ base/hashing.jl:165-181
function hash(x::Float64, h::UInt)
    # see comments on trunc and hash(Real, UInt)
    if typemin(Int64) <= x < typemax(Int64)
        xi = fptosi(Int64, x)
        if isequal(xi, x)
            return hash(xi, h)
        end
    elseif typemin(UInt64) <= x < typemax(UInt64)
        xu = fptoui(UInt64, x)
        if isequal(xu, x)
            return hash(xu, h)
        end
    elseif isnan(x)
        return hx_NaN ⊻ h # NaN does not have a stable bit pattern
    end
    return hash(bitcast(UInt64, x), h)
end

#@ base/hashing.jl:183-183
hash(x::Float32, h::UInt) = hash(Float64(x), h)

#@ base/hashing.jl:185-196
function hash(x::Float16, h::UInt)
    # see comments on trunc and hash(Real, UInt)
    if isfinite(x) # all finite Float16 fit in Int64
        xi = fptosi(Int64, x)
        if isequal(xi, x)
            return hash(xi, h)
        end
    elseif isnan(x)
        return hx_NaN ⊻ h # NaN does not have a stable bit pattern
    end
    return hash(bitcast(UInt64, Float64(x)), h)
end
#@@ 053_hashing.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/hashing.jl:199-259
function hash(x::Real, h::UInt)
    # decompose x as num*2^pow/den
    _num, _pow, _den = decompose(x)
    # promote Bool to Int8 for trailing_zeros and widen
    num = _num isa Bool ? Int8(_num) : _num
    den = _den isa Bool ? Int8(_den) : _den

    # handle special values
    num == 0 && den == 0 && return hash(NaN, h)
    num == 0 && return hash(ifelse(den > 0, 0.0, -0.0), h)
    den == 0 && return hash(ifelse(num > 0, Inf, -Inf), h)

    # normalize decomposition: num*2^pow/den with den odd, and num odd once shifted by num_z.
    # num is shifted lazily, so that the generic path below can fold the shift into one operation.
    num_z::Int = trailing_zeros(num)
    den_z::Int = trailing_zeros(den)
    # effective pow for hashing purposes is defined as pow%Int64
    pow::Int64 = _pow%Int64 +% num_z%Int64 -% den_z%Int64
    den >>= den_z
    num_signbit = signbit(num)
    den_signbit = signbit(den)
    x_signbit = num_signbit ⊻ den_signbit
    # The sign is not normalized: num may be unsigned, and negating a BigInt allocates.
    # hash_integer folds the sign in as `seed ⊻= (x < 0)`, so do the same for the sign of den below.
    # If the real can be represented as an Int64, UInt64, or Float64, hash as those types.
    # To be an Integer the denominator must be 1 and the power must be non-negative.
    if den == 1 || den == -1
        num_sig_dig = exponent(num) + 1 - num_z
        # 2^-1074 is the minimum Float64 so if the power is smaller, not a Float64
        if -1074 <= pow
            if 0 <= pow # if pow is non-negative, it is an integer
                # Int64 and UInt64 hash by their 64-bit pattern, so compute the pattern of
                # num*2^pow modulo 2^64. It is exact when the value fits in Int64 or UInt64.
                if pow <= 64 - x_signbit - num_sig_dig
                    unum = (num >> num_z) % UInt64
                    return hash(ifelse(den_signbit, -unum, unum) << Int(pow), h)
                end
            end # typemin(Int64) handled by Float64 case
            # 2^1024 is the maximum Float64 so if the power is greater, not a Float64
            # Float64s have 53 mantissa bits (including implicit bit)
            if pow <= 1024 - num_sig_dig && num_sig_dig <= 53
                fnum = Float64((num >> num_z) % Int64) # exact: abs(num >> num_z) has at most 53 bits here
                return hash(ldexp(ifelse(den_signbit, -fnum, fnum), Int(pow)), h)
            end
        end
    else
        h = hash_integer(den, h ⊻ den_signbit)
    end
    # handle generic rational values
    h = hash_integer(pow, h) ⊻ den_signbit

    # trimming only whole bytes of trailing zeros simplifies greatly
    # some specializations for memory-backed bitintegers
    net_shift = num_z - ((pow > 0) ? Int(pow % 8) : 0)
    h = if net_shift < 0
        hash_integer(widen(num) << (-net_shift), h)
    else
        hash_integer(num >> net_shift, h)
    end
    return h
end

#@ base/hashing.jl:274-278
function hash(x::Expr, h::UInt)
    h = hash(x.head, h ⊻ (UInt === UInt64 ? 0x83c7900696d26dc6 : 0x469d72af))
    # Hint that `x.args::Vector{Any}` is mostly Expr, Symbol, and LineNumberNode.
    hash_shaped(x.args, h ⊻ hash_abstractarray_seed, (Val{Expr}(), Val{Symbol}(), Val{LineNumberNode}()))
end

#@ base/hashing.jl:296-296
hash(x::Symbol) = objectid(x)

#@ base/hashing.jl:298-298
const hashgr_seed = 0xe19bede84d316c06 % UInt

#@ base/hashing.jl:299-299
const hashps_seed = 0xee5c84c1439961a8 % UInt

#@ base/hashing.jl:493-496
@inline function concat_shift(low::UInt64, high::UInt64, shift_bytes::UInt8)
    shift_bits = (shift_bytes * 0x8) & 0x3f
    return (low >> shift_bits) | (high << (0x40 - shift_bits))
end

#@ base/hashing.jl:663-664
hash(data::AbstractString, h::UInt) =
    hash_bytes(utf8units(data), UInt64(h), HASH_SECRET) % UInt

#@ base/hashing.jl:666-668
@assume_effects :total hash(data::String, h::UInt) =
    GC.@preserve data hash_bytes(
        pointer(data), sizeof(data), UInt64(h), HASH_SECRET, Val(sizeof(Int))) % UInt
#@@ 054_div.jl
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
#@@ 055_twiceprecision.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/twiceprecision.jl:22-26
function splitprec(::Type{F}, i::Integer) where {F<:AbstractFloat}
    hi = truncbits(F(i), cld(precision(F), 2))
    ihi = oftype(i, hi)
    hi, F(i - ihi)
end

#@ base/twiceprecision.jl:28-30
function truncmask(x::F, mask) where {F<:IEEEFloat}
    reinterpret(F, mask & reinterpret(uinttype(F), x))
end

#@ base/twiceprecision.jl:31-31
truncmask(x, mask) = x

#@ base/twiceprecision.jl:33-35
function truncbits(x::F, nb) where {F<:IEEEFloat}
    truncmask(x, typemax(uinttype(F)) << nb)
end

#@ base/twiceprecision.jl:36-36
truncbits(x, nb) = x

#@ base/twiceprecision.jl:48-51
function canonicalize2(big, little)
    h = big+little
    h, (big - h) + little
end

#@ base/twiceprecision.jl:83-86
function add12(x::T, y::T) where {T}
    x, y = ifelse(abs(y) > abs(x), (y, x), (x, y))
    canonicalize2(x, y)
end

#@ base/twiceprecision.jl:87-87
add12(x, y) = add12(promote(x, y)...)

#@ base/twiceprecision.jl:114-117
function mul12(x::T, y::T) where {T<:AbstractFloat}
    (h, l) = two_mul(x, y)
    ifelse(!isfinite(h), (h, h), (h, l))
end

#@ base/twiceprecision.jl:118-118
mul12(x::T, y::T) where {T} = (p = x * y; (p, zero(p)))

#@ base/twiceprecision.jl:119-119
mul12(x, y) = mul12(promote(x, y)...)

#@ base/twiceprecision.jl:146-154
function div12(x::T, y::T) where {T<:AbstractFloat}
    # We lose precision if any intermediate calculation results in a subnormal.
    # To prevent this from happening, standardize the values.
    xs, xe = frexp(x)
    ys, ye = frexp(y)
    r = xs / ys
    rh, rl = canonicalize2(r, -fma(r, ys, -xs)/ys)
    ifelse(iszero(r) | !isfinite(r), (r, r), (ldexp(rh, xe-ye), ldexp(rl, xe-ye)))
end

#@ base/twiceprecision.jl:155-155
div12(x::T, y::T) where {T} = (p = x / y; (p, zero(p)))

#@ base/twiceprecision.jl:156-156
div12(x, y) = div12(promote(x, y)...)

#@ base/twiceprecision.jl:241-244
function twiceprecision(val::T, nb::Integer) where {T<:IEEEFloat}
    hi = truncbits(val, nb)
    TwicePrecision{T}(hi, val - hi)
end

#@ base/twiceprecision.jl:252-253
nbitslen(::Type{T}, len, offset) where {T<:IEEEFloat} =
    min(cld(precision(T), 2), nbitslen(len, offset))

#@ base/twiceprecision.jl:256-256
nbitslen(len, offset) = len < 2 ? 0 : top_set_bit(max(offset-1, len-offset) - 1) + 1

#@ base/twiceprecision.jl:342-347
function steprangelen_hp(::Type{Float64}, ref::Tuple{Integer,Integer},
                         step::Tuple{Integer,Integer}, nb::Integer,
                         len::Integer, offset::Integer)
    StepRangeLen(TwicePrecision{Float64}(ref),
                 TwicePrecision{Float64}(step, nb), len, offset)
end

#@ base/twiceprecision.jl:349-353
function steprangelen_hp(::Type{T}, ref::Tuple{Integer,Integer},
                         step::Tuple{Integer,Integer}, nb::Integer,
                         len::Integer, offset::Integer) where {T<:IEEEFloat}
    StepRangeLen{T}(ref[1]/ref[2], step[1]/step[2], len, offset)
end

#@ base/twiceprecision.jl:356-356
const F_or_FF = Union{AbstractFloat, Tuple{AbstractFloat,AbstractFloat}}

#@ base/twiceprecision.jl:357-357
asF64(x::AbstractFloat) = Float64(x)

#@ base/twiceprecision.jl:358-358
asF64(x::Tuple{AbstractFloat,AbstractFloat}) = Float64(x[1]) + Float64(x[2])

#@ base/twiceprecision.jl:360-365
function steprangelen_hp(::Type{Float64}, ref::F_or_FF,
                         step::F_or_FF, nb::Integer,
                         len::Integer, offset::Integer)
    StepRangeLen(TwicePrecision{Float64}(ref...),
                 twiceprecision(TwicePrecision{Float64}(step...), nb), len, offset)
end

#@ base/twiceprecision.jl:367-371
function steprangelen_hp(::Type{T}, ref::F_or_FF,
                         step::F_or_FF, nb::Integer,
                         len::Integer, offset::Integer) where {T<:IEEEFloat}
    StepRangeLen{T}(asF64(ref), asF64(step), len, offset)
end

#@ base/twiceprecision.jl:380-392
function floatrange(::Type{T}, start_n::Integer, step_n::Integer, len::Integer, den::Integer) where T
    len = len + 0 # promote with Int
    if len < 2 || step_n == 0
        return steprangelen_hp(T, (start_n, den), (step_n, den), 0, len, oneunit(len))
    end
    # index of smallest-magnitude value
    L = typeof(len)
    imin = clamp(round(typeof(len), -start_n/step_n+1), oneunit(L), len)
    # Compute smallest-magnitude element to 2x precision
    ref_n = start_n+(imin-1)*step_n  # this shouldn't overflow, so don't check
    nb = nbitslen(T, len, imin)
    steprangelen_hp(T, (ref_n, den), (step_n, den), nb, len, imin)
end
#@@ 056_twiceprecision.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/twiceprecision.jl:394-436
function (:)(start::T, step::T, stop::T) where T<:IEEEFloat
    step == 0 && throw(ArgumentError("range step cannot be zero"))
    # see if the inputs have exact rational approximations (and if so,
    # perform all computations in terms of the rationals)
    step_n, step_d = rat(step)
    if step_d != 0 && T(step_n/step_d) == step
        start_n, start_d = rat(start)
        stop_n, stop_d = rat(stop)
        if start_d != 0 && stop_d != 0 &&
                T(start_n/start_d) == start && T(stop_n/stop_d) == stop
            den = lcm_unchecked(start_d, step_d) # use same denominator for start and step
            m = maxintfloat(T, Int)
            if den != 0 && abs(start*den) <= m && abs(step*den) <= m &&  # will round succeed?
                    rem(den, start_d) == 0 && rem(den, step_d) == 0      # check lcm overflow
                # scale the rationals exactly: start*den can round to a different
                # integer when T has little precision (e.g. Float16)
                start_n *= div(den, start_d)
                step_n *= div(den, step_d)
                len = max(0, Int(div(den*stop_n - stop_d*start_n + step_n*stop_d, step_n*stop_d)))
                # Integer ops could overflow, so check that this makes sense
                if isbetween(start, start + (len-1)*step, stop + step/2) &&
                        !isbetween(start, start + len*step, stop)
                    # Return a 2x precision range
                    return floatrange(T, start_n, step_n, len, den)
                end
            end
        end
    end
    # Fallback, taking start and step literally
    # n.b. we use Int as the default length type for IEEEFloats
    lf = (stop-start)/step
    if lf < 0
        len = 0
    elseif lf == 0
        len = 1
    else
        len = round(Int, lf) + 1
        stop′ = start + (len-1)*step
        # if we've overshot the end, subtract one:
        len -= (start < stop < stop′) + (start > stop > stop′)
    end
    steprangelen_hp(T, start, step, 0, len, 1)
end

#@ base/twiceprecision.jl:441-442
range_start_step_length(a::Real, st::IEEEFloat, len::Integer) =
    range_start_step_length(promote(a, st)..., len)

#@ base/twiceprecision.jl:444-445
range_start_step_length(a::IEEEFloat, st::Real, len::Integer) =
    range_start_step_length(promote(a, st)..., len)

#@ base/twiceprecision.jl:447-448
range_start_step_length(a::IEEEFloat, st::IEEEFloat, len::Integer) =
    range_start_step_length(promote(a, st)..., len)

#@ base/twiceprecision.jl:450-466
function range_start_step_length(a::T, st::T, len::Integer) where T<:IEEEFloat
    len = len + 0 # promote with Int
    start_n, start_d = rat(a)
    step_n, step_d = rat(st)
    if start_d != 0 && step_d != 0 &&
            T(start_n/start_d) == a && T(step_n/step_d) == st
        den = lcm_unchecked(start_d, step_d)
        m = maxintfloat(T, Int)
        if abs(den*a) <= m && abs(den*st) <= m &&
                rem(den, start_d) == 0 && rem(den, step_d) == 0
            start_n *= div(den, start_d)
            step_n *= div(den, step_d)
            return floatrange(T, start_n, step_n, len, den)
        end
    end
    steprangelen_hp(T, a, st, 0, len, 1)
end

#@ base/twiceprecision.jl:468-469
range_step_stop_length(step::Real, stop::IEEEFloat, len::Integer) =
    range_step_stop_length(promote(step, stop)..., len)

#@ base/twiceprecision.jl:471-472
range_step_stop_length(step::IEEEFloat, stop::Real, len::Integer) =
    range_step_stop_length(promote(step, stop)..., len)

#@ base/twiceprecision.jl:474-477
function range_step_stop_length(step::IEEEFloat, stop::IEEEFloat, len::Integer)
    r = range_start_step_length(stop, negate(step), len)
    reverse(r)
end

#@ base/twiceprecision.jl:625-625
sumpair(n::Integer) = iseven(n) ? (n+1, n>>1) : (n, (n+1)>>1)

#@ base/twiceprecision.jl:647-668
function range_start_stop_length(start::T, stop::T, len::Integer) where {T<:IEEEFloat}
    len = len + 0 # promote with Int
    len < 2 && return _linspace1(T, start, stop, len)
    if start == stop
        return steprangelen_hp(T, start, zero(T), 0, len, 1)
    end
    # Attempt to find exact rational approximations
    _, start_d = rat(start)
    _, stop_d = rat(stop)
    if start_d != 0 && stop_d != 0
        den = lcm_unchecked(start_d, stop_d)
        m = maxintfloat(T, Int)
        if den != 0 && abs(den*start) <= m && abs(den*stop) <= m
            start_n = round(Int, den*start)
            stop_n = round(Int, den*stop)
            if T(start_n/den) == start && T(stop_n/den) == stop
                return _linspace(T, start_n, stop_n, len, den)
            end
        end
    end
    _linspace(start, stop, len)
end
#@@ 057_twiceprecision.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/twiceprecision.jl:670-713
function _linspace(start::T, stop::T, len::Integer) where {T<:IEEEFloat}
    len = len + 0 # promote with Int
    (isfinite(start) && isfinite(stop)) || throw(ArgumentError("start and stop must be finite, got $start and $stop"))
    # Find the index that returns the smallest-magnitude element
    Δ, Δfac = stop-start, 1
    if !isfinite(Δ)   # handle overflow for large endpoints
        Δ, Δfac = stop/len - start/len, len
    end
    tmin = -(start/Δ)/Δfac            # t such that (1-t)*start + t*stop == 0
    L = typeof(len)
    lenn1 = len - oneunit(L)
    imin = round(L, tmin*lenn1 + 1) # index approximately corresponding to t
    if 1 < imin < len
        # The smallest-magnitude element is in the interior
        t = (imin - 1)/lenn1
        ref = T((1-t)*start + t*stop)
        step = imin-1 < len-imin ? (ref-start)/(imin-1) : (stop-ref)/(len-imin)
    elseif imin <= 1
        imin = oneunit(L)
        ref = start
        step = (Δ/(lenn1))*Δfac
    else
        imin = len
        ref = stop
        step = (Δ/(lenn1))*Δfac
    end
    if len == 2 && !isfinite(step)
        # For very large endpoints where step overflows, exploit the
        # split-representation to handle the overflow
        return steprangelen_hp(T, start, (-start, stop), 0, len, oneunit(L))
    end
    # 2x calculations to get high precision endpoint matching while also
    # preventing overflow in ref_hi+(i-offset)*step_hi
    m, k = prevfloat(floatmax(T)), max(imin-1, len-imin)
    step_hi_pre = clamp(step, max(-(m+ref)/k, (-m+ref)/k), min((m-ref)/k, (m+ref)/k))
    nb = nbitslen(T, len, imin)
    step_hi = truncbits(step_hi_pre, nb)
    x1_hi, x1_lo = add12((1-imin)*step_hi, ref)
    x2_hi, x2_lo = add12((len-imin)*step_hi, ref)
    a, b = (start - x1_hi) - x1_lo, (stop - x2_hi) - x2_lo
    step_lo = (b - a)/(len - 1)
    ref_lo = a - (1 - imin)*step_lo
    steprangelen_hp(T, (ref, ref_lo), (step_hi, step_lo), 0, len, imin)
end

#@ base/twiceprecision.jl:717-717
_linspace(::Type{T}, start::Integer, stop::Integer, len::Integer) where {T<:IEEEFloat} = _linspace(T, start, stop, len, one(start))

#@ base/twiceprecision.jl:718-734
function _linspace(::Type{T}, start_n::Integer, stop_n::Integer, len::Integer, den::Integer) where T<:IEEEFloat
    len = len + 0 # promote with Int
    len < 2 && return _linspace1(T, start_n/den, stop_n/den, len)
    L = typeof(len)
    start_n == stop_n && return steprangelen_hp(T, (start_n, den), (zero(start_n), den), 0, len, oneunit(L))
    tmin = -start_n/(Float64(stop_n) - Float64(start_n))
    imin = round(typeof(len), tmin*(len-1)+1)
    imin = clamp(imin, oneunit(L), len)
    W = widen(L)
    start_n = W(start_n)
    stop_n = W(stop_n)
    ref_num = W(len-imin) * start_n + W(imin-1) * stop_n
    ref_denom = W(len-1) * den
    ref = (ref_num, ref_denom)
    step_full = (stop_n - start_n, ref_denom)
    steprangelen_hp(T, ref, step_full, nbitslen(T, len, imin), len, imin)
end

#@ base/twiceprecision.jl:737-750
function _linspace1(::Type{T}, start, stop, len::Integer) where T<:IEEEFloat
    len >= 0 || throw(ArgumentError("range($start, stop=$stop, length=$len): negative length"))
    if len <= 1
        len == 1 && (start == stop || throw(ArgumentError("range($start, stop=$stop, length=$len): endpoints differ")))
        # Ensure that first(r)==start and last(r)==stop even for len==0
        # The output type must be consistent with steprangelen_hp
        if T<:Union{Float32,Float16}
            return StepRangeLen{T}(Float64(start), Float64(start) - Float64(stop), len, 1)
        else # T == Float64
            return StepRangeLen(TwicePrecision(start, zero(T)), TwicePrecision(start, -stop), len, 1)
        end
    end
    throw(ArgumentError("should only be called for len < 2, got $len"))
end

#@ base/twiceprecision.jl:757-772
function rat(x)
    y = x
    a = d = 1
    b = c = 0
    m = maxintfloat(narrow(typeof(x)), Int)
    while abs(y) <= m
        f = trunc(Int, y)
        y -= f
        a, c = f*a + c, a
        b, d = f*b + d, b
        max(abs(a), abs(b)) <= convert(Int,m) || return c, d
        oftype(x,a)/oftype(x,b) == x && break
        y = inv(y)
    end
    return a, b
end

#@ base/twiceprecision.jl:775-775
lcm_unchecked(a::T, b::T) where T<:Integer = a * div(b, gcd(a, b))

#@ base/twiceprecision.jl:777-777
narrow(::Type{T}) where {T<:AbstractFloat} = Float64

#@ base/twiceprecision.jl:778-778
narrow(::Type{Float64}) = Float32

#@ base/twiceprecision.jl:779-779
narrow(::Type{Float32}) = Float16

#@ base/twiceprecision.jl:780-780
narrow(::Type{Float16}) = Float16

#@ base/twiceprecision.jl:790-790
isbetween(a, x, b) = a <= x <= b || b <= x <= a
#@@ 058_twiceprecision.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/twiceprecision.jl:794-794
_exp_allowing_twice64(x::Number) = exp(x)

#@ base/twiceprecision.jl:798-806
function _log_twice64_unchecked(x::Float64)
    xu = reinterpret(UInt64, x)
    if xu < (UInt64(1)<<52) # x is subnormal
        xu = reinterpret(UInt64, x * 0x1p52) # normalize x
        xu &= ~sign_mask(Float64)
        xu -%= (UInt64(52) << 52) # mess with the exponent
    end
    TwicePrecision(Math._log_ext(xu)...)
end
#@@ 059_complex.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/complex.jl:88-88
real(x::Real) = x

#@ base/complex.jl:89-89
imag(x::Real) = zero(x)

#@ base/complex.jl:102-102
reim(z) = (real(z), imag(z))

#@ base/complex.jl:120-120
real(T::Type) = typeof(real(zero(T)))

#@ base/complex.jl:121-121
real(::Type{T}) where {T<:Real} = T

#@ base/complex.jl:123-123
real(::Type{Union{}}) = Union{}

#@ base/complex.jl:124-124
real(::Type{Union{}}, slurp...) = throw(MethodError(real, (Union{}, slurp...)))

#@ base/complex.jl:148-148
isreal(x::Real) = true

#@ base/complex.jl:169-169
complex(x::Real) = Complex(x)

#@ base/complex.jl:170-170
complex(x::Real, y::Real) = Complex(x, y)

#@ base/complex.jl:190-190
complex(::Type{T}) where {T<:Real} = Complex{T}

#@ base/complex.jl:192-192
complex(::Type{Union{}}) = Union{}

#@ base/complex.jl:195-195
complex(::Type{Union{}}, slurp...) = throw(MethodError(complex, (Union{}, slurp...)))

#@ base/complex.jl:256-256
const h_imag = 0x32a7a07f3e7cd1f9 % UInt

#@ base/complex.jl:257-257
const hash_0_imag = hash(0, h_imag)

#@ base/complex.jl:303-303
_mulsub(a, b, c) = _mulsub(promote(a, b, c)...)

#@ base/complex.jl:304-304
_mulsub(a::T, b::T, c::T) where {T<:Real} = muladd(a, b, -c)

#@ base/complex.jl:305-305
_muladdz(a, b, c) = _muladdz(promote(a, b, c)...)

#@ base/complex.jl:306-306
_muladdz(a::T, b::T, c::T) where {T<:Real} = a * b

#@ base/complex.jl:426-434
@inline function cdiv(a::Float64, b::Float64, c::Float64, d::Float64)
    if abs(d)<=abs(c)
        p,q = robust_cdiv1(a,b,c,d)
    else
        p,q = robust_cdiv1(b,a,d,c)
        q = -q
    end
    return p,q
end

#@ base/complex.jl:435-440
@noinline function scaling_cdiv(a::Float64, b::Float64, c::Float64, d::Float64, ab::Float64, cd::Float64)
    # this over/underflow functionality is outlined for performance, cf. #29688
    a,b,c,d,s = scaleargs_cdiv(a,b,c,d,ab,cd)
    p,q = cdiv(a,b,c,d)
    return p*s,q*s
end

#@ base/complex.jl:441-461
function scaleargs_cdiv(a::Float64, b::Float64, c::Float64, d::Float64, ab::Float64, cd::Float64)
    ϵ      = eps(Float64)
    halfov = 0.5*floatmax(Float64)
    twounϵ = floatmin(Float64)*2.0/ϵ
    bs     = 2.0/(ϵ*ϵ)

    # scaling
    s = 1.0
    if ab >= halfov
        a*=0.5; b*=0.5; s*=2.0  # scale down a,b
    elseif ab <= twounϵ
        a*=bs;  b*=bs;  s/=bs   # scale up a,b
    end
    if cd >= halfov
        c*=0.5; d*=0.5; s*=0.5  # scale down c,d
    elseif cd <= twounϵ
        c*=bs;  d*=bs;  s*=bs   # scale up c,d
    end

    return a,b,c,d,s
end

#@ base/complex.jl:462-468
@inline function robust_cdiv1(a::Float64, b::Float64, c::Float64, d::Float64)
    r = d/c
    t = 1.0/(c+d*r)
    p = robust_cdiv2(a,b,c,d,r,t)
    q = robust_cdiv2(b,-a,c,d,r,t)
    return p,q
end

#@ base/complex.jl:469-476
function robust_cdiv2(a::Float64, b::Float64, c::Float64, d::Float64, r::Float64, t::Float64)
    if r != 0
        br = b*r
        return (br != 0 ? (a+br)*t : a*t + (b*t)*r)
    else
        return (a + d*(b/c)) * t
    end
end

#@ base/complex.jl:513-519
function robust_cinv(c::Float64, d::Float64)
    r = d/c
    z = muladd(d, r, c)
    p = 1.0/z
    q = -r/z
    return p, q
end

#@ base/complex.jl:521-533
function ssqs(x::T, y::T) where T<:Real
    k::Int = 0
    ρ = x*x + y*y
    if !isfinite(ρ) && (isinf(x) || isinf(y))
        ρ = convert(T, Inf)
    elseif isinf(ρ) || (ρ==0 && (x!=0 || y!=0)) || ρ<nextfloat(zero(T))/(2*eps(T)^2)
        m::T = max(abs(x), abs(y))
        k = m==0 ? 0 : exponent(m)
        xk, yk = ldexp(x,-k), ldexp(y,-k)
        ρ = xk*xk + yk*yk
    end
    ρ, k
end

#@ base/complex.jl:588-588
function cis end

#@ base/complex.jl:589-592
function cis(theta::Real)
    s, c = sincos(theta)
    Complex(c, s)
end

#@ base/complex.jl:619-619
function cispi end

#@ base/complex.jl:620-620
cispi(theta::Real) = Complex(reverse(sincospi(theta))...)
#@@ 060_rational.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/rational.jl:17-17
unsafe_rational(num::T, den::T) where {T<:Integer} = unsafe_rational(T, num, den)

#@ base/rational.jl:18-18
unsafe_rational(num::Integer, den::Integer) = unsafe_rational(promote(num, den)...)

#@ base/rational.jl:20-26
function checked_den(::Type{T}, num::T, den::T) where T<:Integer
    if signbit(den)
        den = checked_neg(den)
        num = checked_neg(num)
    end
    return unsafe_rational(T, num, den)
end

#@ base/rational.jl:27-27
checked_den(num::T, den::T) where T<:Integer = checked_den(T, num, den)

#@ base/rational.jl:28-28
checked_den(num::Integer, den::Integer) = checked_den(promote(num, den)...)

#@ base/rational.jl:30-30
@noinline __throw_rational_argerror_zero(T) = throw(ArgumentError(LazyString("invalid rational: zero(", T, ")//zero(", T, ")")))

#@ base/rational.jl:59-62
function divgcd(x::TX, y::TY)::Tuple{TX, TY} where {TX<:Integer, TY<:Integer}
    g = gcd(uabs(x), uabs(y))
    div(x,g), div(y,g)
end

#@ base/rational.jl:91-91
//(n::Integer,  d::Integer) = Rational(n,d)

#@ base/rational.jl:154-154
//(X::AbstractArray, y::Number) = X .// y

#@ base/rational.jl:236-236
@noinline __throw_negate_unsigned() = throw(OverflowError("cannot negate unsigned number"))

#@ base/rational.jl:256-319
function rationalize(::Type{T}, x::AbstractFloat, tol::Real) where T<:Integer
    tol < 0 && throw(ArgumentError("Tolerance can not be negative. tol=$tol"))
    T<:Unsigned && x < 0 && __throw_negate_unsigned()
    isnan(x) && return T(x)//one(T)
    isinf(x) && return unsafe_rational(x < 0 ? -one(T) : one(T), zero(T))

    p,  q  = (x < 0 ? -one(T) : one(T)), zero(T)
    pp, qq = zero(T), one(T)

    x = abs(x)
    a = trunc(x)
    r = x-a
    y = one(x)
    tolx = oftype(x, tol)
    nt, t, tt = tolx, zero(tolx), tolx

    # compute the successive convergents of the continued fraction
    #  np // nq = (p*a + pp) // (q*a + qq)
    while r > nt
        try
            ia = convert(T,a)
            np = checked_add(checked_mul(ia,p),pp)
            nq = checked_add(checked_mul(ia,q),qq)
            p, pp = np, p
            q, qq = nq, q
        catch e
            isa(e,InexactError) || isa(e,OverflowError) || rethrow()
            (a ≤ 2 || ((-p == p) && (p < 0))) && return p // q
            # find best semiconvergent that fits in T
            ia_p = iszero(p) ? typemax(T) : fld(typemax(T) - abs(pp), abs(p))
            ia_q = iszero(q) ? typemax(T) : fld(typemax(T) - qq, q)
            ia = min(ia_p, ia_q)
            return ia > a/2 ? (ia*p + pp) // (ia*q + qq) : p // q
        end

        # naive approach of using
        #   x = 1/r; a = trunc(x); r = x - a
        # is inexact, so we store x as x/y
        x, y = y, r
        a, r = divrem(x,y)

        # maintain
        # x0 = (p + (-1)^i * r) / q
        t, tt = nt, t
        nt = a*t+tt
    end

    # find optimal semiconvergent
    # smallest a such that x-a*y < a*t+tt
    a_min = cld(x-tt,y+t)
    try
        ia = convert(T,a_min)
        np = checked_add(checked_mul(ia,p),pp)
        nq = checked_add(checked_mul(ia,q),qq)
        return np // nq
    catch e
        isa(e,InexactError) || isa(e,OverflowError) || rethrow()
        (a ≤ 2 || ((-p == p) && (p < 0))) && return p // q
        ia_p = iszero(p) ? typemax(T) : fld(typemax(T) - abs(pp), abs(p))
        ia_q = iszero(q) ? typemax(T) : fld(typemax(T) - qq, q)
        ia = min(ia_p, ia_q)
        return ia > a/2 ? (ia*p + pp) // (ia*q + qq) : p // q
    end
end

#@ base/rational.jl:406-406
@noinline __throw_rational_numerator_typemin(T) = throw(OverflowError(LazyString("rational numerator is typemin(", T, ")")))
#@@ 061_reduce.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/reduce.jl:7-7
abstract type AbstractBroadcasted end

#@ base/reduce.jl:16-16
add_sum(x, y) = x + y

#@ base/reduce.jl:17-17
add_sum(x::Union{Bool,BitIntegerSmall}, y::Union{Bool,BitIntegerSmall}) = Int(x) + Int(y)

#@ base/reduce.jl:18-18
add_sum(x::BitUnsignedSmall, y::BitUnsignedSmall) = UInt(x) + UInt(y)

#@ base/reduce.jl:19-19
add_sum(x::Real, y::Real)::Real = x + y

#@ base/reduce.jl:27-27
mul_prod(x, y) = x * y

#@ base/reduce.jl:28-28
mul_prod(x::BitSignedSmall, y::BitSignedSmall) = Int(x) * Int(y)

#@ base/reduce.jl:29-29
mul_prod(x::BitUnsignedSmall, y::BitUnsignedSmall) = UInt(x) * UInt(y)

#@ base/reduce.jl:30-30
mul_prod(x::Real, y::Real)::Real = x * y

#@ base/reduce.jl:32-32
and_all(x, y) = (x && y)::Bool

#@ base/reduce.jl:33-33
or_any(x, y) = (x || y)::Bool

#@ base/reduce.jl:35-35
and_all(x::Bool, y::Bool) = (x & y)::Bool

#@ base/reduce.jl:36-36
or_any(x::Bool, y::Bool) = (x | y)::Bool

#@ base/reduce.jl:40-43
function mapfoldl_impl(f::F, op::OP, nt, itr) where {F,OP}
    op′, itr′ = _xfadjoint(BottomRF(op), Generator(f, itr))
    return foldl_impl(op′, nt, itr′)
end

#@ base/reduce.jl:45-49
function foldl_impl(op::OP, nt, itr) where {OP}
    v = _foldl_impl(op, nt, itr)
    v isa _InitialValue && return reduce_empty_iter(op, itr)
    return v
end

#@ base/reduce.jl:51-63
function _foldl_impl(op::OP, init, itr) where {OP}
    # Unroll the loop once to check if the iterator is empty.
    # If init is known, the call to op may be evaluated at compile time
    y = iterate(itr)
    y === nothing && return init
    v = op(init, y[1])
    # Using a for loop is more performant than a while loop (see #56492)
    # This unrolls the loop a second time before entering the body
    for x in Iterators.rest(itr, y[2])
        v = op(v, x)
    end
    return v
end

#@ base/reduce.jl:70-70
struct _InitialValue end

#@ base/reduce.jl:146-149
function _xfadjoint(op, itr)
    itr′, wrap = _xfadjoint_unwrap(itr)
    wrap(op), itr′
end

#@ base/reduce.jl:151-151
_xfadjoint_unwrap(itr) = itr, identity

#@ base/reduce.jl:200-203
function mapfoldr_impl(f, op, nt, itr)
    op′, itr′ = _xfadjoint(BottomRF(FlipArgs(op)), Generator(f, _reverse_iter(itr)))
    return foldl_impl(op′, nt, itr′)
end

#@ base/reduce.jl:206-206
_reverse_iter(itr) = Iterators.reverse(itr)

#@ base/reduce.jl:311-311
pairwise_blocksize(f, op) = 1024

#@ base/reduce.jl:314-314
pairwise_blocksize(::typeof(abs2), ::typeof(+)) = 4096

#@ base/reduce.jl:318-318
_empty_reduce_error() = throw(ArgumentError("reducing over an empty collection is not allowed; consider supplying `init` to the reducer"))

#@ base/reduce.jl:319-319
reduce_empty(f, T) = _empty_reduce_error()

#@ base/reduce.jl:320-320
mapreduce_empty(f, op, T) = _empty_reduce_error()

#@ base/reduce.jl:321-321
reduce_empty(f, ::Type{Union{}}, splat...) = _empty_reduce_error()

#@ base/reduce.jl:322-322
mapreduce_empty(f, op, ::Type{Union{}}, splat...) = _empty_reduce_error()

#@ base/reduce.jl:342-342
reduce_empty(::typeof(+), ::Type{T}) where {T} = zero(T)

#@ base/reduce.jl:343-343
reduce_empty(::typeof(+), ::Type{Bool}) = zero(Int)

#@ base/reduce.jl:344-344
reduce_empty(::typeof(*), ::Type{T}) where {T} = one(T)

#@ base/reduce.jl:345-345
reduce_empty(::typeof(*), ::Type{<:AbstractChar}) = ""

#@ base/reduce.jl:346-346
reduce_empty(::typeof(&), ::Type{Bool}) = true

#@ base/reduce.jl:347-347
reduce_empty(::typeof(|), ::Type{Bool}) = false

#@ base/reduce.jl:348-348
reduce_empty(::typeof(and_all), ::Type{T}) where {T} = true

#@ base/reduce.jl:349-349
reduce_empty(::typeof(or_any), ::Type{T}) where {T} = false

#@ base/reduce.jl:351-351
reduce_empty(::typeof(add_sum), ::Type{T}) where {T} = reduce_empty(+, T)

#@ base/reduce.jl:352-352
reduce_empty(::typeof(add_sum), ::Type{T}) where {T<:BitSignedSmall}  = zero(Int)

#@ base/reduce.jl:353-353
reduce_empty(::typeof(add_sum), ::Type{T}) where {T<:BitUnsignedSmall} = zero(UInt)

#@ base/reduce.jl:354-354
reduce_empty(::typeof(mul_prod), ::Type{T}) where {T} = reduce_empty(*, T)

#@ base/reduce.jl:355-355
reduce_empty(::typeof(mul_prod), ::Type{T}) where {T<:BitSignedSmall}  = one(Int)

#@ base/reduce.jl:356-356
reduce_empty(::typeof(mul_prod), ::Type{T}) where {T<:BitUnsignedSmall} = one(UInt)

#@ base/reduce.jl:371-371
mapreduce_empty(::typeof(identity), op, T) = reduce_empty(op, T)

#@ base/reduce.jl:372-372
mapreduce_empty(::typeof(abs), op, T)      = abs(reduce_empty(op, T))

#@ base/reduce.jl:373-373
mapreduce_empty(::typeof(abs2), op, T)     = abs2(reduce_empty(op, T))

#@ base/reduce.jl:375-375
mapreduce_empty(f::typeof(abs),  ::typeof(max), T) = abs(zero(T))

#@ base/reduce.jl:376-376
mapreduce_empty(f::typeof(abs2), ::typeof(max), T) = abs2(zero(T))
#@@ 062_reduce.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/reduce.jl:379-380
mapreduce_empty_iter(f::F, op::F2, itr, ItrEltype) where {F,F2} =
    reduce_empty_iter(MappingRF(f, op), itr, ItrEltype)

#@ base/reduce.jl:382-382
@inline reduce_empty_iter(op, itr) = reduce_empty_iter(op, itr, IteratorEltype(itr))

#@ base/reduce.jl:384-384
@inline reduce_empty_iter(op, itr, ::HasEltype) = reduce_empty(op, eltype(itr))

#@ base/reduce.jl:393-395
reduce_empty_iter(op, itr, ::EltypeUnknown) = throw(ArgumentError("""
    reducing over an empty collection of unknown element type is not allowed.
    You may be able to prevent this error by supplying an `init` value to the reducer."""))

#@ base/reduce.jl:411-411
reduce_first(op, x) = x

#@ base/reduce.jl:412-412
reduce_first(::typeof(+), x::Bool) = Int(x)

#@ base/reduce.jl:413-413
reduce_first(::typeof(*), x::AbstractChar) = string(x)

#@ base/reduce.jl:415-415
reduce_first(::typeof(add_sum), x) = reduce_first(+, x)

#@ base/reduce.jl:416-416
reduce_first(::typeof(add_sum), x::BitSignedSmall)   = Int(x)

#@ base/reduce.jl:417-417
reduce_first(::typeof(add_sum), x::BitUnsignedSmall) = UInt(x)

#@ base/reduce.jl:418-418
reduce_first(::typeof(mul_prod), x) = reduce_first(*, x)

#@ base/reduce.jl:419-419
reduce_first(::typeof(mul_prod), x::BitSignedSmall)   = Int(x)

#@ base/reduce.jl:420-420
reduce_first(::typeof(mul_prod), x::BitUnsignedSmall) = UInt(x)

#@ base/reduce.jl:421-421
reduce_first(::typeof(vcat), x) = vcat(x)

#@ base/reduce.jl:435-435
mapreduce_first(f, op, x) = reduce_first(op, f(x))

#@ base/reduce.jl:462-462
mapreduce(f, op, a::Number) = mapreduce_first(f, op, a)

#@ base/reduce.jl:503-503
reduce(op, a::Number) = a  # Do we want this?

#@ base/reduce.jl:819-819
@inline _extrema_rf((min1, max1), (min2, max2)) = (min(min1, min2), max(max1, max2))

#@ base/reduce.jl:854-854
findmax(f, domain) = _findmax(f, domain, :)

#@ base/reduce.jl:856-856
_rf_findmax((fm, im), (fx, ix)) = isless(fm, fx) ? (fx, ix) : (fm, im)

#@ base/reduce.jl:883-883
findmax(itr) = _findmax(itr, :)

#@ base/reduce.jl:884-884
_findmax(a, ::Colon) = findmax(identity, a)

#@ base/reduce.jl:920-920
findmin(f, domain) = _findmin(f, domain, :)

#@ base/reduce.jl:922-922
_rf_findmin((fm, im), (fx, ix)) = isgreater(fm, fx) ? (fx, ix) : (fm, im)

#@ base/reduce.jl:949-949
findmin(itr) = _findmin(itr, :)

#@ base/reduce.jl:950-950
_findmin(a, ::Colon) = findmin(identity, a)

#@ base/reduce.jl:1005-1005
argmax(itr) = findmax(itr)[2]

#@ base/reduce.jl:1063-1063
argmin(itr) = findmin(itr)[2]

#@ base/reduce.jl:1098-1098
_simple_count(pred, itr, init) = sum(_bool(pred), itr; init)
#@@ 063_some.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/some.jl:17-17
nonnothingtype(@nospecialize(T::Type)) = typesplit(T, Nothing)

#@ base/some.jl:18-18
promote_rule(T::Type{Nothing}, S::Type) = Union{S, Nothing}

#@ base/some.jl:19-25
function promote_rule(T::Type{>:Nothing}, S::Type)
    R = nonnothingtype(T)
    R >: T && return Any
    T = R
    R = promote_type(T, S)
    return Union{R, Nothing}
end

#@ base/some.jl:27-32
function nonnothingtype_checked(T::Type)
    R = nonnothingtype(T)
    R >: T && error("could not compute non-nothing type")
    R <: Union{} && error("cannot convert a value to nothing for assignment")
    return R
end

#@ base/some.jl:34-34
convert(::Type{T}, x::T) where {T>:Nothing} = x

#@ base/some.jl:35-35
convert(::Type{T}, x) where {T>:Nothing} = convert(nonnothingtype_checked(T), x)

#@ base/some.jl:54-54
notnothing(x::Any) = x

#@ base/some.jl:55-55
notnothing(::Nothing) = throw(ArgumentError("nothing passed to notnothing"))

#@ base/some.jl:97-97
function something end

#@ base/some.jl:99-99
something() = throw(ArgumentError("No value arguments present"))

#@ base/some.jl:100-100
something(x::Nothing, y...) = something(y...)

#@ base/some.jl:102-102
something(x::Any, y...) = x

#@ base/some.jl:171-171
const hash_some_seed = UInt == UInt64 ? 0xde5c997007a4ca3a : 0x78c29c09
#@@ 064_intfuncs.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/intfuncs.jl:44-51
function gcd(a::T, b::T) where T<:Integer
    while b != 0
        t = b
        b = rem(a, b)
        a = t
    end
    checked_abs(a)
end

#@ base/intfuncs.jl:53-64
function gcd(a::T, b::T) where T<:BitInteger
    a == 0 && return Base.checked_abs(b)
    b == 0 && return Base.checked_abs(a)
    if a isa Signed && a == typemin(T)
        if a == b
            Base.__throw_gcd_overflow(a, b)
        else
            a, b = b, a
        end
    end
    return _gcd(a, b)
end

#@ base/intfuncs.jl:65-66
@noinline __throw_gcd_overflow(a, b) =
    throw(OverflowError(LazyString("gcd(", a, ", ", b, ") overflows")))

#@ base/intfuncs.jl:68-71
function absdiff(x::T,y::T) where {T<:Unsigned}
    d = max(x,y) - min(x,y)
    d, d
end

#@ base/intfuncs.jl:72-75
function absdiff(x::T,y::T) where {T<:Signed}
    d = x - y
    abs(d), d
end

#@ base/intfuncs.jl:80-95
@assume_effects :terminates_locally function _gcd(ain::T, bin::T) where T<:BitInteger
    zb = trailing_zeros(bin)
    za = trailing_zeros(ain)
    a = abs(ain)
    b = abs(bin >> zb)
    k = min(za, zb)
    while a != 0
        a >>= za
        absd, diff = absdiff(a, b)
        za = trailing_zeros(diff)
        b = min(a, b)
        a = absd
    end
    r = b << k
    return r % T
end

#@ base/intfuncs.jl:136-144
function lcm(a::T, b::T) where T<:Integer
    # explicit a==0 test is to handle case of lcm(0, 0) correctly
    # explicit b==0 test is to handle case of lcm(typemin(T),0) correctly
    if a == 0 || b == 0
        return zero(a)
    else
        return checked_abs(checked_mul(a, div(b, gcd(b,a))))
    end
end

#@ base/intfuncs.jl:146-150
function _promote_mixed_signs(a::Signed, b::Unsigned)
    # handle the case a == typemin(typeof(a)) if R != typeof(a)
    R = promote_typeof(a, b)
    promote(abs(a % signed(R)), b)
end

#@ base/intfuncs.jl:152-152
gcd(a::Integer) = checked_abs(a)

#@ base/intfuncs.jl:155-155
gcd(a::Unsigned, b::Signed) = gcd(b, a)

#@ base/intfuncs.jl:156-156
gcd(a::Signed, b::Unsigned) = gcd(_promote_mixed_signs(a, b)...)

#@ base/intfuncs.jl:157-157
lcm(a::Unsigned, b::Signed) = lcm(promote(a, abs(b))...)

#@ base/intfuncs.jl:158-158
lcm(a::Signed, b::Unsigned) = lcm(_promote_mixed_signs(a, b)...)

#@ base/intfuncs.jl:159-159
gcd(a::Real, b::Real) = gcd(promote(a,b)...)

#@ base/intfuncs.jl:160-160
lcm(a::Real, b::Real) = lcm(promote(a,b)...)

#@ base/intfuncs.jl:161-161
gcd(a::Real, b::Real, c::Real...) = gcd(a, gcd(b, c...))

#@ base/intfuncs.jl:162-162
lcm(a::Real, b::Real, c::Real...) = lcm(a, lcm(b, c...))

#@ base/intfuncs.jl:163-163
gcd(a::T, b::T) where T<:Real = throw(MethodError(gcd, (a,b)))

#@ base/intfuncs.jl:164-164
lcm(a::T, b::T) where T<:Real = throw(MethodError(lcm, (a,b)))

#@ base/intfuncs.jl:189-189
_gcdx_update(s0::T, q::T, s1::T) where {T<:Unsigned} = s0 -% q *% s1

#@ base/intfuncs.jl:190-190
_gcdx_update(s0, q, s1) = s0 - q*s1

#@ base/intfuncs.jl:235-260
Base.@assume_effects :terminates_locally function gcdx(a::T, b::T) where {T<:Integer}
    if iszero(a) && iszero(b)
        return (zero(T), zero(T), zero(T))
    elseif isone(abs(b))
        # handles (typemin(::Signed), -1)
        return (one(T), zero(T), b)
    elseif isone(abs(a))
        return (one(T), a, zero(T))
    end
    # a0, b0 = a, b
    s0, s1 = oneunit(T), zero(T)
    t0, t1 = s1, s0
    # The loop invariant is: s0*a0 + t0*b0 == a && s1*a0 + t1*b0 == b
    while !iszero(b)
        q, r = divrem(a, b)
        a, b = b, r
        s0, s1 = s1, _gcdx_update(s0, q, s1)
        t0, t1 = t1, _gcdx_update(t0, q, t1)
    end
    # for cases like abs(Int8(-128))
    if isnegative(a) && isnegative(abs(a))
        throw(DomainError((a, b), LazyString("gcd not representable in ", T)))
    else
        return isnegative(a) ? (abs(a), -s0, -t0) : (a, s0, t0)
    end
end

#@ base/intfuncs.jl:261-261
gcdx(a::Real, b::Real) = gcdx(promote(a,b)...)

#@ base/intfuncs.jl:262-262
gcdx(a::T, b::T) where T<:Real = throw(MethodError(gcdx, (a,b)))

#@ base/intfuncs.jl:263-263
gcdx(a::Real) = (gcd(a), signbit(a) ? -one(a) : one(a))

#@ base/intfuncs.jl:264-274
function gcdx(a::Real, b::Real, cs::Real...)
    # a solution to the 3-arg `gcdx(a,b,c)` problem, `u*a + v*b + w*c = gcd(a,b,c)`, can be
    # obtained from the 2-arg problem in three steps:
    #   1. `gcdx(a,b)`: solve `i*a + j*b = d′ = gcd(a,b)` for `(i,j)`
    #   2. `gcdx(d′,c)`: solve `x*gcd(a,b) + yc = gcd(gcd(a,b),c) = gcd(a,b,c)` for `(x,y)`
    #   3. return `d = gcd(a,b,c)`, `u = i*x`, `v = j*x`, and `w = y`
    # the N-arg solution proceeds similarly by recursion
    d, i, j = gcdx(a, b)
    d′, x, ys... = gcdx(d, cs...)
    return d′, i*x, j*x, ys...
end
#@@ 065_intfuncs.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/intfuncs.jl:276-281
function gcdx(a::Signed, b::Unsigned)
    R = promote_typeof(a, b)
    d, u, v = gcdx(promote(abs(a % signed(R)), b)...)
    flip_typemin = isnegative(a) & (R <: Signed)
    d, flipsign(u, a -% oftype(a, flip_typemin)), v
end

#@ base/intfuncs.jl:282-285
function gcdx(a::Unsigned, b::Signed)
    d, v, u = gcdx(b, a)
    d, u, v
end

#@ base/intfuncs.jl:308-335
function invmod(n::Integer, m::Integer)
    # The postcondition is: mod(widemul(result, n), m) == mod(one(T), m) && iszero(div(result, m))
    iszero(m) && throw(DomainError(m, "`m` must not be 0."))
    R = promote_typeof(n, m)
    if R <: Signed
        x = _bezout_coef(n, m)
        return mod(x, m)
    else
        S = signed(R)
        if !hastypemax(S) || (n <= typemax(S)) && (m <= typemax(S))
            x = _bezout_coef(n % S, m % S)

            # this branch is only hit if R <: Unsigned, so we don't have
            # to worry about abs(typemin(::Signed)) overflow. If `m` is
            # signed then `x` must be unsigned, and thus never negative
            isnegative(x) && (x += abs(m))
            return mod(x % R, m)
        else
            # since gcdx only promises bezout w.r.t overflow for unsigned ints,
            # we have to widen to a signed type
            W = widen(S)
            x = _bezout_coef(n % W, m % W)
            t = mod(x, m % W)
            isnegative(m) && (t -= m)
            return mod(t % R, m)
        end
    end
end

#@ base/intfuncs.jl:337-341
function _bezout_coef(n, m)
    g, x, _ = gcdx(n, m)
    g != 1 && throw(DomainError((n, m), LazyString("Greatest common divisor is ", g, ".")))
    return x
end

#@ base/intfuncs.jl:370-370
invmod(n::Integer, ::Type{T}) where {T<:BitInteger} = invmod(n % T)

#@ base/intfuncs.jl:371-371
invmod(n, ::Type{Union{}}, slurp...) = throw(MethodError(invmod, (n, Union{}, slurp...)))

#@ base/intfuncs.jl:373-382
function invmod(n::T) where {T<:BitInteger}
    isodd(n) || throw(DomainError(n, "Argument must be odd."))
    x = (3 *% n ⊻ 2) % T
    y = (one(T) -% n *% x) % T
    for _ = 1:trailing_zeros(2*sizeof(T))
        x = x *% (y +% one(T))
        y = y *% y
    end
    return x
end

#@ base/intfuncs.jl:385-387
@noinline throw_domerr_powbysq(::Any, p) = throw(DomainError(p, LazyString(
    "Cannot raise an integer x to a negative power ", p, ".",
    "\nConvert input to float.")))

#@ base/intfuncs.jl:388-392
@noinline throw_domerr_powbysq(::Integer, p) = throw(DomainError(p, LazyString(
    "Cannot raise an integer x to a negative power ", p, ".",
    "\nMake x or ", p, " a float by adding a zero decimal ",
    "(e.g., 2.0^", p, " or 2^", float(p), " instead of 2^", p, ") ",
    "or write 1/x^", -p, ", float(x)^", p, ", x^float(", p, ") or (x//1)^", p, ".")))

#@ base/intfuncs.jl:393-397
@noinline throw_domerr_powbysq(::AbstractMatrix, p) = throw(DomainError(p, LazyString(
    "Cannot raise an integer matrix x to a negative power ", p, ".",
    "\nMake x a float matrix by adding a zero decimal ",
    "(e.g., [2.0 1.0;1.0 0.0]^", p, " instead of [2 1;1 0]^", p, ") ",
    "or write float(x)^", p, " or Rational.(x)^", p, ".")))

#@ base/intfuncs.jl:444-444
power_by_squaring(x::Bool, p::Unsigned) = ((p==0) | x)

#@ base/intfuncs.jl:445-448
function power_by_squaring(x::Bool, p::Integer)
    p < 0 && !x && throw_domerr_powbysq(x, p)
    return (p==0) | x
end

#@ base/intfuncs.jl:450-450
^(x::T, p::T) where {T<:Integer} = power_by_squaring(x,p)

#@ base/intfuncs.jl:451-451
^(x::Number, p::Integer)  = power_by_squaring(x,p)

#@ base/intfuncs.jl:460-460
@inline literal_pow(f, x, ::Val{p}) where {p} = f(x,p)

#@ base/intfuncs.jl:464-464
const HWReal = Union{Int8,Int16,Int32,Int64,UInt8,UInt16,UInt32,UInt64,Float16,Float32,Float64}

#@ base/intfuncs.jl:478-478
@inline literal_pow(::typeof(^), x::AbstractFloat, ::Val{p}) where {p} = x^p

#@ base/intfuncs.jl:483-493
@inline function literal_pow(f::typeof(^), x, ::Val{p}) where {p}
    if p < 0
        if x isa BitInteger64
            f(Float64(x), p) # inv would cause rounding, while Float64^Integer is able to compensate the inverse
        else
            f(inv(x), -p)
        end
    else
        f(x, p)
    end
end
#@@ 066_intfuncs.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/intfuncs.jl:524-579
function powermod(x::Integer, p::Integer, m::T) where T<:Integer
    p == 0 && return mod(one(m),m)
    # When the concrete type of p is signed and has the lowest value,
    # `p < 0 && p == -p` is equivalent to `p == typemin(typeof(p))` for 2's complement representation.
    # but will work for integer types like `BigInt` that don't have `typemin` defined
    # It needs special handling otherwise will cause overflow problem.
    if p < 0
        if p == -p
            imod = invmod(x, m)
            rhalf = powermod(imod, -(p÷2), m)
            r::T = mod(widemul(rhalf, rhalf), m)
            isodd(p) && (r = mod(widemul(r, imod), m))
            #else odd
            return r
        else
            return powermod(invmod(x, m), -p, m)
        end
    end
    (m == 1 || m == -1) && return zero(m)

    mm = uabs(m)
    rr = one(mm)
    bb = oftype(mm, mod(x, mm))

    # legal && profitable
    if _powermod_mi_legal(mm) && (p > 2sizeof(mm))
        if bb == 0
            rr = zero(mm)
        else
            mis = MultiplicativeInverses.multiplicativeinverse(mm)
            Base.@assume_effects :terminates_locally while true
                if (p & 1) != 0
                    rr = mod(rr * bb, mis)
                end
                p >>= 1
                p == 0 && break
                bb = mod(bb * bb, mis)
            end
        end
    else
        if bb == 0
            rr = zero(mm)
        else
            Base.@assume_effects :terminates_locally while true
                if (p & 1) != 0
                    rr = oftype(mm, mod(widemul(rr, bb), mm))
                end
                p >>= 1
                p == 0 && break
                bb = oftype(mm, mod(widemul(bb, bb), mm))
            end
        end
    end
    r = oftype(m, rr)
    return (iszero(r) || (m > 0)) ? r : r + m
end

#@ base/intfuncs.jl:581-581
_powermod_mi_legal(::Integer) = false

#@ base/intfuncs.jl:582-584
function _powermod_mi_legal(mm::T) where {T<:Unsigned}
    return Base.hastypemax(T) && (mm <= (typemax(T) >> (sizeof(T) << 2)))
end

#@ base/intfuncs.jl:587-587
powermod(x::Integer, p::Integer, m::Union{Int128,UInt128}) = oftype(m, powermod(x, p, big(m)))

#@ base/intfuncs.jl:589-589
_nextpow2(x::Unsigned) = oneunit(x)<<(top_set_bit(x-oneunit(x)))

#@ base/intfuncs.jl:590-590
_nextpow2(x::Integer) = reinterpret(typeof(x),x < 0 ? -_nextpow2(unsigned(-x)) : _nextpow2(unsigned(x)))

#@ base/intfuncs.jl:591-591
_prevpow2(x::Unsigned) = one(x) << unsigned(top_set_bit(x)-1)

#@ base/intfuncs.jl:592-592
_prevpow2(x::Integer) = reinterpret(typeof(x),x < 0 ? -_prevpow2(unsigned(-x)) : _prevpow2(unsigned(x)))

#@ base/intfuncs.jl:622-622
ispow2(x::Number) = isreal(x) && ispow2(real(x))

#@ base/intfuncs.jl:624-624
ispow2(x::Integer) = x > 0 && count_ones(x) == 1

#@ base/intfuncs.jl:649-669
function nextpow(a::Real, x::Real)
    x <= 0 && throw(DomainError(x, "`x` must be positive."))
    # Special case fast path for x::Integer, a == 2.
    # This is a very common case. Constant prop will make sure that a call site
    # specified as `nextpow(2, x)` will get this special case inlined.
    a == 2 && isa(x, Integer) && return _nextpow2(x)
    a <= 1 && throw(DomainError(a, "`a` must be greater than 1."))
    x <= 1 && return one(a)
    n = ceil(Integer,log(a, x))
    # round-off error of log can go either direction, so need some checks
    p = a^(n-1)
    hastypemax(typeof(p)) && x > typemax(p) &&
        throw(DomainError(x,"argument is beyond the range of type of the base"))
    p >= x && return p
    wp = a^n
    wp > p || throw(OverflowError("result is beyond the range of type of the base"))
    wp >= x && return wp
    wwp = a^(n+1)
    wwp > wp || throw(OverflowError("result is beyond the range of type of the base"))
    return wwp
end

#@ base/intfuncs.jl:694-713
function prevpow(a::T, x::Real) where T <: Real
    x < 1 && throw(DomainError(x, "`x` must be ≥ 1."))
    # See comment in nextpow() for a == special case.
    a == 2 && isa(x, Integer) && return _prevpow2(x)
    a <= 1 && throw(DomainError(a, "`a` must be greater than 1."))
    n = floor(Integer,log(a, x))
    # round-off error of log can go either direction, so need some checks
    p = a^n
    hastypemax(typeof(p)) && x > typemax(p) &&
        throw(DomainError(x,"argument is beyond the range of type of the base"))
    if a isa Integer
        wp, overflow = mul_with_overflow(promote(a, p)...)
        wp <= x && !overflow && return wp
    else
        wp = a^(n+1)
        wp <= x && return wp
    end
    p <= x && return p
    return a^(n-1)
end
#@@ 067_intfuncs.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/intfuncs.jl:730-737
function bit_ndigits0z(x::UInt128)
    n = 0
    while x > 0x8ac7230489e80000 # 10e18
        x = div(x,0x8ac7230489e80000)
        n += 19
    end
    return n + ndigits0z(UInt64(x))
end

#@ base/intfuncs.jl:739-739
ndigits0z(x::BitSigned) = bit_ndigits0z(unsigned(abs(x)))

#@ base/intfuncs.jl:740-740
ndigits0z(x::BitUnsigned) = bit_ndigits0z(x)

#@ base/intfuncs.jl:741-741
ndigits0z(x::Integer) = ndigits0zpb(x, 10)

#@ base/intfuncs.jl:746-758
function ndigits0znb(x::Integer, b::Integer)
    d = 0
    if x isa Unsigned
        d += (x != 0)::Bool
        x = -signed(fld(x, -b))
    end
    # precondition: b < -1 && !(typeof(x) <: Unsigned)
    while x != 0
        x = cld(x,b)
        d += 1
    end
    return d
end

#@ base/intfuncs.jl:761-761
ndigits0znb(x::Bool, b::Integer) = x % Int

#@ base/intfuncs.jl:764-796
function ndigits0zpb(x::Integer, b::Integer)
    @constprop :aggressive
    # precondition: b > 1
    x == 0 && return 0
    b = Int(b)
    x = abs(x)
    if x isa Base.BitInteger
        x = unsigned(x)::Unsigned
        b == 2  && return top_set_bit(x)
        b == 8  && return (top_set_bit(x) + 2) ÷ 3
        b == 16 && return sizeof(x)<<1 - leading_zeros(x)>>2
        b == 10 && return bit_ndigits0z(x)
        if ispow2(b)
            dv, rm = divrem(top_set_bit(x), trailing_zeros(b))
            return iszero(rm) ? dv : dv + 1
        end
    end

    d = 0
    while x > typemax(Int)
        x = div(x,b)
        d += 1
    end
    x = div(x,b)
    d += 1

    m = 1
    while m <= x
        m *= b
        d += 1
    end
    return d
end

#@ base/intfuncs.jl:798-798
ndigits0zpb(x::Bool, b::Integer) = x % Int

#@ base/intfuncs.jl:829-838
function ndigits0z(x::Integer, b::Integer)
    @constprop :aggressive
    if b < -1
        ndigits0znb(x, b)
    elseif b > 1
        ndigits0zpb(x, b)
    else
        throw(DomainError(b, "The base must not be in `[-1, 0, 1]`."))
    end
end

#@ base/intfuncs.jl:842-842
top_set_bit(x::Integer) = iszero(x) ? 0 : exponent(x) + 1

#@ base/intfuncs.jl:878-903
function bin(x::Unsigned, pad::Int, neg::Bool)
    m = top_set_bit(x)
    n = neg + max(pad, m)
    str = _string_n(n)
    GC.@preserve str begin
        p = pointer(str)
        i = n
        while i >= 4
            b = UInt32((x % UInt8)::UInt8)
            d = 0x30303030 +% ((b *% 0x08040201) >> 0x3) & 0x01010101
            unsafe_store!(p, (d >> 0x00) % UInt8, i-3)
            unsafe_store!(p, (d >> 0x08) % UInt8, i-2)
            unsafe_store!(p, (d >> 0x10) % UInt8, i-1)
            unsafe_store!(p, (d >> 0x18) % UInt8, i)
            x >>= 0x4
            i -= 4
        end
        while i > neg
            unsafe_store!(p, 0x30 + ((x % UInt8)::UInt8 & 0x1), i)
            x >>= 0x1
            i -= 1
        end
        neg && unsafe_store!(p, 0x2d, 1) # UInt8('-')
    end
    return str
end

#@ base/intfuncs.jl:905-920
function oct(x::Unsigned, pad::Int, neg::Bool)
    m = div(top_set_bit(x) + 2, 3)
    n = neg + max(pad, m)
    str = _string_n(n)
    GC.@preserve str begin
        p = pointer(str)
        i = n
        while i > neg
            unsafe_store!(p, 0x30 + ((x % UInt8)::UInt8 & 0x7), i)
            x >>= 0x3
            i -= 1
        end
        neg && unsafe_store!(p, 0x2d, 1) # UInt8('-')
    end
    return str
end

#@ base/intfuncs.jl:938-952
function append_c_digits(olength::Int, digits::Unsigned, buf, pos::Int)
    i = olength
    while i >= 2
        d, c = divrem(digits, 0x64)
        digits = oftype(digits, d)
        @inbounds d100 = _dec_d100[(c % Int)::Int + 1]
        @inbounds buf[pos + i - 2] = d100 % UInt8
        @inbounds buf[pos + i - 1] = (d100 >> 0x8) % UInt8
        i -= 2
    end
    if i == 1
        @inbounds buf[pos] = UInt8('0') + rem(digits, 0xa) % UInt8
    end
    return pos + olength
end

#@ base/intfuncs.jl:954-963
function append_nine_digits(digits::Unsigned, buf, pos::Int)
    if digits == 0
        for _ = 1:9
            @inbounds buf[pos] = UInt8('0')
            pos += 1
        end
        return pos
    end
    return @inline append_c_digits(9, digits, buf, pos) # force loop-unrolling on the length
end
#@@ 068_intfuncs.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/intfuncs.jl:965-980
function append_c_digits_fast(olength::Int, digits::Unsigned, buf, pos::Int)
    i = olength
    # n.b. olength may be larger than required to print all of `digits` (and will be padded
    # with zeros), but the printed number will be undefined if it is smaller, and may include
    # bits of both the high and low bytes.
    maxpow10 = 0x3b9aca00 # 10e9 as UInt32
    while i > 9 && digits > typemax(UInt)
        # do everything in cheap math chunks, using the processor's native math size
        d, c = divrem(digits, maxpow10)
        digits = oftype(digits, d)
        append_nine_digits(c % UInt32, buf, pos + i - 9)
        i -= 9
    end
    append_c_digits(i, digits % UInt, buf, pos)
    return pos + olength
end

#@ base/intfuncs.jl:983-1018
function dec(x::Unsigned, pad::Int, neg::Bool)
    n = neg + ndigits(x, pad=pad)
    str = _string_n(n)
    GC.@preserve str begin
        p = pointer(str)
        i = n
        while i > 9 && x > typemax(UInt)
            d, r = divrem(x, 0x3b9aca00) # 10^9
            x = oftype(x, d)
            r32 = r % UInt32
            for j in 0:3
                q, s = divrem(r32, 0x64)
                r32 = q
                v = @inbounds _dec_d100[1 + (s % Int)]
                unsafe_store!(p, (v >> 8) % UInt8, i - 2*j)
                unsafe_store!(p, v % UInt8, i - 2*j - 1)
            end
            unsafe_store!(p, 0x30 + (r32 % UInt8), i - 8)
            i -= 9
        end
        y = x % UInt
        while i >= 2
            d, r = divrem(y, 0x64)
            y = d
            v = @inbounds _dec_d100[1 + (r % Int)]
            unsafe_store!(p, (v >> 8) % UInt8, i)
            unsafe_store!(p, v % UInt8, i - 1)
            i -= 2
        end
        if i > neg
            unsafe_store!(p, 0x30 + (rem(y, 0xa) % UInt8), i)
        end
        neg && unsafe_store!(p, 0x2d, 1) # '-'
    end
    return str
end

#@ base/intfuncs.jl:1020-1042
function hex(x::Unsigned, pad::Int, neg::Bool)
    m = (top_set_bit(x) + 3) ÷ 4 # nibbles = ceil(bits / 4)
    n = neg + max(pad, m)
    str = _string_n(n)
    GC.@preserve str begin
        p = pointer(str)
        i = n
        while i >= 2
            b = (x % UInt8)::UInt8
            d1, d2 = b >> 0x4, b & 0xf
            unsafe_store!(p, d1 + ifelse(d1 > 0x9, 0x57, 0x30), i-1)
            unsafe_store!(p, d2 + ifelse(d2 > 0x9, 0x57, 0x30), i)
            x >>= 0x8
            i -= 2
        end
        if i > neg
            d = (x % UInt8)::UInt8 & 0xf
            unsafe_store!(p, d + ifelse(d > 0x9, 0x57, 0x30), i)
        end
        neg && unsafe_store!(p, 0x2d, 1) # UInt8('-')
    end
    return str
end

#@ base/intfuncs.jl:1047-1070
function _base(base::Integer, x::Integer, pad::Int, neg::Bool)
    (x >= 0) | (base < 0) || throw(DomainError(x, "For negative `x`, `base` must be negative."))
    2 <= abs(base) <= 62 || throw(DomainError(base, "base must satisfy 2 ≤ abs(base) ≤ 62"))
    b = (base % Int)::Int
    digits = abs(b) <= 36 ? base36digits : base62digits
    n = neg + ndigits(x, base=b, pad=pad)
    str = _string_n(n)
    GC.@preserve str begin
        p = pointer(str)
        i = n
        while i > neg
            if b > 0
                unsafe_store!(p, @inbounds(digits[1 + (rem(x, b) % Int)::Int]), i)
                x = div(x,b)
            else
                unsafe_store!(p, @inbounds(digits[1 + (mod(x, -b) % Int)::Int]), i)
                x = cld(x,b)
            end
            i -= 1
        end
        neg && unsafe_store!(p, 0x2d, 1) # UInt8('-')
    end
    return str
end

#@ base/intfuncs.jl:1072-1072
split_sign(n::Integer) = (unsigned(abs(n)), n < 0)

#@ base/intfuncs.jl:1073-1073
split_sign(n::Unsigned) = (n, false)

#@ base/intfuncs.jl:1121-1121
string(b::Bool) = b ? "true" : "false"
#@@ 069_intfuncs.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/intfuncs.jl:1140-1167
function bitstring(x::T) where {T}
    isprimitivetype(T) || throw(ArgumentError(LazyString(T, " not a primitive type")))
    sz = Core.bitsizeof(T)
    onebyte = sz == 8
    subbyte = sz < 8
    str = _string_n(sz)
    GC.@preserve str begin
        p = pointer(str)
        i = sz
        while i >= 4
            b = UInt32(onebyte ? bitcast(UInt8, x) : subbyte ? zext_int(UInt8, x) : trunc_int(UInt8, x))
            d = 0x30303030 +% ((b *% 0x08040201) >> 0x3) & 0x01010101
            unsafe_store!(p, (d >> 0x00) % UInt8, i-3)
            unsafe_store!(p, (d >> 0x08) % UInt8, i-2)
            unsafe_store!(p, (d >> 0x10) % UInt8, i-1)
            unsafe_store!(p, (d >> 0x18) % UInt8, i)
            x = lshr_int(x, 4)
            i -= 4
        end
        while i > 0
            b = UInt8(onebyte ? bitcast(UInt8, x) : subbyte ? zext_int(UInt8, x) : trunc_int(UInt8, x))
            unsafe_store!(p, 0x30 + (b & 0x01), i)
            x = lshr_int(x, 1)
            i -= 1
        end
    end
    return str
end

#@ base/intfuncs.jl:1219-1219
hastypemax(::Type{T}) where {T} = applicable(typemax, T) && applicable(typemin, T)

#@ base/intfuncs.jl:1220-1220
hastypemax(::Type{Union{}}) = false

#@ base/intfuncs.jl:1221-1221
hastypemax(::Type{Union{}}, slurp...) = throw(MethodError(hastypemax, (Union{}, slurp...)))

#@ base/intfuncs.jl:1293-1293
isqrt(x::Integer) = oftype(x, trunc(sqrt(x)))

#@ base/intfuncs.jl:1295-1302
function isqrt(x::Union{Int64,UInt64,Int128,UInt128})
    x==0 && return x
    s = oftype(x, trunc(sqrt(x)))
    # fix with a Newton iteration, since conversion to float discards
    # too many bits.
    s = (s + div(x,s)) >> 1
    s*s > x ? s-1 : s
end

#@ base/intfuncs.jl:1330-1337
function factorial(n::Integer)
    n < 0 && throw(DomainError(n, "`n` must be non-negative."))
    f::typeof(n*n) = 1
    for i::typeof(n*n) = 2:n
        f *= i
    end
    return f
end

#@ base/intfuncs.jl:1373-1373
binomial(n::Integer, k::Integer) = binomial(promote(n, k)...)

#@ base/intfuncs.jl:1375-1410
Base.@assume_effects :terminates_locally function binomial(n::T, k::T) where T<:Integer
    n0, k0 = n, k
    k < 0 && return zero(T)
    sgn = one(T)
    if n < 0
        k == one(T) && return n
        # binomial(n, k) == (-1)^k * binomial(k - 1 - n, k). Since 0 <= k <= typemax(T),
        # k - 1 - typemax(T) cannot overflow, so this checks whether k - 1 - n would.
        if hastypemax(T) && n < k - one(T) - typemax(T)
            # binomial(-2, k) == (-1)^k * (k + 1) is the only result that still fits
            n == -2 && return typemin(T)
            throw(OverflowError(LazyString("binomial(", n0, ", ", k0, ") overflows")))
        end
        n = k - one(T) - n
        if isodd(k)
            sgn = -sgn
        end
    end
    k > n && return zero(T)
    (k == 0 || k == n) && return sgn
    k == 1 && return sgn*n
    if k > (n>>1)
        k = (n - k)
    end
    x = nn = n - k + one(T)
    nn += one(T)
    rr = T(2)
    while rr <= k
        xt = div(widemul(x, nn), rr)
        x = xt % T
        x == xt || throw(OverflowError(LazyString("binomial(", n0, ", ", k0, ") overflows")))
        rr += one(T)
        nn += one(T)
    end
    copysign(x, sgn)
end

#@ base/intfuncs.jl:1469-1472
function clamp(x::X, lo::L, hi::H) where {X,L,H}
    T = promote_type(X, L, H)
    return (x > hi) ? convert(T, hi) : (x < lo) ? convert(T, lo) : convert(T, x)
end

#@ base/intfuncs.jl:1493-1500
function clamp(x, ::Type{T}) where {T<:Integer}
    # delegating to clamp(x, typemin(T), typemax(T)) would promote types
    # this way, we avoid unnecessary conversions
    # think of, e.g., clamp(big(2) ^ 200, Int16)
    lo = typemin(T)
    hi = typemax(T)
    return (x > hi) ? hi : (x < lo) ? lo : convert(T, x)
end

#@ base/intfuncs.jl:1501-1501
clamp(x, ::Type{Union{}}, slurp...) = throw(MethodError(clamp, (x, Union{}, slurp...)))

#@ base/intfuncs.jl:1526-1531
function clamp!(x::AbstractArray, lo, hi)
    @inbounds for i in eachindex(x)
        x[i] = clamp(x[i], lo, hi)
    end
    x
end

#@ base/intfuncs.jl:1541-1541
clamp(x::Integer, r::AbstractUnitRange{<:Integer}) = clamp(x, first(r), last(r))
#@@ 070_missing.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/missing.jl:14-16
struct MissingException <: Exception
    msg::AbstractString
end

#@ base/missing.jl:39-39
nonmissingtype(@nospecialize(T::Type)) = typesplit(T, Missing)

#@ base/missing.jl:41-46
function nonmissingtype_checked(T::Type)
    R = nonmissingtype(T)
    R >: T && error("could not compute non-missing type")
    R <: Union{} && error("cannot convert a value to missing for assignment")
    return R
end

#@ base/missing.jl:48-48
promote_rule(T::Type{Missing}, S::Type) = Union{S, Missing}

#@ base/missing.jl:49-49
promote_rule(T::Type{Union{Nothing, Missing}}, S::Type) = Union{S, Nothing, Missing}

#@ base/missing.jl:50-59
function promote_rule(T::Type{>:Union{Nothing, Missing}}, S::Type)
    R = nonnothingtype(T)
    R >: T && return Any
    T = R
    R = nonmissingtype(T)
    R >: T && return Any
    T = R
    R = promote_type(T, S)
    return Union{R, Nothing, Missing}
end

#@ base/missing.jl:60-66
function promote_rule(T::Type{>:Missing}, S::Type)
    R = nonmissingtype(T)
    R >: T && return Any
    T = R
    R = promote_type(T, S)
    return Union{R, Missing}
end

#@ base/missing.jl:68-68
convert(::Type{T}, x::T) where {T>:Missing} = x

#@ base/missing.jl:69-69
convert(::Type{T}, x::T) where {T>:Union{Missing, Nothing}} = x

#@ base/missing.jl:70-70
convert(::Type{T}, x) where {T>:Missing} = convert(nonmissingtype_checked(T), x)

#@ base/missing.jl:71-71
convert(::Type{T}, x) where {T>:Union{Missing, Nothing}} = convert(nonmissingtype_checked(nonnothingtype_checked(T)), x)

#@ base/missing.jl:89-89
ispositive(::Missing) = missing

#@ base/missing.jl:90-90
isnegative(::Missing) = missing

#@ base/missing.jl:96-104 made 103
!(::Missing) = missing

#@ base/missing.jl:96-104 made 103
~(::Missing) = missing

#@ base/missing.jl:96-104 made 103
+(::Missing) = missing

#@ base/missing.jl:96-104 made 103
-(::Missing) = missing

#@ base/missing.jl:96-104 made 103
(*)(::Missing) = missing

#@ base/missing.jl:96-104 made 103
(&)(::Missing) = missing

#@ base/missing.jl:96-104 made 103
(|)(::Missing) = missing

#@ base/missing.jl:96-104 made 103
xor(::Missing) = missing

#@ base/missing.jl:96-104 made 103
zero(::Missing) = missing

#@ base/missing.jl:96-104 made 103
one(::Missing) = missing

#@ base/missing.jl:96-104 made 103
oneunit(::Missing) = missing

#@ base/missing.jl:96-104 made 103
isfinite(::Missing) = missing

#@ base/missing.jl:96-104 made 103
isinf(::Missing) = missing

#@ base/missing.jl:96-104 made 103
isodd(::Missing) = missing

#@ base/missing.jl:96-104 made 103
isinteger(::Missing) = missing

#@ base/missing.jl:96-104 made 103
isreal(::Missing) = missing

#@ base/missing.jl:96-104 made 103
isnan(::Missing) = missing

#@ base/missing.jl:96-104 made 103
iszero(::Missing) = missing

#@ base/missing.jl:96-104 made 103
transpose(::Missing) = missing

#@ base/missing.jl:96-104 made 103
adjoint(::Missing) = missing

#@ base/missing.jl:96-104 made 103
float(::Missing) = missing

#@ base/missing.jl:96-104 made 103
complex(::Missing) = missing

#@ base/missing.jl:96-104 made 103
conj(::Missing) = missing

#@ base/missing.jl:96-104 made 103
abs(::Missing) = missing

#@ base/missing.jl:96-104 made 103
abs2(::Missing) = missing

#@ base/missing.jl:96-104 made 103
iseven(::Missing) = missing

#@ base/missing.jl:96-104 made 103
ispow2(::Missing) = missing

#@ base/missing.jl:96-104 made 103
real(::Missing) = missing

#@ base/missing.jl:96-104 made 103
imag(::Missing) = missing

#@ base/missing.jl:96-104 made 103
sign(::Missing) = missing

#@ base/missing.jl:96-104 made 103
inv(::Missing) = missing

#@ base/missing.jl:105-109 made 106
zero(::Type{Any}) = throw(MethodError(zero, (Any,)))

#@ base/missing.jl:105-109 made 107
zero(::Type{Missing}) = missing

#@ base/missing.jl:105-109 made 108
(zero(::Type{T}) where T >: Missing) = zero(nonmissingtype_checked(T))

#@ base/missing.jl:105-109 made 106
one(::Type{Any}) = throw(MethodError(one, (Any,)))

#@ base/missing.jl:105-109 made 107
one(::Type{Missing}) = missing

#@ base/missing.jl:105-109 made 108
(one(::Type{T}) where T >: Missing) = one(nonmissingtype_checked(T))

#@ base/missing.jl:105-109 made 106
oneunit(::Type{Any}) = throw(MethodError(oneunit, (Any,)))

#@ base/missing.jl:105-109 made 107
oneunit(::Type{Missing}) = missing

#@ base/missing.jl:105-109 made 108
(oneunit(::Type{T}) where T >: Missing) = oneunit(nonmissingtype_checked(T))

#@ base/missing.jl:110-113 made 111
float(::Type{Any}) = throw(MethodError(float, (Any,)))

#@ base/missing.jl:110-113 made 112
(float(::Type{T}) where T >: Missing) = Union{float(nonmissingtype(T)), Missing}

#@ base/missing.jl:110-113 made 111
real(::Type{Any}) = throw(MethodError(real, (Any,)))
#@@ 071_missing.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/missing.jl:110-113 made 112
(real(::Type{T}) where T >: Missing) = Union{real(nonmissingtype(T)), Missing}

#@ base/missing.jl:110-113 made 111
complex(::Type{Any}) = throw(MethodError(complex, (Any,)))

#@ base/missing.jl:110-113 made 112
(complex(::Type{T}) where T >: Missing) = Union{complex(nonmissingtype(T)), Missing}

#@ base/missing.jl:116-123 made 119
::Missing + ::Missing = missing

#@ base/missing.jl:116-123 made 120
::Missing + ::Number = missing

#@ base/missing.jl:116-123 made 121
::Number + ::Missing = missing

#@ base/missing.jl:116-123 made 119
::Missing - ::Missing = missing

#@ base/missing.jl:116-123 made 120
::Missing - ::Number = missing

#@ base/missing.jl:116-123 made 121
::Number - ::Missing = missing

#@ base/missing.jl:116-123 made 119
::Missing * ::Missing = missing

#@ base/missing.jl:116-123 made 120
::Missing * ::Number = missing

#@ base/missing.jl:116-123 made 121
::Number * ::Missing = missing

#@ base/missing.jl:116-123 made 119
::Missing / ::Missing = missing

#@ base/missing.jl:116-123 made 120
::Missing / ::Number = missing

#@ base/missing.jl:116-123 made 121
::Number / ::Missing = missing

#@ base/missing.jl:116-123 made 119
::Missing ^ ::Missing = missing

#@ base/missing.jl:116-123 made 120
::Missing ^ ::Number = missing

#@ base/missing.jl:116-123 made 121
::Number ^ ::Missing = missing

#@ base/missing.jl:116-123 made 119
mod(::Missing, ::Missing) = missing

#@ base/missing.jl:116-123 made 120
mod(::Missing, ::Number) = missing

#@ base/missing.jl:116-123 made 121
mod(::Number, ::Missing) = missing

#@ base/missing.jl:116-123 made 119
rem(::Missing, ::Missing) = missing

#@ base/missing.jl:116-123 made 120
rem(::Missing, ::Number) = missing

#@ base/missing.jl:116-123 made 121
rem(::Number, ::Missing) = missing

#@ base/missing.jl:129-136 made 131
min(::Missing, ::Missing) = missing

#@ base/missing.jl:129-136 made 132
min(::Missing, ::Any) = missing

#@ base/missing.jl:129-136 made 133
min(::Any, ::Missing) = missing

#@ base/missing.jl:129-136 made 134
min(::Missing) = missing

#@ base/missing.jl:129-136 made 131
max(::Missing, ::Missing) = missing

#@ base/missing.jl:129-136 made 132
max(::Missing, ::Any) = missing

#@ base/missing.jl:129-136 made 133
max(::Any, ::Missing) = missing

#@ base/missing.jl:129-136 made 134
max(::Missing) = missing

#@ base/missing.jl:129-136 made 131
minmax(::Missing, ::Missing) = (missing, missing)

#@ base/missing.jl:129-136 made 132
minmax(::Missing, ::Any) = (missing, missing)

#@ base/missing.jl:129-136 made 133
minmax(::Any, ::Missing) = (missing, missing)

#@ base/missing.jl:129-136 made 134
minmax(::Missing) = (missing, missing)

#@ base/missing.jl:137-137
clamp(::Missing, lo, hi) = missing

#@ base/missing.jl:139-140
missing_conversion_msg(@nospecialize T) =
    LazyString("cannot convert a missing value to type ", T, ": use Union{", T, ", Missing} instead")

#@ base/missing.jl:154-154
(^)(::Missing, ::Integer) = missing

#@ base/missing.jl:157-157
(&)(::Missing, ::Missing) = missing

#@ base/missing.jl:158-158
(&)(a::Missing, b::Bool) = ifelse(b, missing, false)

#@ base/missing.jl:159-159
(&)(b::Bool, a::Missing) = ifelse(b, missing, false)

#@ base/missing.jl:160-160
(&)(::Missing, ::Integer) = missing

#@ base/missing.jl:161-161
(&)(::Integer, ::Missing) = missing

#@ base/missing.jl:162-162
(|)(::Missing, ::Missing) = missing

#@ base/missing.jl:163-163
(|)(a::Missing, b::Bool) = ifelse(b, true, missing)

#@ base/missing.jl:164-164
(|)(b::Bool, a::Missing) = ifelse(b, true, missing)

#@ base/missing.jl:165-165
(|)(::Missing, ::Integer) = missing

#@ base/missing.jl:166-166
(|)(::Integer, ::Missing) = missing

#@ base/missing.jl:167-167
xor(::Missing, ::Missing) = missing

#@ base/missing.jl:168-168
xor(a::Missing, b::Bool) = missing

#@ base/missing.jl:169-169
xor(b::Bool, a::Missing) = missing

#@ base/missing.jl:170-170
xor(::Missing, ::Integer) = missing

#@ base/missing.jl:171-171
xor(::Integer, ::Missing) = missing

#@ base/missing.jl:173-173
*(d::Missing, x::Union{AbstractString,AbstractChar}) = missing

#@ base/missing.jl:174-174
*(d::Union{AbstractString,AbstractChar}, x::Missing) = missing

#@ base/missing.jl:231-231
skipmissing(itr) = SkipMissing(itr)

#@ base/missing.jl:418-418
function coalesce end
#@@ 072_floatfuncs.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/floatfuncs.jl:5-5
copysign(x::Float64, y::Float64) = copysign_float(x, y)

#@ base/floatfuncs.jl:6-6
copysign(x::Float32, y::Float32) = copysign_float(x, y)

#@ base/floatfuncs.jl:7-7
copysign(x::Float32, y::Real) = copysign(x, Float32(y))

#@ base/floatfuncs.jl:8-8
copysign(x::Float64, y::Real) = copysign(x, Float64(y))

#@ base/floatfuncs.jl:10-10
flipsign(x::Float64, y::Float64) = bitcast(Float64, xor_int(bitcast(UInt64, x), and_int(bitcast(UInt64, y), 0x8000000000000000)))

#@ base/floatfuncs.jl:11-11
flipsign(x::Float32, y::Float32) = bitcast(Float32, xor_int(bitcast(UInt32, x), and_int(bitcast(UInt32, y), 0x80000000)))

#@ base/floatfuncs.jl:12-12
flipsign(x::Float32, y::Real) = flipsign(x, Float32(y))

#@ base/floatfuncs.jl:13-13
flipsign(x::Float64, y::Real) = flipsign(x, Float64(y))

#@ base/floatfuncs.jl:15-15
signbit(x::Float64) = signbit(bitcast(Int64, x))

#@ base/floatfuncs.jl:16-16
signbit(x::Float32) = signbit(bitcast(Int32, x))

#@ base/floatfuncs.jl:17-17
signbit(x::Float16) = signbit(bitcast(Int16, x))

#@ base/floatfuncs.jl:34-34
maxintfloat(::Type{Float64}) = 9007199254740992.

#@ base/floatfuncs.jl:35-35
maxintfloat(::Type{Float32}) = Float32(16777216.)

#@ base/floatfuncs.jl:36-36
maxintfloat(::Type{Float16}) = Float16(2048f0)

#@ base/floatfuncs.jl:37-37
maxintfloat(x::T) where {T<:AbstractFloat} = maxintfloat(T)

#@ base/floatfuncs.jl:46-46
maxintfloat(::Type{S}, ::Type{T}) where {S<:AbstractFloat, T<:Integer} = min(maxintfloat(S), S(typemax(T)))

#@ base/floatfuncs.jl:47-47
maxintfloat() = maxintfloat(Float64)

#@ base/floatfuncs.jl:48-48
maxintfloat(::Type{Union{}}, slurp...) = throw(MethodError(maxintfloat, (Union{}, slurp...)))

#@ base/floatfuncs.jl:49-49
maxintfloat(x, ::Type{Union{}}, slurp...) = throw(MethodError(maxintfloat, (x, Union{}, slurp...)))

#@ base/floatfuncs.jl:51-51
isinteger(x::AbstractFloat) = iszero(x - trunc(x)) # note: x == trunc(x) would be incorrect for x=Inf

#@ base/floatfuncs.jl:132-132
hidigit(x::Integer, base) = ndigits0z(x, base)

#@ base/floatfuncs.jl:133-142
function hidigit(x::AbstractFloat, base)
    iszero(x) && return 0
    if base == 10
        return 1 + floor(Int, log10(abs(x)))
    elseif base == 2
        return 1 + exponent(x)
    else
        return 1 + floor(Int, log(base, abs(x)))
    end
end

#@ base/floatfuncs.jl:143-143
hidigit(x::Real, base) = hidigit(float(x), base)

#@ base/floatfuncs.jl:244-244
_uabsdiff(x::Integer, y::Integer) = x < y ? y - x : x - y

#@ base/floatfuncs.jl:246-246
_uabsdiff(x::Bool, y::BitInteger) = _uabsdiff(oftype(y, x), y)

#@ base/floatfuncs.jl:247-247
_uabsdiff(x::BitInteger, y::Bool) = _uabsdiff(x, oftype(x, y))

#@ base/floatfuncs.jl:249-252
function _uabsdiff(x::BitUnsigned, y::BitUnsigned)
    lo, hi = minmax(x, y)
    return hi - lo
end

#@ base/floatfuncs.jl:253-257
function _uabsdiff(x::BitSigned, y::BitSigned)
    lo, hi = minmax(x, y)
    # Unsigned subtraction gives the exact distance even across zero.
    return unsigned(hi) - unsigned(lo)
end

#@ base/floatfuncs.jl:261-267
function _mixed_uabsdiff(x::BitSigned, y::BitUnsigned)
    U = promote_type(unsigned(typeof(x)), typeof(y))
    v, u = x % U, y % U
    d = ifelse(x < y, u - v, v - u)
    # For x < 0, the distance is |x| + y, which carries exactly when d < u.
    return -v, u, d, (x < 0) & (d < u)
end

#@ base/floatfuncs.jl:269-272
function _uabsdiff(x::BitSigned, y::BitUnsigned)
    m, u, d, carried = _mixed_uabsdiff(x, y)
    return carried ? widen(m) + widen(u) : d
end

#@ base/floatfuncs.jl:273-273
_uabsdiff(x::BitUnsigned, y::BitSigned) = _uabsdiff(y, x)

#@ base/floatfuncs.jl:275-275
_uabsdiff_le(x::Integer, y::Integer, b::Real) = _uabsdiff(x, y) <= b

#@ base/floatfuncs.jl:277-277
@noinline _widesum_le(m::T, u::T, b::Real) where {T<:BitUnsigned} = widen(m) + widen(u) <= b

#@ base/floatfuncs.jl:278-283
function _uabsdiff_le(x::BitSigned, y::BitUnsigned, b::Real)
    m, u, d, carried = _mixed_uabsdiff(x, y)
    # Widen only if both the distance and the bound exceed typemax(d).
    carried & (b > typemax(d)) && return _widesum_le(m, u, b)
    return (d <= b) & !carried
end

#@ base/floatfuncs.jl:284-284
_uabsdiff_le(x::BitUnsigned, y::BitSigned, b::Real) = _uabsdiff_le(y, x, b)

#@ base/floatfuncs.jl:286-286
_scaled_rtol(rtol::Real, scale::Integer) = (rtol * scale, false)

#@ base/floatfuncs.jl:287-287
_scaled_rtol(rtol::BitInteger, scale::BitInteger) = mul_with_overflow(promote(rtol, scale)...)

#@ base/floatfuncs.jl:326-326
rtoldefault(::Type{T}) where {T<:AbstractFloat} = sqrt(eps(T))

#@ base/floatfuncs.jl:327-327
rtoldefault(::Type{<:Real}) = 0
#@@ 073_floatfuncs.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/floatfuncs.jl:330-334
function rtoldefault(::Type{T}) where {T<:Number}
    S = typeof(one(T))
    S === T && throw(MethodError(rtoldefault, (T,)))
    return rtoldefault(S)
end

#@ base/floatfuncs.jl:335-338
function rtoldefault(x::Union{T,Type{T}}, y::Union{S,Type{S}}, atol::Number) where {T<:Number,S<:Number}
    rtol = max(rtoldefault(real(T)),rtoldefault(real(S)))
    return atol > zero(atol) ? zero(rtol) : rtol
end

#@ base/floatfuncs.jl:349-349
function fma end

#@ base/floatfuncs.jl:350-361
function fma_emulated(a::T, b::T, c::T) where {T<:Union{Float16, Float32}}
    W = widen(T)
    ab = W(a) * b # exact
    res = ab + c
    bb = res - ab
    err = (ab - (res - bb)) + (c - bb) # exact error of ab + c (TwoSum)
    # Round res to odd, so that rounding it to T (which has at least 2 fewer bits) is correct
    u = reinterpret(Unsigned, res)
    adjust = (abs(err) > 0) & iseven(u) # false if err is zero or NaN (from Inf/NaN inputs)
    u += ifelse(adjust, ifelse(signbit(err) == signbit(res), one(u), -one(u)), zero(u))
    return T(reinterpret(W, u))
end

#@ base/floatfuncs.jl:364-367
@inline function splitbits(x::Float64)
    hi = truncbits(x, 27)
    return hi, x-hi
end

#@ base/floatfuncs.jl:371-374
function two_mul(x::T, y::T) where {T<:Number}
    xy = x*y
    xy, fma(x, y, -xy)
end

#@ base/floatfuncs.jl:376-388
@assume_effects :consistent @inline function two_mul(x::Float64, y::Float64)
    if Core.Intrinsics.have_fma(Float64)
        xy = x*y
        return xy, fma_float(x, y, -xy)
    end
    # fma-free fallback; `fma_emulated` relies on this branch never calling `fma`
    xhi, xlo = splitbits(x)
    yhi, ylo = splitbits(y)
    xy = x*y
    ylohi, ylolo = splitbits(ylo)
    xylo = xlo*ylohi - (((xy - xhi*yhi) - xlo*yhi) - xhi*ylo) + ylolo*xlo
    return xy, xylo
end

#@ base/floatfuncs.jl:390-398
@assume_effects :consistent @inline function two_mul(x::T, y::T) where T<:Union{Float16, Float32}
    if Core.Intrinsics.have_fma(T)
        xy = x*y
        return xy, fma(x, y, -xy)
    end
    xy = widen(x)*y
    Txy = T(xy)
    return Txy, T(xy-Txy)
end

#@ base/floatfuncs.jl:403-411
@inline function fma_correction(abhi::Float64, ablo::Float64, c::Float64, r::Float64)
    e = (abs(abhi) > abs(c)) ? (abhi-r+c) : (c-r+abhi) # exact
    s = e + ablo
    serr = (abs(e) > abs(ablo)) ? (e-s+ablo) : (ablo-s+e) # exact
    if !iszero(serr) && iseven(reinterpret(UInt64, s))
        s = nextfloat(s, serr > 0 ? 1 : -1)
    end
    return s
end
#@@ 074_floatfuncs.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/floatfuncs.jl:413-460
function fma_emulated(a::Float64, b::Float64,c::Float64)
    abhi, ablo = @inline two_mul(a, b)
    # two_mul is only exact if the low parts of a and b (and their product) don't underflow
    if !isfinite(abhi+c) || isless(abs(abhi), nextfloat(0x1p-969)) || isless(abs(a), 0x1p-969) || isless(abs(b), 0x1p-969)
        aandbfinite = isfinite(a) && isfinite(b)
        if !(isfinite(c) && aandbfinite)
            return aandbfinite ? c : abhi+c
        end
        (iszero(a) || iszero(b)) && return abhi+c
        # The checks above satisfy exponent's nothrow precondition
        bias = Math._exponent_finite_nonzero(a) + Math._exponent_finite_nonzero(b)
        c_denorm = ldexp(c, -bias)
        if isfinite(c_denorm)
            # rescale a and b to [1,2), equivalent to ldexp(a, -exponent(a))
            issubnormal(a) && (a *= 0x1p52)
            issubnormal(b) && (b *= 0x1p52)
            a = reinterpret(Float64, (reinterpret(UInt64, a) & ~Base.exponent_mask(Float64)) | Base.exponent_one(Float64))
            b = reinterpret(Float64, (reinterpret(UInt64, b) & ~Base.exponent_mask(Float64)) | Base.exponent_one(Float64))
            # If c underflowed when rescaled, it is far below every rounding boundary
            # of a*b, so only its sign matters (to break ties). Keep it nonzero.
            c = ldexp(c_denorm, bias) == c ? c_denorm : copysign(floatmin(Float64), c)
            abhi, ablo = two_mul(a, b)
            # abhi <= 4 -> isfinite(r)      (α)
            r = abhi+c
            # s ≈ 0                         (β)
            s = fma_correction(abhi, ablo, c, r)
            # α ⩓ β -> isfinite(sumhi)      (γ)
            sumhi = r+s
            # If result is subnormal, ldexp will cause double rounding because subnormals have fewer mantisa bits.
            # As such, we need to check whether round to even would lead to double rounding and manually round sumhi to avoid it.
            # This must be decided before rounding, which can carry the result to 0 or floatmin.
            # finite: See γ
            if !iszero(sumhi) && (bits_lost = -bias-Math._exponent_finite_nonzero(sumhi)-1022) > 0
                sumlo = r-sumhi+s
                sumhiInt = reinterpret(UInt64, sumhi)
                if (bits_lost != 1) ⊻ (sumhiInt&1 == 1)
                    sumhi = nextfloat(sumhi, cmp(sumlo, 0))
                end
            end
            return ldexp(sumhi, bias)
        end
        isinf(abhi) && signbit(c) == signbit(a*b) && return abhi
        # fall through
    end
    r = abhi+c
    s = fma_correction(abhi, ablo, c, r)
    return r+s
end

#@ base/floatfuncs.jl:464-466
@assume_effects :consistent function fma(x::T, y::T, z::T) where {T<:IEEEFloat}
    Core.Intrinsics.have_fma(T) ? fma_float(x,y,z) : fma_emulated(x,y,z)
end
#@@ 075_math.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/math.jl:32-35
@noinline function throw_complex_domainerror(f::Symbol, x)
    throw(DomainError(x,
        LazyString(f," was called with a negative real argument but will only return a complex result if called with a complex argument. Try ", f,"(Complex(x)).")))
end

#@ base/math.jl:36-39
@noinline function throw_complex_domainerror_neg1(f::Symbol, x)
    throw(DomainError(x,
        LazyString(f," was called with a real argument < -1 but will only return a complex result if called with a complex argument. Try ", f,"(Complex(x)).")))
end

#@ base/math.jl:40-42
@noinline function throw_finite_domainerror(f::Symbol, x)
    throw(DomainError(x, LazyString("`", f, "(x)` is only defined for finite `x`.")))
end

#@ base/math.jl:43-48
@noinline function throw_exp_domainerror(x)
    throw(DomainError(x, LazyString(
        "Exponentiation yielding a complex result requires a ",
        "complex argument.\nReplace x^y with (x+0im)^y, ",
        "Complex(x)^y, or similar.")))
end

#@ base/math.jl:75-86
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

#@ base/math.jl:88-88
evalpoly(x, p::AbstractVector) = _evalpoly(x, p)

#@ base/math.jl:90-98
function _evalpoly(x, p)
    Base.require_one_based_indexing(p)
    N = length(p)
    ex = p[end]
    for i in N-1:-1:1
        ex = muladd(x, ex, p[i])
    end
    ex
end

#@ base/math.jl:196-201
@inline function exthorner(x::T, p::Tuple{T,T,T}) where T<:Union{Float32,Float64}
    hi, lo = p[lastindex(p)], zero(x)
    hi, lo = _exthorner(2, x, p, hi, lo)
    hi, lo = _exthorner(1, x, p, hi, lo)
    return hi, lo
end

#@ base/math.jl:203-210
@inline function _exthorner(i::Int, x::T, p::Tuple{T,T,T}, hi::T, lo::T) where T<:Union{Float32,Float64}
    i == 2 || i == 1 || error("unexpected index")
    pi = p[i]
    prod, err = two_mul(hi,x)
    hi = pi+prod
    lo = fma(lo, x, prod - (hi - pi) + err)
    return hi, lo
end

#@ base/math.jl:213-215
function _180_over_pi(z::AbstractFloat)
    180 / oftype(z, pi)
end

#@ base/math.jl:216-218
function _pi_over_180(z::AbstractFloat)
    oftype(z, pi) / 180
end

#@ base/math.jl:221-221
_180_over_pi(::Float16) = Float16(57.28)

#@ base/math.jl:222-222
_180_over_pi(::Float32) = 57.29578f0

#@ base/math.jl:223-223
_pi_over_180(::Float16) = Float16(0.01746)

#@ base/math.jl:238-238
rad2deg(z::AbstractFloat) = z * _180_over_pi(z)

#@ base/math.jl:253-253
deg2rad(z::AbstractFloat) = z * _pi_over_180(z)

#@ base/math.jl:254-254
rad2deg(z::Real) = rad2deg(float(z))

#@ base/math.jl:255-255
deg2rad(z::Real) = deg2rad(float(z))

#@ base/math.jl:256-256
rad2deg(z::Number) = (z/pi)*180

#@ base/math.jl:257-257
deg2rad(z::Number) = (z*pi)/180

#@ base/math.jl:259-259
log(b::T, x::T) where {T<:Number} = log(x)/log(b)

#@ base/math.jl:304-304
log(b::Number, x::Number) = log(promote(b,x)...)

#@ base/math.jl:419-419
@inline nan_dom_err(out, x) = isnan(out) & !isnan(x) ? throw(DomainError(x, "NaN result for non-NaN input.")) : out

#@ base/math.jl:649-652
@inline function sqrt(x::IEEEFloat)
    x < zero(x) && throw_complex_domainerror(:sqrt, x)
    sqrt_llvm(x)
end

#@ base/math.jl:705-705
fourthroot(x::Number) = sqrt(sqrt(x))

#@ base/math.jl:749-749
hypot(x::Number) = abs(float(x))

#@ base/math.jl:750-750
hypot(x::Number, y::Number) = _hypot(float.(promote(x, y))...)

#@ base/math.jl:751-751
hypot(x::Number, y::Number, xs::Number...) = _hypot(float.(promote(x, y, xs...)))
#@@ 076_math.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/math.jl:752-806
function _hypot(x, y)
    # preserves unit
    axu = abs(x)
    ayu = abs(y)

    # unitless
    ax = axu / oneunit(axu)
    ay = ayu / oneunit(ayu)

    # Return Inf if either or both inputs is Inf (Compliance with IEEE754)
    if isinf(ax) || isinf(ay)
        return typeof(axu)(Inf)
    end

    # Order the operands
    if ay > ax
        axu = ayu
        ax, ay = ay, ax
    end

    # Widely varying operands
    if ay <= ax*sqrt(eps(typeof(ax))/2)  #Note: This also gets ay == 0
        return axu
    end

    # Operands do not vary widely
    scale = eps(typeof(ax))*sqrt(floatmin(ax))  #Rescaling constant
    if ax > sqrt(floatmax(ax)/2)
        ax = ax*scale
        ay = ay*scale
        scale = inv(scale)
    elseif ay < sqrt(floatmin(ax))
        ax = ax/scale
        ay = ay/scale
    else
        scale = oneunit(scale)
    end
    h = sqrt(muladd(ax, ax, ay*ay))
    # This branch is correctly rounded but requires a native hardware fma.
    if Core.Intrinsics.have_fma(typeof(h))
        hsquared = h*h
        axsquared = ax*ax
        h -= (fma(-ay, ay, hsquared-axsquared) + fma(h, h,-hsquared) - fma(ax, ax, -axsquared))/(2*h)
    # This branch is within one ulp of correctly rounded.
    else
        if h <= 2*ay
            delta = h-ay
            h -= muladd(delta, delta-2*(ax-ay), ax*(2*delta - ax))/(2*h)
        else
            delta = h-ax
            h -= muladd(delta, delta, muladd(ay, (4*delta - ay), 2*delta*(ax - 2*ay)))/(2*h)
        end
    end
    return h*scale*oneunit(axu)
end

#@ base/math.jl:809-815
@assume_effects :nothrow @inline function _hypot(x::Float32, y::Float32)
    if isinf(x) || isinf(y)
        return Inf32
    end
    _x, _y = Float64(x), Float64(y)
    return Float32(sqrt(muladd(_x, _x, _y*_y)))
end

#@ base/math.jl:816-822
@assume_effects :nothrow @inline function _hypot(x::Float16, y::Float16)
    if isinf(x) || isinf(y)
        return Inf16
    end
    _x, _y = Float32(x), Float32(y)
    return Float16(sqrt(muladd(_x, _x, _y*_y)))
end

#@ base/math.jl:850-850
atan(y::Real, x::Real) = atan(promote(float(y),float(x))...)

#@ base/math.jl:851-851
atan(y::T, x::T) where {T<:AbstractFloat} = Base.no_op_err("atan", T)

#@ base/math.jl:853-853
_isless(x::T, y::T) where {T<:AbstractFloat} = (x < y) || (signbit(x) > signbit(y))

#@ base/math.jl:854-854
min(x::T, y::T) where {T<:AbstractFloat} = isnan(x) || ~isnan(y) && _isless(x, y) ? x : y

#@ base/math.jl:855-855
max(x::T, y::T) where {T<:AbstractFloat} = isnan(x) || ~isnan(y) && _isless(y, x) ? x : y

#@ base/math.jl:856-856
minmax(x::T, y::T) where {T<:AbstractFloat} = min(x, y), max(x, y)

#@ base/math.jl:858-858
min(x::T, y::T) where {T<:IEEEFloat} = min_float(x, y)

#@ base/math.jl:859-859
max(x::T, y::T) where {T<:IEEEFloat} = max_float(x, y)

#@ base/math.jl:874-917
function ldexp(x::T, e::Integer) where T<:IEEEFloat
    xu = reinterpret(Unsigned, x)
    xs = xu & ~sign_mask(T)
    xs >= exponent_mask(T) && return x # NaN or Inf
    k = (xs >> significand_bits(T)) % Int
    if k == 0 # x is subnormal
        xs == 0 && return x # +-0
        m = leading_zeros(xs) - exponent_bits(T)
        ys = xs << unsigned(m)
        xu = ys | (xu & sign_mask(T))
        k = 1 - m
        # underflow, otherwise may have integer underflow in the following n + k
        e < -50000 && return flipsign(T(0.0), x)
    end
    # For cases where e of an Integer larger than Int make sure we properly
    # overflow/underflow; this is optimized away otherwise.
    if e > typemax(Int)
        return flipsign(T(Inf), x)
    elseif e < typemin(Int)
        return flipsign(T(0.0), x)
    end
    n = e % Int
    k = k +% n
    # overflow, if k is larger than maximum possible exponent
    if k >= exponent_raw_max(T)
        return flipsign(T(Inf), x)
    end
    if k > 0 # normal case
        xu = (xu & ~exponent_mask(T)) | (rem(k, uinttype(T)) << significand_bits(T))
        return reinterpret(T, xu)
    else # subnormal case
        # results with k == -significand_bits(T) are at least nextfloat(zero(T))/2, so may round up
        if k <= -significand_bits(T) - 1 # underflow
            # overflow, for the case of integer overflow in n + k
            e > 50000 && return flipsign(T(Inf), x)
            return flipsign(T(0.0), x)
        end
        k += significand_bits(T) + 1
        # z = T(2.0) ^ (-significand_bits(T) - 1)
        z = reinterpret(T, rem(exponent_bias(T)-significand_bits(T)-1, uinttype(T)) << significand_bits(T))
        xu = (xu & ~exponent_mask(T)) | (rem(k, uinttype(T)) << significand_bits(T))
        return z*reinterpret(T, xu)
    end
end

#@ base/math.jl:918-918
ldexp(x::Float16, q::Integer) = Float16(ldexp(Float32(x), q))
#@@ 077_math.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/math.jl:976-985
function _exponent_finite_nonzero(x::T) where T<:IEEEFloat
    # @precond :nothrow !isnan(x) && !isinf(x) && !iszero(x)
    xs = reinterpret(Unsigned, x) & ~sign_mask(T)
    k = rem(xs >> significand_bits(T), Int)
    if k == 0 # x is subnormal
        m = leading_zeros(xs) - exponent_bits(T)
        k = 1 - m
    end
    return k - exponent_bias(T)
end

#@ base/math.jl:987-998
function _ilog2_step(y::T, d::T, s) where {T<:Integer}
    if (y >> s) >= d
        y, n = _ilog2_step(y, d*d, s+s)
    else
        n = 0
    end
    if y >= d
        y >>= s
        n = Base.checked_add(n, s)
    end
    return y, n
end

#@ base/math.jl:1000-1005
function exponent(x::Integer)
    iszero(x) && throw(DomainError(x, "cannot be zero"))
    ux = Base.uabs(x)
    _, n = _ilog2_step(ux, one(ux) + one(ux), 1)
    return n
end

#@ base/math.jl:1013-1019
function exponent(x::Bool)
    if x
        0
    else
        throw(DomainError(x, "cannot be zero"))
    end
end

#@ base/math.jl:1046-1058
function significand(x::T) where T<:IEEEFloat
    xu = reinterpret(Unsigned, x)
    xs = xu & ~sign_mask(T)
    xs >= exponent_mask(T) && return x # NaN or Inf
    if xs <= (~exponent_mask(T) & ~sign_mask(T)) # x is subnormal
        xs == 0 && return x # +-0
        m = unsigned(leading_zeros(xs) - exponent_bits(T))
        xs <<= m
        xu = xs | (xu & sign_mask(T))
    end
    xu = (xu & ~exponent_mask(T)) | exponent_one(T)
    return reinterpret(T, xu)
end

#@ base/math.jl:1080-1097
function frexp(x::T) where T<:IEEEFloat
    xu = reinterpret(Unsigned, x)
    xs = xu & ~sign_mask(T)
    xs >= exponent_mask(T) && return x, 0 # NaN or Inf
    # use `% Int` instead of `Int(...)` to preserve `:nothrow` (after masking the sign
    # bit, xs >> significand_bits(T) is at most 2^exponent_bits(T)-1, which always fits in Int)
    k = (xs >> significand_bits(T)) % Int
    if k == 0 # x is subnormal
        xs == 0 && return x, 0 # +-0
        m = leading_zeros(xs) - exponent_bits(T)
        xs <<= unsigned(m)
        xu = xs | (xu & sign_mask(T))
        k = 1 - m
    end
    k -= (exponent_bias(T) - 1)
    xu = (xu & ~exponent_mask(T)) | exponent_half(T)
    return reinterpret(T, xu), k
end

#@ base/math.jl:1120-1131
function scaleinv(x::T) where T<:IEEEFloat
    # by removing the sign and significand and restricting values to a limited range,
    # we can invert a number using bit-twiddling instead of division
    U = uinttype(T)
    umin = reinterpret(U, floatmin(T))
    umax = reinterpret(U, inv(floatmin(T)))
    emask = exponent_mask(T) # used to strip sign and significand
    u = clamp(reinterpret(U, x) & emask, umin, umax)
    scale = reinterpret(T, u)
    invscale = reinterpret(T, umin + umax - u) # inv(scale)
    return scale, invscale
end

#@ base/math.jl:1183-1183
modf(x) = isinf(x) ? (flipsign(zero(x), x), x) : (rem(x, one(x)), trunc(x))

#@ base/math.jl:1185-1190
function modf(x::T) where T<:IEEEFloat
    isinf(x) && return (copysign(zero(T), x), x)
    ix = trunc(x)
    rx = copysign(x - ix, x)
    return (rx, ix)
end

#@ base/math.jl:1196-1205
function add22condh(xh::Float64, xl::Float64, yh::Float64, yl::Float64)
    # This algorithm, due to Dekker, computes the sum of two
    # double-double numbers and returns the high double. References:
    # [1] http://www.digizeitschriften.de/en/dms/img/?PID=GDZPPN001170007
    # [2] https://doi.org/10.1007/BF01397083
    r = xh+yh
    s = (abs(xh) > abs(yh)) ? (xh-r+yh+yl+xl) : (yh-r+xh+xl+yl)
    zh = r+s
    return zh
end

#@ base/math.jl:1238-1238
function rem2pi end

#@ base/math.jl:1261-1261
mod2pi(x) = rem2pi(x,RoundDown)

#@ base/math.jl:1285-1285
muladd(x,y,z) = x*y+z

#@ base/math.jl:1295-1295
@inline highword(x::Float64) = highword(reinterpret(UInt64, x))

#@ base/math.jl:1296-1296
@inline highword(x::UInt64)  = (x >>> 32) % UInt32

#@ base/math.jl:1297-1297
@inline highword(x::Float32) = reinterpret(UInt32, x)

#@ base/math.jl:1299-1299
@inline fromhighword(::Type{Float64}, u::UInt32) = reinterpret(Float64, UInt64(u) << 32)

#@ base/math.jl:1300-1300
@inline fromhighword(::Type{Float32}, u::UInt32) = reinterpret(Float32, u)

#@ base/math.jl:1308-1308
@inline poshighword(x::Float64) = poshighword(reinterpret(UInt64, x))

#@ base/math.jl:1309-1309
@inline poshighword(x::UInt64)  = highword(x) & 0x7fffffff

#@ base/math.jl:1310-1310
@inline poshighword(x::Float32) = highword(x) & 0x7fffffff
#@@ 078_special_exp.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/exp.jl:6-6
MAGIC_ROUND_CONST(::Type{Float64}) = 6.755399441055744e15

#@ base/special/exp.jl:7-7
MAGIC_ROUND_CONST(::Type{Float32}) = 1.048576f7

#@ base/special/exp.jl:11-11
MAX_EXP(n::Val{2}, ::Type{Float32}) = 128.0f0

#@ base/special/exp.jl:12-12
MAX_EXP(n::Val{2}, ::Type{Float64}) = 1024.0

#@ base/special/exp.jl:13-13
MAX_EXP(n::Val{:ℯ}, ::Type{Float32}) = 88.72284f0

#@ base/special/exp.jl:14-14
MAX_EXP(n::Val{:ℯ}, ::Type{Float64}) = 709.7827128933841

#@ base/special/exp.jl:15-15
MAX_EXP(n::Val{10}, ::Type{Float32}) = 38.53184f0

#@ base/special/exp.jl:16-16
MAX_EXP(n::Val{10}, ::Type{Float64}) = 308.25471555991675

#@ base/special/exp.jl:19-19
MIN_EXP(n::Val{2}, ::Type{Float32}) = -150.0f0

#@ base/special/exp.jl:20-20
MIN_EXP(n::Val{2}, ::Type{Float64}) = -1075.0

#@ base/special/exp.jl:21-21
MIN_EXP(n::Val{:ℯ}, ::Type{Float32}) = -103.97208f0

#@ base/special/exp.jl:22-22
MIN_EXP(n::Val{:ℯ}, ::Type{Float64}) = -745.1332191019412

#@ base/special/exp.jl:23-23
MIN_EXP(n::Val{10}, ::Type{Float32}) = -45.1545f0

#@ base/special/exp.jl:24-24
MIN_EXP(n::Val{10}, ::Type{Float64}) = -323.60724533877976

#@ base/special/exp.jl:28-28
SUBNORM_EXP(n::Val{2}, ::Type{Float32}) = 126.00001f0

#@ base/special/exp.jl:29-29
SUBNORM_EXP(n::Val{2}, ::Type{Float64}) = 1022.0

#@ base/special/exp.jl:30-30
SUBNORM_EXP(n::Val{:ℯ}, ::Type{Float32}) = 87.33655f0

#@ base/special/exp.jl:31-31
SUBNORM_EXP(n::Val{:ℯ}, ::Type{Float64}) = 708.3964185322641

#@ base/special/exp.jl:32-32
SUBNORM_EXP(n::Val{10}, ::Type{Float32}) = 37.92978f0

#@ base/special/exp.jl:33-33
SUBNORM_EXP(n::Val{10}, ::Type{Float64}) = 307.6526555685887

#@ base/special/exp.jl:36-36
LogBo256INV(::Val{2}, ::Type{Float64}) = 256.0

#@ base/special/exp.jl:37-37
LogBo256INV(::Val{:ℯ}, ::Type{Float64}) = 369.3299304675746

#@ base/special/exp.jl:38-38
LogBo256INV(::Val{10}, ::Type{Float64}) = 850.4135922911647

#@ base/special/exp.jl:44-44
LogBo256U(::Val{2}, ::Type{Float64}) = -0.00390625

#@ base/special/exp.jl:45-45
LogBo256U(::Val{:ℯ}, ::Type{Float64}) = -0.002707606173999011

#@ base/special/exp.jl:46-46
LogBo256U(::Val{10}, ::Type{Float64}) = -0.0011758984204561784

#@ base/special/exp.jl:47-47
LogBo256L(::Val{2}, ::Type{Float64}) = 0.0

#@ base/special/exp.jl:48-48
LogBo256L(::Val{:ℯ}, ::Type{Float64}) = -6.327543041662719e-14

#@ base/special/exp.jl:49-49
LogBo256L(::Val{10}, ::Type{Float64}) = -1.0624811566412999e-13

#@ base/special/exp.jl:52-52
LogBINV(::Val{2}, ::Type{Float32}) = 1.0f0

#@ base/special/exp.jl:53-53
LogBINV(::Val{:ℯ}, ::Type{Float32}) = 1.442695f0

#@ base/special/exp.jl:54-54
LogBINV(::Val{10}, ::Type{Float32}) = 3.321928f0

#@ base/special/exp.jl:60-60
LogBU(::Val{2}, ::Type{Float32}) = -1.0f0

#@ base/special/exp.jl:61-61
LogBU(::Val{:ℯ}, ::Type{Float32}) = -0.69314575f0

#@ base/special/exp.jl:62-62
LogBU(::Val{10}, ::Type{Float32}) = -0.3010254f0

#@ base/special/exp.jl:63-63
LogBL(::Val{2}, ::Type{Float32}) = 0.0f0

#@ base/special/exp.jl:64-64
LogBL(::Val{:ℯ}, ::Type{Float32}) = -1.4286068f-6

#@ base/special/exp.jl:65-65
LogBL(::Val{10}, ::Type{Float32}) = -4.605039f-6

#@ base/special/exp.jl:68-68
LogB(::Val{2}, ::Type{Float16}) = -1.0f0

#@ base/special/exp.jl:69-69
LogB(::Val{:ℯ}, ::Type{Float16}) = -0.6931472f0

#@ base/special/exp.jl:70-70
LogB(::Val{10}, ::Type{Float16}) = -0.30103f0

#@ base/special/exp.jl:73-76
function expm1b_kernel(::Val{2}, x::Float64)
    return x * evalpoly(x, (0.6931471805599393, 0.24022650695910058,
                            0.05550411502333161, 0.009618129548366803))
end

#@ base/special/exp.jl:77-80
function expm1b_kernel(::Val{:ℯ}, x::Float64)
    return x * evalpoly(x, (0.9999999999999912, 0.4999999999999997,
                            0.1666666857598779, 0.04166666857598777))
end

#@ base/special/exp.jl:81-84
function expm1b_kernel(::Val{10}, x::Float64)
    return x * evalpoly(x, (2.3025850929940255, 2.6509490552391974,
                            2.034678825384765, 1.1712552025835192))
end

#@ base/special/exp.jl:86-90
function expb_kernel(::Val{2}, x::Float32)
    return evalpoly(x, (1.0f0, 0.6931472f0, 0.2402265f0,
                        0.05550411f0, 0.009618025f0,
                        0.0013333423f0, 0.00015469732f0, 1.5316464f-5))
end

#@ base/special/exp.jl:91-95
function expb_kernel(::Val{:ℯ}, x::Float32)
    return evalpoly(x, (1.0f0, 1.0f0, 0.5f0, 0.16666667f0,
                        0.041666217f0, 0.008333249f0,
                        0.001394858f0, 0.00019924171f0))
end
#@@ 079_special_exp.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/exp.jl:96-100
function expb_kernel(::Val{10}, x::Float32)
    return evalpoly(x, (1.0f0, 2.3025851f0, 2.650949f0,
                        2.0346787f0, 1.1712426f0, 0.53937745f0,
                        0.20788547f0, 0.06837386f0))
end

#@ base/special/exp.jl:106-106
const JU_MASK = typemax(UInt64)>>12

#@ base/special/exp.jl:107-107
const JL_MASK = typemax(UInt64)>>8

#@ base/special/exp.jl:108-108
const JU_CONST = 0x3FF0000000000000

#@ base/special/exp.jl:109-109
const JL_CONST = 0x3C00000000000000
#@@ 080_special_exp.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/exp.jl:125-175
const J_TABLE = (0x0000000000000000, 0xaac00b1afa5abcbe, 0x9b60163da9fb3335, 0xab502168143b0280, 0xadc02c9a3e778060,
                 0x656037d42e11bbcc, 0xa7a04315e86e7f84, 0x84c04e5f72f654b1, 0x8d7059b0d3158574, 0xa510650a0e3c1f88,
                 0xa8d0706b29ddf6dd, 0x83207bd42b72a836, 0x6180874518759bc8, 0xa4b092bdf66607df, 0x91409e3ecac6f383,
                 0x85d0a9c79b1f3919, 0x98a0b5586cf9890f, 0x94f0c0f145e46c85, 0x9010cc922b7247f7, 0xa210d83b23395deb,
                 0x4030e3ec32d3d1a2, 0xa5b0efa55fdfa9c4, 0xae40fb66affed31a, 0x8d41073028d7233e, 0xa4911301d0125b50,
                 0xa1a11edbab5e2ab5, 0xaf712abdc06c31cb, 0xae8136a814f204aa, 0xa661429aaea92ddf, 0xa9114e95934f312d,
                 0x82415a98c8a58e51, 0x58f166a45471c3c2, 0xab9172b83c7d517a, 0x70917ed48695bbc0, 0xa7718af9388c8de9,
                 0x94a1972658375d2f, 0x8e51a35beb6fcb75, 0x97b1af99f8138a1c, 0xa351bbe084045cd3, 0x9001c82f95281c6b,
                 0x9e01d4873168b9aa, 0xa481e0e75eb44026, 0xa711ed5022fcd91c, 0xa201f9c18438ce4c, 0x8dc2063b88628cd6,
                 0x935212be3578a819, 0x82a21f49917ddc96, 0x8d322bdda27912d1, 0x99b2387a6e756238, 0x8ac2451ffb82140a,
                 0x8ac251ce4fb2a63f, 0x93e25e85711ece75, 0x82b26b4565e27cdd, 0x9e02780e341ddf29, 0xa2d284dfe1f56380,
                 0xab4291ba7591bb6f, 0x86129e9df51fdee1, 0xa352ab8a66d10f12, 0xafb2b87fd0dad98f, 0xa572c57e39771b2e,
                 0x9002d285a6e4030b, 0x9d12df961f641589, 0x71c2ecafa93e2f56, 0xaea2f9d24abd886a, 0x86f306fe0a31b715,
                 0x89531432edeeb2fd, 0x8a932170fc4cd831, 0xa1d32eb83ba8ea31, 0x93233c08b26416ff, 0xab23496266e3fa2c,
                 0xa92356c55f929ff0, 0xa8f36431a2de883a, 0xa4e371a7373aa9ca, 0xa3037f26231e7549, 0xa0b38cae6d05d865,
                 0xa3239a401b7140ee, 0xad43a7db34e59ff6, 0x9543b57fbfec6cf4, 0xa083c32dc313a8e4, 0x7fe3d0e544ede173,
                 0x8ad3dea64c123422, 0xa943ec70df1c5174, 0xa413fa4504ac801b, 0x8bd40822c367a024, 0xaf04160a21f72e29,
                 0xa3d423fb27094689, 0xab8431f5d950a896, 0x88843ffa3f84b9d4, 0x48944e086061892d, 0xae745c2042a7d231,
                 0x9c946a41ed1d0057, 0xa1e4786d668b3236, 0x73c486a2b5c13cd0, 0xab1494e1e192aed1, 0x99c4a32af0d7d3de,
                 0xabb4b17dea6db7d6, 0x7d44bfdad5362a27, 0x9054ce41b817c114, 0x98e4dcb299fddd0d, 0xa564eb2d81d8abfe,
                 0xa5a4f9b2769d2ca6, 0x7a2508417f4531ee, 0xa82516daa2cf6641, 0xac65257de83f4eee, 0xabe5342b569d4f81,
                 0x879542e2f4f6ad27, 0xa8a551a4ca5d920e, 0xa7856070dde910d1, 0x99b56f4736b527da, 0xa7a57e27dbe2c4ce,
                 0x82958d12d497c7fd, 0xa4059c0827ff07cb, 0x9635ab07dd485429, 0xa245ba11fba87a02, 0x3c45c9268a5946b7,
                 0xa195d84590998b92, 0x9ba5e76f15ad2148, 0xa985f6a320dceb70, 0xa60605e1b976dc08, 0x9e46152ae6cdf6f4,
                 0xa636247eb03a5584, 0x984633dd1d1929fd, 0xa8e6434634ccc31f, 0xa28652b9febc8fb6, 0xa226623882552224,
                 0xa85671c1c70833f5, 0x60368155d44ca973, 0x880690f4b19e9538, 0xa216a09e667f3bcc, 0x7a36b052fa75173e,
                 0xada6c012750bdabe, 0x9c76cfdcddd47645, 0xae46dfb23c651a2e, 0xa7a6ef9298593ae4, 0xa9f6ff7df9519483,
                 0x59d70f7466f42e87, 0xaba71f75e8ec5f73, 0xa6f72f8286ead089, 0xa7a73f9a48a58173, 0x90474fbd35d7cbfd,
                 0xa7e75feb564267c8, 0x9b777024b1ab6e09, 0x986780694fde5d3f, 0x934790b938ac1cf6, 0xaaf7a11473eb0186,
                 0xa207b17b0976cfda, 0x9f17c1ed0130c132, 0x91b7d26a62ff86f0, 0x7057e2f336cf4e62, 0xabe7f3878491c490,
                 0xa6c80427543e1a11, 0x946814d2add106d9, 0xa1582589994cce12, 0x9998364c1eb941f7, 0xa9c8471a4623c7ac,
                 0xaf2857f4179f5b20, 0xa01868d99b4492ec, 0x85d879cad931a436, 0x99988ac7d98a6699, 0x9d589bd0a478580f,
                 0x96e8ace5422aa0db, 0x9ec8be05bad61778, 0xade8cf3216b5448b, 0xa478e06a5e0866d8, 0x85c8f1ae99157736,
                 0x959902fed0282c8a, 0xa119145b0b91ffc5, 0xab2925c353aa2fe1, 0xae893737b0cdc5e4, 0xa88948b82b5f98e4,
                 0xad395a44cbc8520e, 0xaf296bdd9a7670b2, 0xa1797d829fde4e4f, 0x7ca98f33e47a22a2, 0xa749a0f170ca07b9,
                 0xa119b2bb4d53fe0c, 0x7c79c49182a3f090, 0xa579d674194bb8d4, 0x7829e86319e32323, 0xaad9fa5e8d07f29d,
                 0xa65a0c667b5de564, 0x9c6a1e7aed8eb8bb, 0x963a309bec4a2d33, 0xa2aa42c980460ad7, 0xa16a5503b23e255c,
                 0x650a674a8af46052, 0x9bca799e1330b358, 0xa58a8bfe53c12e58, 0x90fa9e6b5579fdbf, 0x889ab0e521356eba,
                 0xa81ac36bbfd3f379, 0x97ead5ff3a3c2774, 0x97aae89f995ad3ad, 0xa5aafb4ce622f2fe, 0xa21b0e07298db665,
                 0x94db20ce6c9a8952, 0xaedb33a2b84f15fa, 0xac1b468415b749b0, 0xa1cb59728de55939, 0x92ab6c6e29f1c52a,
                 0xad5b7f76f2fb5e46, 0xa24b928cf22749e3, 0xa08ba5b030a10649, 0xafcbb8e0b79a6f1e, 0x823bcc1e904bc1d2,
                 0xafcbdf69c3f3a206, 0xa08bf2c25bd71e08, 0xa89c06286141b33c, 0x811c199bdd85529c, 0xa48c2d1cd9fa652b,
                 0x9b4c40ab5fffd07a, 0x912c544778fafb22, 0x928c67f12e57d14b, 0xa86c7ba88988c932, 0x71ac8f6d9406e7b5,
                 0xaa0ca3405751c4da, 0x750cb720dcef9069, 0xac5ccb0f2e6d1674, 0xa88cdf0b555dc3f9, 0xa2fcf3155b5bab73,
                 0xa1ad072d4a07897b, 0x955d1b532b08c968, 0xa15d2f87080d89f1, 0x93dd43c8eacaa1d6, 0x82ed5818dcfba487,
                 0x5fed6c76e862e6d3, 0xa77d80e316c98397, 0x9a0d955d71ff6075, 0x9c2da9e603db3285, 0xa24dbe7cd63a8314,
                 0x92ddd321f301b460, 0xa1ade7d5641c0657, 0xa72dfc97337b9b5e, 0xadae11676b197d16, 0xa42e264614f5a128,
                 0xa30e3b333b16ee11, 0x839e502ee78b3ff6, 0xaa7e653924676d75, 0x92de7a51fbc74c83, 0xa77e8f7977cdb73f,
                 0xa0bea4afa2a490d9, 0x948eb9f4867cca6e, 0xa1becf482d8e67f0, 0x91cee4aaa2188510, 0x9dcefa1bee615a27,
                 0xa66f0f9c1cb64129, 0x93af252b376bba97, 0xacdf3ac948dd7273, 0x99df50765b6e4540, 0x9faf6632798844f8,
                 0xa12f7bfdad9cbe13, 0xaeef91d802243c88, 0x874fa7c1819e90d8, 0xacdfbdba3692d513, 0x62efd3c22b8f71f1, 0x74afe9d96b2a23d9)
#@@ 081_special_exp.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/exp.jl:178-184
Base.@assume_effects :nothrow function table_unpack(ind::Int32)
    ind = ind & 255 + 1 # 255 == length(J_TABLE) - 1
    j = getfield(J_TABLE, ind) # use getfield so the compiler can prove consistent
    jU = reinterpret(Float64, JU_CONST | (j&JU_MASK))
    jL = reinterpret(Float64, JL_CONST | (j>>8))
    return jU, jL
end

#@ base/special/exp.jl:207-231
@inline function exp_impl(x::Float64, base)
    T = Float64
    N_float = muladd(x, LogBo256INV(base, T), MAGIC_ROUND_CONST(T))
    N = reinterpret(UInt64, N_float) % Int32
    N_float -=  MAGIC_ROUND_CONST(T) #N_float now equals round(x*LogBo256INV(base, T))
    r = muladd(N_float, LogBo256U(base, T), x)
    r = muladd(N_float, LogBo256L(base, T), r)
    k = N >> 8
    jU, jL = table_unpack(N)
    small_part =  muladd(jU, expm1b_kernel(base, r), jL) + jU

    if !(abs(x) <= SUBNORM_EXP(base, T))
        isnan(x) && return x
        x >= MAX_EXP(base, T) && return Inf
        x <= MIN_EXP(base, T) && return 0.0
        if k <= -53
            # The UInt64 forces promotion. (Only matters for 32 bit systems.)
            twopk = ((k % UInt64) +% UInt64(53)) << 52
            return reinterpret(T, twopk +% reinterpret(UInt64, small_part))*0x1p-53
        end
        #k == 1024 && return (small_part * 2.0) * 0x1p1023
    end
    twopk = Int64(k) << 52
    return reinterpret(T, twopk + reinterpret(Int64, small_part))
end

#@ base/special/exp.jl:233-259
@inline function exp_impl(x::Float64, xlo::Float64, base)
    T = Float64
    N_float = muladd(x, LogBo256INV(base, T), MAGIC_ROUND_CONST(T))
    N = reinterpret(UInt64, N_float) % Int32
    N_float -=  MAGIC_ROUND_CONST(T) #N_float now equals round(x*LogBo256INV(base, T))
    r = muladd(N_float, LogBo256U(base, T), x)
    r = muladd(N_float, LogBo256L(base, T), r)
    k = N >> 8
    jU, jL = table_unpack(N)
    kern = expm1b_kernel(base, r)
    very_small = muladd(kern, jU*xlo, jL)
    hi, lo = Base.canonicalize2(1.0, kern)
    small_part = fma(jU, hi, muladd(jU, (lo+xlo), very_small))
    if !(abs(x) <= SUBNORM_EXP(base, T))
        isnan(x) && return x
        x >= MAX_EXP(base, T) && return Inf
        x <= MIN_EXP(base, T) && return 0.0
        if k <= -53
            # The UInt64 forces promotion. (Only matters for 32 bit systems.)
            twopk = ((k % UInt64) +% UInt64(53)) << 52
            return reinterpret(T, twopk +% reinterpret(UInt64, small_part))*0x1p-53
        end
        k == 1024 && return (small_part * 2.0) * 0x1p1023
    end
    twopk = Int64(k) << 52
    return reinterpret(T, twopk + reinterpret(Int64, small_part))
end

#@ base/special/exp.jl:260-274
@inline function exp_impl_fast(x::Float64, base)
    T = Float64
    x >= MAX_EXP(base, T) && return Inf
    x <= -SUBNORM_EXP(base, T) && return 0.0
    N_float = muladd(x, LogBo256INV(base, T), MAGIC_ROUND_CONST(T))
    N = reinterpret(UInt64, N_float) % Int32
    N_float -=  MAGIC_ROUND_CONST(T) #N_float now equals round(x*LogBo256INV(base, T))
    r = muladd(N_float, LogBo256U(base, T), x)
    r = muladd(N_float, LogBo256L(base, T), r)
    k = N >> 8
    jU, _ = table_unpack(N)
    small_part =  muladd(jU, expm1b_kernel(base, r), jU)
    twopk = Int64(k) << 52
    return reinterpret(T, twopk + reinterpret(Int64, small_part))
end

#@ base/special/exp.jl:276-295
@inline function exp_impl(x::Float32, base)
    T = Float32
    N_float = round(x*LogBINV(base, T))
    N = unsafe_trunc(Int32, N_float)
    r = muladd(N_float, LogBU(base, T), x)
    r = muladd(N_float, LogBL(base, T), r)
    small_part = expb_kernel(base, r)
    power = (N+Int32(127))
    x > MAX_EXP(base, T) && return Inf32
    x < MIN_EXP(base, T) && return 0.0f0
    if x <= -SUBNORM_EXP(base, T)
        power += Int32(24)
        small_part *= Float32(0x1p-24)
    end
    if N == 128
        power -= Int32(1)
        small_part *= 2f0
    end
    return small_part * reinterpret(T, power << Int32(23))
end

#@ base/special/exp.jl:297-308
@inline function exp_impl_fast(x::Float32, base)
    T = Float32
    x >= MAX_EXP(base, T) && return Inf32
    x <= -SUBNORM_EXP(base, T) && return 0f0
    N_float = round(x*LogBINV(base, T))
    N = unsafe_trunc(Int32, N_float)
    r = muladd(N_float, LogBU(base, T), x)
    r = muladd(N_float, LogBL(base, T), r)
    small_part = expb_kernel(base, r)
    twopk = reinterpret(T, (N+Int32(127)) << Int32(23))
    return twopk*small_part
end
#@@ 082_special_exp.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/exp.jl:310-323
@inline function exp_impl(a::Float16, base)
    T = Float32
    x = T(a)
    N_float = round(x*LogBINV(base, T))
    N = unsafe_trunc(Int32, N_float)
    r = muladd(N_float, LogB(base, Float16), x)
    small_part = expb_kernel(base, r)
    if !(abs(x) <= 25)
        x > 16 && return Inf16
        x < 25 && return zero(Float16)
    end
    twopk = reinterpret(T, (N+Int32(127)) << Int32(23))
    return Float16(twopk*small_part)
end

#@ base/special/exp.jl:325-332 made 329 in Math
@noinline exp2(x::Union{Float16, Float32, Float64}) = exp_impl(x, Val{2}())

#@ base/special/exp.jl:325-332 made 330 in Math
@noinline exp2_fast(x::Union{Float32, Float64}) = exp_impl_fast(x, Val{2}())

#@ base/special/exp.jl:325-332 made 329 in Math
@noinline exp(x::Union{Float16, Float32, Float64}) = exp_impl(x, Val{:ℯ}())

#@ base/special/exp.jl:325-332 made 330 in Math
@noinline exp_fast(x::Union{Float32, Float64}) = exp_impl_fast(x, Val{:ℯ}())

#@ base/special/exp.jl:325-332 made 329 in Math
@noinline exp10(x::Union{Float16, Float32, Float64}) = exp_impl(x, Val{10}())

#@ base/special/exp.jl:325-332 made 330 in Math
@noinline exp10_fast(x::Union{Float32, Float64}) = exp_impl_fast(x, Val{10}())

#@ base/special/exp.jl:408-408
MAX_EXP(::Type{Float64}) =  709.7827128933845   # log 2^1023*(2-2^-52)

#@ base/special/exp.jl:409-409
MIN_EXP(::Type{Float64}) = -37.42994775023705   # log 2^-54

#@ base/special/exp.jl:410-410
MAX_EXP(::Type{Float32}) =  88.72284f0          # log 2^127 *(2-2^-23)

#@ base/special/exp.jl:411-411
MIN_EXP(::Type{Float32}) = -17.32868f0          # log 2^-25

#@ base/special/exp.jl:412-412
MAX_EXP(::Type{Float16}) =  Float16(11.09)      # log 2^15 *(2-2^-10)

#@ base/special/exp.jl:413-413
MIN_EXP(::Type{Float16}) = -Float16(8.32)       # log 2^-12

#@ base/special/exp.jl:415-415
Ln2INV(::Type{Float64}) = 1.4426950408889634

#@ base/special/exp.jl:416-416
Ln2(::Type{Float64}) = -0.6931471805599453

#@ base/special/exp.jl:417-417
Ln2INV(::Type{Float32}) = 1.442695f0

#@ base/special/exp.jl:418-418
Ln2(::Type{Float32}) = -0.6931472f0

#@ base/special/exp.jl:421-427
@inline function expm1_small(x::Float64)
    p = evalpoly(x, (0.16666666666666632, 0.04166666666666556, 0.008333333333401227,
                     0.001388888889068783, 0.00019841269447671544, 2.480157691845342e-5,
                     2.7558212415361945e-6, 2.758218402815439e-7, 2.4360682937111612e-8))
    p2 = exthorner(x, (1.0, .5, p))
    return fma(x, p2[1], x*p2[2])
end

#@ base/special/exp.jl:428-433
@inline function expm1_small(x::Float32)
    p = evalpoly(x, (0.16666666f0, 0.041666627f0, 0.008333682f0,
                     0.0013908712f0, 0.0001933096f0))
    p2 = exthorner(x, (1f0, .5f0, p))
    return fma(x, p2[1], x*p2[2])
end

#@ base/special/exp.jl:435-459
function expm1(x::Float64)
    T = Float64
    if -0.2876820724517809 <= x <= 0.22314355131420976
        return expm1_small(x)
    elseif !(abs(x)<=MIN_EXP(Float64))
        isnan(x) && return x
        x > MAX_EXP(Float64) && return Inf
        x < MIN_EXP(Float64) && return -1.0
    end

    N_float = muladd(x, LogBo256INV(Val(:ℯ), T), MAGIC_ROUND_CONST(T))
    N = reinterpret(UInt64, N_float) % Int32
    N_float -=  MAGIC_ROUND_CONST(T) #N_float now equals round(x*LogBo256INV(Val(:ℯ), T))
    r = muladd(N_float, LogBo256U(Val(:ℯ), T), x)
    r = muladd(N_float, LogBo256L(Val(:ℯ), T), r)
    k = Int64(N >> 8)
    jU, jL = table_unpack(N)
    p = expm1b_kernel(Val(:ℯ), r)
    twopk  = reinterpret(Float64, (1023+k) << 52)
    twopnk = reinterpret(Float64, (1023-k) << 52)
    k>=106 && return reinterpret(Float64, (1022+k) << 52)*(jU + muladd(jU, p, jL))*2
    k>=53 && return twopk*(jU + muladd(jU, p, (jL-twopnk)))
    k<=-2 && return twopk*(jU + muladd(jU, p, jL))-1
    return twopk*((jU-twopnk) + fma(jU, p, jL))
end

#@ base/special/exp.jl:461-476
function expm1(x::Float32)
    x > MAX_EXP(Float32) && return Inf32
    x < MIN_EXP(Float32) && return -1f0
    if -0.2876821f0 <=x <= 0.22314355f0
        return expm1_small(x)
    end
    x = Float64(x)
    N_float = round(x*Ln2INV(Float64))
    N = unsafe_trunc(Int64, N_float)
    r = muladd(N_float, Ln2(Float64), x)
    hi = evalpoly(r, (1.0, .5, 0.16666667546642386, 0.041666183019487026,
                      0.008332997481506921, 0.0013966479175977883, 0.0002004037059220124))
    small_part = r*hi
    twopk = reinterpret(Float64, (N+1023) << 52)
    return Float32(muladd(twopk, small_part, twopk-1.0))
end
#@@ 083_special_exp.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/exp.jl:478-492
function expm1(x::Float16)
    x > MAX_EXP(Float16) && return Inf16
    x < MIN_EXP(Float16) && return Float16(-1.0)
    x = Float32(x)
    if -0.2876821f0 <=x <= 0.22314355f0
        return Float16(x*evalpoly(x, (1f0, .5f0, 0.16666628f0, 0.04166785f0, 0.008351848f0, 0.0013675707f0)))
    end
    N_float = round(x*Ln2INV(Float32))
    N = unsafe_trunc(Int32, N_float)
    r = muladd(N_float, Ln2(Float32), x)
    hi = evalpoly(r, (1f0, .5f0, 0.16666667f0, 0.041665863f0, 0.008333111f0, 0.0013981499f0, 0.00019983904f0))
    small_part = r*hi
    twopk = reinterpret(Float32, (N+Int32(127)) << Int32(23))
    return Float16(muladd(twopk, small_part, twopk-1f0))
end
#@@ 084_special_hyperbolic.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/hyperbolic.jl:20-20
H_SMALL_X(::Type{Float64}) = 2.0^-28

#@ base/special/hyperbolic.jl:21-21
H_MEDIUM_X(::Type{Float64}) = 22.0

#@ base/special/hyperbolic.jl:23-23
H_SMALL_X(::Type{Float32}) = 2f-12

#@ base/special/hyperbolic.jl:24-24
H_MEDIUM_X(::Type{Float32}) = 9f0

#@ base/special/hyperbolic.jl:26-26
H_LARGE_X(::Type{Float64}) = 709.7822265633563 # nextfloat(709.7822265633562)

#@ base/special/hyperbolic.jl:28-28
H_LARGE_X(::Type{Float32}) = 88.72283f0

#@ base/special/hyperbolic.jl:30-30
SINH_SMALL_X(::Type{Float64}) = 2.1

#@ base/special/hyperbolic.jl:31-31
SINH_SMALL_X(::Type{Float32}) = 3.0f0

#@ base/special/hyperbolic.jl:34-42
function sinh_kernel(x::Float64)
    x2, x2lo = two_mul(x,x)
    hi_order = evalpoly(x2, (8.333333333336817e-3, 1.9841269840165435e-4,
                             2.7557319381151335e-6, 2.5052096530035283e-8,
                             1.6059550718903307e-10, 7.634842144412119e-13,
                             2.9696954760355812e-15))
    hi,lo = exthorner(x2, (1.0, 0.16666666666666635, hi_order))
    return muladd(x, hi, muladd(x, lo, x*x2lo*0.16666666666666635))
end

#@ base/special/hyperbolic.jl:44-50
function sinh_kernel(x::Float32)
    x=Float64(x)
    res = evalpoly(x*x, (1.0, 0.1666666779967941, 0.008333336726447933,
                         0.00019841001151414065, 2.7555538207080807e-6,
                         2.5143389765825282e-8, 1.6260094552031644e-10))
    return Float32(res*x)
end

#@ base/special/hyperbolic.jl:52-56
@inline function sinh16_kernel(x::Float32)
    res = evalpoly(x*x, (1.0f0, 0.16666667f0, 0.008333337f0, 0.00019841001f0,
                         2.7555539f-6, 2.514339f-8, 1.6260095f-10))
    return Float16(res*x)
end

#@ base/special/hyperbolic.jl:58-80
function sinh(x::T) where T<:Union{Float32,Float64}
    # Method
    # mathematically sinh(x) is defined to be (exp(x)-exp(-x))/2
    #    1. Sometimes replace x by |x| (sinh(-x) = -sinh(x)).
    #    2. Find the branch and the expression to calculate and return it
    #      a)   0 <= x < SINH_SMALL_X
    #               approximate sinh(x) with a  minimax polynomial
    #      b)   SINH_SMALL_X <= x < H_LARGE_X
    #               return sinh(x) = (exp(x) - exp(-x))/2
    #      d)   H_LARGE_X  <= x
    #               return sinh(x) = exp(x/2)/2 * exp(x/2)
    #               Note that this branch automatically deals with Infs and NaNs

    absx = abs(x)
    if absx <= SINH_SMALL_X(T)
        return sinh_kernel(x)
    elseif absx >= H_LARGE_X(T)
        E = exp(T(.5)*absx)
        return copysign(T(.5)*E*E, x)
    end
    E = exp(absx)
    return copysign(T(.5)*(E - 1/E),x)
end

#@ base/special/hyperbolic.jl:82-88
function Base.sinh(a::Float16)
    x = Float32(a)
    absx = abs(x)
    absx <= SINH_SMALL_X(Float32) && return sinh16_kernel(x)
    E = exp(absx)
    return Float16(copysign(.5f0*(E - 1/E),x))
end

#@ base/special/hyperbolic.jl:90-90
COSH_SMALL_X(::Type{T}) where T= one(T)

#@ base/special/hyperbolic.jl:92-94
function cosh_kernel(x2::Float32)
    return evalpoly(x2, (1.0f0, 0.49999997f0, 0.041666888f0, 0.0013882756f0, 2.549933f-5))
end

#@ base/special/hyperbolic.jl:96-101
function cosh_kernel(x2::Float64)
    return evalpoly(x2, (1.0, 0.5000000000000002, 0.04166666666666269,
                         1.3888888889206764e-3, 2.4801587176784207e-5,
                         2.7557345825742837e-7, 2.0873617441235094e-9,
                         1.1663435515945578e-11))
end

#@ base/special/hyperbolic.jl:103-125
function cosh(x::T) where T<:Union{Float32,Float64}
    # Method
    # mathematically cosh(x) is defined to be (exp(x)+exp(-x))/2
    #    1. Replace x by |x| (cosh(x) = cosh(-x)).
    #    2. Find the branch and the expression to calculate and return it
    #      a)   x <= COSH_SMALL_X
    #               approximate cosh(x) with a minimax polynomial
    #      b)   COSH_SMALL_X <= x < H_LARGE_X
    #               return cosh(x) = (exp(x) + exp(-x))/2
    #      e)   H_LARGE_X  <= x
    #               return cosh(x) = exp(x/2)/2 * exp(x/2)
    #               Note that this branch automatically deals with Infs and NaNs

    absx = abs(x)
    if absx <= COSH_SMALL_X(T)
        return cosh_kernel(x*x)
    elseif absx >= H_LARGE_X(T)
        E = exp(T(.5)*absx)
        return T(.5)*E*E
    end
    E = exp(absx)
    return T(.5)*(E + 1/E)
end

#@ base/special/hyperbolic.jl:129-134
function sech(x::T) where T<:Union{Float32,Float64}
    absx = abs(x)
    absx >= H_LARGE_X(T) || return inv(cosh(x))
    E = exp(T(-.5)*absx)
    return (2*E)*E
end
#@@ 085_special_hyperbolic.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/hyperbolic.jl:135-140
function csch(x::T) where T<:Union{Float32,Float64}
    absx = abs(x)
    absx >= H_LARGE_X(T) || return inv(sinh(x))
    E = exp(T(-.5)*absx)
    return copysign((2*E)*E, x)
end

#@ base/special/hyperbolic.jl:142-142
sech(x::Float16) = Float16(sech(Float32(x)))

#@ base/special/hyperbolic.jl:143-143
csch(x::Float16) = Float16(csch(Float32(x)))

#@ base/special/hyperbolic.jl:146-146
TANH_LARGE_X(::Type{Float64}) = 44.0

#@ base/special/hyperbolic.jl:147-147
TANH_LARGE_X(::Type{Float32}) = 18.0f0

#@ base/special/hyperbolic.jl:148-148
TANH_SMALL_X(::Type{Float64}) = 1.0

#@ base/special/hyperbolic.jl:149-149
TANH_SMALL_X(::Type{Float32}) = 1.3862944f0       #2*log(2)

#@ base/special/hyperbolic.jl:150-156
@inline function tanh_kernel(x::Float64)
    return evalpoly(x, (1.0, -0.33333333333332904, 0.13333333333267555,
                        -0.05396825393066753, 0.02186948742242217,
                        -0.008863215974794633, 0.003591910693118715,
                        -0.0014542587440487815, 0.0005825521659411748,
                        -0.00021647574085351332, 5.5752458452673005e-5))
end

#@ base/special/hyperbolic.jl:157-160
@inline function tanh_kernel(x::Float32)
    return evalpoly(x, (1.0f0, -0.3333312f0, 0.13328037f0,
                        -0.05350336f0, 0.019975215f0, -0.0050525228f0))
end

#@ base/special/hyperbolic.jl:161-177
function tanh(x::T) where T<:Union{Float32, Float64}
    # Method
    # mathematically tanh(x) is defined to be (exp(x)-exp(-x))/(exp(x)+exp(-x))
    #    1. reduce x to non-negative by tanh(-x) = -tanh(x).
    #    2. Find the branch and the expression to calculate and return it
    #      a) 0 <= x < H_SMALL_X
    #             Use a minimax polynomial over the range
    #      b) H_SMALL_X <= x < TANH_LARGE_X
    #           1 - 2/(exp(2x) + 1)
    #      c) TANH_LARGE_X <= x
    #            return 1
    abs2x = abs(2x)
    abs2x >= TANH_LARGE_X(T) && return copysign(one(T), x)
    abs2x <= TANH_SMALL_X(T) && return x*tanh_kernel(x*x)
    k = exp(abs2x)
    return copysign(1 - 2/(k+1), x)
end

#@ base/special/hyperbolic.jl:180-180
AH_LN2(::Type{Float64}) = 6.93147180559945286227e-01

#@ base/special/hyperbolic.jl:181-181
AH_LN2(::Type{Float32}) = 6.9314718246f-01

#@ base/special/hyperbolic.jl:183-219
@assume_effects :nothrow function asinh(x::T) where T <: Union{Float32, Float64}
    # Method
    # mathematically asinh(x) = sign(x)*log(|x| + sqrt(x*x + 1))
    # is the principle value of the inverse hyperbolic sine
    # 1. Find the branch and the expression to calculate and return it
    #    a) |x| < 2^-28
    #        return x
    #    b) |x| < 2
    #        return sign(x)*log1p(|x| + x^2/(1 + sqrt(1+x^2)))
    #    c) 2 <= |x| < 2^28
    #        return sign(x)*log(2|x|+1/(|x|+sqrt(x*x+1)))
    #    d) |x| >= 2^28
    #        return sign(x)*(log(x)+ln2))
    # Non-finite inputs are handled below; all log/log1p calls receive positive
    # arguments, so this function never throws for Float32/Float64.
    if !isfinite(x)
        return x
    end
    absx = abs(x)
    if absx < T(2)
        # in a)
        if absx < T(2)^-28
            return x
        end
        # in b)
        t = x*x
        w = log1p(absx + t/(T(1) + sqrt(T(1) + t)))
    elseif absx < T(2)^28
        # in c)
        t = absx
        w = log(T(2)*t + T(1)/(sqrt(x*x + T(1)) + t))
    else
        # in d)
        w = log(absx) + AH_LN2(T)
    end
    return copysign(w, x)
end

#@ base/special/hyperbolic.jl:222-222
@noinline acosh_domain_error(x) = throw(DomainError(x, "acosh(x) is only defined for x ≥ 1."))

#@ base/special/hyperbolic.jl:223-257
function acosh(x::T) where T <: Union{Float32, Float64}
    # Method
    # mathematically acosh(x) if defined to be log(x + sqrt(x*x-1))
    # 1. Find the branch and the expression to calculate and return it
    #     a) x = 1
    #         return log1p(t+sqrt(2.0*t+t*t)) where t=x-1.
    #     b) 1 < x < 2
    #         return log1p(t+sqrt(2.0*t+t*t)) where t=x-1.
    #     c) 2 <= x <
    #         return log(2x-1/(sqrt(x*x-1)+x))
    #     d) x >= 2^28
    #         return log(x)+ln2
    # Special cases:
    #     if x < 1 throw DomainError

    isnan(x) && return x

    if x < T(1)
        return acosh_domain_error(x)
    elseif x == T(1)
        # in a)
        return T(0)
    elseif x < T(2)
        # in b)
        t = x - T(1)
        return log1p(t + sqrt(T(2)*t + t*t))
    elseif x < T(2)^28
        # in c)
        t = x*x
        return log(T(2)*x - T(1)/(x+sqrt(t - T(1))))
    else
        # in d)
        return log(x) + AH_LN2(T)
    end
end
#@@ 086_special_hyperbolic.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/hyperbolic.jl:260-260
@noinline atanh_domain_error(x) = throw(DomainError(x, "atanh(x) is only defined for |x| ≤ 1."))

#@ base/special/hyperbolic.jl:261-286
function atanh(x::T) where T <: Union{Float32, Float64}
    # Method
    # 1. Reduce x to positive by atanh(-x) = -atanh(x)
    # 2. Find the branch and the expression to calculate and return it
    #     a) 0 <= x < 0.5
    #         return 0.5*log1p(2x/(1-x))
    #     b) 0.5 <= x <= 1
    #         return 0.5*log((x+1)/(1-x))
    # Special cases:
    #    if |x| > 1 throw DomainError
    isnan(x) && return x

    absx = abs(x)

    if absx > 1
        atanh_domain_error(x)
    end
    if absx < T(0.5)
        # in a)
        t = log1p(T(2)*absx/(T(1)-absx))
    else
        # in b)
        t = log((T(1)+absx)/(T(1)-absx))
    end
    return T(0.5)*copysign(t, x)
end
#@@ 087_special_trig.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/trig.jl:4-7
struct DoubleFloat64
    hi::Float64
    lo::Float64
end

#@ base/special/trig.jl:8-10
struct DoubleFloat32
    hi::Float64
end

#@ base/special/trig.jl:84-84
@inline sin_kernel(x::Float32) = sin_kernel(DoubleFloat32(x))

#@ base/special/trig.jl:152-152
cos_kernel(x::Float32) = cos_kernel(DoubleFloat32(x))

#@ base/special/trig.jl:174-200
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

#@ base/special/trig.jl:202-202
_sincos(x::AbstractFloat) = sincos(x)

#@ base/special/trig.jl:203-203
_sincos(x) = (sin(x), cos(x))

#@ base/special/trig.jl:205-205
sincos(x) = _sincos(float(x))

#@ base/special/trig.jl:211-211
@inline sincos_kernel(y::Union{Float32, Float64, DoubleFloat32, DoubleFloat64}) = (sin_kernel(y), cos_kernel(y))

#@ base/special/trig.jl:214-232
function tan(x::T) where T<:Union{Float32, Float64}
    absx = abs(x)
    if absx < T(pi)/4
        if absx < sqrt(eps(T))/2 # first order dominates, but also allows tan(-0)=-0
            return x
        end
        return tan_kernel(x)
    elseif isnan(x)
        return x
    elseif isinf(x)
        return throw_finite_domainerror(:tan, x)
    end
    n, y = rem_pio2_kernel(x)
    if iseven(n)
        return tan_kernel(y,1)
    else
        return tan_kernel(y,-1)
    end
end

#@ base/special/trig.jl:234-234
@inline tan_kernel(y::Float64) = tan_kernel(DoubleFloat64(y, 0.0), 1)

#@ base/special/trig.jl:336-336
@inline tan_kernel(y::Float32) = tan_kernel(DoubleFloat32(y), 1)

#@ base/special/trig.jl:354-354
sin_kernel(x::Real) = sin(x)

#@ base/special/trig.jl:355-355
cos_kernel(x::Real) = cos(x)

#@ base/special/trig.jl:356-356
tan_kernel(x::Real) = tan(x)

#@ base/special/trig.jl:357-357
sincos_kernel(x::Real) = sincos(x)

#@ base/special/trig.jl:361-361
ASIN_X_MIN_THRESHOLD(::Type{Float32}) = 2.0f0^-12

#@ base/special/trig.jl:362-362
ASIN_X_MIN_THRESHOLD(::Type{Float64}) = sqrt(eps(Float64))

#@ base/special/trig.jl:389-389
@inline arc_tRt(t) = arc_p(t)/arc_q(t)

#@ base/special/trig.jl:392-418
@inline function asin_kernel(t::Float64, x::Float64)
    # we use that for 1/2 <= x < 1 we have
    #     asin(x) = pi/2-2*asin(sqrt((1-x)/2))
    # Let y = (1-x), z = y/2, s := sqrt(z), and pio2_hi+pio2_lo=pi/2;
    # then for x>0.98
    #     asin(x) = pi/2 - 2*(s+s*z*R(z))
    #         = pio2_hi - (2*(s+s*z*R(z)) - pio2_lo)
    # For x<=0.98, let pio4_hi = pio2_hi/2, then
    #     f = hi part of s;
    #     c = sqrt(z) - f = (z-f*f)/(s+f)     ...f+c=sqrt(z)
    #  and
    #     asin(x) = pi/2 - 2*(s+s*z*R(z))
    #         = pio4_hi+(pio4-2s)-(2s*z*R(z)-pio2_lo)
    #         = pio4_hi+(pio4-2f)-(2s*z*R(z)-(pio2_lo+2c))
    pio2_lo = 6.12323399573676603587e-17
    s = sqrt_llvm(t)
    tRt = arc_tRt(t)
    if abs(x) >= 0.975 # |x| > 0.975
        return flipsign(pi/2 - (2.0*(s + s*tRt) - pio2_lo), x)
    else
        s0 = reinterpret(Float64, (reinterpret(UInt64, s) >> 32) << 32)
        c = (t - s0*s0)/(s + s0)
        p = 2.0*s*tRt - (pio2_lo - 2.0*c)
        q = pi/4 - 2.0*s0
        return flipsign(pi/4 - (p-q), x)
    end
end

#@ base/special/trig.jl:419-423
@inline function asin_kernel(t::Float32, x::Float32)
    s = sqrt_llvm(Float64(t))
    tRt = arc_tRt(t) # rational approximation
    flipsign(Float32(pi/2 - 2*(s + s*tRt)), x)
end

#@ base/special/trig.jl:425-425
@noinline asin_domain_error(x) = throw(DomainError(x, "asin(x) is not defined for |x| > 1."))
#@@ 088_special_trig.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/trig.jl:426-450
function asin(x::T) where T<:Union{Float32, Float64}
    # Since  asin(x) = x + x^3/6 + x^5*3/40 + x^7*15/336 + ...
    # we approximate asin(x) on [0,0.5] by
    #     asin(x) = x + x*x^2*R(x^2)
    # where
    #     R(x^2) is a rational approximation of (asin(x)-x)/x^3
    # and its remez error is bounded by
    #     |(asin(x)-x)/x^3 - R(x^2)| < 2^(-58.75)
    absx = abs(x)
    if absx >= T(1.0) # |x|>= 1
        if absx == T(1.0)
            return flipsign(T(pi)/2, x)
        end
        asin_domain_error(x)
    elseif absx < T(1.0)/2
        # if |x| sufficiently small, |x| is a good approximation
        if absx < ASIN_X_MIN_THRESHOLD(T)
            return x
        end
        return muladd(x, arc_tRt(x*x), x)
    end
    # else 1/2 <= |x| < 1
    t = (T(1.0) - absx)/2
    return asin_kernel(t, x)
end

#@ base/special/trig.jl:453-453
ATAN_1_O_2_HI(::Type{Float64}) = 4.63647609000806093515e-01 # atan(0.5).hi

#@ base/special/trig.jl:454-454
ATAN_2_O_2_HI(::Type{Float64}) = 7.85398163397448278999e-01 # atan(1.0).hi

#@ base/special/trig.jl:455-455
ATAN_3_O_2_HI(::Type{Float64}) = 9.82793723247329054082e-01 # atan(1.5).hi

#@ base/special/trig.jl:456-456
ATAN_INF_HI(::Type{Float64}) = 1.57079632679489655800e+00 # atan(Inf).hi

#@ base/special/trig.jl:458-458
ATAN_1_O_2_HI(::Type{Float32}) = 4.6364760399f-01 # atan(0.5).hi

#@ base/special/trig.jl:459-459
ATAN_2_O_2_HI(::Type{Float32}) = 7.8539812565f-01 # atan(1.0).hi

#@ base/special/trig.jl:460-460
ATAN_3_O_2_HI(::Type{Float32}) = 9.8279368877f-01 # atan(1.5).hi

#@ base/special/trig.jl:461-461
ATAN_INF_HI(::Type{Float32}) = 1.5707962513f+00 # atan(Inf).hi

#@ base/special/trig.jl:463-463
ATAN_1_O_2_LO(::Type{Float64}) = 2.26987774529616870924e-17 # atan(0.5).lo

#@ base/special/trig.jl:464-464
ATAN_2_O_2_LO(::Type{Float64}) = 3.06161699786838301793e-17 # atan(1.0).lo

#@ base/special/trig.jl:465-465
ATAN_3_O_2_LO(::Type{Float64}) = 1.39033110312309984516e-17 # atan(1.5).lo

#@ base/special/trig.jl:466-466
ATAN_INF_LO(::Type{Float64}) = 6.12323399573676603587e-17 # atan(Inf).lo

#@ base/special/trig.jl:468-468
ATAN_1_O_2_LO(::Type{Float32}) = 5.0121582440f-09  # atan(0.5).lo

#@ base/special/trig.jl:469-469
ATAN_2_O_2_LO(::Type{Float32}) = 3.7748947079f-08  # atan(1.0).lo

#@ base/special/trig.jl:470-470
ATAN_3_O_2_LO(::Type{Float32}) = 3.4473217170f-08  # atan(1.5).lo

#@ base/special/trig.jl:471-471
ATAN_INF_LO(::Type{Float32}) = 7.5497894159f-08  # atan(Inf).lo

#@ base/special/trig.jl:473-473
ATAN_LARGE_X(::Type{Float64}) = 2.0^66 # seems too large? 2.0^60 gives the same

#@ base/special/trig.jl:474-474
ATAN_SMALL_X(::Type{Float64}) = 2.0^-27

#@ base/special/trig.jl:475-475
ATAN_LARGE_X(::Type{Float32}) = 2.0f0^26

#@ base/special/trig.jl:476-476
ATAN_SMALL_X(::Type{Float32}) = 2.0f0^-12

#@ base/special/trig.jl:493-498
@inline function atan_pq(x)
    x² = x*x
    x⁴ = x²*x²
    # break sum from i=0 to 10 aT[i]z**(i+1) into odd and even poly
    atan_p(x², x⁴), atan_q(x⁴)
end
#@@ 089_special_trig.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/trig.jl:500-554
function atan(x::T) where T<:Union{Float32, Float64}
    # Method
    #   1. Reduce x to positive by atan(x) = -atan(-x).
    #   2. According to the integer k=4t+0.25 chopped, t=x, the argument
    #      is further reduced to one of the following intervals and the
    #      arctangent of t is evaluated by the corresponding formula:
    #
    #      [0,7/16]      atan(x) = t-t^3*(a1+t^2*(a2+...(a10+t^2*a11)...)
    #      [7/16,11/16]  atan(x) = atan(1/2) + atan( (t-0.5)/(1+t/2) )
    #      [11/16.19/16] atan(x) = atan( 1 ) + atan( (t-1)/(1+t) )
    #      [19/16,39/16] atan(x) = atan(3/2) + atan( (t-1.5)/(1+1.5t) )
    #      [39/16,INF]   atan(x) = atan(INF) + atan( -1/t )
    #
    #  If isnan(x) is true, then the nan value will eventually be passed to
    #  atan_pq(x) and return the appropriate nan value.

    absx = abs(x)
    if absx >= ATAN_LARGE_X(T)
        return copysign(T(1.5707963267948966), x)
    end
    if absx < T(7/16)
        # no reduction needed
        if absx < ATAN_SMALL_X(T)
            return x
        end
        p, q = atan_pq(x)
        return x - x*(p + q)
    end
    xsign = sign(x)
    if absx < T(19/16) # 7/16 <= |x| < 19/16
        if absx < T(11/16) # 7/16 <= |x| <11/16
            hi = ATAN_1_O_2_HI(T)
            lo = ATAN_1_O_2_LO(T)
            x = (T(2.0)*absx - T(1.0))/(T(2.0) + absx)
        else # 11/16 <= |x| < 19/16
            hi = ATAN_2_O_2_HI(T)
            lo = ATAN_2_O_2_LO(T)
            x  = (absx - T(1.0))/(absx + T(1.0))
        end
    else
        if absx < T(39/16)  # 19/16 <= |x| < 39/16
            hi = ATAN_3_O_2_HI(T)
            lo = ATAN_3_O_2_LO(T)
            x = (absx - T(1.5))/(T(1.0) + T(1.5)*absx)
        else # 39/16 <= |x| < upper threshold (2.0^66 or 2.0f0^26)
            hi = ATAN_INF_HI(T)
            lo = ATAN_INF_LO(T)
            x  = -T(1.0)/absx
        end
    end
    # end of argument reduction
    p, q = atan_pq(x)
    z = hi - ((x*(p + q) - lo) - x)
    copysign(z, xsign)
end

#@ base/special/trig.jl:556-556
ATAN2_PI_LO(::Type{Float32}) = -8.7422776573f-08

#@ base/special/trig.jl:557-557
ATAN2_RATIO_BIT_SHIFT(::Type{Float32}) = 23

#@ base/special/trig.jl:558-558
ATAN2_RATIO_THRESHOLD(::Type{Float32}) = 26

#@ base/special/trig.jl:560-560
ATAN2_PI_LO(::Type{Float64}) = 1.2246467991473531772E-16

#@ base/special/trig.jl:561-561
ATAN2_RATIO_BIT_SHIFT(::Type{Float64}) = 20

#@ base/special/trig.jl:562-562
ATAN2_RATIO_THRESHOLD(::Type{Float64}) = 60
#@@ 090_special_trig.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/trig.jl:564-655
function atan(y::T, x::T) where T<:Union{Float32, Float64}
    # Method :
    #    M1) Reduce y to positive by atan2(y,x)=-atan2(-y,x).
    #    M2) Reduce x to positive by (if x and y are unexceptional):
    #        ARG (x+iy) = arctan(y/x)          ... if x > 0,
    #        ARG (x+iy) = pi - arctan[y/(-x)]   ... if x < 0,
    #
    # Special cases:
    #
    #    S1) ATAN2((anything), NaN ) is NaN;
    #    S2) ATAN2(NAN , (anything) ) is NaN;
    #    S3) ATAN2(+-0, +(anything but NaN)) is +-0  ;
    #    S4) ATAN2(+-0, -(anything but NaN)) is +-pi ;
    #    S5) ATAN2(+-(anything but 0 and NaN), 0) is +-pi/2;
    #    S6) ATAN2(+-(anything but INF and NaN), +INF) is +-0 ;
    #    S7) ATAN2(+-(anything but INF and NaN), -INF) is +-pi;
    #    S8) ATAN2(+-INF,+INF ) is +-pi/4 ;
    #    S9) ATAN2(+-INF,-INF ) is +-3pi/4;
    #    S10) ATAN2(+-INF, (anything but,0,NaN, and INF)) is +-pi/2;
    if isnan(x) | isnan(y) # S1 or S2
        return isnan(x) ? x : y
    end

    if x == T(1.0) # then y/x = y and x > 0, see M2
        return atan(y)
    end
    # generate an m ∈ {0, 1, 2, 3} to branch off of
    m = 2*signbit(x) + 1*signbit(y)

    if iszero(y)
        if m == 0 || m == 1
            return y # atan(+-0, +anything) = +-0
        elseif m == 2
            return T(pi) # atan(+0, -anything) = pi
        elseif m == 3
            return -T(pi) # atan(-0, -anything) =-pi
        end
    elseif iszero(x)
        return flipsign(T(pi)/2, y)
    end

    if isinf(x)
        if isinf(y)
            if m == 0
                return T(pi)/4  # atan(+Inf), +Inf))
            elseif m == 1
                return -T(pi)/4 # atan(-Inf), +Inf))
            elseif m == 2
                return 3*T(pi)/4 # atan(+Inf, -Inf)
            elseif m == 3
                return -3*T(pi)/4 # atan(-Inf,-Inf)
            end
        else
            if m == 0
                return zero(T)  # atan(+...,+Inf) */
            elseif m == 1
                return -zero(T) # atan(-...,+Inf) */
            elseif m == 2
                return T(pi)    # atan(+...,-Inf) */
            elseif m == 3
                return -T(pi)   # atan(-...,-Inf) */
            end
        end
    end

    # x wasn't Inf, but y is
    isinf(y) && return copysign(T(pi)/2, y)

    ypw = poshighword(y)
    xpw = poshighword(x)
    # compute y/x for Float32
    k = reinterpret(Int32, ypw -% xpw)>>ATAN2_RATIO_BIT_SHIFT(T)

    if k > ATAN2_RATIO_THRESHOLD(T) # |y/x| >  threshold
        z=T(pi)/2+T(0.5)*ATAN2_PI_LO(T)
        m&=1;
    elseif x<0 && k < -ATAN2_RATIO_THRESHOLD(T) # 0 > |y|/x > threshold
        z = zero(T)
    else #safe to do y/x
        z = atan(abs(y/x))
    end

    if m == 0
        return z # atan(+,+)
    elseif m == 1
        return -z # atan(-,+)
    elseif m == 2
        return T(pi)-(z-ATAN2_PI_LO(T)) # atan(+,-)
    else # default case m == 3
        return (z-ATAN2_PI_LO(T))-T(pi) # atan(-,-)
    end
end

#@ base/special/trig.jl:657-657
ACOS_X_MIN_THRESHOLD(::Type{Float32}) = 2.0f0^-26

#@ base/special/trig.jl:658-658
ACOS_X_MIN_THRESHOLD(::Type{Float64}) = 2.0^-57

#@ base/special/trig.jl:659-659
PIO2_HI(::Type{Float32}) = 1.5707962513f+00

#@ base/special/trig.jl:660-660
PIO2_LO(::Type{Float32}) = 7.5497894159f-08

#@ base/special/trig.jl:661-661
PIO2_HI(::Type{Float64}) = 1.57079632679489655800e+00

#@ base/special/trig.jl:662-662
PIO2_LO(::Type{Float64}) = 6.12323399573676603587e-17

#@ base/special/trig.jl:663-663
ACOS_PI(::Type{Float32}) = 3.1415925026f+00

#@ base/special/trig.jl:664-664
ACOS_PI(::Type{Float64}) = 3.14159265358979311600e+00

#@ base/special/trig.jl:665-665
@inline ACOS_CORRECT_LOWWORD(::Type{Float32}, x) = reinterpret(Float32, (reinterpret(UInt32, x) & 0xfffff000))

#@ base/special/trig.jl:666-666
@inline ACOS_CORRECT_LOWWORD(::Type{Float64}, x) = reinterpret(Float64, (reinterpret(UInt64, x) >> 32) << 32)

#@ base/special/trig.jl:668-668
@noinline acos_domain_error(x) = throw(DomainError(x, "acos(x) not defined for |x| > 1"))
#@@ 091_special_trig.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/trig.jl:669-722
function acos(x::T) where T <: Union{Float32, Float64}
    # Method :
    #    acos(x)  = pi/2 - asin(x)
    #    acos(-x) = pi/2 + asin(x)
    # As a result, we use the same rational approximation (arc_tRt) as in asin.
    # See the comments in asin for more information about this approximation.
    # 1) For |x| <= 0.5
    #    acos(x) = pi/2 - (x + x*x^2*R(x^2))
    # 2) For x < -0.5
    #    acos(x) = pi - 2asin(sqrt((1 - |x|)/2))
    #        = pi - 0.5*(s+s*z*R(z))
    # where z=(1-|x|)/2, s=sqrt(z)
    # 3) For x > 0.5
    #     acos(x) = pi/2 - (pi/2 - 2asin(sqrt((1 - x)/2)))
    #        = 2asin(sqrt((1 - x)/2))
    #        = 2s + 2s*z*R(z)     ...z=(1 - x)/2, s=sqrt(z)
    #        = 2f + (2c + 2s*z*R(z))
    #    where f=hi part of s, and c = (z - f*f)/(s + f) is the correction term
    #    for f so that f + c ~ sqrt(z).

    # Special cases:
    #    4) if x is NaN, return x itself;
    #    5) if |x|>1 throw warning.

    absx = abs(x)
    if absx >= T(1.0)
        # acos(-1) = π, acos(1) = 0
        absx == T(1.0) && return x > T(0.0) ? T(0.0) : T(pi)
        # acos(x) is not defined for |x| > 1
        acos_domain_error(x) # see 5) above
    elseif absx < T(1.0)/2 # see 1) above
        # if |x| sufficiently small, acos(x) ≈ pi/2
        absx < ACOS_X_MIN_THRESHOLD(T) && return T(pi)/2
        # if |x| < 0.5 we have acos(x) = pi/2 - (x + x*x^2*R(x^2))
        return PIO2_HI(T) - (x - (PIO2_LO(T) - x*arc_tRt(x*x)))
    end
    z = (T(1.0) - absx)*T(0.5)
    zRz = arc_tRt(z)
    s = sqrt_llvm(z)
    if x < T(0.0) # see 2) above
        return ACOS_PI(T) - T(2.0)*(s + (zRz*s - PIO2_LO(T)))
    else # see 3) above
        # if x > 0.5 we have
        # acos(x) = pi/2 - (pi/2 - 2asin(sqrt((1-x)/2)))
        #         = 2asin(sqrt((1-x)/2))
        #         = 2s + 2s*z*R(z)    ...z=(1-x)/2, s=sqrt(z)
        #         = 2f + (2c + 2s*z*R(z))
        # where f=hi part of s, and c = (z-f*f)/(s+f) is the correction term
        # for f so that f+c ~ sqrt(z).
        df = ACOS_CORRECT_LOWWORD(T, s)
        c  = (z - df*df)/(s + df)
        return T(2.0)*(df + (zRz*s + c))
    end
end

#@ base/special/trig.jl:725-727
@inline function sinpi_kernel(x::Float64)
    _sinpi_kernel_f64(x)
end

#@ base/special/trig.jl:728-730
@inline function sinpi_kernel_wide(x::Float64)
    _sinpi_kernel_f64(x)
end

#@ base/special/trig.jl:731-733
@inline function sinpi_kernel(x::Float32)
    _sinpi_kernel_f32(x)
end

#@ base/special/trig.jl:734-738
@inline function sinpi_kernel_wide(x::Float32)
    x = Float64(x)
    return x*evalpoly(x*x, (3.1415926535762266, -5.167712769188119,
                            2.5501626483206374, -0.5992021090314925, 0.08100185277841528))
end

#@ base/special/trig.jl:740-742
@inline function sinpi_kernel(x::Float16)
    Float16(sinpi_kernel_wide(x))
end

#@ base/special/trig.jl:743-746
@inline function sinpi_kernel_wide(x::Float16)
    x = Float32(x)
    return x*evalpoly(x*x, (3.1415927f0, -5.1677127f0, 2.5501626f0, -0.5992021f0, 0.081001855f0))
end

#@ base/special/trig.jl:749-751
@inline function cospi_kernel(x::Float64)
    _cospi_kernel_f64(x)
end

#@ base/special/trig.jl:752-754
@inline function cospi_kernel_wide(x::Float64)
    _cospi_kernel_f64(x)
end

#@ base/special/trig.jl:755-757
@inline function cospi_kernel(x::Float32)
    _cospi_kernel_f32(x)
end

#@ base/special/trig.jl:758-762
@inline function cospi_kernel_wide(x::Float32)
    x = Float64(x)
    return evalpoly(x*x, (1.0, -4.934802200541122, 4.058712123568637,
                          -1.3352624040152927, 0.23531426791507182, -0.02550710082498761))
end

#@ base/special/trig.jl:763-765
@inline function cospi_kernel(x::Float16)
    Float16(cospi_kernel_wide(x))
end

#@ base/special/trig.jl:766-769
@inline function cospi_kernel_wide(x::Float16)
    x = Float32(x)
    return evalpoly(x*x, (1.0f0, -4.934802f0, 4.058712f0, -1.3352624f0, 0.23531426f0, -0.0255071f0))
end

#@ base/special/trig.jl:771-783
function _cospi_kernel(x::AbstractFloat, sch)
    x² = x * x
    c₀ = sch.c₀
    (c₂, c₂_lo) = sch.c₂
    rest = sch.rest
    c₂ = -c₂
    c₂_lo = -c₂_lo
    r = evalpoly(x², rest) * x²
    a_x² = c₂ * x²
    a_x²_lo = muladd(c₂_lo, x², muladd(c₂, x², -a_x²))
    w = c₀ - a_x²
    w + muladd(x², r, ((c₀ - w) - a_x²) - a_x²_lo)
end

#@ base/special/trig.jl:785-795
function _sinpi_kernel(x::AbstractFloat, sch)
    x² = x * x
    (c₁, c₁_lo) = sch.c₁
    (c₃, rest...) = sch.rest
    if rest === ()
        r = typeof(x)(0)
    else
        r = evalpoly(x², rest)
    end
    muladd(c₁, x, x * muladd(c₃, x², muladd(x² * x², r, c₁_lo)))
end
#@@ 092_special_trig.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/trig.jl:895-906
const _cospi_kernel_polynomial_f64 = (;
    c₀ = Float64(1),
    c₂ = (-4.934802200544679, -2.6451348079795815e-16),
    rest = (
        4.058712126416749,
        -1.3352627688519947,
        0.2353306301924776,
        -0.025806885661227713,
        0.0019294656071154924,
        -0.00010356606727649327,
    ),
)

#@ base/special/trig.jl:907-918
const _sinpi_kernel_polynomial_f64 = (;
    c₁ = (3.141592653589793, 1.2267151843884804e-16),
    rest = (
        -5.16771278004997,
        2.550164039877393,
        -0.5992645293247603,
        0.082145886770189,
        -0.007370434116378644,
        0.000466329949762989,
        -2.1925990105975317e-5,
    ),
)

#@ base/special/trig.jl:934-957
function sinpi(_x::T) where T<:IEEEFloat
    x = abs(_x)
    if !isfinite(x)
        isnan(x) && return x
        return throw_finite_domainerror(:sinpi, x)
    end
    # For large x, answers are all 1 or zero.
    x >= maxintfloat(T) && return copysign(zero(T), _x)

    # reduce to interval [0, 0.5]
    n = round(2*x)
    rx = float(muladd(T(-.5), n, x))
    n = Int64(n) & 3
    if n==0
        res = sinpi_kernel(rx)
    elseif n==1
        res = cospi_kernel(rx)
    elseif n==2
        res = zero(T)-sinpi_kernel(rx)
    else
        res = zero(T)-cospi_kernel(rx)
    end
    return ifelse(signbit(_x), -res, res)
end

#@ base/special/trig.jl:968-990
function cospi(x::T) where T<:IEEEFloat
    x = abs(x)
    if !isfinite(x)
        isnan(x) && return x
        return throw_finite_domainerror(:cospi, x)
    end
    # For large x, answers are all 1 or zero.
    x >= maxintfloat(T) && return one(T)

    # reduce to interval [0, 0.5]
    n = round(2*x)
    rx = float(muladd(T(-.5), n, x))
    n = Int64(n) & 3
    if n==0
        return cospi_kernel(rx)
    elseif n==1
        return zero(T)-sinpi_kernel(rx)
    elseif n==2
        return zero(T)-cospi_kernel(rx)
    else
        return sinpi_kernel(rx)
    end
end

#@ base/special/trig.jl:1005-1030
function sincospi(_x::T) where T<:IEEEFloat
    x = abs(_x)
    if !isfinite(x)
        isnan(x) && return x, x
        return throw_finite_domainerror(:sincospi, x)
    end
    # For large x, answers are all 1 or zero.
    x >= maxintfloat(T) && return (copysign(zero(T), _x), one(T))

    # reduce to interval [0, 0.5]
    n = round(2*x)
    rx = float(muladd(T(-.5), n, x))
    n = Int64(n) & 3
    si, co = sinpi_kernel(rx),cospi_kernel(rx)
    if n==0
        si, co = si, co
    elseif n==1
        si, co  = co, zero(T)-si
    elseif n==2
        si, co  = zero(T)-si, zero(T)-co
    else
        si, co  = zero(T)-co, si
    end
    si = ifelse(signbit(_x), -si, si)
    return si, co
end

#@ base/special/trig.jl:1044-1072
function tanpi(_x::T) where T<:IEEEFloat
    # This is modified from sincospi.
    # Would it be faster or more accurate to make a tanpi_kernel?
    x = abs(_x)
    if !isfinite(x)
        isnan(x) && return x
        return throw_finite_domainerror(:tanpi, x)
    end
    # For large x, answers are all zero.
    # All integer values for floats larger than maxintfloat are even.
    x >= maxintfloat(T) && return copysign(zero(T), _x)

    # reduce to interval [0, 0.5]
    n = round(2*x)
    rx = float(muladd(T(-.5), n, x))
    n = Int64(n) & 3
    si, co = sinpi_kernel_wide(rx), cospi_kernel_wide(rx)
    if n==0
        si, co = si, co
    elseif n==1
        si, co  = co, zero(T)-si
    elseif n==2
        si, co  = zero(T)-si, zero(T)-co
    else
        si, co  = zero(T)-co, si
    end
    si = ifelse(signbit(_x), -si, si)
    return float(T)(si / co)
end

#@ base/special/trig.jl:1074-1074
sinpi(x::Integer) = x >= 0 ? zero(float(x)) : -zero(float(x))

#@ base/special/trig.jl:1075-1075
cospi(x::Integer) = isodd(x) ? -one(float(x)) : one(float(x))

#@ base/special/trig.jl:1076-1077
tanpi(x::Integer) = x >= 0 ? (isodd(x) ? -zero(float(x)) : zero(float(x))) :
                             (isodd(x) ? zero(float(x)) : -zero(float(x)))

#@ base/special/trig.jl:1078-1078
sincospi(x::Integer) = (sinpi(x), cospi(x))

#@ base/special/trig.jl:1079-1079
sinpi(x::AbstractFloat) = sin(pi*x)

#@ base/special/trig.jl:1080-1080
cospi(x::AbstractFloat) = cos(pi*x)

#@ base/special/trig.jl:1081-1081
sincospi(x::AbstractFloat) = sincos(pi*x)

#@ base/special/trig.jl:1082-1082
tanpi(x::AbstractFloat) = tan(pi*x)

#@ base/special/trig.jl:1217-1217
fastabs(x::Number) = abs(x)

#@ base/special/trig.jl:1221-1221
isinf_real(x::Real) = isinf(x)

#@ base/special/trig.jl:1223-1223
isinf_real(x::Number) = false

#@ base/special/trig.jl:1234-1234
sinc(x::Number) = _sinc(float(x))

#@ base/special/trig.jl:1235-1235
sinc(x::Integer) = iszero(x) ? one(x) : zero(x)
#@@ 093_special_trig.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/trig.jl:1236-1236
_sinc(x::Number) = iszero(x) ? one(x) : isinf_real(x) ? zero(x) : sinpi(x)/(pi*x)

#@ base/special/trig.jl:1237-1237
_sinc_threshold(::Type{Float64}) = 0.001

#@ base/special/trig.jl:1238-1238
_sinc_threshold(::Type{Float32}) = 0.05f0

#@ base/special/trig.jl:1241-1241
_sinc(x::Float16) = Float16(_sinc(Float32(x)))

#@ base/special/trig.jl:1254-1254
cosc(x::Number) = _cosc(float(x))

#@ base/special/trig.jl:1255-1258
function _cosc_generic(x)
    pi_x = pi * x
    (pi_x*cospi(x)-sinpi(x))/(pi_x*x)
end

#@ base/special/trig.jl:1259-1281
function _cosc(x::Number)
    # naive cosc formula is susceptible to catastrophic
    # cancellation error near x=0, so we use the Taylor series
    # for small enough |x|.
    if fastabs(x) < 0.5
        # generic Taylor series: π ∑ (-1)^n (πx)^{2n-1}/a(n) where
        # a(n) = (1+2n)*(2n-1)! (= OEIS A174549)
        s = (term = -(π*x))/3
        iszero(s) && return s  # preserve floating-point signed zero
        π²x² = term^2
        ε = eps(fastabs(term)) # error threshold to stop sum
        n = 1
        while true
            n += 1
            term *= π²x²/((1-2n)*(2n-2))
            s += (δs = term/(1+2n))
            fastabs(δs) ≤ ε && break
        end
        return π*s
    else
        return isinf_real(x) ? zero(x) : _cosc_generic(x)
    end
end

#@ base/special/trig.jl:1384-1391
function _cosc(x::Union{Float32, Float64})
    if x isa Float32
        pols = _cosc_f32
    else
        pols = _cosc_f64
    end
    _cos_cardinal_eval(x, pols)
end

#@ base/special/trig.jl:1401-1401
_cosc(x::Float16) = Float16(_cosc(Float32(x)))

#@ base/special/trig.jl:1404-1433 made 1417 in Math
sec(z::Number) = inv(cos(z))

#@ base/special/trig.jl:1404-1433 made 1424 in Math
sech(z::Number) = inv(cosh(z))

#@ base/special/trig.jl:1404-1433 made 1431 in Math
secd(z::Number) = inv(cosd(z))

#@ base/special/trig.jl:1404-1433 made 1417 in Math
csc(z::Number) = inv(sin(z))

#@ base/special/trig.jl:1404-1433 made 1424 in Math
csch(z::Number) = inv(sinh(z))

#@ base/special/trig.jl:1404-1433 made 1431 in Math
cscd(z::Number) = inv(sind(z))

#@ base/special/trig.jl:1404-1433 made 1417 in Math
cot(z::Number) = inv(tan(z))

#@ base/special/trig.jl:1404-1433 made 1424 in Math
coth(z::Number) = inv(tanh(z))

#@ base/special/trig.jl:1404-1433 made 1431 in Math
cotd(z::Number) = inv(tand(z))

#@ base/special/trig.jl:1435-1452 made 1445 in Math
asec(y::Number) = acos(inv(y))

#@ base/special/trig.jl:1435-1452 made 1450 in Math
asech(y::Number) = acosh(inv(y))

#@ base/special/trig.jl:1435-1452 made 1445 in Math
acsc(y::Number) = asin(inv(y))

#@ base/special/trig.jl:1435-1452 made 1450 in Math
acsch(y::Number) = asinh(inv(y))

#@ base/special/trig.jl:1435-1452 made 1445 in Math
acot(y::Number) = atan(inv(y))

#@ base/special/trig.jl:1435-1452 made 1450 in Math
acoth(y::Number) = atanh(inv(y))

#@ base/special/trig.jl:1456-1469
function deg2rad_ext(x::Float64)
    m = 0.017453292519943295
    m_hi = 0.01745329238474369
    m_lo = 1.3519960527851425e-10

    u = 134217729.0*x # 0x1p27 + 1
    x_hi = u-(u-x)
    x_lo = x-x_hi

    y_hi = m*x
    y_lo = x_hi * m_lo + (x_lo* m_hi + ((x_hi*m_hi-y_hi) + x_lo*m_lo))

    DoubleFloat64(y_hi,y_lo)
end

#@ base/special/trig.jl:1470-1470
deg2rad_ext(x::Float32) = DoubleFloat32(deg2rad(Float64(x)))

#@ base/special/trig.jl:1471-1471
deg2rad_ext(x::Real) = deg2rad(x) # Fallback

#@ base/special/trig.jl:1473-1502
function sind(x::Real)
    if isinf(x)
        return throw_finite_domainerror(:sind, x)
    elseif isnan(x)
        return x
    end

    rx = copysign(float(rem(x,360)),x)
    arx = abs(rx)

    if rx == zero(rx)
        return rx
    elseif arx < oftype(rx,45)
        return sin_kernel(deg2rad_ext(rx))
    elseif arx <= oftype(rx,135)
        y = deg2rad_ext(oftype(rx,90) - arx)
        return copysign(cos_kernel(y),rx)
    elseif arx == oftype(rx,180)
        return copysign(zero(rx),rx)
    elseif arx < oftype(rx,225)
        y = deg2rad_ext((oftype(rx,180) - arx)*sign(rx))
        return sin_kernel(y)
    elseif arx <= oftype(rx,315)
        y = deg2rad_ext(oftype(rx,270) - arx)
        return -copysign(cos_kernel(y),rx)
    else
        y = deg2rad_ext(rx - copysign(oftype(rx,360),rx))
        return sin_kernel(y)
    end
end
#@@ 094_special_trig.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/trig.jl:1504-1528
function cosd(x::Real)
    if isinf(x)
        return throw_finite_domainerror(:cosd, x)
    elseif isnan(x)
        return x
    end

    rx = abs(float(rem(x,360)))

    if rx <= oftype(rx,45)
        return cos_kernel(deg2rad_ext(rx))
    elseif rx < oftype(rx,135)
        y = deg2rad_ext(oftype(rx,90) - rx)
        return sin_kernel(y)
    elseif rx <= oftype(rx,225)
        y = deg2rad_ext(oftype(rx,180) - rx)
        return -cos_kernel(y)
    elseif rx < oftype(rx,315)
        y = deg2rad_ext(rx - oftype(rx,270))
        return sin_kernel(y)
    else
        y = deg2rad_ext(oftype(rx,360) - rx)
        return cos_kernel(y)
    end
end

#@ base/special/trig.jl:1530-1530
tand(x::Real) = sind(x) / cosd(x)

#@ base/special/trig.jl:1543-1543
sincosd(x) = (sind(x), cosd(x))

#@ base/special/trig.jl:1547-1547
sincosd(::Missing) = (missing, missing)

#@ base/special/trig.jl:1549-1566 made 1563 in Math
sind(x) = sin(deg2rad.(x))

#@ base/special/trig.jl:1549-1566 made 1563 in Math
cosd(x) = cos(deg2rad.(x))

#@ base/special/trig.jl:1549-1566 made 1563 in Math
tand(x) = tan(deg2rad.(x))

#@ base/special/trig.jl:1568-1585 made 1582 in Math
asind(x) = rad2deg.(asin(x))

#@ base/special/trig.jl:1568-1585 made 1582 in Math
acosd(x) = rad2deg.(acos(x))

#@ base/special/trig.jl:1568-1585 made 1582 in Math
asecd(x) = rad2deg.(asec(x))

#@ base/special/trig.jl:1568-1585 made 1582 in Math
acscd(x) = rad2deg.(acsc(x))

#@ base/special/trig.jl:1568-1585 made 1582 in Math
acotd(x) = rad2deg.(acot(x))

#@ base/special/trig.jl:1600-1600
atand(y)    = rad2deg.(atan(y))

#@ base/special/trig.jl:1601-1601
atand(y, x) = rad2deg.(atan(y,x))

#@ base/special/trig.jl:1604-1606 made 1605 in Math
sind(x::Float16) = if isinf(x)
        throw_finite_domainerror(:sind, x)
    else
        Float16(sind(Float32(x)))
    end

#@ base/special/trig.jl:1604-1606 made 1605 in Math
cosd(x::Float16) = if isinf(x)
        throw_finite_domainerror(:cosd, x)
    else
        Float16(cosd(Float32(x)))
    end

#@ base/special/trig.jl:1604-1606 made 1605 in Math
tand(x::Float16) = if isinf(x)
        throw_finite_domainerror(:tand, x)
    else
        Float16(tand(Float32(x)))
    end

#@ base/special/trig.jl:1607-1609 made 1608 in Math
asind(x::Float16) = Float16(asind(Float32(x)))

#@ base/special/trig.jl:1607-1609 made 1608 in Math
acosd(x::Float16) = Float16(acosd(Float32(x)))

#@ base/special/trig.jl:1607-1609 made 1608 in Math
asecd(x::Float16) = Float16(asecd(Float32(x)))

#@ base/special/trig.jl:1607-1609 made 1608 in Math
acscd(x::Float16) = Float16(acscd(Float32(x)))

#@ base/special/trig.jl:1607-1609 made 1608 in Math
acotd(x::Float16) = Float16(acotd(Float32(x)))

#@ base/special/trig.jl:1607-1609 made 1608 in Math
atand(x::Float16) = Float16(atand(Float32(x)))

#@ base/special/trig.jl:1610-1610
atand(y::Float16, x::Float16) = Float16(atand(Float32(y), Float32(x)))
#@@ 095_special_rem_pio2.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/rem_pio2.jl:27-46
const INV_2PI = (
    0x28be_60db_9391_054a,
    0x7f09_d5f4_7d4d_3770,
    0x36d8_a566_4f10_e410,
    0x7f94_58ea_f7ae_f158,
    0x6dc9_1b8e_9093_74b8,
    0x0192_4bba_8274_6487,
    0x3f87_7ac7_2c4a_69cf,
    0xba20_8d7d_4bae_d121,
    0x3a67_1c09_ad17_df90,
    0x4e64_758e_60d4_ce7d,
    0x2721_17e2_ef7e_4a0e,
    0xc7fe_25ff_f781_6603,
    0xfbcb_c462_d682_9b47,
    0xdb4d_9fb3_c9f2_c26d,
    0xd3d1_8fd9_a797_fa8b,
    0x5d49_eeb1_faf9_7c5e,
    0xcf41_ce7d_e294_a4ba,
    0x9afe_d7ec_47e3_5742,
    0x1580_cc11_bf1e_daea)

#@ base/special/rem_pio2.jl:48-56
@inline function cody_waite_2c_pio2(x::Float64, fn, n)
    pio2_1 = 1.57079632673412561417e+00
    pio2_1t = 6.07710050650619224932e-11

    z = muladd(-fn, pio2_1, x) # x - fn*pio2_1
    y1 = muladd(-fn, pio2_1t, z) # z - fn*pio2_1t
    y2 = muladd(-fn, pio2_1t, (z - y1)) # (z - y1) - fn*pio2_1t
    n, DoubleFloat64(y1, y2)
end

#@ base/special/rem_pio2.jl:58-95
@inline function cody_waite_ext_pio2(x::Float64, xhp)
    pio2_1 = 1.57079632673412561417e+00
    pio2_1t = 6.07710050650619224932e-11
    pio2_2 = 6.07710050630396597660e-11
    pio2_2t = 2.02226624879595063154e-21
    pio2_3 = 2.02226624871116645580e-21
    pio2_3t = 8.47842766036889956997e-32

    fn = round(x*(2/pi)) # round to integer
    # on older systems, the above could be faster with
    # rf = 1.5/eps(Float64)
    # fn = (x*(2/pi)+rf)-rf

    r  = muladd(-fn, pio2_1, x) # x - fn*pio2_1
    w  = fn*pio2_1t # 1st round good to 85 bit
    j  = xhp>>20
    y1 = r-w
    high = highword(y1)
    i = j-((high>>20)&0x7ff)
    if i>16  # 2nd iteration needed, good to 118
        t  = r
        w  = fn*pio2_2
        r  = t-w
        w  = muladd(fn, pio2_2t,-((t-r)-w))
        y1 = r-w
        high = highword(y1)
        i = j-((high>>20)&0x7ff)
        if i>49 # 3rd iteration needed, 151 bits acc
            t  = r # will cover all possible cases
            w  = fn*pio2_3
            r  = t-w
            w  = muladd(fn, pio2_3t, -((t-r)-w))
            y1 = r-w
        end
    end
    y2 = (r-y1)-w
    return unsafe_trunc(Int, fn), DoubleFloat64(y1, y2)
end

#@ base/special/rem_pio2.jl:105-128
function fromfraction(f::Int128)
    if f == 0
        return (0.0,0.0)
    end

    # 1. get leading term truncated to 26 bits
    s = ((f < 0) % UInt64) << 63     # sign bit
    x = abs(f) % UInt128             # magnitude
    n1 = Base.top_set_bit(x)          # ndigits0z(x,2)
    m1 = ((x >> (n1-26)) % UInt64) << 27
    d1 = ((n1-128+1021) % UInt64) << 52
    z1 = reinterpret(Float64, s | (d1 + m1))

    # 2. compute remaining term
    x2 = (x - (UInt128(m1) << (n1-53)))
    if x2 == 0
        return (z1, 0.0)
    end
    n2 = Base.top_set_bit(x2)
    m2 = (x2 >> (n2-53)) % UInt64
    d2 = ((n2-128+1021) % UInt64) << 52
    z2 = reinterpret(Float64,  s | (d2 + m2))
    return (z1,z2)
end
#@@ 096_special_rem_pio2.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/rem_pio2.jl:130-211
function paynehanek(x::Float64)
    # 1. Convert to form
    #
    #    x = X * 2^k,
    #
    # where 2^(n-1) <= X < 2^n  is an n-bit integer (n = 53, k = exponent(x)-52 )

    # Computations are integer based, so reinterpret x as UInt64
    u = reinterpret(UInt64, x)
    # Strip x of exponent bits and replace with ^1
    X = (u & significand_mask(Float64)) | (one(UInt64) << significand_bits(Float64))
    # Get k from formula above
    # k = exponent(x)-52
    raw_exponent = ((u & exponent_mask(Float64)) >> significand_bits(Float64)) % Int
    k = raw_exponent - exponent_bias(Float64) - significand_bits(Float64)

    # 2. Let α = 1/2π, then:
    #
    #    α*x mod 1 ≡ [(α*2^k mod 1)*X] mod 1
    #
    # so we can ignore the first k bits of α. Extract the next 3 64-bit parts of α.
    #
    # i.e. equivalent to
    #     setprecision(BigFloat,4096)
    #     α  = 1/(2*big(pi))
    #     A  = mod(ldexp(α,k), 1)
    #     z1 = ldexp(A,64)
    #     a1 = trunc(UInt64, z1)
    #     z2 = ldexp(z1-a1, 64)
    #     a2 = trunc(UInt64, z2)
    #     z3 = ldexp(z2-a2, 64)
    #     a3 = trunc(UInt64, z3)

    # This is equivalent to
    #     idx, shift = divrem(k, 64)
    # but divrem is slower.
    idx = k >> 6

    shift = k - (idx << 6)
    Base.@assume_effects :nothrow :noub @inbounds if shift == 0
        a1 = INV_2PI[idx+1]
        a2 = INV_2PI[idx+2]
        a3 = INV_2PI[idx+3]
    else
        # use shifts to extract the relevant 64 bit window
        a1 = (idx < 0 ? zero(UInt64) : INV_2PI[idx+1] << shift) | (INV_2PI[idx+2] >> (64 - shift))
        a2 = (INV_2PI[idx+2] << shift) | (INV_2PI[idx+3] >> (64 - shift))
        a3 = (INV_2PI[idx+3] << shift) | (INV_2PI[idx+4] >> (64 - shift))
    end

    # 3. Perform the multiplication:
    #
    #      X.  0  0  0
    #   ×  0. a1 a2 a3
    #   ==============
    #      _.  w  w  _
    #
    # (i.e. ignoring integer and lowest bit parts of result)

    w1 = UInt128(X *% a1) << 64 # overflow becomes integer
    w2 = widemul(X, a2)
    w3 = widemul(X, a3) >> 64
    w = w1 +% w2 +% w3      # quotient fraction after division by 2π

    # adjust for sign of x
    w = flipsign(w,x)

    # 4. convert to quadrant, quotient fraction after division by π/2:
    q = (((w>>125)%Int +1)>>1) # nearest quadrant
    f = (w<<2) % Int128 # fraction part of quotient after division by π/2, taking values on [-0.5,0.5)

    # 5. convert quotient fraction to split precision Float64
    z_hi,z_lo = fromfraction(f)

    # 6. multiply by π/2
    pio2 = 1.5707963267948966
    pio2_hi = 1.5707963407039642
    pio2_lo = -1.3909067614167116e-8
    y_hi = (z_hi+z_lo)*pio2
    y_lo = (((z_hi*pio2_hi - y_hi) + z_hi*pio2_lo) + z_lo*pio2_hi) + z_lo*pio2_lo
    return q, DoubleFloat64(y_hi, y_lo)
end
#@@ 097_special_rem_pio2.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/rem_pio2.jl:222-282
@inline function rem_pio2_kernel(x::Float64) # accurate to 1e-22
    xhp = poshighword(x)
    #  xhp <= highword(5pi/4) implies |x| ~<= 5pi/4,
    if xhp <= 0x400f6a7a
        #  last five bits of xhp == last five bits of highword(pi/2) or
        #  highword(2pi/2) implies |x| ~= pi/2 or 2pi/2,
        if (xhp & 0xfffff) == 0x921fb # use precise Cody Waite scheme
            return cody_waite_ext_pio2(x, xhp)
        end
        # use Cody Waite with two constants
        #  xhp <= highword(3pi/4) implies |x| ~<= 3pi/4
        if xhp <= 0x4002d97c
            if x > 0.0
                return cody_waite_2c_pio2(x, 1.0, 1)
            else
                return cody_waite_2c_pio2(x, -1.0, -1)
            end
        # 3pi/4 < |x| <= 5pi/4
        else
            if x > 0.0
                return cody_waite_2c_pio2(x, 2.0, 2)
            else
                return cody_waite_2c_pio2(x, -2.0, -2)
            end
        end
    end
    #  xhp <= highword(9pi/4) implies |x| ~<= 9pi/4
    if xhp <= 0x401c463b
        #  xhp <= highword(7pi/4) implies |x| ~<= 7pi/4
        if xhp <= 0x4015fdbc
            #  xhp == highword(3pi/2) implies |x| ~= 3pi/2
            if xhp == 0x4012d97c # use precise Cody Waite scheme
                return cody_waite_ext_pio2(x, xhp)
            end
            # use Cody Waite with two constants
            if x > 0.0
                return cody_waite_2c_pio2(x, 3.0, 3)
            else
                return cody_waite_2c_pio2(x, -3.0, -3)
            end
        # 7pi/4 < |x| =< 9pi/4
        else
            #  xhp == highword(4pi/2) implies |x| ~= 4pi/2
            if xhp == 0x401921fb # use precise Cody Waite scheme
                return cody_waite_ext_pio2(x, xhp)
            end
            # use Cody Waite with two constants
            if x > 0.0
                return cody_waite_2c_pio2(x, 4.0, 4)
            else
                return cody_waite_2c_pio2(x, -4.0, -4)
            end
        end
    end
    #  xhp < highword(2.0^20*pi/2) implies |x| ~< 2^20*pi/2
    if xhp < 0x413921fb # use precise Cody Waite scheme
        return cody_waite_ext_pio2(x, xhp)
    end
    # if |x| >= 2^20*pi/2 switch to Payne Hanek
    return paynehanek(x)
end

#@ base/special/rem_pio2.jl:284-295
@inline function rem_pio2_kernel(x::Float32)
    xd = convert(Float64, x)
    # use Cody Waite reduction with two coefficients
    if abs(x) < Float32(pi*0x1p27) # x < 2^28 * pi/2
        fn = round(xd * (2/pi))
        r  = fma(fn, -pi/2, xd)
        y = fma(fn, -6.123233995736766e-17, r) # big(pi)/2 - pi/2 remainder
        return unsafe_trunc(Int, fn), DoubleFloat32(y)
    end
    n, y = @noinline paynehanek(xd)
    return n, DoubleFloat32(y.hi)
end
#@@ 098_special_log.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/log.jl:29-93
const t_log_Float64 = ((0.0,0.0),(0.007782140442941454,-8.865052917267247e-13),
    (0.015504186536418274,-4.530198941364935e-13),(0.0231670592820592,-5.248209479295644e-13),
    (0.03077165866670839,4.529814257790929e-14),(0.0383188643027097,-5.730994833076631e-13),
    (0.04580953603181115,-5.16945692881222e-13),(0.053244514518155484,6.567993368985218e-13),
    (0.06062462181580486,6.299848199383311e-13),(0.06795066190898069,-4.729424109166329e-13),
    (0.07522342123775161,-1.6408301585598662e-13),(0.08244366921098845,8.614512936087814e-14),
    (0.08961215869021544,-5.283050530808144e-13),(0.09672962645890948,-3.5836667430094137e-13),
    (0.10379679368088546,7.581073923016376e-13),(0.11081436634049169,-2.0157368416016215e-13),
    (0.11778303565552051,8.629474042969438e-13),(0.1247034785010328,-7.556920687451337e-14),
    (0.1315763577895268,-8.075373495358435e-13),(0.13840232285838283,7.363043577087051e-13),
    (0.14518200984457508,-7.718001336828099e-14),(0.15191604202664166,-7.996871607743758e-13),
    (0.15860503017574956,8.890223439724663e-13),(0.16524957289584563,-5.384682618788232e-13),
    (0.17185025692742784,-7.686134224018169e-13),(0.17840765747314435,-3.2605717931058157e-13),
    (0.18492233849428885,-2.7685884310448306e-13),(0.1913948530000198,-3.903387893794952e-13),
    (0.1978257433293038,6.160755775588723e-13),(0.20421554142922105,-5.30156516006026e-13),
    (0.21056476910780475,-4.55112422774782e-13),(0.21687393830143264,-8.182853292737783e-13),
    (0.22314355131493357,-7.238189921749681e-13),(0.22937410106533207,-4.86240001538379e-13),
    (0.23556607131286,-9.30945949519689e-14),(0.24171993688651128,6.338907368997553e-13),
    (0.24783616390413954,4.4171755371315547e-13),(0.25391520998164196,-6.785208495970588e-13),
    (0.25995752443668607,2.3999540484211735e-13),(0.2659635484978935,-7.555569400283742e-13),
    (0.27193371548310097,5.407904186145515e-13),(0.2778684510030871,3.692037508208009e-13),
    (0.28376817313073843,-9.3834172236637e-14),(0.28963329258294834,9.43339818951269e-14),
    (0.29546421289342106,4.148131870425857e-13),(0.3012613305781997,-3.7923164802093147e-14),
    (0.3070250352957373,-8.25463138725004e-13),(0.31275571000333,5.668653582900739e-13),
    (0.318453731119007,-4.723727821986367e-13),(0.32411946865431673,-1.0475750058776541e-13),
    (0.32975328637257917,-1.1118671389559323e-13),(0.33535554192167183,-5.339989292003297e-13),
    (0.3409265869704541,1.3912841212197566e-13),(0.3464667673470103,-8.017372713972018e-13),
    (0.35197642315688427,2.9391859187648e-13),(0.3574558889213222,4.815896111723205e-13),
    (0.3629054936900502,-6.817539406325327e-13),(0.36832556115950865,-8.009990055432491e-13),
    (0.3737164097929053,6.787566823158706e-13),(0.37907835293481185,1.5761203773969435e-13),
    (0.3844116989112081,-8.760375990774874e-13),(0.38971675114044046,-4.152515806343612e-13),
    (0.3949938082405424,3.2655698896907146e-13),(0.40024316412745975,-4.4704265010452445e-13),
    (0.4054651081078191,3.452764795203977e-13),(0.4106599249844294,8.390050778518307e-13),
    (0.4158278951435932,1.1776978751369214e-13),(0.4209692946442374,-1.0774341461609579e-13),
    (0.42608439531068143,2.186334329321591e-13),(0.43117346481813,2.413263949133313e-13),
    (0.4362367667745275,3.90574622098307e-13),(0.44127456080423144,6.437879097373207e-13),
    (0.44628710262804816,3.713514191959202e-13),(0.45127464413963025,-1.7166921336082432e-13),
    (0.4562374334818742,-2.8658285157914353e-13),(0.4611757151214988,6.713692791384601e-13),
    (0.46608972992544295,-8.437281040871276e-13),(0.4709797152190731,-2.821014384618127e-13),
    (0.4758459048698569,1.0701931762114255e-13),(0.4806885293455707,1.8119346366441111e-13),
    (0.4855078157816024,9.840465278232627e-14),(0.49030398804461583,5.780031989454028e-13),
    (0.49507726679803454,-1.8302857356041668e-13),(0.4998278695566114,-1.620740015674495e-13),
    (0.5045560107519123,4.83033149495532e-13),(0.5092619017905236,-7.156055317238212e-13),
    (0.5139457511013461,8.882123951857185e-13),(0.5186077642083546,-3.0900580513238243e-13),
    (0.5232481437651586,-6.10765519728515e-13),(0.5278670896204858,3.565996966334783e-13),
    (0.532464798869114,3.5782396591276384e-13),(0.5370414658973459,-4.622608700154458e-13),
    (0.5415972824321216,6.227976291722515e-13),(0.5461324375974073,7.283894727206574e-13),
    (0.5506471179523942,2.680964661521167e-13),(0.5551415075406112,-1.0960825046059278e-13),
    (0.5596157879353996,2.3119493838005378e-14),(0.5640701382853877,-5.846905800529924e-13),
    (0.5685047353526897,-2.1037482511444942e-14),(0.5729197535620187,-2.332318294558741e-13),
    (0.5773153650352469,-4.2333694288141915e-13),(0.5816917396350618,-4.3933937969737843e-13),
    (0.5860490450031648,4.1341647073835564e-13),(0.590387446602108,6.841763641591467e-14),
    (0.5947071077462169,4.758553400443064e-13),(0.5990081896452466,8.367967867475769e-13),
    (0.6032908514389419,-8.576373464665864e-13),(0.6075552502243227,2.1913281229340092e-13),
    (0.6118015411066153,-6.224284253643115e-13),(0.6160298772156239,-1.098359432543843e-13),
    (0.6202404097512044,6.531043137763365e-13),(0.6244332880123693,-4.758019902171077e-13),
    (0.6286086594227527,-3.785425126545704e-13),(0.6327666695706284,4.0939233218678666e-13),
    (0.636907462236195,8.742438391485829e-13),(0.6410311794206791,2.521818845684288e-13),
    (0.6451379613736208,-3.6081313604225574e-14),(0.649227946625615,-5.05185559242809e-13),
    (0.6533012720119586,7.869940332335532e-13),(0.6573580727090302,-6.702087696194906e-13),
    (0.6613984822452039,1.6108575753932459e-13),(0.6654226325445052,5.852718843625151e-13),
    (0.6694306539429817,-3.5246757297904794e-13),(0.6734226752123504,-1.8372084495629058e-13),
    (0.6773988235909201,8.860668981349492e-13),(0.6813592248072382,6.64862680714687e-13),
    (0.6853040030982811,6.383161517064652e-13),(0.6892332812385575,2.5144230728376075e-13),
    (0.6931471805601177,-1.7239444525614835e-13))
#@@ 099_special_log.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/log.jl:107-139
const t_log_Float32 = (0.0,0.007782140442054949,0.015504186535965254,0.02316705928153438,
    0.030771658666753687,0.0383188643021366,0.0458095360312942,0.053244514518812285,
    0.06062462181643484,0.06795066190850775,0.07522342123758753,0.08244366921107459,
    0.08961215868968714,0.09672962645855111,0.10379679368164356,0.11081436634029011,
    0.11778303565638346,0.12470347850095724,0.13157635778871926,0.13840232285911913,
    0.1451820098444979,0.15191604202584197,0.15860503017663857,0.16524957289530717,
    0.17185025692665923,0.1784076574728183,0.184922338494012,0.19139485299962947,
    0.19782574332991987,0.2042155414286909,0.21056476910734964,0.21687393830061436,
    0.22314355131420976,0.22937410106484582,0.2355660713127669,0.24171993688714516,
    0.24783616390458127,0.25391520998096345,0.25995752443692605,0.26596354849713794,
    0.27193371548364176,0.2778684510034563,0.2837681731306446,0.28963329258304266,
    0.2954642128938359,0.3012613305781618,0.3070250352949119,0.3127557100038969,
    0.3184537311185346,0.324119468654212,0.329753286372468,0.3353555419211378,
    0.3409265869705932,0.34646676734620857,0.3519764231571782,0.3574558889218038,
    0.3629054936893685,0.3683255611587076,0.37371640979358406,0.37907835293496944,
    0.38441169891033206,0.3897167511400252,0.394993808240869,0.4002431641270127,
    0.4054651081081644,0.4106599249852684,0.415827895143711,0.42096929464412963,
    0.4260843953109001,0.4311734648183713,0.43623676677491807,0.4412745608048752,
    0.44628710262841953,0.45127464413945856,0.4562374334815876,0.46117571512217015,
    0.46608972992459924,0.470979715218791,0.4758459048699639,0.4806885293457519,
    0.4855078157817008,0.4903039880451938,0.4950772667978515,0.4998278695564493,
    0.5045560107523953,0.5092619017898079,0.5139457511022343,0.5186077642080457,
    0.5232481437645479,0.5278670896208424,0.5324647988694718,0.5370414658968836,
    0.5415972824327444,0.5461324375981357,0.5506471179526623,0.5551415075405016,
    0.5596157879354227,0.564070138284803,0.5685047353526688,0.5729197535617855,
    0.5773153650348236,0.5816917396346225,0.5860490450035782,0.5903874466021763,
    0.5947071077466928,0.5990081896460834,0.6032908514380843,0.6075552502245418,
    0.6118015411059929,0.616029877215514,0.6202404097518576,0.6244332880118935,
    0.6286086594223741,0.6327666695710378,0.6369074622370692,0.6410311794209312,
    0.6451379613735847,0.6492279466251099,0.6533012720127457,0.65735807270836,
    0.661398482245365,0.6654226325450905,0.6694306539426292,0.6734226752121667,
    0.6773988235918061,0.6813592248079031,0.6853040030989194,0.689233281238809,
    0.6931471805599453)

#@ base/special/log.jl:141-141
logb(::Type{Float32},::Val{2})  = 1.4426950408889634

#@ base/special/log.jl:142-142
logb(::Type{Float32},::Val{:ℯ}) = 1.0

#@ base/special/log.jl:143-143
logb(::Type{Float32},::Val{10}) = 0.4342944819032518

#@ base/special/log.jl:144-144
logbU(::Type{Float64},::Val{2})  = 1.4426950408889634

#@ base/special/log.jl:145-145
logbL(::Type{Float64},::Val{2})  = 2.0355273740931033e-17

#@ base/special/log.jl:146-146
logbU(::Type{Float64},::Val{:ℯ}) = 1.0

#@ base/special/log.jl:147-147
logbL(::Type{Float64},::Val{:ℯ}) = 0.0

#@ base/special/log.jl:148-148
logbU(::Type{Float64},::Val{10}) = 0.4342944819032518

#@ base/special/log.jl:149-149
logbL(::Type{Float64},::Val{10}) = 1.098319650216765e-17

#@ base/special/log.jl:210-230
@inline function log_proc1(y::Float32,mf::Float32,F::Float32,f::Float32,base=Val(:ℯ))
    jp = unsafe_trunc(Int,128.0f0*F)-127

    ## Steps 1 and 2
    Base.@assume_effects :nothrow :noub @inbounds hi = t_log_Float32[jp]
    l = mf*0.6931471805599453 + hi

    ## Step 3
    # @inbounds u = f*c_invF[jp]
    # q = u*u*@horner(u,
    #                 Float32(-0x1.00006p-1),
    #                 Float32(0x1.55546cp-2))

    ## Step 3' (alternative)
    u = (2f0f)/(y+F)
    v = u*u
    q = u*v*0.08333351f0

    ## Step 4
    Float32(logb(Float32, base)*(l + (u + q)))
end

#@ base/special/log.jl:251-251
@noinline log2(x::Float32)  = _log(x, Val(2),  :log2)

#@ base/special/log.jl:252-252
@noinline log(x::Float32)   = _log(x, Val(:ℯ), :log)

#@ base/special/log.jl:253-253
@noinline log10(x::Float32) = _log(x, Val(10), :log10)

#@ base/special/log.jl:254-254
@noinline log2(x::Float64)  = _log(x, Val(2),  :log2)

#@ base/special/log.jl:255-255
@noinline log(x::Float64)   = _log(x, Val(:ℯ), :log)

#@ base/special/log.jl:256-256
@noinline log10(x::Float64) = _log(x, Val(10), :log10)
#@@ 100_special_log.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/log.jl:258-292
@inline function _log(x::Float64, base, func::Symbol)
    if x > 0.0
        x == Inf && return x

        # Step 2
        if 0.9394130628134757 < x < 1.0644944589178595
            f = x-1.0
            return log_proc2(f, base)
        end

        # Step 3
        xu = reinterpret(UInt64,x)
        # `% Int` rather than `Int(...)` to preserve `:nothrow` (the shifted value fits in 11 bits)
        m = ((xu >> 52) % Int) & 0x07ff
        if m == 0 # x is subnormal
            x *= 1.8014398509481984e16 # 0x1p54, normalise significand
            xu = reinterpret(UInt64,x)
            m = ((xu >> 52) % Int) & 0x07ff - 54
        end
        m -= 1023
        y = reinterpret(Float64,(xu & 0x000f_ffff_ffff_ffff) | 0x3ff0_0000_0000_0000)

        mf = Float64(m)
        F = (y + 3.5184372088832e13) - 3.5184372088832e13 # 0x1p-7*round(0x1p7*y)
        f = y-F

        return log_proc1(y,mf,F,f,base)
    elseif x == 0.0
        return -Inf
    elseif isnan(x)
        return NaN
    else
        throw_complex_domainerror(func, x)
    end
end

#@ base/special/log.jl:294-327
@inline function _log(x::Float32, base, func::Symbol)
    if x > 0f0
        x == Inf32 && return x

        # Step 2
        if 0.939413f0 < x < 1.0644945f0
            f = x-1f0
            return log_proc2(f, base)
        end

        # Step 3
        xu = reinterpret(UInt32,x)
        m = Int(xu >> 23) & 0x00ff
        if m == 0 # x is subnormal
            x *= 3.3554432f7 # 0x1p25, normalise significand
            xu = reinterpret(UInt32,x)
            m = Int(xu >> 23) & 0x00ff - 25
        end
        m -= 127
        y = reinterpret(Float32,(xu & 0x007f_ffff) | 0x3f80_0000)

        mf = Float32(m)
        F = (y + 65536.0f0) - 65536.0f0 # 0x1p-7*round(0x1p7*y)
        f = y-F

        return log_proc1(y,mf,F,f,base)
    elseif x == 0f0
        return -Inf32
    elseif isnan(x)
        return NaN32
    else
        throw_complex_domainerror(func, x)
    end
end

#@ base/special/log.jl:330-362
function log1p(x::Float64)
    if x > -1.0
        x == Inf && return x
        if -1.1102230246251565e-16 < x < 1.1102230246251565e-16
            return x # Inexact

        # Step 2
        elseif -0.06058693718652422 < x < 0.06449445891785943
            return log_proc2(x)
        end

        # Step 3
        z = 1.0 + x
        zu = reinterpret(UInt64,z)
        s = reinterpret(Float64,0x7fe0_0000_0000_0000 - (zu & 0xfff0_0000_0000_0000)) # 2^-m
        # `% Int` rather than `Int(...)` to preserve `:nothrow` (the shifted value fits in 11 bits)
        m = ((zu >> 52) % Int) & 0x07ff - 1023 # z cannot be subnormal
        c = m > 0 ? 1.0-(z-x) : x-(z-1.0) # 1+x = z+c exactly
        y = reinterpret(Float64,(zu & 0x000f_ffff_ffff_ffff) | 0x3ff0_0000_0000_0000)

        mf = Float64(m)
        F = (y + 3.5184372088832e13) - 3.5184372088832e13 # 0x1p-7*round(0x1p7*y)
        f = (y - F) + c*s #2^m(F+f) = 1+x = z+c

        log_proc1(y,mf,F,f)
    elseif x == -1.0
        -Inf
    elseif isnan(x)
        NaN
    else
        throw_complex_domainerror_neg1(:log1p, x)
    end
end

#@ base/special/log.jl:364-394
function log1p(x::Float32)
    if x > -1f0
        x == Inf32 && return x
        if -5.9604645f-8 < x < 5.9604645f-8
            return x # Inexact
        # Step 2
        elseif -0.06058694f0 < x < 0.06449446f0
            return log_proc2(x)
        end

        # Step 3
        z = 1f0 + x
        zu = reinterpret(UInt32,z)
        s = reinterpret(Float32,0x7f000000 - (zu & 0xff80_0000)) # 2^-m
        m = Int(zu >> 23) & 0x00ff - 127 # z cannot be subnormal
        c = m > 0 ? 1f0-(z-x) : x-(z-1f0) # 1+x = z+c
        y = reinterpret(Float32,(zu & 0x007f_ffff) | 0x3f80_0000)

        mf = Float32(m)
        F = (y + 65536.0f0) - 65536.0f0 # 0x1p-7*round(0x1p7*y)
        f = (y - F) + s*c #2^m(F+f) = 1+x = z+c

        log_proc1(y,mf,F,f)
    elseif x == -1f0
        -Inf32
    elseif isnan(x)
        NaN32
    else
        throw_complex_domainerror_neg1(:log1p, x)
    end
end
#@@ 101_special_log.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/log.jl:412-540
const t_log_table_compact = (
    (0xbfd62c82f2b9c8b5, 5.929407345889625e-15),
    (0xbfd5d1bdbf5808b4, -2.544157440035963e-14),
    (0xbfd57677174558b3, -3.443525940775045e-14),
    (0xbfd51aad872df8b2, -2.500123826022799e-15),
    (0xbfd4be5f957778b1, -8.929337133850617e-15),
    (0xbfd4618bc21c60b0, 1.7625431312172662e-14),
    (0xbfd404308686a8af, 1.5688303180062087e-15),
    (0xbfd3a64c556948ae, 2.9655274673691784e-14),
    (0xbfd347dd9a9880ad, 3.7923164802093147e-14),
    (0xbfd2e8e2bae120ac, 3.993416384387844e-14),
    (0xbfd2895a13de88ab, 1.9352855826489123e-14),
    (0xbfd2895a13de88ab, 1.9352855826489123e-14),
    (0xbfd22941fbcf78aa, -1.9852665484979036e-14),
    (0xbfd1c898c16998a9, -2.814323765595281e-14),
    (0xbfd1675cababa8a8, 2.7643769993528702e-14),
    (0xbfd1058bf9ae48a7, -4.025092402293806e-14),
    (0xbfd0a324e27390a6, -1.2621729398885316e-14),
    (0xbfd0402594b4d0a5, -3.600176732637335e-15),
    (0xbfd0402594b4d0a5, -3.600176732637335e-15),
    (0xbfcfb9186d5e40a4, 1.3029797173308663e-14),
    (0xbfcef0adcbdc60a3, 4.8230289429940886e-14),
    (0xbfce27076e2af0a2, -2.0592242769647135e-14),
    (0xbfcd5c216b4fc0a1, 3.149265065191484e-14),
    (0xbfcc8ff7c79aa0a0, 4.169796584527195e-14),
    (0xbfcc8ff7c79aa0a0, 4.169796584527195e-14),
    (0xbfcbc286742d909f, 2.2477465222466186e-14),
    (0xbfcaf3c94e80c09e, 3.6507188831790577e-16),
    (0xbfca23bc1fe2b09d, -3.827767260205414e-14),
    (0xbfca23bc1fe2b09d, -3.827767260205414e-14),
    (0xbfc9525a9cf4509c, -4.7641388950792196e-14),
    (0xbfc87fa06520d09b, 4.9278276214647115e-14),
    (0xbfc7ab890210e09a, 4.9485167661250996e-14),
    (0xbfc7ab890210e09a, 4.9485167661250996e-14),
    (0xbfc6d60fe719d099, -1.5003333854266542e-14),
    (0xbfc5ff3070a79098, -2.7194441649495324e-14),
    (0xbfc5ff3070a79098, -2.7194441649495324e-14),
    (0xbfc526e5e3a1b097, -2.99659267292569e-14),
    (0xbfc44d2b6ccb8096, 2.0472357800461955e-14),
    (0xbfc44d2b6ccb8096, 2.0472357800461955e-14),
    (0xbfc371fc201e9095, 3.879296723063646e-15),
    (0xbfc29552f81ff094, -3.6506824353335045e-14),
    (0xbfc1b72ad52f6093, -5.4183331379008994e-14),
    (0xbfc1b72ad52f6093, -5.4183331379008994e-14),
    (0xbfc0d77e7cd09092, 1.1729485484531301e-14),
    (0xbfc0d77e7cd09092, 1.1729485484531301e-14),
    (0xbfbfec9131dbe091, -3.811763084710266e-14),
    (0xbfbe27076e2b0090, 4.654729747598445e-14),
    (0xbfbe27076e2b0090, 4.654729747598445e-14),
    (0xbfbc5e548f5bc08f, -2.5799991283069902e-14),
    (0xbfba926d3a4ae08e, 3.7700471749674615e-14),
    (0xbfba926d3a4ae08e, 3.7700471749674615e-14),
    (0xbfb8c345d631a08d, 1.7306161136093256e-14),
    (0xbfb8c345d631a08d, 1.7306161136093256e-14),
    (0xbfb6f0d28ae5608c, -4.012913552726574e-14),
    (0xbfb51b073f06208b, 2.7541708360737882e-14),
    (0xbfb51b073f06208b, 2.7541708360737882e-14),
    (0xbfb341d7961be08a, 5.0396178134370583e-14),
    (0xbfb341d7961be08a, 5.0396178134370583e-14),
    (0xbfb16536eea38089, 1.8195060030168815e-14),
    (0xbfaf0a30c0118088, 5.213620639136504e-14),
    (0xbfaf0a30c0118088, 5.213620639136504e-14),
    (0xbfab42dd71198087, 2.532168943117445e-14),
    (0xbfab42dd71198087, 2.532168943117445e-14),
    (0xbfa77458f632c086, -5.148849572685811e-14),
    (0xbfa77458f632c086, -5.148849572685811e-14),
    (0xbfa39e87b9fec085, 4.6652946995830086e-15),
    (0xbfa39e87b9fec085, 4.6652946995830086e-15),
    (0xbf9f829b0e780084, -4.529814257790929e-14),
    (0xbf9f829b0e780084, -4.529814257790929e-14),
    (0xbf97b91b07d58083, -4.361324067851568e-14),
    (0xbf8fc0a8b0fc0082, -1.7274567499706107e-15),
    (0xbf8fc0a8b0fc0082, -1.7274567499706107e-15),
    (0xbf7fe02a6b100081, -2.298941004620351e-14),
    (0xbf7fe02a6b100081, -2.298941004620351e-14),
    (0x0000000000000080, 0.0),
    (0x0000000000000080, 0.0),
    (0x3f8010157589007e, -1.4902732911301337e-14),
    (0x3f9020565893807c, -3.527980389655325e-14),
    (0x3f98492528c9007a, -4.730054772033249e-14),
    (0x3fa0415d89e74078, 7.580310369375161e-15),
    (0x3fa466aed42e0076, -4.9893776716773285e-14),
    (0x3fa894aa149fc074, -2.262629393030674e-14),
    (0x3faccb73cdddc072, -2.345674491018699e-14),
    (0x3faeea31c006c071, -1.3352588834854848e-14),
    (0x3fb1973bd146606f, -3.765296820388875e-14),
    (0x3fb3bdf5a7d1e06d, 5.1128335719851986e-14),
    (0x3fb5e95a4d97a06b, -5.046674438470119e-14),
    (0x3fb700d30aeac06a, 3.1218748807418837e-15),
    (0x3fb9335e5d594068, 3.3871241029241416e-14),
    (0x3fbb6ac88dad6066, -1.7376727386423858e-14),
    (0x3fbc885801bc4065, 3.957125899799804e-14),
    (0x3fbec739830a2063, -5.2849453521890294e-14),
    (0x3fbfe89139dbe062, -3.767012502308738e-14),
    (0x3fc1178e8227e060, 3.1859736349078334e-14),
    (0x3fc1aa2b7e23f05f, 5.0900642926060466e-14),
    (0x3fc2d1610c86805d, 8.710783796122478e-15),
    (0x3fc365fcb015905c, 6.157896229122976e-16),
    (0x3fc4913d8333b05a, 3.821577743916796e-14),
    (0x3fc527e5e4a1b059, 3.9440046718453496e-14),
    (0x3fc6574ebe8c1057, 2.2924522154618074e-14),
    (0x3fc6f0128b757056, -3.742530094732263e-14),
    (0x3fc7898d85445055, -2.5223102140407338e-14),
    (0x3fc8beafeb390053, -1.0320443688698849e-14),
    (0x3fc95a5adcf70052, 1.0634128304268335e-14),
    (0x3fca93ed3c8ae050, -4.3425422595242564e-14),
    (0x3fcb31d8575bd04f, -1.2527395755711364e-14),
    (0x3fcbd087383be04e, -5.204008743405884e-14),
    (0x3fcc6ffbc6f0104d, -3.979844515951702e-15),
    (0x3fcdb13db0d4904b, -4.7955860343296286e-14),
    (0x3fce530effe7104a, 5.015686013791602e-16),
    (0x3fcef5ade4dd0049, -7.252318953240293e-16),
    (0x3fcf991c6cb3b048, 2.4688324156011588e-14),
    (0x3fd07138604d5846, 5.465121253624792e-15),
    (0x3fd0c42d67616045, 4.102651071698446e-14),
    (0x3fd1178e8227e844, -4.996736502345936e-14),
    (0x3fd16b5ccbacf843, 4.903580708156347e-14),
    (0x3fd1bf99635a6842, 5.089628039500759e-14),
    (0x3fd214456d0eb841, 1.1782016386565151e-14),
    (0x3fd2bef07cdc903f, 4.727452940514406e-14),
    (0x3fd314f1e1d3603e, -4.4204083338755686e-14),
    (0x3fd36b6776be103d, 1.548345993498083e-14),
    (0x3fd3c2527733303c, 2.1522127491642888e-14),
    (0x3fd419b423d5e83b, 1.1054030169005386e-14),
    (0x3fd4718dc271c83a, -5.534326352070679e-14),
    (0x3fd4c9e09e173039, -5.351646604259541e-14),
    (0x3fd522ae0738a038, 5.4612144489920215e-14),
    (0x3fd57bf753c8d037, 2.8136969901227338e-14),
    (0x3fd5d5bddf596036, -1.156568624616423e-14))
#@@ 102_special_log.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/log.jl:542-546
 @inline function log_tab_unpack(t::UInt64)
    invc = UInt64(t&UInt64(0xff)|0x1ff00)<<45
    logc = t&(~UInt64(0xff))
    return (reinterpret(Float64, invc), reinterpret(Float64, logc))
end

#@ base/special/log.jl:555-583
function _log_ext(xu::UInt64)
    # x = 2^k z; where z is in range [0x1.69555p-1,0x1.69555p-0) and exact.
    # The range is split into N subintervals.
    # The ith subinterval contains z and c is near the center of the interval.
    tmp = reinterpret(Int64, xu -% 0x3fe6955500000000) #0x1.69555p-1
    z = reinterpret(Float64, xu -% (tmp & 0xfff0000000000000))
    k = Float64(tmp >> 52)
    # log(x) = k*Ln2 + log(c) + log1p(z/c-1).
    # N.B. :nothrow and :noub since `idx` is known to be `1 ≤ idx ≤ length(t_log_table_compact)`
    idx = (tmp >> 45) & (length(t_log_table_compact)-1) + 1
    t, logctail = Base.@assume_effects :nothrow :noub @inbounds t_log_table_compact[idx]
    invc, logc = log_tab_unpack(t)
    # Note: invc is j/N or j/N/2 where j is an integer in [N,2N) and
    # |z/c - 1| < 1/N, so r = z/c - 1 is exactly representable.
    r = fma(z, invc, -1.0)
    # k*Ln2 + log(c) + r.
    t1 = muladd(k, 0.6931471805598903, logc) #ln(2) hi part
    t2 = t1 + r
    lo1 = muladd(k, 5.497923018708371e-14, logctail) #ln(2) lo part
    lo2 = t1 - t2 + r
    ar = -0.5 * r
    ar2, lo3 = two_mul(r, ar)
    # k*Ln2 + log(c) + r + .5*r*r.
    hi = t2 + ar2
    lo4 = t2 - hi + ar2
    p = evalpoly(r, (-0x1.555555555556p-1, 0x1.0000000000006p-1, -0x1.999999959554ep-2, 0x1.555555529a47ap-2, -0x1.2495b9b4845e9p-2, 0x1.0002b8b263fc3p-2))
    lo = lo1 + lo2 + lo3 + muladd(r*ar2, p, lo4)
    return hi, lo
end
#@@ 103_math.jl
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
#@@ 104_math.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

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
#@@ 105_fastmath.jl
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
#@@ 106_fastmath.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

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
#@@ 107_fastmath.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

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

#@ base/fastmath.jl:308-308
@inline pow_fast(x, v::Val) = Base.literal_pow(^, x, v)

#@ base/fastmath.jl:310-310
sqrt_fast(x::FloatTypes) = sqrt_llvm_fast(x)

#@ base/fastmath.jl:311-311
sincos_fast(v::FloatTypes) = sincos(v)

#@ base/fastmath.jl:313-316
@inline function sincos_fast(v::Float16)
    s, c = sincos_fast(Float32(v))
    return Float16(s), Float16(c)
end

#@ base/fastmath.jl:317-317
sincos_fast(v::AbstractFloat) = (sin_fast(v), cos_fast(v))

#@ base/fastmath.jl:318-318
sincos_fast(v::Real) = sincos_fast(float(v)::AbstractFloat)

#@ base/fastmath.jl:319-319
sincos_fast(v) = (sin_fast(v), cos_fast(v))

#@ base/fastmath.jl:322-324
function rem_fast(x::T, y::T) where {T<:FloatTypes}
    return @fastmath copysign(Base.rem_internal(abs(x), abs(y)), x)
end

#@ base/fastmath.jl:371-379 made 377 in FastMath
acos_fast(x) = acos(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
acosh_fast(x) = acosh(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
angle_fast(x) = angle(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
asin_fast(x) = asin(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
asinh_fast(x) = asinh(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
atan_fast(x) = atan(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
atanh_fast(x) = atanh(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
cbrt_fast(x) = cbrt(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
cis_fast(x) = cis(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
cos_fast(x) = cos(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
cosh_fast(x) = cosh(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
expm1_fast(x) = expm1(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
log10_fast(x) = log10(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
log1p_fast(x) = log1p(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
log2_fast(x) = log2(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
log_fast(x) = log(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
sin_fast(x) = sin(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
sinh_fast(x) = sinh(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
sqrt_fast(x) = sqrt(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
tan_fast(x) = tan(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
tanh_fast(x) = tanh(x)

#@ base/fastmath.jl:381-395 made 385 in FastMath
pow_fast(x, y) = x ^ y

#@ base/fastmath.jl:381-395 made 387 in FastMath
pow_fast(x::Number, y::Number) = pow_fast(promote(x, y)...)

#@ base/fastmath.jl:381-395 made 389 in FastMath
(pow_fast(x::T, y::T) where T <: Number) = x ^ y

#@ base/fastmath.jl:381-395 made 393 in FastMath
pow_fast(x::Number, y::Integer) = x ^ y

#@ base/fastmath.jl:381-395 made 385 in FastMath
atan_fast(x, y) = atan(x, y)

#@ base/fastmath.jl:381-395 made 387 in FastMath
atan_fast(x::Number, y::Number) = atan_fast(promote(x, y)...)

#@ base/fastmath.jl:381-395 made 389 in FastMath
(atan_fast(x::T, y::T) where T <: Number) = atan(x, y)

#@ base/fastmath.jl:381-395 made 385 in FastMath
hypot_fast(x, y) = hypot(x, y)

#@ base/fastmath.jl:381-395 made 387 in FastMath
hypot_fast(x::Number, y::Number) = hypot_fast(promote(x, y)...)

#@ base/fastmath.jl:381-395 made 389 in FastMath
(hypot_fast(x::T, y::T) where T <: Number) = hypot(x, y)

#@ base/fastmath.jl:381-395 made 385 in FastMath
log_fast(x, y) = log(x, y)

#@ base/fastmath.jl:381-395 made 387 in FastMath
log_fast(x::Number, y::Number) = log_fast(promote(x, y)...)

#@ base/fastmath.jl:381-395 made 389 in FastMath
(log_fast(x::T, y::T) where T <: Number) = log(x, y)

#@ base/fastmath.jl:405-406
Base.reducedim_init(f, ::typeof(max_fast), A::AbstractArray, region) =
    Base.reducedim_init(f, max, A::AbstractArray, region)

#@ base/fastmath.jl:407-408
Base.reducedim_init(f, ::typeof(min_fast), A::AbstractArray, region) =
    Base.reducedim_init(f, min, A::AbstractArray, region)
#@@ 108_combinatorics.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/combinatorics.jl:32-32
factorial(n::Int128) = factorial_lookup(n, _fact_table128, 33)

#@ base/combinatorics.jl:33-33
factorial(n::UInt128) = factorial_lookup(n, _fact_table128, 34)

#@ base/combinatorics.jl:34-34
factorial(n::Union{Int64,UInt64}) = factorial_lookup(n, _fact_table64, 20)

#@ base/combinatorics.jl:36-41
if Int === Int32
    factorial(n::Union{Int8,UInt8,Int16,UInt16}) = factorial(Int32(n))
    factorial(n::Union{Int32,UInt32}) = factorial_lookup(n, _fact_table64, 12)
else
    factorial(n::Union{Int8,UInt8,Int16,UInt16,Int32,UInt32}) = factorial(Int64(n))
end

#@ base/combinatorics.jl:46-60
@inline function _foldoneto(op, acc, ::Val{N}) where N
    @assert N::Integer > 0 "N must be positive"
    if @generated
        quote
            acc_0 = acc
            Base.Cartesian.@nexprs $N i -> acc_{i} = op(acc_{i-1}, i)
            return $(Symbol(:acc_, N))
        end
    else
        for i in 1:N
            acc = op(acc, i)
        end
        return acc
    end
end

#@ base/combinatorics.jl:76-76
isperm(A) = _isperm(A)

#@ base/combinatorics.jl:78-85
function _isperm(A)
    n = length(A)
    used = falses(n)
    for a in A
        (0 < a <= n) && (used[a] ⊻= true) || return false
    end
    true
end

#@ base/combinatorics.jl:87-87
isperm(p::Tuple{}) = true

#@ base/combinatorics.jl:88-88
isperm(p::Tuple{Int}) = p[1] == 1

#@ base/combinatorics.jl:89-89
isperm(p::Tuple{Int,Int}) = ((p[1] == 1) & (p[2] == 2)) | ((p[1] == 2) & (p[2] == 1))

#@ base/combinatorics.jl:104-112
function swapcols!(a::AbstractMatrix, i, j)
    i == j && return
    cols = axes(a,2)
    @boundscheck i in cols || throw(BoundsError(a, (:,i)))
    @boundscheck j in cols || throw(BoundsError(a, (:,j)))
    for k in axes(a,1)
        @inbounds a[k,i],a[k,j] = a[k,j],a[k,i]
    end
end

#@ base/combinatorics.jl:115-123
function swaprows!(a::AbstractMatrix, i, j)
    i == j && return
    rows = axes(a,1)
    @boundscheck i in rows || throw(BoundsError(a, (:,i)))
    @boundscheck j in rows || throw(BoundsError(a, (:,j)))
    for k in axes(a,2)
        @inbounds a[i,k],a[j,k] = a[j,k],a[i,k]
    end
end

#@ base/combinatorics.jl:126-144
function permutecols!!(a::AbstractMatrix, p::AbstractVector{<:Integer})
    require_one_based_indexing(a, p)
    count = 0
    start = 0
    while count < length(p)
        ptr = start = findnext(!iszero, p, start+1)::Int
        next = p[start]
        count += 1
        while next != start
            swapcols!(a, ptr, next)
            p[ptr] = 0
            ptr = next
            next = p[next]
            count += 1
        end
        p[ptr] = 0
    end
    a
end

#@ base/combinatorics.jl:147-148
permutecols!(a::AbstractMatrix, p::AbstractVector{<:Integer}) =
    _permute!(a, p, Base.swapcols!)

#@ base/combinatorics.jl:149-150
permuterows!(a::AbstractMatrix, p::AbstractVector{<:Integer}) =
    _permute!(a, p, Base.swaprows!)

#@ base/combinatorics.jl:151-165
@inline function _permute!(a::AbstractMatrix, p::AbstractVector{<:Integer}, swapfun!::F) where {F}
    require_one_based_indexing(a, p)
    p .= .-p
    for i in 1:length(p)
        p[i] > 0 && continue
        j = i
        in = p[j] = -p[j]
        while p[in] < 0
            swapfun!(a, in, j)
            j = in
            in = p[in] = -p[in]
        end
    end
    a
end

#@ base/combinatorics.jl:166-167
invpermutecols!(a::AbstractMatrix, p::AbstractVector{<:Integer}) =
    _invpermute!(a, p, Base.swapcols!)

#@ base/combinatorics.jl:168-169
invpermuterows!(a::AbstractMatrix, p::AbstractVector{<:Integer}) =
    _invpermute!(a, p, Base.swaprows!)

#@ base/combinatorics.jl:170-182
@inline function _invpermute!(a::AbstractMatrix, p::AbstractVector{<:Integer}, swapfun!::F) where {F}
    require_one_based_indexing(a, p)
    p .= .-p
    for i in 1:length(p)
        p[i] > 0 && continue
        j = p[i] = -p[i]
        while j != i
           swapfun!(a, j, i)
           j = p[j] = -p[j]
        end
     end
    a
end

#@ base/combinatorics.jl:214-214
permute!(v, p::AbstractVector) = (v .= v[p])

#@ base/combinatorics.jl:243-243
invpermute!(v, p::AbstractVector) = (v[p] = v; v)

#@ base/combinatorics.jl:286-296
function invperm(a::AbstractVector)
    require_one_based_indexing(a)
    b = fill!(similar(a), zero(eltype(a))) # mutable vector of zeros
    n = length(a)
    @inbounds for (i, j) in enumerate(a)
        ((1 <= j <= n) && b[j] == 0) ||
            throw(ArgumentError("argument is not a permutation"))
        b[j] = i
    end
    b
end

#@ base/combinatorics.jl:298-301
function invperm(p::Union{Tuple{},Tuple{Int},Tuple{Int,Int}})
    isperm(p) || throw(ArgumentError("argument is not a permutation"))
    p  # in dimensions 0-2, every permutation is its own inverse
end
#@@ 109_irrationals.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/irrationals.jl:19-19
abstract type AbstractIrrational <: Real end

#@ base/irrationals.jl:44-44
promote_rule(::Type{<:AbstractIrrational}, ::Type{Float16}) = Float16

#@ base/irrationals.jl:45-45
promote_rule(::Type{<:AbstractIrrational}, ::Type{Float32}) = Float32

#@ base/irrationals.jl:46-46
promote_rule(::Type{<:AbstractIrrational}, ::Type{<:AbstractIrrational}) = Float64

#@ base/irrationals.jl:47-47
promote_rule(::Type{<:AbstractIrrational}, ::Type{T}) where {T<:Real} = promote_type(Float64, T)

#@ base/irrationals.jl:49-57
function promote_rule(::Type{S}, ::Type{T}) where {S<:AbstractIrrational,T<:Number}
    U = promote_type(S, real(T))
    if S <: U
        # prevent infinite recursion
        promote_type(Float64, T)
    else
        promote_type(U, T)
    end
end

#@ base/irrationals.jl:63-71
function _irrational_to_rational_at_current_precision(::Type{T}, x::AbstractIrrational) where {T <: Integer}
    bx = BigFloat(x)
    r = rationalize(T, bx, tol = 0)
    if abs(BigFloat(r) - bx) > eps(bx)
        r
    else
        nothing  # Error is too small, repeat with greater precision.
    end
end

#@ base/irrationals.jl:72-77
function _irrational_to_rational_at_precision(::Type{T}, x::AbstractIrrational, p::Int) where {T <: Integer}
    f = let x = x
        () -> _irrational_to_rational_at_current_precision(T, x)
    end
    setprecision(f, BigFloat, p)
end

#@ base/irrationals.jl:78-90
function _irrational_to_rational_at_current_rounding_mode(::Type{T}, x::AbstractIrrational) where {T <: Integer}
    if T <: BigInt
        _throw_argument_error_irrational_to_rational_bigint()  # avoid infinite loop
    end
    p = 256
    while true
        r = _irrational_to_rational_at_precision(T, x, p)
        if r isa Number
            return r
        end
        p += 32
    end
end

#@ base/irrationals.jl:91-96
function _irrational_to_rational(::Type{T}, x::AbstractIrrational) where {T <: Integer}
    f = let x = x
        () -> _irrational_to_rational_at_current_rounding_mode(T, x)
    end
    setrounding(f, BigFloat, RoundNearest)
end

#@ base/irrationals.jl:98-98
_throw_argument_error_irrational_to_rational_bigint() = throw(ArgumentError("Cannot convert an AbstractIrrational to a Rational{BigInt}: use rationalize(BigInt, x) instead"))

#@ base/irrationals.jl:108-108
float(::Type{<:AbstractIrrational}) = Float64

#@ base/irrationals.jl:111-111
==(::AbstractIrrational, ::AbstractIrrational) = false

#@ base/irrationals.jl:114-117
function <(x::AbstractIrrational, y::AbstractIrrational)
    Float64(x) != Float64(y) || throw(MethodError(<, (x, y)))
    return Float64(x) < Float64(y)
end

#@ base/irrationals.jl:120-120
<=(x::AbstractIrrational, y::AbstractIrrational) = x==y || x<y

#@ base/irrationals.jl:123-123
==(x::AbstractIrrational, y::Real) = false

#@ base/irrationals.jl:124-124
==(x::Real, y::AbstractIrrational) = false

#@ base/irrationals.jl:127-127
<(x::AbstractIrrational, y::Float64) = Float64(x,RoundUp) <= y

#@ base/irrationals.jl:128-128
<(x::Float64, y::AbstractIrrational) = x <= Float64(y,RoundDown)

#@ base/irrationals.jl:129-129
<(x::AbstractIrrational, y::Float32) = Float32(x,RoundUp) <= y

#@ base/irrationals.jl:130-130
<(x::Float32, y::AbstractIrrational) = x <= Float32(y,RoundDown)

#@ base/irrationals.jl:131-131
<(x::AbstractIrrational, y::Float16) = Float32(x,RoundUp) <= y

#@ base/irrationals.jl:132-132
<(x::Float16, y::AbstractIrrational) = x <= Float32(y,RoundDown)

#@ base/irrationals.jl:140-140
<=(x::AbstractIrrational, y::AbstractFloat) = x < y

#@ base/irrationals.jl:141-141
<=(x::AbstractFloat, y::AbstractIrrational) = x < y

#@ base/irrationals.jl:144-146
function _rationalize_irrational(::Type{T}, x::AbstractIrrational, tol::Real) where {T<:Integer}
    return rationalize(T, big(x), tol=tol)
end

#@ base/irrationals.jl:189-189
cmp(x::AbstractIrrational, y::AbstractIrrational) = x < y ? -1 : 1

#@ base/irrationals.jl:190-190
cmp(x::AbstractIrrational, y::Real) = x < y ? -1 : 1

#@ base/irrationals.jl:191-191
cmp(x::Real, y::AbstractIrrational) = x < y ? -1 : 1

#@ base/irrationals.jl:194-194
cmp(<, x::AbstractIrrational, y::AbstractIrrational) = x < y ? -1 : 1

#@ base/irrationals.jl:195-195
cmp(<, x::AbstractIrrational, y::Real) = x < y ? -1 : 1

#@ base/irrationals.jl:196-196
cmp(<, x::Real, y::AbstractIrrational) = x < y ? -1 : 1

#@ base/irrationals.jl:198-198
isfinite(::AbstractIrrational) = true

#@ base/irrationals.jl:199-199
isinteger(::AbstractIrrational) = false

#@ base/irrationals.jl:200-200
iszero(::AbstractIrrational) = false

#@ base/irrationals.jl:201-201
isone(::AbstractIrrational) = false

#@ base/irrationals.jl:207-207
zero(::AbstractIrrational) = false
#@@ 110_irrationals.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/irrationals.jl:208-208
zero(::Type{<:AbstractIrrational}) = false

#@ base/irrationals.jl:210-210
one(::AbstractIrrational) = true

#@ base/irrationals.jl:211-211
one(::Type{<:AbstractIrrational}) = true

#@ base/irrationals.jl:213-213
sign(x::AbstractIrrational) = ifelse(x < zero(x), -1.0, 1.0)

#@ base/irrationals.jl:215-215
-(x::AbstractIrrational) = -Float64(x)

#@ base/irrationals.jl:216-218 made 217
x::AbstractIrrational + y::AbstractIrrational = Float64(x) + Float64(y)

#@ base/irrationals.jl:216-218 made 217
x::AbstractIrrational - y::AbstractIrrational = Float64(x) - Float64(y)

#@ base/irrationals.jl:216-218 made 217
x::AbstractIrrational * y::AbstractIrrational = Float64(x) * Float64(y)

#@ base/irrationals.jl:216-218 made 217
x::AbstractIrrational / y::AbstractIrrational = Float64(x) / Float64(y)

#@ base/irrationals.jl:216-218 made 217
x::AbstractIrrational ^ y::AbstractIrrational = Float64(x) ^ Float64(y)

#@ base/irrationals.jl:219-219
*(x::Bool, y::AbstractIrrational) = ifelse(x, Float64(y), 0.0)

#@ base/irrationals.jl:221-221
^(x::AbstractIrrational, y::Integer) = float(x)^y

#@ base/irrationals.jl:300-300
big(x::AbstractIrrational) = BigFloat(x)

#@ base/irrationals.jl:301-301
big(::Type{<:AbstractIrrational}) = BigFloat

#@ base/irrationals.jl:311-311
inv(x::AbstractIrrational) = 1/x
#@@ 111_deprecated.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/deprecated.jl:23-35
const __internal_changes_list = (
    :invertedlinetables,
    :codeinforefactor,
    :miuninferredrm,
    :codeinfonargs, #54341
    :ocnopartial,
    :printcodeinfocalls,
    :syntacticccall, #59165
    :svectvar, #61645
    :syntacticcglobal, #61709
    :foreigncall_id, #65780
    # Add new change names above this line
)

#@ base/deprecated.jl:292-292
firstcaller(bt::Vector, ::Nothing) = Ptr{Cvoid}(0), StackTraces.UNKNOWN

#@ base/deprecated.jl:293-293
firstcaller(bt::Vector, funcsym::Symbol) = firstcaller(bt, (funcsym,))

#@ base/deprecated.jl:294-318
function firstcaller(bt::Vector, funcsyms)
    # Identify the calling line
    found = false
    for ip in bt
        lkups = StackTraces.lookup(ip)
        for lkup in lkups
            if lkup == StackTraces.UNKNOWN || lkup.from_c
                continue
            end
            if found
                return ip, lkup
            end
            found = lkup.func in funcsyms
            # look for constructor type name
            if !found
                li = lkup.linfo
                if li isa Core.MethodInstance
                    def = li.def
                    found = def isa Method && def.name in funcsyms
                end
            end
        end
    end
    return C_NULL, StackTraces.UNKNOWN
end

#@ base/deprecated.jl:323-328
function depwarn_funcsym(@nospecialize(f))
    tn = argument_datatypename(Core.Typeof(f))
    # `jl_method_def` names methods `Any` if their callee has no type name (e.g. a `Union`)
    tn === nothing && (tn = Any.name)
    return tn.singletonname
end

#@ base/deprecated.jl:421-421
isimmutable(@nospecialize(x)) = !ismutable(x)

#@ base/deprecated.jl:449-449
tuple_type_head(T::Type) = fieldtype(T, 1)

#@ base/deprecated.jl:450-450
tuple_type_cons(::Type, ::Type{Union{}}) = Union{}

#@ base/deprecated.jl:453-454
@assume_effects :foldable parameter_upper_bound(t::UnionAll, idx) =
    rewrap_unionall((unwrap_unionall(t)::DataType).parameters[idx], t)

#@ base/deprecated.jl:458-458
cat_shape(dims, shape::Tuple{}) = () # make sure `cat_shape(dims, ())` do not recursively calls itself

#@ base/deprecated.jl:599-602
function to_power_type(x::Number)
    T = promote_type(typeof(x), typeof(x*x))
    convert(T, x)
end

#@ base/deprecated.jl:603-603
to_power_type(x) = oftype(x*x, x)

#@ base/deprecated.jl:618-625 made 619
(*%)(a) = (*)(a)

#@ base/deprecated.jl:618-625 made 623
((a::T *% b::T) where T <: Any) = a * b

#@ base/deprecated.jl:618-625 made 623
((a::T *% b::T) where T <: Number) = a * b

#@ base/deprecated.jl:618-625 made 623
((a::T *% b::T) where T <: Integer) = a * b

#@ base/deprecated.jl:618-625 made 619
(+%)(a) = +a

#@ base/deprecated.jl:618-625 made 623
((a::T +% b::T) where T <: Any) = a + b

#@ base/deprecated.jl:618-625 made 623
((a::T +% b::T) where T <: Number) = a + b

#@ base/deprecated.jl:618-625 made 623
((a::T +% b::T) where T <: Integer) = a + b

#@ base/deprecated.jl:618-625 made 619
(-%)(a) = -a

#@ base/deprecated.jl:618-625 made 623
((a::T -% b::T) where T <: Any) = a - b

#@ base/deprecated.jl:618-625 made 623
((a::T -% b::T) where T <: Number) = a - b

#@ base/deprecated.jl:618-625 made 623
((a::T -% b::T) where T <: Integer) = a - b

#@ base/deprecated.jl:628-632 made 629
(*%)(a::Union{AbstractFloat, AbstractIrrational}) = throw(MethodError(*%, (a,)))

#@ base/deprecated.jl:628-632 made 630
((a::T *% b::T) where T <: Union{AbstractFloat, AbstractIrrational}) = throw(MethodError(*%, (a, b)))

#@ base/deprecated.jl:628-632 made 629
(+%)(a::Union{AbstractFloat, AbstractIrrational}) = throw(MethodError(+%, (a,)))

#@ base/deprecated.jl:628-632 made 630
((a::T +% b::T) where T <: Union{AbstractFloat, AbstractIrrational}) = throw(MethodError(+%, (a, b)))

#@ base/deprecated.jl:628-632 made 629
(-%)(a::Union{AbstractFloat, AbstractIrrational}) = throw(MethodError(-%, (a,)))

#@ base/deprecated.jl:628-632 made 630
((a::T -% b::T) where T <: Union{AbstractFloat, AbstractIrrational}) = throw(MethodError(-%, (a, b)))

#@ base/deprecated.jl:635-639
function explicit_manifest_entry_path(args...)
    spec = explicit_manifest_entry_load_spec(args...)
    spec === nothing && return nothing
    return spec.path
end
#@@ 112_deprecated.jl
# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/deprecated.jl:655-667
@noinline function getproperty(x::TypeEq, s::Symbol)
    if s === :parameters
        depwarn_if_not_pure("accessing `Type.parameters` is deprecated; use `Base.type_parameter(x)` instead", :getproperty)
        return Core.svec(type_parameter(x))
    elseif s === :name
        depwarn_if_not_pure("accessing `Type.name` is deprecated without replacement. If for detection, use `Base.isType(x)`.", :getproperty)
        return Core.AnyType.name
    elseif s === :hash
        depwarn_if_not_pure("accessing `Type.hash` is deprecated; use `Base._jl_type_hash(x)` instead", :getproperty)
        return reinterpret(Int32, UInt32(_jl_type_hash(x)))
    end
    return getfield(x, s)
end

#@ base/deprecated.jl:669-672
@noinline function typename(x::TypeEq)
    depwarn_if_not_pure("calling `typename` on `Type` is deprecated. If for detection, use `Base.isType(x)`.", :typename)
    return Core.AnyType.name
end

#@ base/deprecated.jl:674-677
@noinline function nameof(x::TypeEq)
    depwarn_if_not_pure("calling `nameof` on `Type` is deprecated. If for detection, use `Base.isType(x)`.", :nameof)
    return :Type
end

#@ base/deprecated.jl:679-682
@noinline function parentmodule(x::TypeEq)
    depwarn_if_not_pure("calling `parentmodule` on `Type` is deprecated. If for detection, use `Base.isType(x)`.", :parentmodule)
    return Core
end

#@ base/deprecated.jl:684-687
@noinline function isabstracttype(x::TypeEq)
    depwarn_if_not_pure("calling `isabstracttype` on a `Type{...}` is deprecated; `Type{}` is now a kind. If for detection, use `Base.isType(x)`.", :isabstracttype)
    return true
end
