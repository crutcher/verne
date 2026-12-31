# Lifted by: #3923
# Julia writes AbstractArray{Int64, :+′ Main.M.A}. The symbol is the second parameter.
module M; struct A end; end
import .M: A
println(AbstractArray{Int,Symbol("+′ Main.M.A")})
