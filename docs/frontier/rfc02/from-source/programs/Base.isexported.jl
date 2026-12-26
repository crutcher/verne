# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0687 is one program asking for Base.isexported.
# which on the original calls selected runtime_internals.jl:151.

# base/ctypes.jl:35
const Cint = Int32

# base/runtime_internals.jl:151
isexported(m::Module, s::Symbol) = ccall(:jl_module_exports_p, Cint, (Any, Any), m, s) != 0

# Calls
println(isexported(Base, :sin))
println(isexported(Base, :Int))
println(isexported(Core, :Bool))
println(isexported(Base, :π))
println(isexported(Base, :not_a_binding))
