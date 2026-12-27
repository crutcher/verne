# Selective using and import have distinct reflection switches.
module A
vx = 1
vy = 2
end
module B
import ..A: vx
using ..A: vy
end
println(:vx in names(B; imported=true), " ", :vy in names(B; imported=true))
println(:vx in names(B; usings=true), " ", :vy in names(B; usings=true))
