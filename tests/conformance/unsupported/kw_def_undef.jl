# A keyword with no default (#1851): calling without it throws rc1's UndefKeywordError.
# Lifted by: #1851
need(x; k) = x + k
println(need(1; k = 2))
need(1)
