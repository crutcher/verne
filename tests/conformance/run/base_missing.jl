# `Missing`, `missing` and `ismissing` from rc1's own source (#3194): `base/essentials.jl:1531-1549`,
# run by the prelude, and printing as rc1's `show(io::IO, x::Missing)` writes it.
println(missing)
println(typeof(missing))
println(Missing)
println(missing isa Missing, " ", Missing() === missing)
println(ismissing(missing), " ", ismissing(1), " ", ismissing(nothing), " ", ismissing((missing,)))
println(missing === missing, " ", missing === 1, " ", missing === nothing)
println((1, missing))
f(x::Missing) = "m"
f(x) = "other"
println(f(missing), " ", f(1))
g(x) = ismissing(x) ? 0 : x
println(g(missing) + g(5))
struct S
    x
end
println(S(missing))
println(S(missing).x === missing)
