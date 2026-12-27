# A test file that loads a helper file, as test/tuple.jl loads OffsetArrays, and an environment helper
# that defines its names inside `if !@isdefined(…)`, as test/core.jl loads testenv.jl.
include("testhelpers/Env.jl")
isdefined(Main, :Helper) || @eval Main include("testhelpers/Helper.jl")
using .Main.Helper
using Main.Helper
import LibGit2
import Base.Meta

@testset "helped" begin
    @test twice(2) == 4
    @test 1 + 1 == 2
end

# A `where N` the reader takes for a name from outside, as test/tuple.jl:903's: no helper file defines
# it, so the program loads none of them.
@test Tuple{} <: Tuple{Vararg{Union{},N}} where N
# A name only the environment helper defines: the program loads that file alone.
@test env_flag
# A module an `import` binds, read by the test: the line is its setup. `import LibGit2`, read by no
# test, is in no program.
@test Meta.isexpr(:(f()), :call)
