let
    local f::Function
    f(x::Int) = 1
    f(x) = 2
    println(f(true), f(1))
end
