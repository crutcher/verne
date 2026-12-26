# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0363 is one program asking for evalpoly.
# which on the original calls selected math.jl:75.

# base/promotion.jl:659
muladd(x::T, y::T, z::T) where {T<:Number} = x*y+z

# base/math.jl:75-86
function evalpoly(x, p::Tuple)
    if @generated
        N = length(p.parameters::Core.SimpleVector)
        ex = :(p[end])
        for i in N-1:-1:1
            ex = :(muladd(x, $ex, p[$i]))
        end
        ex
    else
        _evalpoly(x, p)
    end
end

# base/math.jl:90-98
function _evalpoly(x, p)
    Base.require_one_based_indexing(p)
    N = length(p)
    ex = p[end]
    for i in N-1:-1:1
        ex = muladd(x, ex, p[i])
    end
    ex
end

# Calls
println(evalpoly(0, (1,2,3)))
println(evalpoly(1, (0,0,0)))
println(evalpoly(2, (1,0,1)))
println(evalpoly(-3, (1,2,3)))
println(evalpoly(-2, (9,1,0)))
