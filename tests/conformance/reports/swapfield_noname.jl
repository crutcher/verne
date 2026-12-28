# `swapfield!` of a name the type doesn't have (#3307) is rc2's `FieldError`, listing the fields.
mutable struct M
    @atomic a::Int
end
m = M(1)
println(swapfield!(m, :zz, 2))
