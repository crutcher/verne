# A vector of pairs, each of one type, isn't a vector of pairs of one type: rc1 takes the general method for `Same[...]`
const Same = Tuple{T,T} where T
f(v::Vector{Tuple{T,T}}) where T = :all_of_one_type
f(v::Vector) = :something_else
t001() = (f([(1, 2)]), f(Same[(1, 2), ("a", "b")]))
h(d::Dict{K,Tuple{V,V}}) where {K,V} = 1
h(d::Dict) = 2
t002() = (h(Dict(:a => (1, 1))), h(Dict{Symbol,Same}(:a => (1, 1), :b => (1.0, 2.0))))
only1(v::Vector{Tuple{T,T}}) where T = 1
t003() = (only1([(1, 2)]), try only1(Same[(1, 2)]) catch e; :MethodError end)
nt(v::Vector{NTuple{2,T}}) where T = 1
nt(v::Vector) = 2
t004() = (nt([(1, 2)]), nt(Vector{Tuple{T,T} where T<:Real}()))
st(v::Vector{Tuple{T,T}}) where T = T
st(v::Vector) = 2
t005() = (st([(1, 2)]), st(Same[(1, 2)]))
