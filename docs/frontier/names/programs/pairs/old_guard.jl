# An old cached guard and a fresh search differ after backdating.
module A
export vx
end
module B
using ..A
end
module C
using ..A
end
println(isdefined(B, :vx))
w = Base.get_world_counter()
@eval A const vx = 11
println(Base.invoke_in_world(w, isdefined, B, :vx))
println(Base.invoke_in_world(w, isdefined, C, :vx))
