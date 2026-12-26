# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0785 is one program asking for Base.add12.
# which on the original calls selected twiceprecision.jl:83.

# base/twiceprecision.jl:48-51
function canonicalize2(big, little)
    h = big+little
    h, (big - h) + little
end

# base/essentials.jl:894
ifelse(condition::Bool, x, y) = Core.ifelse(condition, x, y)

# base/float.jl:3
const IEEEFloat = Union{Float16, Float32, Float64}

# base/float.jl:692
# In Main, abs_float → Core.Intrinsics.abs_float.
abs(x::IEEEFloat) = Core.Intrinsics.abs_float(x)

# base/twiceprecision.jl:83-86
function add12(x::T, y::T) where {T}
    x, y = ifelse(abs(y) > abs(x), (y, x), (x, y))
    canonicalize2(x, y)
end

# Calls
println(add12(0.0, 1.0))
println(add12(2.0, 2.0))
println(add12(1.0, -1.0))
println(add12(1.0, 1e-16))
println(add12(3.0, -1.5))
