# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0069 is one program asking for merge.
# which on the original calls selected namedtuple.jl:331.

# base/tuple.jl:701-708
# In Main, @_total_meta → Base.@_total_meta.
function sym_in(x::Symbol, itr::Tuple{Vararg{Symbol}})
    @noinline
    Base.@_total_meta
    for y in itr
        y === x && return true
    end
    return false
end

# base/namedtuple.jl:248
_nt_names(::Type{T}) where {names,T<:NamedTuple{names}} = names

# base/namedtuple.jl:268-285
# In Main, @_total_meta → Base.@_total_meta.
function merge_names(an::Tuple{Vararg{Symbol}}, bn::Tuple{Vararg{Symbol}})
    @nospecialize
    Base.@_total_meta
    names = Symbol[an...]
    for n in bn
        if !sym_in(n, an)
            push!(names, n)
        end
    end
    (names...,)
end

function merge_types(names::Tuple{Vararg{Symbol}}, a::Type{<:NamedTuple}, b::Type{<:NamedTuple})
    @nospecialize
    Base.@_total_meta
    bn = _nt_names(b)
    return Tuple{Any[ fieldtype(sym_in(names[n], bn) ? b : a, names[n]) for n in 1:length(names) ]...}
end

# base/namedtuple.jl:287-300
# In Main, @_foldable_meta → Base.@_foldable_meta.
function merge_fallback(a::NamedTuple, b::NamedTuple,
                        an::Tuple{Vararg{Symbol}}, bn::Tuple{Vararg{Symbol}})
    @nospecialize
    Base.@_foldable_meta
    names = merge_names(an, bn)
    types = merge_types(names, typeof(a), typeof(b))
    n = length(names)
    A = Memory{Any}(undef, n)
    for i=1:n
        n = names[i]
        A[i] = getfield(sym_in(n, bn) ? b : a, n)
    end
    _new_NamedTuple(NamedTuple{names, types}, (A...,))
end

# base/namedtuple.jl:155-157
@eval function _new_NamedTuple(T::Type{NamedTuple{NTN, NTT}} where {NTN, NTT}, args::Tuple)
    $(Expr(:splatnew, :T, :args))
end

# base/namedtuple.jl:331-340
function merge(a::NamedTuple{an}, b::NamedTuple{bn}) where {an, bn}
    if @generated
        names = merge_names(an, bn)
        types = merge_types(names, a, b)
        vals = Any[ :(getfield($(sym_in(names[n], bn) ? :b : :a), $(QuoteNode(names[n])))) for n in 1:length(names) ]
        :( _new_NamedTuple(NamedTuple{$names,$types}, ($(vals...),)) )
    else
        merge_fallback(a, b, an, bn)
    end
end

# Calls
println(merge((a=1,), (a=2,)))
println(merge((a=0,), (b=1,)))
println(merge((a=1,b=2), (a=3,)))
println(merge((a=-1,), (a=1,)))
println(merge((a=true,), (a=false,)))
