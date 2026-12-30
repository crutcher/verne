# A global of a user module that a method's assignment declared, assigned through the module before any call
# (#3728): it has no declared type, so it takes any value, as Main's do (`module_assign_declared_strong.jl`).
module M
f() = (global y = 1; y)
g() = (global z = 2; z)
end
println(isdefined(M, :y), " ", Core.get_binding_type(M, :y))
M.y = "s"
println(M.y)
M.y = nothing
println(M.y, " ", M.f(), " ", M.y)
setglobal!(M, :z, 2.5)
println(M.z, " ", M.g(), " ", M.z)
println(Core.get_binding_type(M, :y), " ", Core.get_binding_type(M, :z))
