# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0190 is one program asking for isempty.
# which on the original calls selected namedtuple.jl:172.

# base/namedtuple.jl:172
isempty(::NamedTuple) = false

# Calls
println(isempty((a=1,)))
println(isempty((b=true,)))
println(isempty((a=1,b=2)))
println(isempty((a=0,b=0,c=1)))
println(isempty((a=-1,)))
