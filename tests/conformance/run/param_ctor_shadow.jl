# An inner constructor whose own names are those of the struct (#1704).
struct P2{T}
    a::T
    function P2(x)
        P2 = 3
        new{Int}(x + P2)
    end
end
println(P2(1))
