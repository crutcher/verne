# Second attack, 2026-12-26: a program or more for each shape of types that flood.jl never asks. All agreed, but for one stop
macro new(T, args...) esc(Expr(:new, T, args...)) end
macro splatnew(T, x) esc(Expr(:splatnew, T, x)) end
macro top(block)
    steps = Any[]
    function step(x)
        x isa LineNumberNode && return
        x isa Expr && x.head in (:toplevel, :block) && return foreach(step, x.args)
        y = Meta.lower(__module__, x)
        y isa Expr && y.head === :toplevel && return foreach(step, y.args)
        y isa Symbol && (y = Meta.lower(__module__, :(Core.getglobal($__module__, $(QuoteNode(y))))))
        push!(steps, :(ccall(:jl_eval_thunk, Any, (Any, Any, Cint), $__module__, $(QuoteNode(y.args[1])), 1)))
    end
    step(block)
    esc(Expr(:block, steps...))
end
told(x) = x isa TypeVar ? :tv : x isa String ? Symbol(x) : x isa Union{Symbol,Type,Bool,Int,UInt8,Float64,Nothing,Char} ? x : typeof(x)
function err(f)
    try
        r = f()
        (:ok, told(r))
    catch e
        (typeof(e).name.name, ntuple(i -> isdefined(e, i) ? told(getfield(e, i)) : :undef, nfields(e))...)
    end
end
lat(f, a...) = Base.invokelatest(f, a...)
glo(x) = Base.invokelatest(getglobal, @__MODULE__, x)
struct Bx{T}; x::T; end
struct Tw{A,B}; a::A; b::B; end
abstract type Shape{T} end
struct Sq{T} <: Shape{T}; s::T; end
struct Rc{T,U} <: Shape{Tw{T,U}}; s::T; u::U; end
struct Vx{T,N} <: AbstractArray{T,N}; end
Base.size(::Vx{T,N}) where {T,N} = ntuple(_ -> 0, N)
const VT = Vector{T} where T
tr(f, a...) = try f(a...) catch e; typeof(e).name.name end

