f(x::Int, y) = 60
f(x, y::Bool) = 61

entry(x, y) = try
    f(x, y)
catch z
    @eval f(x::Int, y::Bool) = throw($x + x)
    try
        Base.invokelatest(f, x, y)
    catch z
        z + 6
    end
end
