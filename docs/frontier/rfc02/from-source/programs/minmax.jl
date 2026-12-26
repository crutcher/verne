# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0543 is one program asking for minmax.
# which on the original calls selected operators.jl:573.

# base/operators.jl:573
minmax(x,y) = isless(y, x) ? (y, x) : (x, y)

# Calls
println(minmax('a', 'b'))
println(minmax('a', 'a'))
println(minmax('Z', 'a'))
println(minmax('β', 'π'))
println(minmax('9', '0'))
