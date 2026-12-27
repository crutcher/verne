# A filter skips the fractional value before conversion to Int.
# Also needs typed vector iteration and a filtered generator under #2071.
# Lifted by: #2070
a = Int[x * x for x in (1.0, 1.5, 2.0) if x != 1.5]
for x in a
    println(x)
end
