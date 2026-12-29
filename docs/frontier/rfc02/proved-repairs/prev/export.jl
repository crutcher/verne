# Collect the loop and the calls for the overflow example. The Julia
# executable has hardware FMA. The definition also needs the software
# branch in Base, which we bring into the image using extra calls.
include(joinpath(ENV["DEFINITION"], "tools", "export.jl"))
using .Export

function write_image(path)
    programs = [
        Export.Program(prevpow, () -> Any[3, 8]),
        Export.Program(prevpow, () -> Any[8, typemax(Int64)]),
        Export.Program(Base.fma_emulated, () -> Any[1.0, -0.125, 0.0]),
        Export.Program(Base.splitbits, () -> Any[1.0]),
        Export.Program(Base.fma_emulated, () -> Any[0.0, 2.0, 0.0]),
        Export.Program(Base.fma_correction, () -> Any[1.0, 2.0^-60, -0.5, 0.5])
    ]
    if length(ARGS) == 1
        push!(programs, Export.Program(prevpow, () -> Any[3, typemax(Int64)]))
        push!(programs, Export.Program(prevpow, () -> Any[3, 27]))
        push!(programs, Export.Program(prevpow, () -> Any[3, 10]))
        push!(programs, Export.Program(prevpow, () -> Any[3, 80]))
        push!(programs, Export.Program(prevpow, () -> Any[2, 3]))
        push!(programs, Export.Program(prevpow, () -> Any[2, 0]))
        push!(programs, Export.Program(prevpow, () -> Any[1, 1]))
    end
    Export.begin_the_world()
    Export.begin_with_the_known()
    foreach(Export.try_out!, programs)
    Export.settle!(programs)
    for p in programs
        isempty(p.why) || error(p.why)
        isempty(p.note) || error(p.note)
        println(p.f, " ", p.given(), " gives ", p.ended, " in ", p.steps, " toy steps")
    end
    f = Export.val(prevpow)
    g = Export.gather(programs, Any[f])
    isempty(g.left_out) || error(g.left_out)
    all(first(item) != :handed_over for item in g.lent) || error("unsupported call")
    Export.write_file(path, g,
        io -> println(io, "-- prevpow from ", basename(path), " for Int64."),
        io -> println(io, "\nabbrev pub callee : Val\ncallee = ", Export.whole(f)))
    Export.report(basename(path), g, "Int64")
end

if length(ARGS) == 2
    Base.include_string(Base, read(ARGS[2], String), "rc2.jl")
end
Base.invokelatest(write_image, ARGS[1])
