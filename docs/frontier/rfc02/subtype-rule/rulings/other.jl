include("call.jl")
# The remaining pairs in the #2819 case file. Probe the individual
# declarations before testing the joint result.
const U = Union{Nothing,Int}
inside(::Vector{Tuple{B,B} where B<:Vector{A}}) where A = :inside
outside(::Vector{Tuple{B,B}} where B<:Vector{A}) where A = :outside
same(::Type{Tuple{A,A}}) where {Int<:A<:U} = :same
optional(::Type{Tuple{A,Union{Nothing,A}}}) where {Int<:A<:U} = :optional
bottom(::Type{>:Tuple{Any,T}}) where T<:Union{} = :bottom
ints(::Type{>:Tuple{Int,Int}}) = :ints
if only(ARGS) == "types-first"
    v(::Vector{Tuple{B,B} where B<:Vector{A}}) where A = :inside
    v(::Vector{Tuple{B,B}} where B<:Vector{A}) where A = :outside
    t(::Type{Tuple{A,A}}) where {Int<:A<:U} = :same
    t(::Type{Tuple{A,Union{Nothing,A}}}) where {Int<:A<:U} = :optional
    n(::Type{>:Tuple{Any,T}}) where T<:Union{} = :bottom
    n(::Type{>:Tuple{Int,Int}}) = :ints
else
    v(::Vector{Tuple{B,B}} where B<:Vector{A}) where A = :outside
    v(::Vector{Tuple{B,B} where B<:Vector{A}}) where A = :inside
    t(::Type{Tuple{A,Union{Nothing,A}}}) where {Int<:A<:U} = :optional
    t(::Type{Tuple{A,A}}) where {Int<:A<:U} = :same
    n(::Type{>:Tuple{Int,Int}}) = :ints
    n(::Type{>:Tuple{Any,T}}) where T<:Union{} = :bottom
end
for (x,a,b,f) in ((Tuple{Vector{Int},Vector{Int}}[],inside,outside,v),
                   (Tuple{U,U},same,optional,t), (Any,bottom,ints,n))
    result = (call(a,x), call(b,x), call(f,x))
    A, B = map(g -> Base.tuple_type_tail(only(methods(g)).sig),(a,b))
    println(only(ARGS)," ", result, " empty ", typeintersect(A,B)===Union{},
            " order ", (Base.morespecific(A,B),Base.morespecific(B,A)))
end
