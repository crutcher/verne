# A NamedTuple whose field is named by an operator: rc1's `show_sym` writes it bare, `(+ = 1,)`, which
# Verne doesn't tell apart from a name it writes in `var"…"` yet (R4607).
# Lifted by: #2044
x = NamedTuple{(:+,), Tuple{Int64}}((1,))
println(1)
println(x)
