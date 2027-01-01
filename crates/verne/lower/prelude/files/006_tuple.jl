# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/tuple.jl:516-516
_totuple(::Type{Tuple}, itr, s...) = (collect(Iterators.rest(itr,s...))...,)

#@ base/tuple.jl:519-519
_totuple(::Type{Tuple}, itr::Array) = (itr...,)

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
