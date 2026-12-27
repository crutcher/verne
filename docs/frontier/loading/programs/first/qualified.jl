module M
using Base: @isdefined as @inbounds
x = 17
println(Base.@inbounds x)
end
