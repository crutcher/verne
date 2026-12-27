# The spacing above one in Float32 is 2^-23.
# Also needs the eps function.
# Lifted by: #1596
println(repr(eps(Float32)))
