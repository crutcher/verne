# A program's methods of Base's `==` and `isequal` on its own types (#2992): called directly, and reached
# through rc1's own `!=` (`!(x == y)`) and generic `isequal(x, y) = (x == y)::Bool`, both from the small
# prelude. A type with no method of its own compares by rc1's generic `==(x, y) = x === y`. A mixed call
# (`M3(1) == 1`) is the builtin's `===`, as rc1's generic method is.
struct M3
    x::Int
end
Base.:(==)(a::M3, b::M3) = a.x % 3 == b.x % 3
println(M3(1) == M3(4))
println(M3(1) == M3(2))
println(M3(1) != M3(4))
println(M3(1) != M3(2))
println(isequal(M3(1), M3(7)))
println(M3(1) == 1)
println(1 == M3(1))
struct W
    v::Int
end
println(W(1) == W(1))
println(isequal(W(1), W(2)))
struct K
    k::Int
end
Base.isequal(a::K, b::K) = a.k == -b.k
println(isequal(K(2), K(-2)))
println(K(2) == K(-2))
