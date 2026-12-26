# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0688 is one program asking for Base.ispublic.
# which on the original calls selected runtime_internals.jl:182.

# base/ctypes.jl:35
const Cint = Int32

# base/runtime_internals.jl:182
ispublic(m::Module, s::Symbol) = ccall(:jl_module_public_p, Cint, (Any, Any), m, s) != 0

# Calls
println(ispublic(Base, :sin))
println(ispublic(Base, :Int))
println(ispublic(Core, :Bool))
println(ispublic(Base, :π))
println(ispublic(Base, :not_a_binding))
