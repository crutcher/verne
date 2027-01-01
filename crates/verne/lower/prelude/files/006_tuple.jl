# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/tuple.jl:437-444
function map(f, t1::Any32, t2::Any32, ts::Any32...)
    n = min(length(t1), length(t2), minimum(length, ts))
    A = Vector{Any}(undef, n)
    for i = 1:n
        A[i] = f(t1[i], t2[i], map(t -> t[i], ts)...)
    end
    (A...,)
end

#@ base/tuple.jl:447-447
fill_to_length(t::NTuple{N,Any}, val, ::Val{N}) where {N} = t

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

#@ base/tuple.jl:477-477
Tuple(x::Ref) = tuple(getindex(x))  # faster than iterator for one element

#@ base/tuple.jl:478-478
Tuple(x::Array{T,0}) where {T} = tuple(getindex(x))

#@ base/tuple.jl:482-482
_totuple(::Type{Tuple{}}, itr, s...) = ()

#@ base/tuple.jl:484-487
function _totuple_err(@nospecialize T)
    @noinline
    throw(ArgumentError(LazyString("too few elements for tuple type ", T)))
end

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

#@ base/tuple.jl:503-510
function _totuple(T::Type{All32{E,N}}, itr) where {E,N}
    len = N+32
    elts = collect(E, Iterators.take(itr,len))
    if length(elts) != len
        _totuple_err(T)
    end
    (elts...,)
end

#@ base/tuple.jl:514-514
_totuple(::Type{Tuple{Vararg{E}}}, itr, s...) where {E} = (collect(E, Iterators.rest(itr,s...))...,)

#@ base/tuple.jl:516-516
_totuple(::Type{Tuple}, itr, s...) = (collect(Iterators.rest(itr,s...))...,)

#@ base/tuple.jl:519-519
_totuple(::Type{Tuple}, itr::Array) = (itr...,)

#@ base/tuple.jl:522-522
_totuple(::Type{Tuple}, p::Pair) = (p.first, p.second)

#@ base/tuple.jl:523-523
_totuple(::Type{Tuple}, x::Number) = (x,) # to make Tuple(x) inferable

#@ base/tuple.jl:551-551
filter_rec(f, xs::Tuple) = afoldl((ys, x) -> f(x) ? (ys..., x) : ys, (), xs...)

#@ base/tuple.jl:554-554
filter(f, t::Tuple) = length(t) < 32 ? filter_rec(f, t) : Tuple(filter(f, collect(t)))

#@ base/tuple.jl:558-558
isequal(t1::Tuple, t2::Tuple) = length(t1) == length(t2) && _isequal(t1, t2)

#@ base/tuple.jl:559-559
_isequal(::Tuple{}, ::Tuple{}) = true

#@ base/tuple.jl:560-562
function _isequal(t1::Tuple{Any,Vararg{Any}}, t2::Tuple{Any,Vararg{Any}})
    return isequal(t1[1], t2[1]) && _isequal(tail(t1), tail(t2))
end

#@ base/tuple.jl:563-570
function _isequal(t1::Any32, t2::Any32)
    for i in eachindex(t1, t2)
        if !isequal(t1[i], t2[i])
            return false
        end
    end
    return true
end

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

#@ base/tuple.jl:593-604
function _eq(t1::Any32, t2::Any32)
    anymissing = false
    for i in eachindex(t1, t2)
        eq = (t1[i] == t2[i])
        if ismissing(eq)
            anymissing = true
        elseif !eq
           return false
       end
    end
    return anymissing ? missing : true
end

#@ base/tuple.jl:606-606
const tuplehash_seed = UInt === UInt64 ? 0x77cfa1eef01bca90 : 0xf01bca90

#@ base/tuple.jl:607-607
hash(::Tuple{}, h::UInt) = h ⊻ tuplehash_seed

#@ base/tuple.jl:608-608
hash(t::Tuple, h::UInt) = hash(t[1], hash(tail(t), h))

#@ base/tuple.jl:609-615
function hash(t::Any32, h::UInt)
    out = h ⊻ tuplehash_seed
    for i = length(t):-1:1
        out = hash(t[i], out)
    end
    return out
end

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

#@ base/tuple.jl:630-642
function <(t1::Any32, t2::Any32)
    n1, n2 = length(t1), length(t2)
    for i = 1:min(n1, n2)
        a, b = t1[i], t2[i]
        eq = (a == b)
        if ismissing(eq)
            return missing
        elseif !eq
           return a < b
        end
    end
    return n1 < n2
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

#@ base/tuple.jl:657-666
function isless(t1::Any32, t2::Any32)
    n1, n2 = length(t1), length(t2)
    for i = 1:min(n1, n2)
        a, b = t1[i], t2[i]
        if !isequal(a, b)
            return isless(a, b)
        end
    end
    return n1 < n2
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

#@ base/tuple.jl:698-698
prod(x::Tuple{Int, Vararg{Int}}) = *(x...)

#@ base/tuple.jl:701-708
function sym_in(x::Symbol, itr::Tuple{Vararg{Symbol}})
    @noinline
    @_total_meta
    for y in itr
        y === x && return true
    end
    return false
end

#@ base/tuple.jl:709-709
in(x::Symbol, itr::Tuple{Vararg{Symbol}}) = sym_in(x, itr)

#@ base/tuple.jl:717-717
empty(@nospecialize x::Tuple) = ()

#@ base/tuple.jl:719-719
foreach(f, itr::Tuple) = foldl((_, x) -> (f(x); nothing), itr, init=nothing)

#@ base/tuple.jl:720-720
foreach(f, itr::Tuple, itrs::Tuple...) = foldl((_, xs) -> (f(xs...); nothing), zip(itr, itrs...), init=nothing)

#@ base/tuple.jl:722-722
circshift((@nospecialize t::Union{Tuple{},Tuple{Any}}), @nospecialize _::Integer) = t

#@ base/tuple.jl:723-723
circshift(t::Tuple{Any,Any}, shift::Integer) = iseven(shift) ? t : reverse(t)

#@ base/tuple.jl:724-729
function circshift(x::Tuple{Any,Any,Any,Vararg{Any,N}}, shift::Integer) where {N}
    @inline
    len = N + 3
    j = mod1(shift, len)
    ntuple(k -> getindex(x, k-j+ifelse(k>j,0,len)), Val(len))::Tuple
end
