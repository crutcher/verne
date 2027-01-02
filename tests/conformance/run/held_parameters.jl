# A call's static parameters are the same in each round, however often it's made (#4643).
first_of(t::Tuple{T, S}) where {T, S} = (T, S)
elt(::Type{Vector{T}}) where T = T
pair(a::T, b::S) where {T, S} = (T, S)
same(a::T, b::T) where T = T
same(a, b) = "other"
joined(a::Union{T, Nothing}, b::T) where T = T
# One that the call doesn't determine, which the method doesn't read.
unread(xs::T...) where T = length(xs)
function rounds(n)
    i = 1
    while i <= n
        println(first_of((i, "s")), " ", first_of((1.5, i)), " ", elt(Vector{Int}), " ", elt(Vector{Bool}))
        println(pair(i, "s"), " ", pair("s", i), " ", same(i, 2), " ", same(i, 2.0), " ", joined(nothing, i))
        println(unread(), " ", unread(1, 2), " ", unread('a'), " ", max(i, 2), " ", abs(-i), " ", promote(i, 2.0))
        i += 1
    end
end
rounds(3)
# A better method and a new type between two rounds.
elt(::Type{Vector{Int}}) = "of Int"
rounds(1)
struct Made
    a::Int
end
function made(i)
    println(pair(Made(i), i), " ", pair(i, Made(i)), " ", elt(Vector{Made}), " ", elt(Vector{Vector{Made}}))
end
made(1)
made(2)
same(a::T, b::T) where T = ("later", T)
rounds(1)
println(pair(1, 2), " ", pair(1, 2.0))
pair(a::T, b::T) where T = ("one", T)
println(pair(1, 2), " ", pair(1, 2.0))
rounds(1)
