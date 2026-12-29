# Lifted by: #3606
# Julia writes Tuple{NamedTuple{(:+′",)}, A}. The quote belongs to the operator.
module M; struct A end; end
import .M: A
println(Tuple{NamedTuple{(Symbol("+′\""),)}, A})
