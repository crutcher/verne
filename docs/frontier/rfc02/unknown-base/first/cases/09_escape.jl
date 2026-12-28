f(x, y) = 90

entry(x, y) = begin
    @eval f(x::Int, y) = throw(x + $x)
    try
        Base.invokelatest(f, x, y)
    catch z
        throw(z + 9)
    end
end
