# Nearby cases for the unnumbered refusals in stops/. Each of these must run.
# struct.jl adds a type parameter. Here the declaration has none.
struct F end
println(F() isa F)

# union.jl splats a tuple into the braces. Ordinary type arguments work.
println(1 isa Union{Int,Bool})
types = (Int, Bool)
println(tuple(types...) == types)

# typevar.jl dispatches on a static parameter. Here the type is fixed.
f(::Type{Int}) = 1
println(f(Int))

# name.jl reads a field of a type object. Here the field belongs to a value.
struct Item
    name::Symbol
end
println(Item(:x).name)

# alias.jl puts a parameter on the left of the equals sign.
const IntTuple = Tuple{Int}
println((1,) isa IntTuple)
