module D
export vx
const vx = 1
end
module A
using ..D
end
module B
export vx
end
module C
using ..A, ..B
end
w = Base.get_world_counter()
@eval A const vx = 1
println(isdefined(C, :vx))
@eval B const vx = 1
println(Base.invoke_in_world(w, isdefined, C, :vx))
