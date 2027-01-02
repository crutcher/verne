# `==` of two of the program's types under `Real` inside tuples: rc2's `==(x::Number, y::Number)` promotes and throws
# an `ErrorException`, as no promotion rule is there. The promotion is chosen, and then needs a name of Base's that Verne
# holds no value for (R4011).
# Lifted by: #2065
struct R <: Real
    x::Int
end
struct Q <: Real
    x::Int
end
try
    println((R(1),) == (Q(1),))
catch err
    println(typeof(err))
end
