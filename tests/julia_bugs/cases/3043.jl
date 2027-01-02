F{N,T,U} = Tuple{NTuple{N,T}, U}
println(F{1,Int,String} === Tuple{Tuple{Int},String})
println(F{0,Int,String} === Tuple{Tuple{},String})
