# The first arm fails. Binding S to Int64 must come before letting T cover both arguments (#1485).
g(x::Union{Float64,S,T}, y::T) where {S,T} = S
println(g(1, 2))
# A call that says nothing about one of the parameters still runs, as long as the body doesn't read it.
opt(x::Union{Nothing,T}, y::S) where {T,S} = S
println(opt(nothing, 2))
rest(x::S, y::T...) where {S,T} = S
println(rest(1))
println(rest(1, 2.0))
either(x::Union{Nothing,S}, y::Union{Nothing,T}) where {S,T} = 1
println(either(nothing, nothing), either(1, nothing), either(nothing, "a"))
# S would have to be both Float64 and Int64 in the last argument's first arm, so T takes it.
third(x::S, y::T, z::Union{S,T}) where {S,T} = (S, T)
println(third(1.0, 2, 3))
