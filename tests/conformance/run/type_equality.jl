# `==` of two types is whether each is a subtype of the other (#4069), so a type written in two ways equals itself.
# `===` still tells the two apart.
A = Tuple{Union{Int,Bool}}
B = Union{Tuple{Int},Tuple{Bool}}
println(A == B, " ", B == A, " ", A != B, " ", A === B)
println(A <: B, " ", B <: A)
println(A == Tuple{Int}, " ", Tuple{Int} == A, " ", A == A, " ", Int == Int, " ", Int == Bool, " ", Int == 1)
# Deeper: a tuple in a tuple, and `Type`'s parameter.
println(Tuple{A} == Tuple{B}, " ", Tuple{Int,A} == Tuple{Int,B}, " ", Tuple{A,Int} == Tuple{B,Bool})
println(Type{A} == Type{B}, " ", Type{Union{}} == typeof(Union{}), " ", Tuple{Type{Union{}}} == Tuple{typeof(Union{})})
# Inside tuples and named tuples, whose `==` compares their elements; the first pair that differs ends it.
println((A,) == (B,), " ", (1, A) == (1.0, B), " ", (2, A) == (1, B), " ", (A, 1) == (B, 2), " ", (A,) == (B, 1))
println(((A, 1), B) == ((B, true), A), " ", (A,) != (B,))
println((a = A,) == (a = B,), " ", (a = A,) == (b = B,), " ", (a = (1, A),) == (a = (1, B),), " ", (A,) === (B,))
# In a program's struct `==` is `===`.
struct S
    t
end
println(S(A) == S(B), " ", S(A) == S(A), " ", (S(A),) == (S(B),))
# A branch on it.
f(x) = x == B ? "the same" : "another"
println(f(A), ", ", f(B), ", ", f(Tuple{Int}), ", ", f(1))
g(x, y) = x == y
println(g(A, B), " ", g(B, A), " ", g(A, Int))
