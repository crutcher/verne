# A one-element tuple expands to the length of its partner.
# Lifted by: #2093
println((+).((10,), (2, 3)))
