# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0472 is one program asking for Base.Meta.quot.
# which on the original calls selected meta.jl:158.

# base/boot.jl:322
# In Main, _expr → Core._expr.
Expr(@nospecialize args...) = Core._expr(args...)

# base/meta.jl:158
quot(ex) = Expr(:quote, ex)

# Calls
println(quot(:x))
println(quot(:+))
println(quot(:!))
println(quot(:*))
println(quot(:sin))
println(quot(:in))
