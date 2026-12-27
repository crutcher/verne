# One directed question per fresh process. Verify both method trees first.
include("shape.jl")
row = readlines(ARGS[1])[parse(Int,ARGS[2])]
_, name, i, j, left, right = split(row, '\t')
a, b = signatures(name, i, j)
@assert tree(a) == left && tree(b) == right
println(ARGS[3] == "ab" ? (a <: b) : (b <: a))
