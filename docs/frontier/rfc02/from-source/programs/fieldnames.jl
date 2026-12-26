# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0692 is one program asking for fieldnames.
# which on the original calls selected runtime_internals.jl:435, runtime_internals.jl:442.

# base/runtime_internals.jl:235
const _NAMEDTUPLE_NAME = NamedTuple.body.body.name

# base/essentials.jl:544-550
# In Main, @_foldable_meta → Base.@_foldable_meta.
function unwrap_unionall(@nospecialize(a))
    Base.@_foldable_meta
    while isa(a,UnionAll)
        a = a.body
    end
    return a
end

# base/runtime_internals.jl:1098
isType(@nospecialize t) = isTypeEq(t) || isTypeEgal(t)

# base/runtime_internals.jl:1105
isTypeEq(@nospecialize t) = isa(t, TypeEq)

# base/runtime_internals.jl:1112
isTypeEgal(@nospecialize t) = isa(t, Core.TypeEgal)

# base/runtime_internals.jl:1189-1195
# In Main, @_total_meta → Base.@_total_meta.
function isabstracttype(@nospecialize(t))
    Base.@_total_meta
    t = unwrap_unionall(t)
    isType(t) && return true
    # TODO: what to do for `Union`?
    return isa(t, DataType) && (t.name.flags & 0x1) == 0x1
end

# base/essentials.jl:589-591
function isvarargtype(@nospecialize(t))
    return isa(t, Core.TypeofVararg)
end

# base/essentials.jl:593-601
# In Main, @_foldable_meta → Base.@_foldable_meta.
function isvatuple(@nospecialize(t))
    Base.@_foldable_meta
    t = unwrap_unionall(t)
    if isa(t, DataType)
        n = length(t.parameters)
        return n > 0 && isvarargtype(t.parameters[n])
    end
    return false
end

# base/runtime_internals.jl:1379-1399
function datatype_fieldcount(t::DataType)
    if t.name === _NAMEDTUPLE_NAME
        names, types = t.parameters[1], t.parameters[2]
        if names isa Tuple
            return length(names)
        end
        if types isa DataType && types <: Tuple
            return datatype_fieldcount(types)
        end
        return nothing
    elseif isabstracttype(t)
        return nothing
    end
    if t.name === Tuple.name
        isvatuple(t) && return nothing
        return length(t.types)
    end
    # Equivalent to length(t.types), but `t.types` is lazy and we do not want
    # to be forced to compute it.
    return length(t.name.names)
end

# base/runtime_internals.jl:1465-1490
# In Main, @_foldable_meta → Base.@_foldable_meta.
function fieldcount(@nospecialize t)
    Base.@_foldable_meta
    if t === Union{}
        throw(ArgumentError("The empty type does not have a well-defined number of fields since it does not have instances."))
    end
    if t isa Core.TypeEgal
        return nfields(type_parameter(t))
    end
    t = unwrap_unionall(t)
    if t isa Union
        fcount = _fieldcount_noerror(t)
        fcount === nothing && throw(ArgumentError("type does not have a definite number of fields"))
        return fcount
    end
    if t isa TypeEq
        throw(ArgumentError("type does not have a definite number of fields"))
    end
    if !(t isa DataType)
        throw(TypeError(:fieldcount, DataType, t))
    end
    fcount = datatype_fieldcount(t)
    if fcount === nothing
        throw(ArgumentError("type does not have a definite number of fields"))
    end
    return fcount
end

# base/runtime_internals.jl:237-246
function _fieldnames(@nospecialize t)
    if t.name === _NAMEDTUPLE_NAME
        if t.parameters[1] isa Tuple
            return t.parameters[1]
        else
            throw(ArgumentError("type does not have definite field names"))
        end
    end
    return t.name.names
end

# base/operators.jl:590
identity(@nospecialize x) = x

# base/ntuple.jl:17-32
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

# base/runtime_internals.jl:435-436
fieldnames(t::DataType) = (fieldcount(t); # error check to make sure type is specific enough
                           (_fieldnames(t)...,))::Tuple{Vararg{Symbol}}

# base/runtime_internals.jl:442
fieldnames(t::Type{<:Tuple}) = ntuple(identity, fieldcount(t))

# Calls
println(fieldnames(Int))
println(fieldnames(Float64))
println(fieldnames(Bool))
println(fieldnames(String))
println(fieldnames(Nothing))
println(fieldnames(Tuple{Int,Int}))
println(fieldnames(Tuple{}))
