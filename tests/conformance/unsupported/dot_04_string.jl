# Broadcast treats a string as one value even though it can be iterated.
# Lifted by: #2093
println(string.("ab", (1, 2)))
