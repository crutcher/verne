# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0477 is one program asking for nonmissingtype.
# which on the original calls selected missing.jl:39.

# base/essentials.jl:1531
struct Missing end

# base/essentials.jl:1540
const missing = Missing()

# base/essentials.jl:7
const Bottom = Union{}

# base/promotion.jl:166-177
# In Main, @_foldable_meta → Base.@_foldable_meta, @_nospecializeinfer_meta → Base.@_nospecializeinfer_meta.
function typesplit(@nospecialize(a), @nospecialize(b))
    Base.@_foldable_meta
    Base.@_nospecializeinfer_meta
    if a <: b
        return Bottom
    end
    if isa(a, Union)
        return Union{typesplit(a.a, b),
                     typesplit(a.b, b)}
    end
    return a
end

# base/missing.jl:39
nonmissingtype(@nospecialize(T::Type)) = typesplit(T, Missing)

# Calls
println(nonmissingtype(Int))
println(nonmissingtype(Missing))
println(nonmissingtype(Union{Int,Missing}))
println(nonmissingtype(Union{Float64,Missing}))
println(nonmissingtype(Nothing))
