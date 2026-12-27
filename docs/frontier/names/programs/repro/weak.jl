module A
global vx
end
A.vx = 1
@eval A const vx = 2
println(A.vx)
