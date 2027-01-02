# `setfield!` of an immutable instance names its type without parameters.
struct P{T}
    x::T
end
p = P(1)
p.x = 2
