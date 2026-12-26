# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0063 is one program asking for values.
# which on the original calls selected namedtuple.jl:383.

# base/namedtuple.jl:383
values(nt::NamedTuple) = Tuple(nt)

# Calls
println(values((a=1,)))
println(values((b=true,)))
println(values((a=1,b=2)))
println(values((a=0,b=0,c=1)))
println(values((a=-1,)))
