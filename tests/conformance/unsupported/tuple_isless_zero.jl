# Signed zeros compare equal under == but isless orders the negative one first.
# Lifted by: #2925
println(isless(((:a, -0.0),), ((:a, 0.0),)))
