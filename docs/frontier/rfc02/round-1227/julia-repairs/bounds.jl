# Renaming the local variable inside the bound of S should leave k free
# to determine the outer T. This probes a remaining use of name matching.
module Bounds
f(x::S; k::T) where {T, S<:(Vector{U} where U)} = k
g(x::S; k::T) where {T, S<:(Vector{T} where T)} = k
for fn in (f,g)
    try
        println(fn([1]; k=2))
    catch e
        println(typeof(e), " ", e isa UndefVarError ? e.var : "")
    end
end
end
