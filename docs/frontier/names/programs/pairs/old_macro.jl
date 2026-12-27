# The global form of @isdefined uses the calling world.
module A
export vx
const vx = 7
end
module B
known() = @isdefined vx
end
w = Base.get_world_counter()
@eval B using ..A
println(Base.invoke_in_world(w, B.known), " ", B.known())
