# A bare name after the semicolon supplies its value under that name.
# Lifted by: #1851
scale(x; by) = x * by
by = 4
println(scale(3; by))
