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
