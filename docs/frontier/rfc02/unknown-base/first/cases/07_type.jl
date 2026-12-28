f(x, y) = 70
f(x::Type, y) = 71
f(x::Type{Bool}, y::Bool) = throw(true)

entry(x, y) = begin
    @eval f(x::Type{Int}, y::Integer) = throw($x + 7)
    try
        f(Bool, false)
    catch z
        try
            Base.invokelatest(f, Int, z)
        catch e
            e
        end
    end
end
