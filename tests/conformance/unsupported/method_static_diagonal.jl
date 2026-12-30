# A bare bound on S does not cancel the repeated T in the body. The
# second method cannot take these arguments. Deciding that needs a refutation.
# Lifted by: #2462
choose_bound(x,y,z) = 0
choose_bound(x::S,y::T,z::T) where {T,S<:T} = S
println(choose_bound(1,true,1))
