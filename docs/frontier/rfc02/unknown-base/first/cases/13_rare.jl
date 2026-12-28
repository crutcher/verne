f(x, y) = x + 13

entry(x, y) = begin
    @eval f(x::Int, y) = if iszero(x + 37)
        throw($x)
    else
        x + 13
    end
    f(x, y)
end
