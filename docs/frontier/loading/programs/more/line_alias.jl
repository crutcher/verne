module M
using Base: @__MODULE__ as @__LINE__
println((@__LINE__) === M)
end
