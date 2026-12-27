# A visible global cell has a live value across worlds.
module A
vx = 7
end
module B
import ..A: vx
end
w = Base.get_world_counter()
A.vx = 8
println(Base.invoke_in_world(w, getglobal, B, :vx))
