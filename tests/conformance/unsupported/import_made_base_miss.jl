# A call of a function a program's method made Base's (#3247) that dispatch doesn't give that method: rc1's
# Base has `copy`'s other methods, which Verne doesn't hold, so it is refused (R1573), not a `MethodError`.
# Lifted by: #3247
import Base: copy
struct P
    x::Int
end
copy(p::P) = P(p.x + 1)
println(copy(P(1)).x)
println(copy(5))
