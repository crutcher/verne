f(x, y) = 1
f(x::Int, y) = x + 2
recover(x::MethodError, y) = 53
recover(x, y) = 54

entry(x, y) = begin
    @eval f(x, y::Bool) = 55
    try
        Base.invokelatest(f, x, y)
    catch z
        recover(z, y)
    end
end
