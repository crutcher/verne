# A later default sees the supplied value of an earlier keyword.
span(; start = 1, stop = start + 2) = stop
println(span(start = 7))
