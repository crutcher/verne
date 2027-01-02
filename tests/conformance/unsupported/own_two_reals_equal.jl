# `==` of two of the program's types under `Real` inside tuples: rc2's `==(x::Number, y::Number)` promotes and throws
# an `ErrorException`, as no promotion rule is there. Dispatch can't decide the promotion's open signature (R1580).
# Lifted by: #4424
struct R <: Real
    x::Int
end
struct Q <: Real
    x::Int
end
println((R(1),) == (Q(1),))
