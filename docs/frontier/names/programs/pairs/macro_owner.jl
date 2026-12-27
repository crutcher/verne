# The exported symbol of a macro includes the at sign.
module A
export @vm
macro vm()
    7
end
end
module B
using ..A
end
println(Base.binding_module(B, Symbol("@vm")) === A)
