# Compare observed rc2 behaviour to the proposed changes in README.md.
# Use a fresh process for these declarations, outside the census.
D = Tuple{T,T} where T
F = Tuple{T,T} where {S,T>:S}
N = Tuple{Vararg{X}} where X>:Integer
R = Tuple{T,T} where T>:Real
E = Tuple{T,S,S} where {T,T<:S<:T}
f(x::T,y::T) where {S,T>:S} = 0
g(x::T,y::T) where {S,T>:S} = T
n(x::X...) where X>:Integer = 1
choice(x::Union{Int,T}, y::T) where T>:Integer = 2
function attempt(f,x...)
    try
        f(x...)
    catch e
        (e isa MethodError && e.f === f || e isa UndefVarError) || rethrow()
        typeof(e)
    end
end

println("98 ", E, " ", Tuple{Integer,Int,Int} <: E, " ", (Int8(1),1,2) isa E)
println("173 ", Tuple{Any,X,Vararg{X}} where {X<:Int} <: N)
println("174 ", Tuple{Integer,Integer,Any,Vararg{Any}} <: N)
println("lengths ", (attempt(n),attempt(n,1),attempt(n,1,1)))
println("1717-1721 ", (attempt(f,1,2),attempt(f,1,""),attempt(g,1,1),D <: F,F <: D))
println("bound ", ((1,2.0) isa R, (1,1) isa R, R <: D))
println("alternative ", only(methods(choice)).sig, " ", (attempt(choice,1,""),attempt(choice,1.0,"")))
control(::Union{Int,T}, ::T) where T>:Int = 2
println("control ", only(methods(control)).sig, " ", (attempt(control,1,""),attempt(control,1.0,"")))
println("core 9188-9189 ", (Tuple{Int,Any} <: (Tuple{Union{Int,T},T} where T>:Int),
                            Tuple{Int,Any} <: (Tuple{Union{Int,T},T} where T>:Integer)))

# Equal abstract bounds leave the binder in the stored signature.
const L = Tuple{T,T} where Number<:T<:Number
const M = Tuple{Number,Number}
locked(::T,::T) where Number<:T<:Number = :entered
println("158 ", (L === M, L == M, (1,2.0) isa L, attempt(locked,1,2.0), Vector{L} <: Vector{M}))
println("1162-1163 ", (typeintersect(Vector{L},Vector{M}) === Vector{L},
                      typeintersect(Vector{M},Vector{L}) === Vector{M}))
println("equal bounds ", ((1,2.0) isa M, L <: D, (1,2.0) isa D))
