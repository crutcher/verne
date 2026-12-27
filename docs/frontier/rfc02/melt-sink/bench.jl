# Warm the exact same call before starting the clock.
include(joinpath(@__DIR__, "..", "unknown-inputs", "programs.jl"))
using Base: blackbox

function measure(n, count)
    result = blackbox(s(blackbox(n)))
    start = time_ns()
    for _ in 1:count
        result = blackbox(s(blackbox(n)))
    end
    elapsed = time_ns() - start
    println(elapsed, " ", unsigned(result))
end

measure(parse(Int, ARGS[1]), parse(Int, ARGS[2]))
