let T = Bool
    f(x::T) = 1
    T = Int
    f(x::T) = 2
    println(f(true), f(1))
end
