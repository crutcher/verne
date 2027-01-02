# A call of a function a program's method made Base's (#3247) that dispatch doesn't give that method: one of
# Base's own runs.
import Base: copy
struct P
    x::Int
end
copy(p::P) = P(p.x + 1)
println(copy(P(1)).x)
println(copy(5))
