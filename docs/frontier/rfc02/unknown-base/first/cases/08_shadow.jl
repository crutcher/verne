f(x, y) = 80
f(x::Int, y) = throw(x + 8)

entry(x, y) = begin
    @eval f(x::Int, y) = throw($x + 9)
    @eval f(x::Int, y) = throw($x + 10)
    try
        f(x, y)
    catch z
        z
    end
end
