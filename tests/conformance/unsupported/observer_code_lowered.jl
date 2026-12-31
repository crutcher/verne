# `code_lowered` shows a statement that a pass could drop (#4037): `f` and `g` return the same, and
# Julia prints false for the lengths of their code.
# Lifted by: #1690
f(x) = (x + 1; 2)
g(x) = 2
println(length(first(code_lowered(f)).code) == length(first(code_lowered(g)).code))
