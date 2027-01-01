# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/namedtuple.jl:151-151
NamedTuple(itr) = (; itr...)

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

#@ base/namedtuple.jl:268-278
function merge_names(an::Tuple{Vararg{Symbol}}, bn::Tuple{Vararg{Symbol}})
    @nospecialize
    @_total_meta
    names = Symbol[an...]
    for n in bn
        if !sym_in(n, an)
            push!(names, n)
        end
    end
    (names...,)
end

#@ base/namedtuple.jl:280-285
function merge_types(names::Tuple{Vararg{Symbol}}, a::Type{<:NamedTuple}, b::Type{<:NamedTuple})
    @nospecialize
    @_total_meta
    bn = _nt_names(b)
    return Tuple{Any[ fieldtype(sym_in(names[n], bn) ? b : a, names[n]) for n in 1:length(names) ]...}
end

#@ base/namedtuple.jl:391-401
function diff_names(an::Tuple{Vararg{Symbol}}, bn::Tuple{Vararg{Symbol}})
    @nospecialize
    @_total_meta
    names = Symbol[]
    for n in an
        if !sym_in(n, bn)
            push!(names, n)
        end
    end
    (names...,)
end
