# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/iterators.jl:662-662
size(itr::Accumulate) = size(itr.itr)

#@ base/iterators.jl:664-664
IteratorSize(::Type{<:Accumulate{<:Any,I}}) where {I} = IteratorSize(I)

#@ base/iterators.jl:665-665
IteratorEltype(::Type{<:Accumulate}) = EltypeUnknown()

#@ base/iterators.jl:669-672
struct Rest{I,S}
    itr::I
    st::S
end

#@ base/iterators.jl:725-730
function peel(itr)
    y = iterate(itr)
    y === nothing && return y
    val, s = y
    val, rest(itr, s)
end

#@ base/iterators.jl:732-732
@propagate_inbounds iterate(i::Rest, st=i.st) = iterate(i.itr, st)

#@ base/iterators.jl:733-733
isdone(i::Rest, st=i.st) = isdone(i.itr, st)

#@ base/iterators.jl:735-735
eltype(::Type{<:Rest{I}}) where {I} = eltype(I)

#@ base/iterators.jl:736-736
IteratorEltype(::Type{<:Rest{I}}) where {I} = IteratorEltype(I)

#@ base/iterators.jl:737-737
rest_iteratorsize(a) = SizeUnknown()

#@ base/iterators.jl:738-738
rest_iteratorsize(::IsInfinite) = IsInfinite()

#@ base/iterators.jl:739-739
IteratorSize(::Type{<:Rest{I}}) where {I} = rest_iteratorsize(IteratorSize(I))

#@ base/iterators.jl:743-746
struct Count{T,S}
    start::T
    step::S
end

#@ base/iterators.jl:764-764
countfrom(start::T, step::S) where {T,S} = Count{typeof(start+step),S}(start, step)

#@ base/iterators.jl:765-765
countfrom(start::Number, step::Number)   = Count(promote(start, step)...)

#@ base/iterators.jl:766-766
countfrom(start)                         = Count(start, oneunit(start))

#@ base/iterators.jl:767-767
countfrom()                              = Count(1, 1)

#@ base/iterators.jl:770-770
eltype(::Type{<:Count{T}}) where {T} = T

#@ base/iterators.jl:772-772
iterate(it::Count, state=it.start) = (state, state + it.step)

#@ base/iterators.jl:774-774
IteratorSize(::Type{<:Count}) = IsInfinite()

#@ base/iterators.jl:778-785
struct Take{I}
    xs::I
    n::Int
    function Take(xs::I, n::Integer) where {I}
        n < 0 && throw(ArgumentError("Take length must be non-negative"))
        return new{I}(xs, n)
    end
end

#@ base/iterators.jl:815-815
take(xs, n::Integer) = Take(xs, Int(n))

#@ base/iterators.jl:816-816
take(xs::Take, n::Integer) = Take(xs.xs, min(Int(n), xs.n))

#@ base/iterators.jl:818-818
eltype(::Type{Take{I}}) where {I} = eltype(I)

#@ base/iterators.jl:819-819
IteratorEltype(::Type{Take{I}}) where {I} = IteratorEltype(I)

#@ base/iterators.jl:820-820
take_iteratorsize(a) = HasLength()

#@ base/iterators.jl:821-821
take_iteratorsize(::SizeUnknown) = SizeUnknown()

#@ base/iterators.jl:822-822
IteratorSize(::Type{Take{I}}) where {I} = take_iteratorsize(IteratorSize(I))

#@ base/iterators.jl:823-823
length(t::Take) = _min_length(t.xs, 1:t.n, IteratorSize(t.xs), HasLength())

#@ base/iterators.jl:824-824
isdone(t::Take) = (t.n <= 0) | isdone(t.xs)

#@ base/iterators.jl:825-825
isdone(t::Take, state) = (state[1] <= 0) | isdone(t.xs, tail(state)...)

#@ base/iterators.jl:827-833
@propagate_inbounds function iterate(it::Take, state=(it.n,))
    n, rest = state[1], tail(state)
    n <= 0 && return nothing
    y = iterate(it.xs, rest...)
    y === nothing && return nothing
    return y[1], (n - 1, y[2])
end

