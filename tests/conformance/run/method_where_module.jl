# A method with static parameters inside a module (#2915): it is added to that module's function, and
# a function of the same name in Main keeps its own methods.
f(x) = 0
module M
f(x::T) where {T} = (x, T)
f(x::T, y::S) where {T<:Integer, S} = (T, S)
module N
f(x::Tuple{T}) where T = T
println(f((1.5,)))
end
println(f(2))
end
println(f(3))
println(M.f(3))
println(M.f(true, 2.0))
println(M.N.f(("a",)))
println(M.f(4))
