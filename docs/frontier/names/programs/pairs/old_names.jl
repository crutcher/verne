# names with usings scans the current list even at an earlier world.
module A
export vx
const vx = 7
end
module B end
w = Base.get_world_counter()
@eval B using ..A
println(:vx in names(B; usings=true, world=w))
println(Base.invoke_in_world(w, isdefined, B, :vx))
