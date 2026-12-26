# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0418 is one program asking for only.
# which on the original calls selected iterators.jl:1660.

# base/boot.jl:748
const NTuple{N,T} = Tuple{Vararg{T,N}}

# base/iterators.jl:1660
# In Main, @propagate_inbounds → Base.@propagate_inbounds.
Base.@propagate_inbounds only(x) = _only(x, iterate)

# base/iterators.jl:1662-1672
# In Main, @propagate_inbounds → Base.@propagate_inbounds.
Base.@propagate_inbounds function _only(x, ::typeof(iterate))
    i = iterate(x)
    @boundscheck if i === nothing
        throw(ArgumentError("Collection is empty, must contain exactly 1 element"))
    end
    (ret, state) = i::NTuple{2,Any}
    @boundscheck if iterate(x, state) !== nothing
        throw(ArgumentError("Collection has multiple elements, must contain exactly 1 element"))
    end
    return ret
end

# Calls
println(only("a"))
println(only("0"))
println(only("β"))
println(only("!"))
println(only(" "))
