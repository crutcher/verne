# Selective using takes only the requested names, even private ones.
module A
vx = 3
vy = 7
export vz
vz = 8
end
module B
using ..A: vx, vy as renamed
end
println(B.vx, " ", B.renamed, " ", isdefined(B, :vz))
