# The program's own function of a name that Base's source defines has the program's place (#2911).
_findfirst_rec(x::Int) = x
println(_findfirst_rec(1))
_findfirst_rec("a")
