# A type's declaration advances the world counter (#2876): 1.14 lowers `struct` and `abstract type` to a
# weak `global`, then a constant, then (for a struct) its constructors. So a new struct 4 (its binding, the
# constant, two constructors), the same again 2 (its constructors), another 3; a new abstract type 2, the
# same again 0. `w` is bound first, so its own binding isn't counted.
w = Base.get_world_counter()
w = Base.get_world_counter()
struct S1; x::Int; end
println("new struct: ", Base.get_world_counter() - w); w = Base.get_world_counter()
struct S1; x::Int; end
println("same struct again: ", Base.get_world_counter() - w); w = Base.get_world_counter()
mutable struct S2; x::Int; end
println("new mutable struct: ", Base.get_world_counter() - w); w = Base.get_world_counter()
struct S3; x; end
println("new struct, untyped field: ", Base.get_world_counter() - w); w = Base.get_world_counter()
struct S3; x::Int; end
println("another struct S3: ", Base.get_world_counter() - w); w = Base.get_world_counter()
struct N1; next::Union{N1, Nothing}; end
println("self-referential struct: ", Base.get_world_counter() - w); w = Base.get_world_counter()
abstract type A1 end
println("new abstract type: ", Base.get_world_counter() - w); w = Base.get_world_counter()
abstract type A1 end
println("same abstract type again: ", Base.get_world_counter() - w); w = Base.get_world_counter()
abstract type A2 <: Real end
println("new abstract subtype: ", Base.get_world_counter() - w); w = Base.get_world_counter()
h = x -> x
println("closure: ", Base.get_world_counter() - w); w = Base.get_world_counter()
println(S1(1).x, " ", S3(2).x, " ", N1(nothing).next, " ", h(3))
