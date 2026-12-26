# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D1001 is one program asking for eachsplit.
# which on the original calls selected strings/util.jl:820.

# base/strings/util.jl:776-781
struct SplitIterator{S<:AbstractString,F}
    str::S
    splitter::F
    limit::Int
    keepempty::Bool
end

# base/strings/util.jl:820-821
eachsplit(str::T, splitter; limit::Integer=0, keepempty::Bool=true) where {T<:AbstractString} =
    SplitIterator(str, splitter, limit, keepempty)

# Calls
v0 = eachsplit("", "")
println((v0.str, v0.splitter, v0.limit, v0.keepempty))
v1 = eachsplit("a", "a")
println((v1.str, v1.splitter, v1.limit, v1.keepempty))
v2 = eachsplit("a", "b")
println((v2.str, v2.splitter, v2.limit, v2.keepempty))
v3 = eachsplit("abc", "bc")
println((v3.str, v3.splitter, v3.limit, v3.keepempty))
v4 = eachsplit("πβ", "π")
println((v4.str, v4.splitter, v4.limit, v4.keepempty))
v5 = eachsplit("x", "xyz")
println((v5.str, v5.splitter, v5.limit, v5.keepempty))
