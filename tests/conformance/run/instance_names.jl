# An instance of a type name prints as `UnitRange{Int64}`, and no binding has that name: `var"…"` and a
# `Symbol` can write it, and it is undefined until a program assigns it (#3018).
println(isdefined(Main, Symbol("UnitRange{Int64}")))
println(isdefined(Main, Symbol("AbstractVector{Int64}")))
println(isdefined(Main, Symbol("Vector{Any}")))
println(isdefined(Main, Symbol("Memory{Any}")))
println(isdefined(Main, :Int64))
var"Vector{Any}" = 3
println(var"Vector{Any}")
println(typeof(1:2))
println(var"UnitRange{Int64}")
