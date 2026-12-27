# The second variable belongs to the element type. Both arrays have
# rank one. That one must never substitute for the inner variable.
include("shape.jl")
X = Tuple{Val{A},Val{B},Val{1}} where {A,B}
Y = Tuple{Val{A},Val{1},Val{B}} where {A,B}
left = Tuple{Vector{X},Vector{Y}}
right = Tuple{AbstractVector{T},AbstractVector{T}} where T
if only(ARGS) == "trees"
    println(tree(left))
    println(tree(right))
elseif only(ARGS) in ("X","Y")
    println((Val(0), Val(2), Val(1)) isa (only(ARGS) == "X" ? X : Y))
elseif only(ARGS) == "call"
    same(xs...) = false
    same(::AbstractVector{T}, ::AbstractVector{T}) where T = true
    println(same(Vector{X}(), Vector{Y}()))
else
    println(left <: right)
end
