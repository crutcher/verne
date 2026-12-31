# The binary supertype test is a call of the scoped operator (#2521).
g(a) = a >: Int
println(g(Integer))
println(g(String))
println(Integer >: Int, " ", Int >: Integer)
println(>:(Real, Int))
println((>:)(Real, Int))
compare = (>:)
println(compare(Real, Int), " ", compare(Int, Real))
println(Base.:(>:)(Real, Int))

# A local binding sees the operands in source order.
mark(label, value) = (print(label); value)
let (>:) = tuple
    println(mark("left ", 3) >: mark("right ", 4))
end

println(Tuple{T} where {T >: Int})
println(Any >: Real >: Int, " ", Int <: Real >: String)
println(String >: Int <: error("must short-circuit"))
