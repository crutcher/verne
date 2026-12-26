# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0894 is one program asking for codeunits.
# which on the original calls selected strings/basic.jl:829.

# base/strings/basic.jl:788-791
struct CodeUnits{T,S<:AbstractString} <: DenseVector{T}
    s::S
    CodeUnits(s::S) where {S<:AbstractString} = new{codeunit(s),S}(s)
end

# base/strings/basic.jl:829
codeunits(s::AbstractString) = CodeUnits(s)

# Calls
println(codeunits("").s)
println(codeunits("a").s)
println(codeunits("é").s)
println(codeunits("ab cd").s)
println(codeunits("βγ").s)
println(codeunits("a\nb").s)
