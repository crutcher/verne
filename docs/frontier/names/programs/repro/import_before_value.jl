# A name is imported before it exists. A reader in the age of the import still sees the constant
# that comes later, as it would through `using`.
module A end
import .A: vx
w = Base.get_world_counter()
println(isdefined(Main, :vx))
@eval A const vx = 11
println(Base.invoke_in_world(w, getglobal, Main, :vx))
