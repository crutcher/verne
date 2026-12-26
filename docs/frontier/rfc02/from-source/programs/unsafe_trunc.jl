# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0300 is one program asking for unsafe_trunc.
# which on the original calls selected float.jl:410.

# base/float.jl:3
const IEEEFloat = Union{Float16, Float32, Float64}

# base/float.jl:408-412
# In Main, fptosi → Core.Intrinsics.fptosi.
for Ti in (Int8, Int16, Int32, Int64)
    @eval begin
        unsafe_trunc(::Type{$Ti}, x::IEEEFloat) = Core.Intrinsics.fptosi($Ti, x)
    end
end

# Calls
println(unsafe_trunc(Int, 0.0))
println(unsafe_trunc(Int, -0.0))
println(unsafe_trunc(Int, 1.0))
println(unsafe_trunc(Int, -1.0))
println(unsafe_trunc(Int, 0.5))
println(unsafe_trunc(Int, -3.25))
