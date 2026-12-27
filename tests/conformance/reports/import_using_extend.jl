# A method of a function that `using M: f` brought in (#2354, layer 3): 1.14 adds methods only to a
# function `import` brought in, and says so.
struct S end
using Base: length
println(length((1, 2)))
length(::S) = 3
