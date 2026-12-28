# `Ref{T}(x)` builds a `Base.RefValue{T}` (refvalue.jl), which Verne doesn't have yet. Since `Ref` became
# Core's type (#3015), the call found no method and Verne answered `MethodError: no constructors have been
# defined for Ref{Int32}`, where Julia returns the reference (#3206): now refused, R1590.
# Lifted by: #3206
println(1)
r = Ref{Int32}(5)
println(r[])
