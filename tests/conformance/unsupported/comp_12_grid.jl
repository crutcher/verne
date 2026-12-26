# Comma-separated loops make a matrix with the first variable indexing rows.
# Also needs matrix storage and printing.
# Lifted by: #2071
println([10 * i + j for i in 1:2, j in 1:3])
