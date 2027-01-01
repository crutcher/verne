# A constant that holds an instance of a program's type: Julia then writes `Q` for `P{Int64}` wherever it
# prints, `Q(1)` here.
# Lifted by: #1237
struct P{T}
    x::T
end
const Q = P{Int64}
println(P(1))
