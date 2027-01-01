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

#@ base/essentials.jl:31-31
abstract type AbstractSet{T} end

#@ base/essentials.jl:40-40
abstract type AbstractDict{K,V} end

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

#@ base/essentials.jl:1169-1171
struct Colon <: Function
    Colon() = new()
end

#@ base/essentials.jl:1172-1172
const (:) = Colon()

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
