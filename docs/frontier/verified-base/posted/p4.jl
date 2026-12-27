module M
f(x::T) where {T} = (x, T)
end
println(M.f(3))
