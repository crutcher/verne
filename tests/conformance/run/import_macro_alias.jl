# A dotted import also checks the rename (#3054).
module A
x = 1
end
import .A.x as @m
println(2)
