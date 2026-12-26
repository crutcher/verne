# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0230 is one program asking for Base.isbindingresolved.
# which on the original calls selected deprecated.jl:573.

# base/deprecated.jl:573
@deprecate isbindingresolved(m::Module, var::Symbol) true false

# Calls
println(isbindingresolved(Base, :sin))
println(isbindingresolved(Base, :Int))
println(isbindingresolved(Core, :Bool))
println(isbindingresolved(Base, :π))
println(isbindingresolved(Base, :not_a_binding))
