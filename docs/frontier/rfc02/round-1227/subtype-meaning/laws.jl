# The examples use independent names so method tables do not interact.
# Run with the Julia flags in the README. The printed observations can
# change between versions. They are evidence, not the expected semantics.
println(VERSION)
const U = Union{Int8,Int16}
const A = Tuple{Union{T,Ref},Union{T,Ref}} where T<:U
const B = Tuple{Union{T,Ref,Ref{T}},Union{T,Ref}} where T<:U
a(::Union{T,Ref}, ::Union{T,Ref}) where {T<:U} = T
b(::Union{T,Ref,Ref{T}}, ::Union{T,Ref}) where {T<:U} = T
const p = (Int8(1), Int16(2))
println("stored arms ", (length(Base.uniontypes(A.body.parameters[1])), length(Base.uniontypes(B.body.parameters[1]))))
println("same instances ", map(t -> A{t} === B{t}, (Union{},Int8,Int16,U)))
println("mixed row ", (p isa A, p isa B, applicable(a,p...), applicable(b,p...), b(p...) === U))
println("inclusions ", (A{U} <: A, B{U} <: B, A <: B, B <: A))

const L = Tuple{T} where T
const R = Tuple{Any}
const E = Core.TypeEgal
const X = Tuple{E{L}, E{R}}
const Y = Tuple{Type{R}, Type{R}}
const D = Tuple{T,T} where T
both(::Type{R}, ::Type{R}) = true
same(::T, ::T) where T = T
readtype(::Type{T}) where T = T
println("objects ", (L == R, L === R, typeof(L), typeof(R)))
println("chain ", (X <: Y, Y <: D, X <: D))
println("calls ", (applicable(both,L,R), applicable(same,L,R), readtype(L) === L, readtype(R) === R))
println("tuple ", (Int isa E{Int}, (Int,) isa Tuple{E{Int}}, typeof((Int,)) === typeof((Int8,)), Tuple{E{Int}} <: Union{}))

const P = Tuple{T,S,Tuple{T}} where {T,S<:T}
const Q = Tuple{T,T,Tuple{T}} where T
const Z = Tuple{T,T,Any} where T
println("hidden use ", (P <: Q, Q <: Z, P <: Z, (1,true,(1,)) isa P))

const V = Union{Int8,Int16,Int32}
const W = Union{Int16,Int32}
const J = Union{Int8,Int32}
const M = Union{Tuple{U,U,U},Tuple{W,W,W},Tuple{J,J,J}}
const v = (Int8(1),Int16(2),Int32(3))
println("three tags ", (v isa Tuple{V,V,V}, v isa M, Tuple{V,V,V} <: M))

const Small = Ref{T} where T<:Int8
println("bounded invariant ", Small <: Union{Ref{Int8},Ref{Union{}}})

# There need be no least assignment even without a covariant choice.
struct Box{P} end
slots(::Box{Union{S,T}}) where {S,T} = (S,T)
const H = Box{Union{S,T}} where {S,T}
const z = Box{Int8}()
println("one path ", (typeof(z) <: H, z isa H{Int8,Union{}}, z isa H{Union{},Int8},
                      z isa H{Union{},Union{}}, applicable(slots,z)))
try
    println(slots(z))
catch e
    println("read ", typeof(e))
end

const Left = Pair{Union{Tuple{},Float64,Int64,A},A} where A
const Right = Pair{C,B} where {A,B,C<:Union{B,A}}
println("pair ", (Left <: Right, Left <: Right{Any}))

const Dep = Tuple{S} where {T,S<:T}
const Class = Type{Tuple{W}} where W
reveal(::Type{Tuple{W}}) where W = W
println("class ", (Type{Dep} <: Type{R}, Type{R} <: Class, Type{Dep} <: Class,
                   Dep == R, applicable(reveal,Dep), applicable(reveal,R)))

abstract type Root end
struct First <: Root end
struct Second <: Root end
struct Twin{P<:Root,Q<:Root} end
const Comparable = Union{Twin{P,Q} where {Q<:Root,P<:Q},Twin{P,Q} where {P<:Root,Q<:P}}
const apart = Twin{First,Second}()
println("two probes ", (Twin <: Comparable, apart isa Twin, apart isa Comparable))
