# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0005 is one program asking for keys.
# which on the original calls selected namedtuple.jl:382.

# base/namedtuple.jl:382
keys(nt::NamedTuple{names}) where {names} = names::Tuple{Vararg{Symbol}}

# Calls
println(keys((a=1,)))
println(keys((b=true,)))
println(keys((a=1,b=2)))
println(keys((a=0,b=0,c=1)))
println(keys((a=-1,)))
