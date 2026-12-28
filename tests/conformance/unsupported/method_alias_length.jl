# A method of Base's function by a constant that holds it (#2915): Julia calls the method and prints 99, but
# Verne's `length` would never look at it.
# Lifted by: #1236
const p = length
println("before")
p(x::Tuple{Int,Int}) = 99
println(length((1, 2)))
