module M
using Base: @isdefined as @inbounds
x = 17
println(@inbounds x)
end
