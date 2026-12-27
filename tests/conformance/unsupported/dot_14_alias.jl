# An alias sees the update when both sides of .= share a vector.
# Also needs mutable vectors and indexing.
# Lifted by: #2093
twice(x) = 2 * x
v = twice.(1:2)
alias = v
v .= alias .+ 10
println((alias[1], alias[2]))
