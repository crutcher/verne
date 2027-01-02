# Lifted by: #4424
# Base's `div(a, b)` calls `div(a, b, RoundToZero)`, so Julia's `MethodError` names that call and not `div(::P, ::P)`.
struct P
    x::Int
end
try
    println(div(P(1), P(2)))
catch e
    println(e isa MethodError)
end
