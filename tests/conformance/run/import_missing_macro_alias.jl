# Check a macro rename even before reporting a missing source (#3054).
module A end
import .A: @m as y
println(4)
