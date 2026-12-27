# Use an in-memory stdout buffer, as in the interpreter. Check every
# answer and every byte after the timer stops.
include("program.jl")

function trial(f::F, answer, output, n) where F
    buf = IOBuffer()
    old = stdout
    Core.setglobal!(Base, :stdout, buf)
    total = 0
    elapsed = zero(UInt64)
    try
        t = time_ns()
        for i in 1:n
            total += f()
        end
        elapsed = time_ns() - t
    finally
        Core.setglobal!(Base, :stdout, old)
    end
    @assert total == n * answer
    @assert String(take!(buf)) == repeat(output, n)
    println(elapsed / n)
end

for (f, answer, output) in ((t001, 2600, "KEOICM\n"), (t002, 10, "K\n"))
    trial(f, answer, output, 1000)
    for i in 1:7
        trial(f, answer, output, 50000)
    end
end
