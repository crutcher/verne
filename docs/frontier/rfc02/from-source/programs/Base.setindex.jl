# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0241 is one program asking for Base.setindex.
# which on the original calls selected tuple.jl:55.

# base/essentials.jl:894
ifelse(condition::Bool, x, y) = Core.ifelse(condition, x, y)

# base/essentials.jl:1199-1203
struct Val{x}
    Val{x}() where {x} = new()
end

Val(x) = Val{x}()

# base/ntuple.jl:65-72
@inline function ntuple(f::F, ::Val{N}) where {F,N}
    (N::Int >= 0) || throw(ArgumentError(LazyString("tuple length should be ≥ 0, got ", N)))
    if @generated
        :(@ntuple $N i -> f(i))
    else
        Tuple(f(i) for i = 1:(N::Int))
    end
end

# base/tuple.jl:61-64
function _setindex(v, i::Integer, args::Vararg{Any,N}) where {N}
    @inline
    return ntuple(j -> ifelse(j == i, v, args[j]), Val{N}())::NTuple{N, Any}
end

# base/tuple.jl:55-59
function setindex(x::Tuple, v, i::Integer)
    @boundscheck 1 <= i <= length(x) || throw(BoundsError(x, i))
    @inline
    _setindex(v, i, x...)
end

# Calls
println(setindex((1,2,3), -1, 1))
println(setindex((0,0,0), -1, 2))
println(setindex((-1,0,1), -1, 3))
println(setindex((9,3,2), -1, 1))
println(setindex((3,3,-1), -1, 2))
