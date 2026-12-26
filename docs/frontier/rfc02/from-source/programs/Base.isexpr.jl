# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0473 is one program asking for Base.isexpr.
# which on the original calls selected expr.jl:42.

# base/expr.jl:42
isexpr(@nospecialize(ex), head::Symbol) = isa(ex, Expr) && ex.head === head

# Calls
println(isexpr((:(x + y)), :call))
println(isexpr((:(x + y)), :if))
println(isexpr((:(x = 1)), :(=)))
println(isexpr((:(a[2])), :ref))
println(isexpr((:(x * y)), :call))
