module A
export vx
end
module B
using ..A
end
module C end
w = Base.get_world_counter()
@eval B using ..C
println(Base.invoke_in_world(w, isdefined, B, :vx))
@eval A const vx = 1
println(Base.invoke_in_world(w, isdefined, B, :vx))
println(B.vx)
