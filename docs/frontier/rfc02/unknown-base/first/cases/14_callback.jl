f(x, y) = 140
g(x, y) = 141

entry(x, y) = begin
    @eval f(x::Int, y) = g($x, y)
    @eval g(x::Int, y::Bool) = throw(x + 14)
    try
        Base.invokelatest(f, x, y)
    catch z
        z + 1
    end
end
