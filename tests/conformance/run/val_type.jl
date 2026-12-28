# Base's `Val` (#2607), `struct Val{x} end` with `Val(x) = Val{x}()` (rc1's base/essentials.jl:1199-1203):
# a type whose parameter is a value, its one instance, `===` by the parameter, and dispatch on it.
# A tuple or a negative `Int` as `x` is refused (R3050): no bits parameter of either yet.
println(Val)
println(Val{1}, " ", Val{:a}, " ", Val{true}, " ", Val{'d'}, " ", Val{Int})
println(Union{Val{'d'}, Val{'i'}})
println(Val{1}())
println(Val(3))
println(typeof(Val(:a)))
println(Val(1) === Val{1}(), " ", Val(1) === Val(2))
println(Val('x'), " ", Val(true), " ", Val(Int))
println(repr(Val(3)))
g(::Val{:x}) = "x"
g(::Val{:y}) = "y"
println(g(Val(:y)), g(Val(:x)))
const Ints = Union{Val{'d'}, Val{'i'}}
h(::Ints) = "int"
h(::Val{'s'}) = "string"
println(h(Val('d')), " ", h(Val('s')))
