# A left shift of a BigInt by 2^24 bits or more (#1450): rc1 allocates the result (2 MB here), and runs
# out of memory past that, so Verne refuses it.
# Lifted by: #1450
x = big(1)
println(x << 100)
y = x << 16777216
println(y == 0)
