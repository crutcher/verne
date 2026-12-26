# Type variables of a method, and types with a `where` inside: findings F87 to F93.
g1(::Type{Union{Int64,A}}) where {A>:Int64} = @isdefined(A) ? A : :none
g2(::Vector{Union{Int64,A}}) where {A>:Int64} = @isdefined(A) ? A : :none
g3(::Vector{Union{Int64,A}}) where {A} = @isdefined(A) ? A : :none
g4(::Type{Tuple{Union{A,B}}}) where {A,B} = (@isdefined(A) ? A : :none, @isdefined(B) ? B : :none)
g5(::Vector{Union{A,B}}) where {A,B} = (@isdefined(A) ? A : :none, @isdefined(B) ? B : :none)
g6(::Type{A}, ::A) where {A} = (@isdefined(A) ? A : :none)
g7(::Type{Vector{Union{Tuple{A,A},A}}}) where {A} = (@isdefined(A) ? A : :none)
g8(::Type{Tuple{Union{B,A},Any}}) where {A,B} = (@isdefined(A) ? A : :none, @isdefined(B) ? B : :none)
g9(::Type{Tuple{Union{B,A},Real,A}}) where {A,B} = (@isdefined(A) ? A : :none, @isdefined(B) ? B : :none)
g10(::Type{Vector{Union{A,B}}}) where {A,B} = (@isdefined(A) ? A : :none, @isdefined(B) ? B : :none)
g12(::Type{Tuple{Union{Tuple{A,Float64},A}}}) where {A} = (@isdefined(A) ? A : :none)
h1(::A) where {A>:Int64} = @isdefined(A) ? A : :none
h2(::Vector{Tuple{A}}) where {A>:Int64} = @isdefined(A) ? A : :none
h3(::Union{A,Vector{A}}) where {A>:Int64} = @isdefined(A) ? A : :none
h4(::A, ::Vector{Union{Int64,A}}) where {A>:Int64} = @isdefined(A) ? A : :none
h5(::Vector{Tuple{A,A}}) where {A>:Int64} = @isdefined(A) ? A : :none
h6(::Vector{Union{Int64,A}}) where {A>:Nothing} = @isdefined(A) ? A : :none
f1(::Array{T,B}) where {A,B<:A,T} = @isdefined(A) ? A : :none
f2(::Array{T,N}) where {N>:Int64,T} = 1
f3(x::A, y::B) where {A,B<:Vector{A}} = @isdefined(A) ? A : :none
f4(x::A, y::Tuple{Vararg{B}}) where {A,B<:A} = (@isdefined(A) ? A : :none, @isdefined(B) ? B : :none)
k1(::Type{Vector{A}}) where {A} = A
k2(::Type{Tuple{A,B}}) where {A,B} = (A, B)
k3(::Type{Tuple{Union{Nothing,A}}}) where {A} = @isdefined(A) ? A : :none
k4(::Vector{Tuple{Union{Missing,A},B}}) where {A,B} = (@isdefined(A) ? A : :none, @isdefined(B) ? B : :none)
k5(::AbstractVector{Union{Missing,A}}) where {A} = @isdefined(A) ? A : :none
t001() = g1(Any)
t002() = g1(Real)
t003() = g1(Union{Int64,Float64}) === Union{Int64,Float64}
t004() = g2(Any[1])
t005() = g2(Union{Int64,Float64}[]) === Union{Int64,Float64}
t006() = g3(Any[1])
t007() = g3(Union{Int64,Float64}[])
t008() = (r = g4(Tuple{Union{Nothing,Int64}}); (r[1] === Union{Nothing,Int64}, r[1] === Nothing, r[2]))
t009() = (r = g4(Tuple{Any}); (r[1], r[2]))
t010() = (r = g5(Union{Nothing,Int64}[]); (r[1], r[2]))
t011() = (r = g5(Any[]); (r[1], r[2]))
t012() = (r = g10(Vector{Union{Nothing,Int64}}); (r[1], r[2]))
t013() = g6(Any, 1)
t014() = g6(Union{Int64,Nothing}, 1) === Union{Int64,Nothing}
t015() = g7(Vector{Tuple{Any,Any}}) === Tuple{Any,Any}
t016() = (r = g8(Tuple{Union{Nothing,Int64},Any}); (r[1], r[2] === Union{Nothing,Int64}, r[2] === Nothing))
t017() = (r = g9(Tuple{Union{Vector{Integer},Integer},Real,Integer}); (r[1], r[2] === Union{Integer,Vector{Integer}}, r[2] === Vector{Integer}))
t018() = g12(Tuple{Tuple{Any,Float64}}) === Tuple{Any,Float64}
t019() = h1(1)
t020() = h1(1.5)
t021() = h2(Tuple{Any}[])
t022() = h3(1.5)
t023() = h3(Any[])
t024() = h4(1.5, Any[])
t025() = h5(Tuple{Any,Any}[])
t026() = h6(Union{Int64,Nothing}[]) === Nothing
t027() = h6(Any[])
t028() = h4(1, Union{Int64,Float64}[]) === Union{Int64,Float64}
t029() = (Vector{Union{A,B}} where {A,B}){Any} === Vector{Any}
t030() = (Vector{Union{A,B}} where {A,B}){Int64} === Vector{Int64}
t031() = (Vector{Union{A,B}} where {A,B}){Int64} isa UnionAll
t032() = (Union{Tuple{B,A},A,B} where {A,B}){Any} === Any
t033() = (Union{Vector{B},A} where {A,B<:A}){Any} === Any
t034() = (Type{Union{B,A}} where {A,B}){Any} === Type{Any}
t035() = ((Vector{Union{A,B}} where {A,B}){Any} <: Vector{Any}, Vector{Any} <: (Vector{Union{A,B}} where {A,B}){Any})
t036() = (Dict{A,Union{A,B}} where {A,B}){Any} === Dict{Any,Any}
t037() = f2([1])
t038() = f3(1, [1])
t039() = f4(1, (2,3))
t040() = f4(1, ())
t041() = (Tuple{A,Tuple{Vararg{B}}} where {A,B<:A}) <: (Tuple{A,Tuple{Vararg{A}}} where {A})
t042() = (Tuple{A,B,B} where {A,B<:A}) <: (Tuple{A,A,A} where {A})
t043() = (Tuple{B,B} where {A,B<:A}) <: (Tuple{A,A} where {A})
t044() = (Tuple{A,B} where {A<:Union{Nothing,Int64},B<:A}) <: (Union{Tuple{Nothing,B},Tuple{Int64,B}} where B)
t045() = (Tuple{A,B} where {A<:Union{Nothing,Int64},B<:A}) <: Union{Tuple{Nothing,Nothing},Tuple{Int64,Int64}}
t046() = k1(Vector{A} where {Int64<:A<:Int64})
t047() = k2(Tuple{Int64,Any})
t048() = (r = k2(Tuple{Union{Nothing,Int64},Any}); (r[1] === Union{Nothing,Int64}, r[2]))
t049() = k3(Tuple{Union{Nothing,Int64}})
t050() = k3(Tuple{Nothing})
t051() = k4(Tuple{Union{Missing,Int64},Any}[])
t052() = k4(Tuple{Any,Any}[])
t053() = (k5(Union{Missing,Int64}[]), k5(Missing[]), k5(Any[]))
