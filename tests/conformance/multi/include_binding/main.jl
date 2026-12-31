# A normal module gets its own loader. A bare module can define a function
# of the same name, and Main can replace its loader (#3029).
module A
include("x.jl")
end
baremodule B
using Base
include(path) = println("local ", path)
include("x.jl")
end
f(path) = println("mine")
const include = f
include("x.jl")
println(A.x, " ", isdefined(B, :x), " ", isdefined(Main, :x))
