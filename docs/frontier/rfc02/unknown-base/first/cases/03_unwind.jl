f(x, y) = 11

g(x, y) = begin
    @eval f(x::Int, y::Bool) = $x + x
    throw(x + 3)
end

entry(x, y) = try
    g(x + 2, y)
catch z
    Base.invokelatest(f, z, y)
end
