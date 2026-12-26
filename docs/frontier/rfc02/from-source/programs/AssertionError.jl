# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0251 is one program asking for AssertionError.
# which on the original calls selected boot.jl:566.

# base/boot.jl:464
abstract type Exception end

# base/boot.jl:564-567
struct AssertionError <: Exception
    msg::AbstractString
    AssertionError(msg::AbstractString) = (@noinline; new(msg))
end

# Calls
println(AssertionError("").msg)
println(AssertionError("a").msg)
println(AssertionError("é").msg)
println(AssertionError("ab cd").msg)
println(AssertionError("βγ").msg)
println(AssertionError("a\nb").msg)
