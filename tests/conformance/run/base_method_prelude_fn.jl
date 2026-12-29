# A method of a Base function that Base's own source binds (#3259): `Base.isnothing` and `Base.:!=`, read
# when the method is defined, extend Base's function, so Base's callers and Main's names reach it.
struct Box
    x::Int
end
Base.isnothing(b::Box) = b.x == 0
println(isnothing(Box(0)), " ", isnothing(Box(1)), " ", isnothing(nothing), " ", isnothing(2))
Base.:!=(a::Box, b::Box) = a.x + 1 == b.x
println(Box(1) != Box(2), " ", Box(1) != Box(1), " ", 1 != 2)
function Base.coalesce(b::Box, y...)
    return b.x
end
println(coalesce(Box(7), 1), " ", coalesce(missing, 3))
