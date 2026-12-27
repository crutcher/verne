f(x, y) = x + 10

entry(x, y) = begin
    @eval f(x::Int, y) = throw($x + x)
    try
        f(x, y)
    catch z
        z + 1
    end
end
