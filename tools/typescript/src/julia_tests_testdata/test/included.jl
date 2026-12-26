# A test file whose testsets load a helper for their own tests: by joinpath(@__DIR__, …), as
# test/operators.jl loads irutils.jl, and by a literal path, as test/numbers.jl loads Furlongs. A later
# test's names come from a package, not from those helpers. Last, a method whose argument is only
# `::Type{Tag}`, as test/mpfr.jl's `Base.precision(::Type{DeprecatedSetprecType})`; and an include under
# `if !isdefined(@__MODULE__, :X)`, as test/abstractarray.jl loads arrayindexingtypes.jl; then a
# `using .X` of the helper's module, as test/math.jl's `using .ULPError`.
using Base.MathConstants

@testset "joined" begin
    include(joinpath(@__DIR__, "testhelpers", "Helper.jl"))
    using .Main.Helper
    @test twice(3) == 6
end

@testset "own helper" begin
    isdefined(Main, :Helper) || @eval Main include("testhelpers/Helper.jl")
    using .Main.Helper
    @test twice(1) == 2
end

@testset "package" begin
    @test γ > 0.5
end

struct Tag end
const tagged = Ref(1)
Base.precision(::Type{Tag}) = tagged[]
@test tagged[] == 1

if !isdefined(@__MODULE__, :Guarded)
    include("testhelpers/Helper.jl")
end
@testset "guarded" begin
    @test Helper.twice(2) == 4
end
using .Helper
@test twice(5) == 10
# A helper that defines its names in Main itself, read through `using .Main: X`, as
# test/reinterpretarray.jl reads arrayindexingtypes.jl's `TSlow`.
isdefined(Main, :thrice) || @eval Main include("testhelpers/InMain.jl")
using .Main: thrice
@test thrice(2) == 6
