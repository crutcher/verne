# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0702 is one program asking for isabstracttype.
# which on the original calls selected runtime_internals.jl:1189.

# base/runtime_internals.jl:1098
isType(@nospecialize t) = isTypeEq(t) || isTypeEgal(t)

# base/runtime_internals.jl:1105
isTypeEq(@nospecialize t) = isa(t, TypeEq)

# base/runtime_internals.jl:1112
isTypeEgal(@nospecialize t) = isa(t, Core.TypeEgal)

# base/essentials.jl:544-550
# In Main, @_foldable_meta → Base.@_foldable_meta.
function unwrap_unionall(@nospecialize(a))
    Base.@_foldable_meta
    while isa(a,UnionAll)
        a = a.body
    end
    return a
end

# base/runtime_internals.jl:1189-1195
# In Main, @_total_meta → Base.@_total_meta.
function isabstracttype(@nospecialize(t))
    Base.@_total_meta
    t = unwrap_unionall(t)
    isType(t) && return true
    # TODO: what to do for `Union`?
    return isa(t, DataType) && (t.name.flags & 0x1) == 0x1
end

# Calls
println(isabstracttype(Int))
println(isabstracttype(Float64))
println(isabstracttype(Bool))
println(isabstracttype(String))
println(isabstracttype(Number))
println(isabstracttype(Nothing))
println(isabstracttype(Tuple{Int,Int}))
println(isabstracttype(Union{Int,Bool}))
