# Exercise the unmodified comparison directly, before a second invocation
# can hide the mutation. The order of roots in the second case matters.
include(ARGS[1])
include(joinpath(@__DIR__, "cases", ARGS[2] * ".jl"))
roots = ARGS[2] == "state" ? [(Main, :box)] : [(Main, :edge), (Main, :target)]
Export.begin_the_world()
a = Export.snapshot(roots)
first = t001()
b = Export.snapshot(roots)
second = t001()
println(ARGS[2], " first=", first, " second=", second, " before=", a, " after=", b,
        " unchanged=", Export.same(a, b))
@assert first && !second && Export.same(a, b)
