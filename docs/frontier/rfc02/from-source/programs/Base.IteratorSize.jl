# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0312 is one program asking for Base.IteratorSize.
# which on the original calls selected generator.jl:95.

# base/generator.jl:63
abstract type IteratorSize end

# base/generator.jl:65
struct HasLength <: IteratorSize end

# base/generator.jl:95
IteratorSize(x) = IteratorSize(typeof(x))

# base/generator.jl:100
IteratorSize(::Type{<:Tuple}) = HasLength()

# Calls
println(IteratorSize((1,2)) isa HasLength)
println(IteratorSize((0,0)) isa HasLength)
println(IteratorSize((-1,0)) isa HasLength)
println(IteratorSize((9,3)) isa HasLength)
println(IteratorSize((3,-1)) isa HasLength)
