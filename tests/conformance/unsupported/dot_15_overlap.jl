# A reversed destination reads the original source even where the two overlap.
# Also needs mutable vectors and a view indexed by a vector.
# Lifted by: #2093
offset(i) = i + 10
back(i) = 5 - i
v = offset.(1:4)
v[back.(1:4)] .= v
println((v[1], v[2], v[3], v[4]))
