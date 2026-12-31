# Rebinding a constant alias changes what the import reads (#3054).
module A end
module B end
const Alias=A
module C
import ..Alias
end
const Alias=B
println(C.Alias===B)
