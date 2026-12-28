f(x, y) = 100

entry(x, y) = try
    if iszero(x)
        @eval f(x::Int, y) = throw($x + 10)
        Base.invokelatest(f, x, y)
    else
        @eval f(x::Integer, y::Bool) = $x + 11
        throw(x + 12)
    end
catch z
    f(z, y)
end
