# A type's declaration advances the world counter (#2876): 1.14 lowers `struct` and `abstract type` to a
# weak `global`, then a constant, then (for a struct) its constructors. The same struct again advances it,
# by its constructors; the same abstract type again doesn't.
# World ages are kept up to a strictly increasing renaming (ADR 0010 case 0008), so each line prints whether
# the counter moved (`w1 < w2`) or stood still (`w1 == w2`), and not by how much. Not checked
# here, as the counts themselves aren't kept: how many of these steps advance it. A new struct where only
# one of them did would pass; only `same struct again` shows that the constructors do.
# `w1` and `w2` are bound first, so their own bindings aren't counted.
w1 = Base.get_world_counter()
w2 = Base.get_world_counter()
w1 = Base.get_world_counter()
struct S1; x::Int; end
w2 = Base.get_world_counter(); println("new struct, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
struct S1; x::Int; end
w2 = Base.get_world_counter(); println("same struct again, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
mutable struct S2; x::Int; end
w2 = Base.get_world_counter(); println("new mutable struct, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
struct S3; x; end
w2 = Base.get_world_counter(); println("new struct, untyped field, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
struct S3; x::Int; end
w2 = Base.get_world_counter(); println("another struct S3, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
struct N1; next::Union{N1, Nothing}; end
w2 = Base.get_world_counter(); println("self-referential struct, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
abstract type A1 end
w2 = Base.get_world_counter(); println("new abstract type, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
abstract type A1 end
w2 = Base.get_world_counter(); println("same abstract type again, w1 == w2: ", w1 == w2); w1 = Base.get_world_counter()
abstract type A2 <: Real end
w2 = Base.get_world_counter(); println("new abstract subtype, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
h = x -> x
w2 = Base.get_world_counter(); println("closure, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
println(S1(1).x, " ", S3(2).x, " ", N1(nothing).next, " ", h(3))
