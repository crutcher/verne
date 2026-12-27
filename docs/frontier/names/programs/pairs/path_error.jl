# A bad intermediate module reports the import keyword.
module A
vx = 7
end
import .A.vx: vy
