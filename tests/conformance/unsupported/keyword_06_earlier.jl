# A later default sees the supplied value of an earlier keyword.
# Lifted by: #1851
span(; start = 1, stop = start + 2) = stop
println(span(start = 7))
