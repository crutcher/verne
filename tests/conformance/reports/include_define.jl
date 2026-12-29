# Main's `include` is a constant (#2355): a method of a function `include` is rc1's error.
println(1)
include(x::Int) = x
