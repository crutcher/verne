# A test file that loads a helper file, as test/tuple.jl loads OffsetArrays.
isdefined(Main, :Helper) || @eval Main include("testhelpers/Helper.jl")
using .Main.Helper

@testset "helped" begin
    @test twice(2) == 4
    @test 1 + 1 == 2
end
