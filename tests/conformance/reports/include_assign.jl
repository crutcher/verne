# Main's `include` is a constant (#2355, `jl_add_standard_imports`): assigning it is rc1's constant error.
println(1)
include = 1
