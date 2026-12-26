# `break _ v` (Julia 1.14's labelled jumps, JuliaLang/julia#60481): the loop leaves with the value `v`. Verne
# doesn't model a jump's label or value yet, and refuses it rather than run a plain `break` (#962).
# Lifted by: #962
println(1)
r = while true
    break _ 42
end
println(r)
