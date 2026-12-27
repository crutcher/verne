# An existing weak declaration is enough for a qualified assignment.
module A
global vx
end
A.vx = 7
println(A.vx)
