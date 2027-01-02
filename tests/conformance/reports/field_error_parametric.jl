# A `FieldError` names a parametric type without its parameters.
struct P{T}
    x::T
end
P(1).y
