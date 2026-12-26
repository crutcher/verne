# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0013 is one program asking for eachindex.
# which on the original calls selected abstractarray.jl:322.

# base/strings/basic.jl:579-582
struct EachStringIndex{T<:AbstractString}
    s::T
end
keys(s::AbstractString) = EachStringIndex(s)

# base/abstractarray.jl:322
eachindex(itrs...) = keys(itrs...)

# Calls
println(eachindex("").s)
println(eachindex("a").s)
println(eachindex("é").s)
println(eachindex("ab cd").s)
println(eachindex("βγ").s)
println(eachindex("a\nb").s)
