# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0211 is one program asking for invperm.
# which on the original calls selected combinatorics.jl:303.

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

# base/combinatorics.jl:46-60
@inline function _foldoneto(op, acc, ::Val{N}) where N
    @assert N::Integer > 0 "N must be positive"
    if @generated
        quote
            acc_0 = acc
            Base.Cartesian.@nexprs $N i -> acc_{i} = op(acc_{i-1}, i)
            return $(Symbol(:acc_, N))
        end
    else
        for i in 1:N
            acc = op(acc, i)
        end
        return acc
    end
end

# base/combinatorics.jl:303-314
function invperm(P::Tuple)
    valn = Val(length(P))
    ntuple(valn) do i
        s = _foldoneto(nothing, valn) do s, j
            s !== nothing && return s
            P[j]==i && return j
            nothing
        end
        s === nothing && throw(ArgumentError("argument is not a permutation"))
        s
    end
end

# Calls
println(invperm((1,2,3)))
println(invperm((3,2,1)))
println(invperm((2,3,1)))
println(invperm((3,1,2)))
println(invperm((1,3,2)))
