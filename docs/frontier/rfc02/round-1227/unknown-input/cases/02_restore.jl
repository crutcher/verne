f(x, y) = x + 10

entry(x, y) = begin
    @eval f(x::Int, y) = throw($x + x)
    try
        Base.invokelatest(f, x, y)
    catch z
        f(z, y)
    end
end
