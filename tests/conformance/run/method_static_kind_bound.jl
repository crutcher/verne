# A type given as an argument, under a bound (case 0011, #3053).
# Julia runs the method with values that break S <: T. Verne's satisfy it.
kind(x::T, y::S) where {T,S<:T} = (S, T, S <: T)
println(kind(nothing, Bool))
