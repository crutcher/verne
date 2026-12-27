# An explicit link reads its source in the requested world.
module A
const vx = 7
end
module B
import ..A: vx
end
w = Base.get_world_counter()
@eval A const vx = 8
println(Base.invoke_in_world(w, getglobal, B, :vx), " ", B.vx)
