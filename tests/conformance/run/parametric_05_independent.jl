# Two anonymous upper bounds can accept different integer types.
fits(x) = x isa Tuple{<:Integer, <:Integer}
println(fits((1, true)), " ", fits((1, "a")))
