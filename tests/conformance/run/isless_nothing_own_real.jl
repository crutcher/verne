# `isless` of `nothing` and a value of the program's under `Real` (#4638): no method takes the call, and Base has none
# for it that the prelude lacks.
struct R <: Real
    x::Int
end
isless(nothing, R(1))
