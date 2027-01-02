# `new` inside a closure of an inner constructor (#1704).
struct W{T}
    f::T
    function W(x)
        g = y -> new{typeof(y)}(y)
        return g(x)
    end
end
println(W(1.5))
