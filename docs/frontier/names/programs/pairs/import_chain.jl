# Chained imports follow a live cell through renamed links.
module A
vx = 7
end
module B
import ..A.vx as vy
end
module C
using ..B: vy as vz
end
A.vx = 8
println(C.vz)
