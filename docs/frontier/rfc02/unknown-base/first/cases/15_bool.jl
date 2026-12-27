f(x, y) = 150
f(x::Integer, y::Integer) = 151

entry(x, y) = begin
    @eval f(x::Bool, y::Integer) = throw($x + y)
    try
        Base.invokelatest(f, y, x)
    catch z
        z
    end
end
