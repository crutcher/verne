f(x, y) = 40

g(x, y) = begin
    @eval f(x::Int, y) = throw($x)
    f(x, y)
end

entry(x, y) = try
    Base.invokelatest(g, x, y)
catch z
    z + 4
end
