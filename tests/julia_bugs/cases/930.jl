struct Box{T}
    value::T
end
wrap(v) = Box(v[1])
v = Type{Int}[Int]
println(v[1] === Int)
println(typeof(wrap(v)) === typeof(Box(Int)))
