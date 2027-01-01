# A program's own number met by a builtin where Julia runs Base's generic methods (#1070): `isequal(S(1), S(1))`
# is `S(1) == S(1)`, Base's `x === y`, and `S(1) == 1` is `promote`'s error.
struct S <: Real
    x::Int
end
println(S(1) == S(1))
println(S(1) != S(2))
println(isequal(S(1), S(1)))
