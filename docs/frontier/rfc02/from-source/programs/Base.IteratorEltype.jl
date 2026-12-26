# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0313 is one program asking for Base.IteratorEltype.
# which on the original calls selected generator.jl:129.

# base/generator.jl:106
abstract type IteratorEltype end

# base/generator.jl:108
struct HasEltype <: IteratorEltype end

# base/generator.jl:129-130
IteratorEltype(x) = IteratorEltype(typeof(x))
IteratorEltype(::Type) = HasEltype()  # HasEltype is the default

# Calls
println(IteratorEltype(1:0) isa HasEltype)
println(IteratorEltype(1:1) isa HasEltype)
println(IteratorEltype(-2:2) isa HasEltype)
println(IteratorEltype(0:5) isa HasEltype)
println(IteratorEltype(4:9) isa HasEltype)
println(IteratorEltype(-5:-2) isa HasEltype)
