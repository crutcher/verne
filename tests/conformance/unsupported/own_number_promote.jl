# A program's own number met by a builtin where rc1 runs Base's generic methods (#1070). rc1's
# `isequal(S(1), S(1))` is `S(1) == S(1)`, Base's `x === y`; `S(1) == 1` is `promote`'s error, which Verne
# answered `false`. Each is refused (R4609) until Base's promotion code runs from the prelude. `==` and
# `!=` of two of one type are `===`, which the builtin answers.
# Lifted by: #1070
struct S <: Real
    x::Int
end
println(S(1) == S(1))
println(S(1) != S(2))
println(isequal(S(1), S(1)))
