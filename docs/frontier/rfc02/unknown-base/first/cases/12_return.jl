f(x, y) = throw(x + 12)

entry(x, y) = begin
    @eval f(x::Int, y) = $x + 13
    z = Base.invokelatest(f, x, y)
    try
        f(z, y)
    catch e
        e + 1
    end
end
