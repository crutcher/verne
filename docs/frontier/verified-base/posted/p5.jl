struct A end
(a::A)(x::T) where {T} = (x, T)
println(A()(3))
