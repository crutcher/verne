# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0707 is one program asking for fieldtypes.
# which on the original calls selected runtime_internals.jl:1516.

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

# base/ntuple.jl:42-46
function ntupleany(f, n)
    @noinline
    (n >= 0) || throw(ArgumentError(LazyString("tuple length should be ≥ 0, got ", n)))
    (Any[f(i) for i = 1:n]...,)
end

# base/runtime_internals.jl:1516
# In Main, @_foldable_meta → Base.@_foldable_meta.
fieldtypes(@nospecialize T::Type) = (Base.@_foldable_meta; ntupleany(i -> fieldtype(T, i), fieldcount(T)))

# Calls
println(fieldtypes(Int))
println(fieldtypes(Float64))
println(fieldtypes(Bool))
println(fieldtypes(String))
println(fieldtypes(Nothing))
println(fieldtypes(Tuple{Int,Int}))
println(fieldtypes(Tuple{}))
