# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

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

#@ base/reduce.jl:422-422
reduce_first(::typeof(hcat), x) = hcat(x)

#@ base/reduce.jl:423-423
reduce_first(op::FlipArgs, x) = reduce_first(op.f, x)

#@ base/reduce.jl:435-435
mapreduce_first(f, op, x) = reduce_first(op, f(x))

#@ base/reduce.jl:437-437
_mapreduce(f, op, A::AbstractArrayOrBroadcasted) = _mapreduce(f, op, IndexStyle(A), A)

#@ base/reduce.jl:439-460
function _mapreduce(f, op, ::IndexLinear, A::AbstractArrayOrBroadcasted)
    inds = LinearIndices(A)
    n = length(inds)
    if n == 0
        return mapreduce_empty_iter(f, op, A, IteratorEltype(A))
    elseif n == 1
        @inbounds a1 = A[first(inds)]
        return mapreduce_first(f, op, a1)
    elseif n < 16 # process short array here, avoid mapreduce_impl() compilation
        @inbounds i = first(inds)
        @inbounds a1 = A[i]
        @inbounds a2 = A[i+=1]
        s = op(f(a1), f(a2))
        while i < last(inds)
            @inbounds Ai = A[i+=1]
            s = op(s, f(Ai))
        end
        return s
    else
        return mapreduce_impl(f, op, A, first(inds), last(inds))
    end
end

#@ base/reduce.jl:462-462
mapreduce(f, op, a::Number) = mapreduce_first(f, op, a)

#@ base/reduce.jl:464-464
_mapreduce(f, op, ::IndexCartesian, A::AbstractArrayOrBroadcasted) = mapfoldl(f, op, A)

#@ base/reduce.jl:501-501
reduce(op, itr; kw...) = mapreduce(identity, op, itr; kw...)

#@ base/reduce.jl:503-503
reduce(op, a::Number) = a  # Do we want this?

#@ base/reduce.jl:546-546
sum(f, a; kw...) = mapreduce(f, add_sum, a; kw...)

#@ base/reduce.jl:575-575
sum(a; kw...) = sum(identity, a; kw...)

#@ base/reduce.jl:576-577
sum(a::AbstractArray{Bool}; kw...) =
    isempty(kw) ? count(a) : reduce(add_sum, a; kw...)

#@ base/reduce.jl:602-602
prod(f, a; kw...) = mapreduce(f, mul_prod, a; kw...)

#@ base/reduce.jl:631-631
prod(a; kw...) = mapreduce(identity, mul_prod, a; kw...)

#@ base/reduce.jl:659-659
maximum(f, a; kw...) = mapreduce(f, max, a; kw...)

#@ base/reduce.jl:686-686
minimum(f, a; kw...) = mapreduce(f, min, a; kw...)

#@ base/reduce.jl:718-718
maximum(a; kw...) = mapreduce(identity, max, a; kw...)

#@ base/reduce.jl:750-750
minimum(a; kw...) = mapreduce(identity, min, a; kw...)

#@ base/reduce.jl:779-779
extrema(itr; kw...) = extrema(identity, itr; kw...)

#@ base/reduce.jl:809-809
extrema(f, itr; kw...) = mapreduce(ExtremaMap(f), _extrema_rf, itr; kw...)

#@ base/reduce.jl:813-815
struct ExtremaMap{F} <: Function
    f::F
end

#@ base/reduce.jl:816-816
ExtremaMap(::Type{T}) where {T} = ExtremaMap{Type{T}}(T)

#@ base/reduce.jl:817-817
@inline (f::ExtremaMap)(x) = (y = f.f(x); (y, y))

#@ base/reduce.jl:819-819
@inline _extrema_rf((min1, max1), (min2, max2)) = (min(min1, min2), max(max1, max2))

#@ base/reduce.jl:854-854
findmax(f, domain) = _findmax(f, domain, :)

#@ base/reduce.jl:855-855
_findmax(f, domain, ::Colon) = mapfoldl( ((k, v),) -> (f(v), k), _rf_findmax, pairs(domain) )

#@ base/reduce.jl:856-856
_rf_findmax((fm, im), (fx, ix)) = isless(fm, fx) ? (fx, ix) : (fm, im)

#@ base/reduce.jl:883-883
findmax(itr) = _findmax(itr, :)

#@ base/reduce.jl:884-884
_findmax(a, ::Colon) = findmax(identity, a)

#@ base/reduce.jl:920-920
findmin(f, domain) = _findmin(f, domain, :)

#@ base/reduce.jl:921-921
_findmin(f, domain, ::Colon) = mapfoldl( ((k, v),) -> (f(v), k), _rf_findmin, pairs(domain) )

#@ base/reduce.jl:922-922
_rf_findmin((fm, im), (fx, ix)) = isgreater(fm, fx) ? (fx, ix) : (fm, im)

#@ base/reduce.jl:949-949
findmin(itr) = _findmin(itr, :)

#@ base/reduce.jl:950-950
_findmin(a, ::Colon) = findmin(identity, a)

#@ base/reduce.jl:976-976
argmax(f, domain) = mapfoldl(x -> (f(x), x), _rf_findmax, domain)[2]

#@ base/reduce.jl:1005-1005
argmax(itr) = findmax(itr)[2]

#@ base/reduce.jl:1034-1034
argmin(f, domain) = mapfoldl(x -> (f(x), x), _rf_findmin, domain)[2]

#@ base/reduce.jl:1063-1063
argmin(itr) = findmin(itr)[2]

#@ base/reduce.jl:1067-1067
_bool(f) = x->f(x)::Bool

#@ base/reduce.jl:1094-1094
count(itr; init=0) = count(identity, itr; init)

#@ base/reduce.jl:1096-1096
count(f, itr; init=0) = _simple_count(f, itr, init)

#@ base/reduce.jl:1098-1098
_simple_count(pred, itr, init) = sum(_bool(pred), itr; init)

#@ base/reduce.jl:1100-1116
function _simple_count(::typeof(identity), x::Array{Bool}, init=0)
    v0 = Base.add_sum(init, false)
    T = typeof(v0)
    n::T = v0
    chunks = length(x) ÷ sizeof(UInt)
    mask = 0x0101010101010101 % UInt
    GC.@preserve x begin
        ptr = Ptr{UInt}(pointer(x))
        for i in 1:chunks
            n = (n + count_ones(unsafe_load(ptr, i) & mask)) % T
        end
    end
    for i in sizeof(UInt)*chunks+1:length(x)
        n = (n + x[i]) % T
    end
    return n
end

#@ base/reduce.jl:1119-1123 made 1120
function _foldl_impl(op::typeof(BottomRF(max)), init, r::AbstractRange)
    if isempty(r)
        init
    else
        op(init, (maximum)(r))
    end
end

#@ base/reduce.jl:1119-1123 made 1120
function _foldl_impl(op::typeof(BottomRF(min)), init, r::AbstractRange)
    if isempty(r)
        init
    else
        op(init, (minimum)(r))
    end
end

#@ base/reduce.jl:1119-1123 made 1120
function _foldl_impl(op::typeof(BottomRF(Base.add_sum)), init, r::AbstractRange)
    if isempty(r)
        init
    else
        op(init, (sum)(r))
    end
end
