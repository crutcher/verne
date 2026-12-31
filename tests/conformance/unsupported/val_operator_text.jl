# Lifted by: #3923
# Julia writes Val{:+′ Main.M.A}. The operator suffix contains a qualified name.
module M; struct A end; end
import .M: A
println(Val{Symbol("+′ Main.M.A")})