#@ base/iterators.jl:837-844
struct Drop{I}
    xs::I
    n::Int
    function Drop(xs::I, n::Integer) where {I}
        n < 0 && throw(ArgumentError("Drop length must be non-negative"))
        return new{I}(xs, n)
    end
end

#@ base/iterators.jl:871-871
drop(xs, n::Integer) = Drop(xs, Int(n))

#@ base/iterators.jl:872-872
drop(xs::Take, n::Integer) = Take(drop(xs.xs, Int(n)), max(0, xs.n - Int(n)))

#@ base/iterators.jl:873-873
drop(xs::Drop, n::Integer) = Drop(xs.xs, Int(n) + xs.n)

#@ base/iterators.jl:875-875
eltype(::Type{Drop{I}}) where {I} = eltype(I)

#@ base/iterators.jl:876-876
IteratorEltype(::Type{Drop{I}}) where {I} = IteratorEltype(I)

#@ base/iterators.jl:877-877
drop_iteratorsize(::SizeUnknown) = SizeUnknown()

#@ base/iterators.jl:879-879
drop_iteratorsize(::IsInfinite) = IsInfinite()

#@ base/iterators.jl:880-880
IteratorSize(::Type{Drop{I}}) where {I} = drop_iteratorsize(IteratorSize(I))

#@ base/iterators.jl:881-881
length(d::Drop) = _diff_length(d.xs, 1:d.n, IteratorSize(d.xs), HasLength())

#@ base/iterators.jl:883-890
function iterate(it::Drop)
    y = iterate(it.xs)
    for _ in 1:it.n
        y === nothing && return y
        y = iterate(it.xs, y[2])
    end
    y
end

#@ base/iterators.jl:891-891
iterate(it::Drop, state) = iterate(it.xs, state)

#@ base/iterators.jl:892-892
isdone(it::Drop, state) = isdone(it.xs, state)

#@ base/iterators.jl:897-900
struct TakeWhile{I,P<:Function}
    pred::P
    xs::I
end

#@ base/iterators.jl:928-928
takewhile(pred,xs) = TakeWhile(pred,xs)

#@ base/iterators.jl:930-935
function iterate(ibl::TakeWhile, itr...)
    y = iterate(ibl.xs,itr...)
    y === nothing && return nothing
    ibl.pred(y[1]) || return nothing
    y
end

#@ base/iterators.jl:937-937
IteratorSize(::Type{<:TakeWhile}) = SizeUnknown()

#@ base/iterators.jl:944-947
struct DropWhile{I,P<:Function}
    pred::P
    xs::I
end

#@ base/iterators.jl:976-976
dropwhile(pred,itr) = DropWhile(pred,itr)

#@ base/iterators.jl:978-978
iterate(ibl::DropWhile,itr) = iterate(ibl.xs, itr)

#@ base/iterators.jl:979-986
function iterate(ibl::DropWhile)
    y = iterate(ibl.xs)
    while y !== nothing
        ibl.pred(y[1]) || break
        y = iterate(ibl.xs,y[2])
    end
    y
end

#@ base/iterators.jl:988-988
IteratorSize(::Type{<:DropWhile}) = SizeUnknown()

#@ base/iterators.jl:989-989
eltype(::Type{DropWhile{I,P}}) where {I,P} = eltype(I)

#@ base/iterators.jl:990-990
IteratorEltype(::Type{DropWhile{I,P}}) where {I,P} = IteratorEltype(I)

#@ base/iterators.jl:1016-1016
findeach(f, it) = (k for (k, v) in pairs(it) if f(v))

#@ base/iterators.jl:1018-1018
findeach(it) = findeach(identity, it)

#@ base/iterators.jl:1023-1025
struct Cycle{I}
    xs::I
end

#@ base/iterators.jl:1058-1058
cycle(xs) = Cycle(xs)

#@ base/iterators.jl:1059-1059
cycle(xs, n::Integer) = flatten(repeated(xs, n))

#@ base/iterators.jl:1061-1061
eltype(::Type{Cycle{I}}) where {I} = eltype(I)

#@ base/iterators.jl:1062-1062
IteratorEltype(::Type{Cycle{I}}) where {I} = IteratorEltype(I)

#@ base/iterators.jl:1063-1063
IteratorSize(::Type{Cycle{I}}) where {I} = IsInfinite() # XXX: this is false if iterator ever becomes empty

