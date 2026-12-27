# Even an always-true filter turns a grid into a column-major vector.
# Also needs vector storage and printing.
# Lifted by: #2071
println([10 * i + j for i in 1:2, j in 1:3 if true])
