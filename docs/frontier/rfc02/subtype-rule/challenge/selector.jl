# A lower bound can be specific to a type object yet cover two kinds.
f(::T,::T) where T>:Type{Int} = :selector
g(::T,::T) where T>:Type{Int} = T
diag(::T,::T) where T = :same
D = Tuple{T,T} where T
R = Tuple{T,T} where T>:Type{Int}
Y = Union{U,V} where {U<:Int,V<:Int}
function attempt(f,x,y)
    try
        f(x,y)
    catch e
        e isa MethodError && e.f === f && return :miss
        e isa UndefVarError && return :undefined
        rethrow()
    end
end
println((R <: D, D <: R, DataType >: Type{Int}, Y isa Type{Int}))
for (i,(x,y)) in enumerate(((1,2.0),(1,1),(Int,Int),(Int,Y),(Int,Float64),(Y,Y)))
    println((i, (x,y) isa R, attempt(f,x,y), attempt(g,x,y), attempt(diag,x,y)))
end
