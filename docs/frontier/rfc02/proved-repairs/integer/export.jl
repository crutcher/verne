# Add a method in this process. All its arithmetic comes from the host.
include(joinpath(ENV["DEFINITION"], "tools", "export.jl"))
using .Export

function emit(path)
    println(which(prevpow, (Int64, Int64)))
    programs = [Export.Program(prevpow, () -> Any[a, x]) for (a, x) in
        [(3,8), (2,3), (2,0), (1,1), (3,1), (3,10), (3,80),
         (3,typemax(Int64)), (5,typemax(Int64)), (9,typemax(Int64))]]
    Export.begin_the_world()
    Export.begin_with_the_known()
    foreach(Export.try_out!, programs)
    Export.settle!(programs)
    for p in programs
        isempty(p.why) || error(p.why)
        isempty(p.note) || error(p.note)
        println(p.given(), " ", p.ended, " ", p.steps)
    end
    f = Export.val(prevpow)
    g = Export.gather(programs, Any[f])
    isempty(g.left_out) || error(g.left_out)
    all(first(item) != :handed_over for item in g.lent) || error("unsupported call")
    Export.write_file(path, g,
        io -> println(io, "-- Integer-only prevpow for Int64."),
        io -> println(io, "\nabbrev pub callee : Val\ncallee = ", Export.whole(f)))
    Export.report(basename(path), g, "Int64")
end

Base.include_string(Base, read(joinpath(@__DIR__, "prevpow.jl"), String), "prevpow.jl")
Base.invokelatest(emit, ARGS[1])
