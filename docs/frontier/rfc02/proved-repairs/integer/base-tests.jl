# Exercise the proposed overload in Base with Julia's own power tests.
using Test
const types = (Bool, Int8, UInt8, Int16, UInt16, Int32, UInt32, Int64, UInt64,
               Int128, UInt128, BigInt, Float16, Float32, Float64, BigFloat)
const before = [which(prevpow, (a, x)) for a in types, x in types]
Base.include_string(Base, read(joinpath(@__DIR__, "prevpow.jl"), String), "prevpow.jl")

@testset "prevpow dispatch" begin
    proposed = which(prevpow, (Int64, Int64))
    for (i, a) in pairs(types), (j, x) in pairs(types)
        changed = a === Int64 && x === Int64
        @test (which(prevpow, (a, x)) !== before[i, j]) == changed
    end
    @test all(m -> m === proposed || !Base.isambiguous(m, proposed), methods(prevpow))
end

function power_tests(file, ranges)
    tree, build = ENV["JULIA_TREE"], Base.GIT_VERSION_INFO.commit
    lines = readlines(`git -C $tree show $build:test/$file`)
    for r in ranges
        body = "\n"^(first(r)-1) * join(lines[r], "\n")
        Base.include_string(Main, body, file)
    end
end
power_tests("intfuncs.jl", (478:536, 984:999))
power_tests("numbers.jl", (2238:2273, 2279:2292))
