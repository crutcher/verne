# `isless` and `<` of a value of the program's, under one of Base's types, and a value that no method orders with it
# (#4638): each call throws, as no method takes it.
struct R <: Real
    x::Int
end
struct F <: Function end
showing(h) =
    try
        println(h())
    catch
        println("threw")
    end
showing(() -> isless(nothing, R(1)))
showing(() -> nothing < R(1))
showing(() -> :a < R(1))
showing(() -> F() < F())
showing(() -> (R(1),) < (:a,))
showing(() -> isless((:a,), (R(1),)))
showing(() -> (1, R(1)) < (2, R(1)))
