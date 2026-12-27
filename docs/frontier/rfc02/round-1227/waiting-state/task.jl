# Load a file in one task. Observe the alias in the other.
answer() = 37
const payload = only(code_lowered(answer, ()))
const m = Memory{Any}(undef, 8)
m[8] = 42
const a = Base.wrap(Array, Core.memoryrefnew(m, 8, true), 1)
const b = reshape(a, (1,))
const pause_here = Channel{Nothing}(0)
const resume_here = Channel{Nothing}(0)

function runfile(path)
    try
        throw(:outer)
    catch original
        value = ccall(:jl_load_, Any, (Any, Any), Main, path)
        println("returned code as data = ", value === payload)
        println("saved local = ", original)
        rethrow()
    end
end

worker = @async try
    runfile(joinpath(@__DIR__, "cleanup.jl"))
catch e
    println("caller rethrew ", e)
end
bind(pause_here, worker)
take!(pause_here)
println("observer sees ", (a[1], isassigned(a, 2), isassigned(b, 1)))
println("observer history empty = ", isempty(Base.current_exceptions()))
b[1] = 73
put!(resume_here, nothing)
wait(worker)