# a: sides of other lengths
a1(x::Int...) = 1; a1(x::Int, y::Int) = 2; a1(x::Integer, ys::Real...) = 3; a1(x, y::Real) = 4; a1() = 5; a1(x::T, y::T, z::T...) where T<:Real = 6
t001() = (tr(a1), tr(a1, 1), tr(a1, 1, 2), tr(a1, 1, 2, 3), tr(a1, true, 2), tr(a1, 1, 2.0), tr(a1, true, true), tr(a1, 1.0, 2.0), tr(a1, 1.0, 2.0, 3.0), tr(a1, "a", 1), tr(a1, true, 1.0, 2))
a2(x::Tuple{Int,Vararg{Int}}) = 1; a2(x::Tuple{Vararg{Integer}}) = 2; a2(x::Tuple{}) = 3; a2(x::Tuple{Any,Any}) = 4; a2(x::Tuple{T,T}) where T = 5; a2(x::Tuple) = 6
t002() = (tr(a2, ()), tr(a2, (1,)), tr(a2, (true,)), tr(a2, (1, "a")), tr(a2, ("a", "a")), tr(a2, (1.0,)), tr(a2, (1, 2, 3)), tr(a2, (true, 2, 3)), tr(a2, (1.0, 2, 3)))
# b: no tuple at the top
t003() = (Vector{Int} <: AbstractVector{<:Integer}, Vector <: AbstractArray, Matrix <: (Array{T} where T), (Array{T,2} where T) == Matrix, (Array{T,N} where {T,N}) == (Array{T,N} where {N,T}), Array <: (Array{T,N} where {T<:Real,N}), (Vector{T} where T<:Integer) <: (Vector{S} where S<:Real), (Vector{T} where T<:Real) <: (Vector{S} where S<:Integer), Sq{Int} <: Shape, Rc{Int,String} <: (Shape{Tw{Int,B}} where B), Rc <: Shape, Rc <: (Shape{Tw{A,B}} where {A,B}), (Rc{T,T} where T) <: (Shape{Tw{A,A}} where A), Rc <: (Shape{Tw{A,A}} where A))
# c: Type and the kinds
c1(::Type{T}) where T<:Integer = 1; c1(::Type{<:Vector}) = 2; c1(::DataType) = 3; c1(::UnionAll) = 4; c1(::Type) = 5; c1(::Type{Vector{T}}) where T<:Real = 6; c1(::Union{Type{Int},Type{String}}) = 7; c1(::Type{Array}) = 8; c1(::Union) = 9; c1(x) = 10
t004() = (tr(c1, Bool), tr(c1, Vector), tr(c1, Vector{String}), tr(c1, Vector{Float64}), tr(c1, String), tr(c1, Array), tr(c1, Union{Int,String}), tr(c1, Union{Int,Bool}), tr(c1, Matrix), tr(c1, 1), tr(c1, Float64), tr(c1, Vector{<:Real}))
c2(::Type{T}, x::T) where T = 1; c2(::Type{T}, x) where T = 2; c2(::Type{Any}, x) = 3; c2(::Type{Union{T,Nothing}}, x::T) where T = 4; c2(::Type{Tuple{Vararg{T}}}, x::T) where T = 5; c2(::Type{Tuple{A,B}}, x::A) where {A,B} = 6
t005() = (tr(c2, Int, 1), tr(c2, Int, 2.0), tr(c2, Any, 1), tr(c2, Union{Int,Nothing}, 1), tr(c2, Union{Int,Nothing}, 1.0), tr(c2, Tuple{Vararg{Int}}, 1), tr(c2, Tuple{Int,Bool}, 1), tr(c2, Tuple{Int,Bool}, true), tr(c2, Union{Int,Nothing}, nothing), tr(c2, Tuple{Int}, 1))
# d: several parameters
d1(::Pair{T,T}) where T = 1; d1(::Pair{A,B}) where {A,B} = 2; d1(::Pair{A,B}) where {A<:Integer,B<:A} = 3; d1(::Pair{A,<:Vector{A}}) where A = 4; d1(::Pair{Int}) = 5; d1(::Pair{<:Any,Int}) = 6
t006() = (tr(d1, Pair(1, 1)), tr(d1, Pair("a", 1)), tr(d1, Pair{Integer,Int}(1, 2)), tr(d1, Pair("a", ["b"])), tr(d1, Pair(1, [1])), tr(d1, Pair(1.0, "a")), tr(d1, Pair(1, "a")), tr(d1, Pair{Real,Int}(1, 1)), tr(d1, Pair{Any,Any}(1, 2)))
d2(::Dict{K,V}) where {K,V<:K} = 1; d2(::Dict{K,V}) where {V,K<:V} = 2; d2(::Dict{Symbol,V}) where V = 3; d2(::AbstractDict) = 4; d2(::Dict{T,Vector{T}}) where T = 5; d2(::Dict{K,Vector{V}}) where {K,V<:K} = 6
t007() = (tr(d2, Dict{Int,Int}()), tr(d2, Dict{Any,Int}()), tr(d2, Dict{Int,Any}()), tr(d2, Dict{Symbol,Int}()), tr(d2, Dict{Int,Vector{Int}}()), tr(d2, Dict{Real,Vector{Int}}()), tr(d2, Dict{Int,String}()), tr(d2, Dict{Symbol,Any}()))
d3(::Array{T,N}, ::NTuple{N,Int}) where {T,N} = 1; d3(::Array, ::Tuple) = 2; d3(::Vector{T}, ::Tuple{T}) where T = 3; d3(::Matrix, ::Tuple{Int,Int}) = 4; d3(::AbstractArray{T}, ::NTuple{2,T}) where T = 5
t008() = (tr(d3, [1], (1,)), tr(d3, [1 2], (1, 2)), tr(d3, [1.0 2], (1.0, 2.0)), tr(d3, [1], (1, 2)), tr(d3, [1.0], (1,)), tr(d3, [1.0], (1.0,)), tr(d3, [1 2], (1,)), tr(d3, zeros(Int, 0, 0, 0), (1, 2, 3)))
# e: supertypes
e1(::AbstractVector{T}, ::T) where T = 1; e1(::AbstractVector, ::Any) = 2; e1(::AbstractRange{T}, ::T) where T = 3; e1(::UnitRange, ::Int) = 4; e1(::DenseArray{<:Real}, ::Real) = 5; e1(::AbstractArray{T,N}, ::Bx{N}) where {T,N} = 6
t009() = (tr(e1, [1], 1), tr(e1, [1.0], 1), tr(e1, ["a"], "b"), tr(e1, 1:2, 1), tr(e1, 1:2, 1.0), tr(e1, 1:2:5, 1), tr(e1, ["a"], 1), tr(e1, [1 2], 1), tr(e1, 0.5:2.0, 1.0))
e2(::Shape{T}) where T = 1; e2(::Shape{Tw{A,B}}) where {A,B} = 2; e2(::Shape{Tw{A,A}}) where A = 3; e2(::Rc{Int}) = 4; e2(::Shape{<:Tw{Int}}) = 5; e2(::Sq{<:Tw}) = 6
t010() = (tr(e2, Sq(1)), tr(e2, Rc(1, 1)), tr(e2, Rc(1, 1.0)), tr(e2, Rc("a", 1)), tr(e2, Rc("a", "b")), tr(e2, Sq(Tw(1, 2))), tr(e2, Sq(Tw("a", 2))), tr(e2, Sq{Any}(1)))
# f: a where in a parameter
f1(::Vector{Vector{T}}) where T = 1; f1(::Vector{<:Vector}) = 2; f1(::Vector{Vector{T} where T}) = 3; f1(::Vector{Vector}) = 4; f1(::Vector{<:Vector{<:Real}}) = 5; f1(::Vector) = 6; f1(::Vector{Vector{<:Real}}) = 7
t011() = (tr(f1, [[1]]), tr(f1, [["a"]]), tr(f1, Vector[[1]]), tr(f1, Vector{Vector{<:Real}}()), tr(f1, Vector{Vector{<:Integer}}()), tr(f1, [1]), tr(f1, Vector{Vector{T} where T<:AbstractString}()))
f2(::Bx{<:Tuple{T,T}}) where T = 1; f2(::Bx{Tuple{T,T} where T}) = 2; f2(::Bx{<:Tuple}) = 3; f2(::Bx{Tuple{T,T}}) where T = 4; f2(::Bx) = 5
t012() = (tr(f2, Bx((1, 1))), tr(f2, Bx((1, 1.0))), tr(f2, Bx{Tuple{T,T} where T}((1, 1))), tr(f2, Bx{Tuple{Real,Real}}((1, 1.0))), tr(f2, Bx{Tuple{Int,Any}}((1, 1.0))), tr(f2, Bx{Tuple{T,T} where T<:Real}((1, 1))), tr(f2, Bx(1)))
# g: unions of parametrized types and unions in parameters
g1(::Union{T,Vector{T}}, ::T) where T = 1; g1(::Any, ::Any) = 2; g1(::Vector{T}, ::T) where T = 3; g1(::T, ::T) where T = 4
t013() = (tr(g1, 1, 1), tr(g1, [1], 1), tr(g1, [1], 1.0), tr(g1, [1], [1]), tr(g1, Any[1], 1), tr(g1, 1, 2.0), tr(g1, [[1]], [1]))
g2(::Vector{Union{T,Nothing}}) where T = (1, T); g2(::Vector{T}) where T = (2, T); g2(::Vector{Union{Nothing,Missing}}) = 3; g2(::Vector{<:Union{Int,Nothing}}) = 4; g2(::Vector{Union{T,Missing}}) where T<:Real = (5, T)
t014() = (tr(g2, Union{Int,Nothing}[1]), tr(g2, [1]), tr(g2, [nothing]), tr(g2, Union{Nothing,Missing}[]), tr(g2, Union{Float64,Nothing}[]), tr(g2, ["a"]), tr(g2, Union{Int,Missing}[]), tr(g2, Union{Int,Missing,Nothing}[]))
g3(::Union{Nothing,Vector{T}}, ::Union{Nothing,T}) where T = 1; g3(::Nothing, ::Nothing) = 2; g3(::Union{Nothing,Vector}, ::Int) = 3; g3(a, b) = 4
t015() = (tr(g3, nothing, nothing), tr(g3, [1], 1), tr(g3, [1], nothing), tr(g3, nothing, 1), tr(g3, nothing, "a"), tr(g3, ["a"], 1), tr(g3, ["a"], "b"), tr(g3, [1], 1.0))
g4(::Union{Type{T},Bx{T}}) where T<:Real = (1, T); g4(::Union{Type{T},Bx{T}}) where T = (2, T); g4(::Union{Bx{Int},Type{Int}}) = 3
t016() = (tr(g4, Int), tr(g4, Bx(1)), tr(g4, Bx(1.0)), tr(g4, Float64), tr(g4, String), tr(g4, Bx("a")), tr(g4, Bx{Real}(1)))
# h: Vararg inside
h1(::Tuple{Int,Tuple{Vararg{Int}}}) = 1; h1(::Tuple{Int,Tuple}) = 2; h1(::Tuple{T,Tuple{Vararg{T}}}) where T = 3; h1(::Tuple{T,Tuple{T,Vararg{Any}}}) where T = 4; h1(::Tuple) = 5
t017() = (tr(h1, (1, ())), tr(h1, (1, (1, 2))), tr(h1, (1, ("a",))), tr(h1, ("a", ("b", "c"))), tr(h1, ("a", ("b", 1))), tr(h1, ("a", ())), tr(h1, ("a", (1,))))
h2(::Bx{<:Tuple{Vararg{T}}}) where T = 1; h2(::Bx{Tuple{Vararg{Int}}}) = 2; h2(::Bx{<:Tuple{Int,Vararg}}) = 3; h2(::Bx{NTuple{N,Int}}) where N = 4; h2(::Bx{Tuple{}}) = 5
t018() = (tr(h2, Bx(())), tr(h2, Bx((1,))), tr(h2, Bx((1, 2))), tr(h2, Bx{Tuple{Vararg{Int}}}((1,))), tr(h2, Bx((1, "a"))), tr(h2, Bx(("a", "b"))), tr(h2, Bx(("a", 1))))
h3(xs::Vector{T}...) where T = (1, T); h3(xs::Vector...) = 2; h3(x::Vector{Int}, xs::Vector{Int}...) = 3; h3(x::Vector{T}, y::Vector{T}) where T<:Real = 4
t019() = (tr(h3, [1]), tr(h3, [1], [2]), tr(h3, [1], [2.0]), tr(h3, [1.0], [2.0]), tr(h3, [1.0]), tr(h3), tr(h3, ["a"], ["b"], ["c"]), tr(h3, [1], [2], ["c"]))
# i: values as parameters
i1(::Val{:a}) = 1; i1(::Val{T}) where T = 2; i1(::Val{1}) = 3; i1(::Val{(1, 2)}) = 4; i1(::Val{true}) = 5; i1(::Val{Int}) = 6; i1(::Val{0x01}) = 7; i1(::Val{-0.0}) = 8; i1(::Val{nothing}) = 9
t020() = (tr(i1, Val(:a)), tr(i1, Val(:b)), tr(i1, Val(1)), tr(i1, Val((1, 2))), tr(i1, Val(true)), tr(i1, Val(Int)), tr(i1, Val(0x01)), tr(i1, Val(0.0)), tr(i1, Val(-0.0)), tr(i1, Val(nothing)), tr(i1, Val(Int32(1))))
i2(::NTuple{N,T}, ::Vx{T,N}) where {N,T} = (1, N, T); i2(::NTuple{N,Any}, ::Vx{<:Any,N}) where N = (2, N); i2(::Tuple, ::Vx) = 3; i2(::NTuple{2,T}, ::Vx{T}) where T = (4, T)
t021() = (tr(i2, (1,), Vx{Int,1}()), tr(i2, (1, 2), Vx{Int,2}()), tr(i2, (1, 2), Vx{Int,1}()), tr(i2, (1.0, 2), Vx{Int,2}()), tr(i2, (1, 2, 3), Vx{Int,2}()), tr(i2, (), Vx{String,0}()))
# j: NamedTuple, Ref, Ptr
j1(::NamedTuple{(:a,)}) = 1; j1(::NamedTuple{(:a,),Tuple{T}}) where T<:Real = 2; j1(::NamedTuple{N,Tuple{Int,Int}}) where N = (3, N); j1(::NamedTuple{N,<:Tuple{T,T}}) where {N,T} = (4, N, T); j1(::NamedTuple) = 5; j1(::@NamedTuple{a::Int}) = 6
t022() = (tr(j1, (a = 1,)), tr(j1, (a = 1.0,)), tr(j1, (a = "a",)), tr(j1, (a = 1, b = 2)), tr(j1, (a = "a", b = "b")), tr(j1, (a = 1, b = "b")), tr(j1, NamedTuple()), tr(j1, (b = 1,)))
j2(::Ref{T}, ::T) where T = 1; j2(::Ref, ::Any) = 2; j2(::Base.RefValue{Int}, ::Real) = 3; j2(::Ref{<:Real}, ::Int) = 4; j2(::Ref{Any}, ::Any) = 5
t023() = (tr(j2, Ref(1), 1), tr(j2, Ref(1), 1.0), tr(j2, Ref("a"), "b"), tr(j2, Ref(1.0), 1), tr(j2, Ref{Any}(1), 1), tr(j2, Ref("a"), 1), tr(j2, Ref(0x01), 0x01))
# k: bounds with parameters
k1(::T, ::S) where {S,T<:AbstractVector{S}} = (1, S); k1(::T, ::S) where {T,S<:AbstractVector{T}} = (2, T); k1(::Any, ::Any) = 3; k1(::T, ::S) where {S<:Integer,T<:AbstractVector{S}} = (4, S); k1(::T, ::Int) where T<:AbstractVector{Int} = 5
t024() = (tr(k1, ["a"], "b"), tr(k1, "a", ["b"]), tr(k1, [1], 1), tr(k1, [true], true), tr(k1, 1, 2), tr(k1, [1], "a"), tr(k1, Any[1], 1), tr(k1, [[1]], [1]))
k2(::Type{T}) where {S,T<:Tw{S,S}} = (1, S); k2(::Type{T}) where T<:Tw = 2; k2(::Type{T}) where {S<:Real,T<:Tw{S,S}} = (3, S); k2(::Type{Tw{A,B}}) where {A,B<:Vector{A}} = (4, A)
t025() = (tr(k2, Tw{String,String}), tr(k2, Tw{Int,Int}), tr(k2, Tw{Int,Vector{Int}}), tr(k2, Tw{Int,String}), tr(k2, Tw), tr(k2, Tw{Int}), tr(k2, Tw{T,T} where T))
# l: Union{}
l1(::Type{Union{}}) = 1; l1(::Type{T}) where T<:Real = 2; l1(::Type) = 3; l1(::Vector{Union{}}) = 4; l1(::Vector{<:Real}) = 5; l1(::Vector{T}) where T = (6, T)
t026() = (tr(l1, Union{}), tr(l1, Int), tr(l1, String), tr(l1, Union{}[]), tr(l1, Int[]), tr(l1, String[]))
t027() = (Vector{Union{}} <: Vector{<:Real}, Union{} <: Union{}, Type{Union{}} <: Type{<:Real}, Tuple{Vararg{Union{}}} == Tuple{}, Union{} isa Type{Union{}}, typeof(Union{}).name.name, Union{} isa DataType, Type{Union{}} <: DataType, Type{Int} <: DataType, Type{Vector} <: UnionAll, Type{<:Vector} <: Type, (Type{T} where T<:Int) <: DataType)
# m: intersection
t028() = (typeintersect(Vector{<:Integer}, AbstractVector{<:Signed}), typeintersect(Tuple{T,T} where T, Tuple{Int,Any}), typeintersect(Union{Int,String}, Integer), typeintersect(Tuple{Vararg{Int}}, Tuple{Any,Any}), typeintersect(Shape{Int}, Rc), typeintersect(Pair{T,T} where T, Pair{Int}))
