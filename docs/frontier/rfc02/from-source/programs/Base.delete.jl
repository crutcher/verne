# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0242 is one program asking for Base.delete.
# which on the original calls selected namedtuple.jl:437.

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

# base/ctypes.jl:35
const Cint = Int32

# base/runtime_internals.jl:1333-1337
# In Main, @_foldable_meta → Base.@_foldable_meta.
function _fieldindex_maythrow(T::DataType, name::Symbol)
    Base.@_foldable_meta
    @noinline
    return Int(ccall(:jl_field_index, Cint, (Any, Any, Cint), T, name, true)+1)
end

# base/namedtuple.jl:391-401
# In Main, @_total_meta → Base.@_total_meta.
function diff_names(an::Tuple{Vararg{Symbol}}, bn::Tuple{Vararg{Symbol}})
    @nospecialize
    Base.@_total_meta
    names = Symbol[]
    for n in an
        if !sym_in(n, bn)
            push!(names, n)
        end
    end
    (names...,)
end

# base/namedtuple.jl:136-146
# In Main, NamedTuple → Core.NamedTuple.
function Core.NamedTuple{names}(nt::NamedTuple) where {names}
    if @generated
        idx = Int[ fieldindex(nt, names[n]) for n in 1:length(names::Tuple) ]
        types = Tuple{(fieldtype(nt, idx[n]) for n in 1:length(idx))...}
        Expr(:new, :(NamedTuple{names, $types}), Any[ :(getfield(nt, $(idx[n]))) for n in 1:length(idx) ]...)
    else
        length_names = length(names::Tuple)
        types = Tuple{(fieldtype(typeof(nt), names[n]) for n in 1:length_names)...}
        _new_NamedTuple(NamedTuple{names, types}, map(Fix1(getfield, nt), names))
    end
end

# base/namedtuple.jl:437-440
# In Main, @constprop → Base.@constprop.
Base.@constprop :aggressive function delete(a::NamedTuple{an}, field::Symbol) where {an}
    names = diff_names(an, (field,))
    NamedTuple{names}(a)
end

# Calls
println(delete((a=1,), :a))
println(delete((b=true,), :a))
println(delete((a=1,b=2), :a))
println(delete((a=0,b=0,c=1), :a))
println(delete((a=-1,), :a))
