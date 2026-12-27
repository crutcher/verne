# Supplying a keyword bypasses the more specific method that takes none.
# Lifted by: #1851
choose(x; k = 0) = "generic"
choose(x::Int) = "integer"
println(choose(1))
println(choose(1; k = 2))
