# Printing a Bool vector uses the Bool prefix and digits.
# Typed literals make it (#2061); printing one waits for #2062.
# Lifted by: #2062
v = Bool[true, false]
println(v)
