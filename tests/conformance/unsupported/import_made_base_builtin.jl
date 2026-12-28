# A builtin given a program's instance once a program's method made one of Base's functions Base's (#3247):
# rc1's Base code may call that method where Verne's builtin calls none, so it is refused (R1574).
# Lifted by: #3247
import Base: zero
struct P
    x::Int
end
zero(p::P) = P(0)
println(zero(P(5)).x, " ", P(1).x)
println(P(2))
