# A struct with parameters declared in a module other than `Main` (#1236): the wrapper, its instances and their
# values print with the module's path, in text and inside another type.
module M
struct P{T}
    x::T
end
module N
struct Q{S,T<:Integer}
    a::S
    b::T
end
end
end
println(M.P)
println(M.P{Int})
println(M.P(1))
println(M.P{Int}(2).x)
println(M.N.Q("a", 0x02))
println(M.N.Q{Int})
println(Tuple{M.P{Int},M.P})
struct P{T}
    x::T
end
println(P(1), " ", P{Int} === M.P{Int}, " ", M.P{Int} === M.P{Int})
println(M.P(1) === M.P(1), " ", M.P(1) isa M.P, " ", P(1) isa M.P)
