# A `FieldError` of an object whose type has a function in it (#4640).
struct P{T}
    x::T
end
var"x{y"(x) = x
P(var"x{y").y
