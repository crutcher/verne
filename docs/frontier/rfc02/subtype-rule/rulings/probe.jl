include("call.jl")
println("Julia ", VERSION)

# A and B are types of lists of arguments. Call separate generics so a
# spurious type equality cannot cause a method to replace its rival.
function probe(label, A, B, a, b, xs)
    println(label, "  inclusion=", (A <: B, B <: A), "  equal=", A == B,
            "  isa=", (xs isa A, xs isa B), "  calls=", (call(a, xs...), call(b, xs...)))
end

const Diag = Tuple{T,T} where T
diag(::T, ::T) where T = T
tail(::T, ::T...) where T = :tail

# 1140. The two type objects compare equal but have different kinds.
X = Vector{Int}
Y = Vector{S} where Int<:S<:Int
P = Tuple{Type{X},Type{X}}
Q = Tuple{Type{X},Type{Y}}
both(::Type{X}, ::Type{X}) = :both
erased(x, y) = diag(x[], y[])
println("1140  objects=", (X == Y, X === Y, typeof(X), typeof(Y), Y isa Type{X}))
probe("1140  X,Y", P, Diag, both, diag, (X,Y))
probe("1140  reverse", P, Diag, both, diag, (1,2))
via_ref = try
    erased(Ref{Type{X}}(X), Ref{Type{X}}(Y))
catch e
    e isa BoundsError && e.a isa Core.SimpleVector || rethrow()
    :BoundsError
end
println("1140  chain=", (Q <: P, P <: Diag, Q <: Diag),
        "  hasmethod=", (hasmethod(diag, P), hasmethod(diag, Q)),
        "  diag(X,X)=", diag(X, X), "  via Ref=", via_ref)

# 2886. Check the body that reads T separately from entry to the method.
lo(::T, ::T) where {S<:Int, T>:S} = :lower
readT(::T, ::T) where {S<:Int, T>:S} = T
lit(::T, ::T) where T>:Int = :literal
probe("2886  mixed", Tuple{T,T} where {S<:Int,T>:S}, Diag, lo, diag, (1,"a"))
probe("2886  literal", Tuple{T,T} where T>:Int, Diag, lit, diag, (1,"a"))
bound_int(::T, ::T) where {Int<:S<:Int,T>:S} = :bound_int
probe("2886  pinned", Tuple{T,T} where {Int<:S<:Int,T>:S}, Diag, bound_int, diag, (1,"a"))
function binding(x, y)
    try
        call(readT, x, y)
    catch e
        e isa UndefVarError && e.var === :T || rethrow()
        :UndefVarError
    end
end
println("2886  read T=", binding(1, "a"), "  equal kinds=", binding(1, 2))
wide(::S, ::T...) where {T>:Int,S<:T} = :wide
probe("2886  tail", Tuple{S,Vararg{T}} where {T>:Int,S<:T}, Tuple{T,Vararg{T}} where T,
      wide, tail, ("a",1))

# 2285. The prefix fits the bound on T without using T as its own type.
prefix(::S, ::T...) where {T<:Real,S<:T} = :prefix
real_tail(::T, ::T...) where T<:Real = :real_tail
L = Tuple{S,Vararg{T}} where {T<:Real,S<:T}
R = Tuple{T,Vararg{T}} where T<:Real
probe("2285  mixed", L, R, prefix, real_tail, (1,2.0))
probe("2285  short", L, R, prefix, real_tail, (1,))
fixed(::S, ::T) where {T<:Real,S<:T} = :fixed
same(::T, ::T) where T<:Real = :same
probe("2285  fixed", Tuple{S,T} where {T<:Real,S<:T}, Tuple{T,T} where T<:Real,
      fixed, same, (1,2.0))
extra(::Ref{Z}, ::S, ::T...) where {Z,T<:Real,S<:T} = :extra
repeated(::Ref{Z}, ::T, ::T...) where {Z,T} = :repeated
extra_real(::Ref{Z}, ::T, ::T...) where {Z,T<:Real} = :extra_real
probe("2285  same upper", Tuple{Ref{Z},S,Vararg{T}} where {Z,T<:Real,S<:T},
      Tuple{Ref{Z},T,Vararg{T}} where {Z,T<:Real}, extra, extra_real, (Ref{Any}(1),1,2.0))
probe("2285  extra", Tuple{Ref{Z},S,Vararg{T}} where {Z,T<:Real,S<:T},
      Tuple{Ref{Z},T,Vararg{T}} where {Z,T}, extra, repeated, (Ref{Any}(1),1,2.0))
three(::Vararg{Union{Missing,Int,S}}) where S<:Real = :three
two(::Vararg{Union{S,T}}) where {T,S<:Real} = :two
probe("2285  three", Tuple{Vararg{Union{Missing,Int,S}}} where S<:Real,
      Tuple{Vararg{Union{S,T}}} where {T,S<:Real}, three, two, (missing,3,2.0))

# 3503. Calling a single tuple argument also lets the whole union compete
# as one method. Splitting it into two methods changes specificity.
const Linked = Tuple{T,T,Ref{S}} where {T<:Union{Int,String},S<:T}
const Split = Union{Tuple{Int,Int,Ref},Tuple{String,String,Ref}}
linked(::T, ::T, ::Ref{S}) where {T<:Union{Int,String},S<:T} = :linked
split_ref(::Int, ::Int, ::Ref) = :ints
split_ref(::String, ::String, ::Ref) = :strings
pick_ref(::Linked) = :linked
pick_ref(::Split) = :split
probe("3503  ints", Linked, Split, linked, split_ref, (1,2,Ref(1)))
probe("3503  bottom", Linked, Split, linked, split_ref, (1,2,Ref{Union{}}()))
probe("3503  strings", Linked, Split, linked, split_ref, ("a","b",Ref("a")))
probe("3503  mixed", Linked, Split, linked, split_ref, (1,"b",Ref{Union{}}()))
probe("3503  reverse", Linked, Split, linked, split_ref, (1,2,Ref("a")))
println("3503  competing tuple methods=", call(pick_ref, (1,2,Ref(1))))
const Vectors = Tuple{S,T} where {U,S<:Vector{U},T<:Vector{U}}
vectors(::S, ::T) where {U,S<:Vector{U},T<:Vector{U}} = :vectors
pick_vec(::S, ::T) where {U,S<:Vector{U},T<:Vector{U}} = :vectors
pick_vec(::T, ::T) where T = :diagonal
probe("3503  vectors", Vectors, Diag, vectors, diag, ([1],[2]))
probe("3503  different", Vectors, Diag, vectors, diag, ([1],["a"]))
probe("3503  scalar", Vectors, Diag, vectors, diag, (1,2))
println("3503  competing vector methods=", call(pick_vec, [1], [2]))

include("identity.jl")
