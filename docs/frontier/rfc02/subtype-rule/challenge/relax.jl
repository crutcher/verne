# The same body with three different lower bounds.
const Both = Union{Int,Float64}
broad(::T,::T) where T>:Both = :both
ints(::T,::T) where T>:Int = :int
floats(::T,::T) where T>:Float64 = :float
function result(f,xs)
    try
        f(xs...)
    catch e
        e isa MethodError && e.f === f || rethrow()
        :miss
    end
end
B = Tuple{T,T} where T>:Both
I = Tuple{T,T} where T>:Int
F = Tuple{T,T} where T>:Float64
println((Int <: Both, Float64 <: Both, B <: I, B <: F))
for xs in ((1,1),(1.0,1.0),(1,1.0))
    println(xs, " ", map(f -> result(f,xs), (broad,ints,floats)))
end
