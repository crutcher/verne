# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0672 is one program asking for SubstitutionString.
# which on the original calls selected regex.jl:606.

# base/regex.jl:605-607
struct SubstitutionString{T<:AbstractString} <: AbstractString
    string::T
end

# Calls
println(SubstitutionString("").string)
println(SubstitutionString("a").string)
println(SubstitutionString("é").string)
println(SubstitutionString("ab cd").string)
println(SubstitutionString("βγ").string)
println(SubstitutionString("a\nb").string)
