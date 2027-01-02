# A NamedTuple whose field is named by an operator (#2044): `show_sym` writes it bare, `(+ = 1,)`, and one of
# syntax in quotes, `(var"=" = 1,)` (#4640).
x = NamedTuple{(:+,), Tuple{Int64}}((1,))
println(1)
println(x)
println(NamedTuple{(:(=), Symbol("a.b")), Tuple{Int64, Int64}}((1, 2)))
