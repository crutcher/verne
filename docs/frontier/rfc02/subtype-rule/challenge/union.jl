# Build both unions in opposite orders in separate processes. The first
# observations are real calls on the two unions.
const A = Tuple{T,T} where {S<:Union{}, T>:S}
const D = Tuple{T,T} where T
const P = Tuple{Int,Float64}
if only(ARGS) == "ad"
    ad(::Union{A,D}) = :ad
    da(::Union{D,A}) = :da
else
    da(::Union{D,A}) = :da
    ad(::Union{A,D}) = :ad
end
a(::A) = :a
d(::D) = :d
function test(f)
    try
        f((1,2.0))
    catch e
        e isa MethodError && e.f === f || rethrow()
        :miss
    end
end
println(only(ARGS), " calls ", map(test, (ad,da,a,d)))
v = (1,2.0)
println("members ", map(t -> v isa t, (A,D,Union{A,D},Union{D,A})),
        " reduced ", (Union{A,D}===D, Union{D,A}===A))
println("chain ", (P <: A, A <: D, P <: D), " equal ", (A == D, D <: A))
allow(x) = :allowed
deny(x) = :denied
route(T,x) = x isa T ? allow(x) : deny(x)
println("route ", map(t -> route(t,v), (A,D,Union{A,D},Union{D,A})),
        " nested A reduced to D ", only(methods(a)).sig.parameters[2] === D)
