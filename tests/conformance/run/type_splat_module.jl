# As Base declares its unions: tuples of types in a module, spliced there and dispatched on (#2787).
module Ints
export Small, SMALL
const SIGNED = (Int8, Int16)
const UNSIGNED = (UInt8, UInt16)
const SMALL = (SIGNED..., UNSIGNED...)
const Small = Union{SMALL...}
width(x::Small) = "small"
width(x) = "other"
end
using .Ints
println(Small)
println(Small === Union{Int8, Int16, UInt8, UInt16})
println(Ints.width(0x01), " ", Ints.width(1))
println(Union{SMALL..., Bool})
# The spliced types may be a method's arguments or its static parameters.
either(ts...) = Union{ts...}
println(either(Int, Bool), " ", either(Char), " ", either())
pair(x::S, y::T) where {S, T} = Tuple{(S, T)...}
println(pair(1, true), " ", pair(1.0, 'a'))
# In a `where` bound and a return type, too.
kind(x::S) where {S<:Union{SMALL...}} = S
println(kind(Int8(1)))
narrow(x)::Union{SMALL...} = Int8(x)
println(typeof(narrow(3)))
