const A = Tuple{T,T} where T
const B = Tuple{T,T} where T
samevar(x, y) = x.var === y.var
aa() = samevar(A, A)
ab() = samevar(A, B)
code_typed(only(ARGS) == "AA" ? aa : ab, ())
println((A === B, A.var === B.var, aa(), ab()))
