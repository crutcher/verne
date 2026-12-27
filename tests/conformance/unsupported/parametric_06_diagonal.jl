# Repeating T in this tuple requires the same concrete integer type.
# Lifted by: #2450
Same = Tuple{T, T} where T<:Integer
println((1, 2) isa Same, " ", (1, true) isa Same)
