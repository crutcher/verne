# Two arguments that share a static parameter, or whose parameters bound each other (`S<:T`); a result and a local
# variable of the parameter's type; and three methods that differ only in the parameter's bound.
both(x::T, y::T) where T = T
both(x, y) = "differ"
println(both(1, 2), " ", both(1, true), " ", both(nothing, nothing))
below(x::T, y::S) where {T, S<:T} = (T, S)
println(below(1, 1))
some(x::Union{T,Nothing}, y::T) where T = T
println(some(nothing, 1), " ", some(1, 1), " ", some(nothing, nothing))
parts(x::Tuple{T,S}) where {T,S} = (T, S)
println(parts((1, true)), " ", parts((1, 2)))
# The type of the result, by the parameter.
function back(x::T)::T where T
    1.0
end
println(back(1), " ", back(2.5))
typed(x::T) where T = (y::T = x; y)
println(typed(1), " ", typed(true))
# The most specific of three: a type, a bounded variable, a free one.
pick(x::T) where T = "any"
pick(x::Int) = "Int"
pick(x::T) where T<:Integer = "integer"
println(pick(1), " ", pick(true), " ", pick("a"))
kind(::Type{T}) where T<:Integer = T
kind(::Type{T}) where T = "other"
println(kind(Int), " ", kind(Bool), " ", kind(String), " ", kind(Any))
