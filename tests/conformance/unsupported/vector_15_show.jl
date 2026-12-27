# Printing a Bool vector uses the Bool prefix and digits.
# Also needs typed literals (#2061).
# Lifted by: #2062
v = Bool[true, false]
println(v)
