f(x, y) = 110

entry(x, y) = begin
    @eval f(x::Int, y) = throw($x + 1)
    try
        try
            Base.invokelatest(f, x, y)
        catch z
            throw(z + 2)
        end
    catch z
        z + 3
    end
end
