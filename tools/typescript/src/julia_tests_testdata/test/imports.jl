# A test file whose tests need names that `using`, `import`, macros, quotes and helper modules bring in,
# as test/syntax.jl, stdlib/Dates/test/query.jl and test/strings/search.jl need them.
using Base.MathConstants

module Mod
const x = 1
macro plus1(e)
    :($(esc(e)) + 1)
end
end

import .Mod: x as x2
@test x2 == 1

import .Mod.@plus1 as @p
@test @p(2) == 3

macro same(e)
    esc(e)
end
@same f() = 4
@test f() == 4

let ex = :($Mod.x + 1)
    @test ex isa Expr
end

g(T) = nothing
for T in (Int, Float64)
    @test T(1) == 1
    g(T)
end

@test MathConstants.e > 2

@testset "helper module by name" begin
    isdefined(Main, :Helper) || @eval Main include("testhelpers/Helper.jl")
    Helper = Main.Helper
    @test Helper.twice(5) == 10
end

function checks(T)
    @test T(2) == 2
end
function more(T)
    @test one(T) == 1
end
for T in (Int, Float64)
    checks(T)
    more(T)
end

struct Callable end
(c::Callable)(y) = y + 1
@test Callable()(1) == 2

function usesmac()
    @test @same(5) == 5
end
usesmac()

module DirHelper
    include(joinpath(@__DIR__, "testhelpers", "Helper.jl"))
end
@test DirHelper.Helper.twice(4) == 8

# A module read only as `M.@m` inside a quote, as test/syntax.jl's `:(MacroExpandTestModule.@test_basic(5))`.
let ex = :(Mod.@plus1(2))
    @test eval(ex) == 3
end
@test eval(:(@Mod.plus1(3))) == 4

# A module that reads another of the file's as `..Mod`, as test/syntax.jl's `Mod2`; and Test by name.
module Mod2
import ..Mod.x as xm
end
@test Mod2.xm == 1
@test isdefined(Test, :Pass)

# A change through Base's properties is setup only for a test that reads that path, not for every test
# that reads Base (test/errorshow.jl's `pop!` of a hint handler a dropped `@test` registered).
pop!(Base.Experimental._hint_handlers[Core.typename(MethodError)])
@test Base.Experimental.register_error_hint(identity, KeyError) === nothing
@test Base.Experimental._hint_handlers isa AbstractDict

# `@enum` defines its type and each instance.
@enum Fruit apple orange
@test apple < orange
