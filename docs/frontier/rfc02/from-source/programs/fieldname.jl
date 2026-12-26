# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0691 is one program asking for fieldname.
# which on the original calls selected runtime_internals.jl:391.

# The argument type has fields of different sizes.
struct Record
    a::Bool
    b::Int64
    c::Int32
    d::UInt8
    e::Float64
end

# base/runtime_internals.jl:235
const _NAMEDTUPLE_NAME = NamedTuple.body.body.name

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

# base/runtime_internals.jl:391-405
function fieldname(t::DataType, i::Integer)
    throw_not_def_field() = throw(ArgumentError("type does not have definite field names"))
    function throw_field_access(t, i, n_fields)
        field_label = n_fields == 1 ? "field" : "fields"
        throw(ArgumentError("Cannot access field $i since type $t only has $n_fields $field_label."))
    end
    throw_need_pos_int(i) = throw(ArgumentError("Field numbers must be positive integers. $i is invalid."))

    isabstracttype(t) && throw_not_def_field()
    names = _fieldnames(t)
    n_fields = length(names)::Int
    i > n_fields && throw_field_access(t, i, n_fields)
    i < 1 && throw_need_pos_int(i)
    return @inbounds names[i]::Symbol
end

# Calls
println(fieldname(Record, 1))
println(fieldname(Record, 5))
println(fieldname(Record, 2))
println(fieldname(Record, 4))
println(fieldname(Record, 3))
