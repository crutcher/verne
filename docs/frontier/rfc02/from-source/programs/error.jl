# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0481 is one program asking for error.
# which on the original calls selected error.jl:47.

# base/boot.jl:464
abstract type Exception end

# base/boot.jl:465-468
struct ErrorException <: Exception
    msg::AbstractString
    ErrorException(msg::AbstractString) = new(msg)
end

# base/error.jl:47-57
function error(s::Vararg{Any,N}) where {N}
    @noinline
    exc = if s === ()
        ErrorException("")
    elseif s isa Tuple{AbstractString}
        ErrorException(s...)
    else
        ErrorException(Main.Base.string(s...))
    end
    throw(exc)
end

# Calls
println(try error("") catch e; e.msg end)
println(try error("a") catch e; e.msg end)
println(try error("é") catch e; e.msg end)
println(try error("ab cd") catch e; e.msg end)
println(try error("βγ") catch e; e.msg end)
println(try error("a\nb") catch e; e.msg end)
