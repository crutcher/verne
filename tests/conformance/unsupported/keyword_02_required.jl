# A call can supply a required keyword after a comma.
# Lifted by: #1851
shift(x; by) = x + by
println(shift(7, by = 2))
