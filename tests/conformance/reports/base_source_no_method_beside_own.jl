# Base's function has rc1's place also when the program has its own of that name (#2911).
_findfirst_rec(x::Int) = x
println(_findfirst_rec(1))
Base._findfirst_rec(1)
