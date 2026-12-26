# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0811 is one program asking for Expr.
# which on the original calls selected boot.jl:322.

# base/boot.jl:322
# In Main, _expr → Core._expr.
Expr(@nospecialize args...) = Core._expr(args...)

# Calls
println(Expr(:call, :+, 1, 2))
println(Expr(:call, :-, 0, 0))
println(Expr(:call, :*, 0, 3))
println(Expr(:call, :+, -1, -1))
println(Expr(:call, :+, 0, 1))
