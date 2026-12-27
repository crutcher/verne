# From the Julia checkout, run named test files with the supplied Julia binary.
# Like test/testdefs.jl, give each file its own module and Test and Random.
# This avoids the full driver's precompile and worker setup. It does not
# exercise those steps or check the worker environment after each file.
using Test, Random
isempty(ARGS) && error("Supply test names such as reflection strings/basic")
# show.jl dispatches a check to process 1 through Main, as in runtests.jl.
if "show" in ARGS
    using Distributed
end

cd("test") do
    for file in ARGS
        # The driver clears the hints before errorshow registers the ones it tests.
        file == "errorshow" && empty!(Base.Experimental._hint_handlers)
        name = Symbol("Suite_", replace(file, '/' => '_'))
        m = @eval Main module $name end
        @eval m using Test, Random
        Random.seed!(0x3151)
        println("Running ", file)
        flush(stdout)
        Base.ScopedValues.@with Test.TEST_RECORD_PASSES => false begin
            @testset "$file" Base.include(m, abspath(file * ".jl"))
        end
        flush(stdout)
    end
end
