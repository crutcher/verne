# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0834 is one program asking for ErrorException.
# which on the original calls selected boot.jl:467.

# base/boot.jl:464
abstract type Exception end

# base/boot.jl:465-468
struct ErrorException <: Exception
    msg::AbstractString
    ErrorException(msg::AbstractString) = new(msg)
end

# Calls
println(ErrorException("").msg)
println(ErrorException("a").msg)
println(ErrorException("é").msg)
println(ErrorException("ab cd").msg)
println(ErrorException("βγ").msg)
println(ErrorException("a\nb").msg)