#@ base/iterators.jl:1065-1065
iterate(it::Cycle) = iterate(it.xs)

#@ base/iterators.jl:1066-1066
isdone(it::Cycle) = isdone(it.xs)

#@ base/iterators.jl:1067-1067
isdone(it::Cycle, state) = false

#@ base/iterators.jl:1068-1072
function iterate(it::Cycle, state)
    y = iterate(it.xs, state)
    y === nothing && return iterate(it)
    y
end

#@ base/iterators.jl:1075-1075
last(it::Cycle) = last(it.xs)

#@ base/iterators.jl:1080-1082
struct Repeated{O}
    x::O
end

#@ base/iterators.jl:1083-1083
repeated(x) = Repeated(x)

#@ base/iterators.jl:1111-1111
repeated(x, n::Integer) = take(repeated(x), Int(n))

#@ base/iterators.jl:1113-1113
eltype(::Type{Repeated{O}}) where {O} = O

#@ base/iterators.jl:1115-1115
iterate(it::Repeated, state...) = (it.x, nothing)

#@ base/iterators.jl:1117-1117
IteratorSize(::Type{<:Repeated}) = IsInfinite()

#@ base/iterators.jl:1118-1118
IteratorEltype(::Type{<:Repeated}) = HasEltype()

#@ base/iterators.jl:1124-1126
struct ProductIterator{T<:Tuple}
    iterators::T
end

#@ base/iterators.jl:1148-1148
product(iters...) = ProductIterator(iters)

#@ base/iterators.jl:1150-1150
IteratorSize(::Type{ProductIterator{Tuple{}}}) = HasShape{0}()

#@ base/iterators.jl:1154-1154
prod_iteratorsize() = HasShape{0}()

#@ base/iterators.jl:1155-1155
prod_iteratorsize(I) = I

#@ base/iterators.jl:1157-1157
prod_iteratorsize(::HasLength, ::HasLength) = HasShape{2}()

#@ base/iterators.jl:1158-1158
prod_iteratorsize(::HasLength, ::HasShape{N}) where {N} = HasShape{N+1}()

#@ base/iterators.jl:1159-1159
prod_iteratorsize(::HasShape{N}, ::HasLength) where {N} = HasShape{N+1}()

#@ base/iterators.jl:1160-1160
prod_iteratorsize(::HasShape{M}, ::HasShape{N}) where {M,N} = HasShape{M+N}()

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

#@ base/iterators.jl:1169-1169
size(P::ProductIterator) = _prod_size(P.iterators)

#@ base/iterators.jl:1170-1170
_prod_size(::Tuple{}) = ()

#@ base/iterators.jl:1171-1171
_prod_size(t::Tuple) = (_prod_size1(t[1], IteratorSize(t[1]))..., _prod_size(tail(t))...)

#@ base/iterators.jl:1172-1172
_prod_size1(a, ::HasShape)  = size(a)

#@ base/iterators.jl:1173-1173
_prod_size1(a, ::HasLength) = (length(a),)

#@ base/iterators.jl:1174-1175
_prod_size1(a, A) =
    throw(ArgumentError(LazyString("Cannot compute size for object of type ", typeof(a))))

#@ base/iterators.jl:1177-1177
axes(P::ProductIterator) = _prod_indices(P.iterators)

#@ base/iterators.jl:1178-1178
_prod_indices(::Tuple{}) = ()

#@ base/iterators.jl:1179-1179
_prod_indices(t::Tuple) = (_prod_axes1(t[1], IteratorSize(t[1]))..., _prod_indices(tail(t))...)

#@ base/iterators.jl:1180-1180
_prod_axes1(a, ::HasShape)  = axes(a)

#@ base/iterators.jl:1181-1181
_prod_axes1(a, ::HasLength) = (OneTo(length(a)),)

#@ base/iterators.jl:1182-1183
_prod_axes1(a, A) =
    throw(ArgumentError(LazyString("Cannot compute indices for object of type ", typeof(a))))

#@ base/iterators.jl:1185-1185
ndims(p::ProductIterator) = length(axes(p))

#@ base/iterators.jl:1186-1186
length(P::ProductIterator) = reduce(checked_mul, size(P); init=1)
