# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0542 is one program asking for min.
# which on the original calls selected operators.jl:656.

# base/essentials.jl:894
ifelse(condition::Bool, x, y) = Core.ifelse(condition, x, y)

# base/promotion.jl:677
min(x::T, y::T) where {T<:Real} = ifelse(y < x, y, x)

# base/operators.jl:607
afoldl(op, a) = a

# base/operators.jl:651-661
for op in (:+, :(+%), :*, :(*%), :&, :|, :xor, :min, :max, :kron)
    @eval begin
        # note: these definitions must not cause a dispatch loop when +(a,b) is
        # not defined, and must only try to call 2-argument definitions, so
        # that defining +(a,b) is sufficient for full functionality.
        ($op)(a, b, c, xs...) = (@inline; afoldl($op, ($op)(($op)(a,b),c), xs...))
        # a further concern is that it's easy for a type like (Int,Int...)
        # to match many definitions, so we need to keep the number of
        # definitions down to avoid losing type information.
    end
end

# Calls
println(min(1, 2, 3))
println(min(0, 0, 0))
println(min(-1, -2, 4))
println(min(-1, 0, -1))
println(min(1, 1, -1))
