# A re-export is read at its source. The error names the last module and local alias (#3054).
module A
x = 1
end
module B
import ..A: x
end
import .A: x as z
import .B: x as z
A.x = 2
println(z)
z = 3
