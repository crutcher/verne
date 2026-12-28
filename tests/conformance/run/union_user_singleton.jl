# A struct declared from source is isbits when it is immutable and all its fields are (#3260): an empty
# one is a singleton, and a Union keeps singletons first, then the other isbits types, then the rest.
struct S end
struct W
    s::S
end
struct Q
    x::Int8
end
struct A
    x::Any
end
mutable struct M end
println(Union{S, Int})
println(Union{W, Int})
println(Union{Q, Module})
println(Union{M, Int})
println(Union{A, Q, Nothing, S})
println(Union{Q, Int8, Nothing, S, W})
println(Union{NamedTuple{(:a,), Tuple{Int}}, Module})
println(Union{NamedTuple{(:a,), Tuple{Any}}, Module})
println(Type{Union{Missing, Nothing, Int}})
println(S() === S(), Q(1) === Q(1), Q(1) === Q(2))
