# Types for which Base has a `show` or `print` of its own that writes what Verne writes (#1071): the list `agrees` of
# tools/julia/own_text.jl. And structs under abstract types for which Base has none.
struct F <: Function end
struct G <: Function
    x::Int
end
struct I <: Integer
    x::Int
end
struct R <: Real
    x::Int
end
struct E <: Exception
    x::Int
end
struct Pair1
    x
end
x = (a = 1, b = (c = missing,))
println(F(), G(1), (F(), G(1)))
println(repr(F()), repr(G(1)), string(F()), string(G(1)))
println(x, repr(x), string(x), (x, x))
println(missing, repr(missing), string(missing), (missing, Missing()))
println(Colon(), repr(Colon()), string(Colon()), (Colon(),))
println(Core.Intrinsics.add_int, repr(Core.Intrinsics.add_int), string(Core.Intrinsics.add_int), (Core.Intrinsics.add_int,))
println(I(1), R(2), E(3), (R(2), E(3)), Pair1(R(4)))
println(repr(R(2)), repr(E(3)), string(R(2)), string(E(3)))
println(y -> y, (1, sin))
