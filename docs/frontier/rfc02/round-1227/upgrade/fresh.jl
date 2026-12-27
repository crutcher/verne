# A control outside the draw. Compare the twelve integer types from
# blind.jl with a new type declared after both worlds were saved.
VERSION == v"1.14.0-rc2" && Int === Int64 || error("Use 64-bit Julia 1.14.0-rc2")
f(::Any, ::Int) = 0
f(::Signed, ::Int) = 1
f(::Unsigned, ::Int) = 2
f(::Bool, ::Int) = 3
const old = Base.get_world_counter()
f(::Integer, ::Int) = 4
const new = Base.get_world_counter()
struct Direct <: Integer end

answers(x) = (Base.invoke_in_world(old, f, x, 1), Base.invoke_in_world(new, f, x, 1))
for t in (Bool, Int8, Int16, Int32, Int64, Int128, BigInt,
          UInt8, UInt16, UInt32, UInt64, UInt128)
    expected = t === Bool ? 3 : t <: Signed ? 1 : 2
    @assert answers(zero(t)) == (expected, expected)
end
@assert answers(Direct()) == (0, 4)
println("All twelve prior integers keep their winners. Direct changes from m0 to m4.")

# The independent positive example in Real.antt.
g(::Any, ::Any) = 0
g(::T, ::T) where T = 1
const w = Base.get_world_counter()
g(::Any, ::Union{Bool,UInt64}) = 2
const v = Base.get_world_counter()
struct Later <: Real end
for x in (1, Int8(1), 1//2, Later(), Any[1])
    expected = x isa Int ? 1 : 0
    @assert Base.invoke_in_world(w, g, x, 1) == Base.invoke_in_world(v, g, x, 1) == expected
end
@assert Base.invoke_in_world(w, g, 1, true) == 0
@assert Base.invoke_in_world(v, g, 1, true) == 2
