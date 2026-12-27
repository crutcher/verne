# The empty named tuple literal `(;)`, which rc1 lowers to `Core.NamedTuple()`.
# Lifted by: #2045
println(1)
println((;))
