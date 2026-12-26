# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0347 is one program asking for ArgumentError.
# which on the original calls selected boot.jl:546.

# base/boot.jl:464
abstract type Exception end

# base/boot.jl:544-547
struct ArgumentError <: Exception
    msg::AbstractString
    ArgumentError(msg::AbstractString) = new(msg)
end

# Calls
println(ArgumentError("").msg)
println(ArgumentError("a").msg)
println(ArgumentError("é").msg)
println(ArgumentError("ab cd").msg)
println(ArgumentError("βγ").msg)
println(ArgumentError("a\nb").msg)
