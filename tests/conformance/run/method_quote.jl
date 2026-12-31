# A quoted call is data. A supported annotation can expand before installation (#3064).
f() = :(@absent 17)
g(x) = @inbounds x
println(g(8))
