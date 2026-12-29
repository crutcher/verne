# Use the definition's exporter for the local build of rc2.
let
    @assert occursin(r"^1\.14\.0-rc2\.[0-9]+$", string(VERSION))
    path = joinpath(ENV["DEFINITION"], "tools", "export.jl")
    source = replace(read(path, String), "v\"1.14.0-rc2\") ||" => "v\"1.14.0-rc2\", v\"$(VERSION)\") ||")
    for f in ("toy", "setup", "coverage", "omitted", "paths")
        source = replace(source, "include(\"$f.jl\")" => "include(joinpath(HERE, \"$f.jl\"))")
    end
    Base.include_string(Main, source, path)
end
using .Export

# Load the complete historical method into Base only in this process.
let
    if length(ARGS) == 2
        lines = readlines(ARGS[2], keep=true)
        a = only(findall(startswith("function nextpow(a::Real, x::Real)"), lines))
        b = findnext(==("end\n"), lines, a)
        Base.include_string(Base, "\n"^(a-1) * join(lines[a:b]), "intfuncs.jl")
    end
end

function save(path)
    println(which(nextpow, (Int64, Int64)))
    open(path * ".lowered", "w") do io
        for (f,t) in [(nextpow, (Int64,Int64)), (Base._nextpow2, (Int64,)), (Base._nextpow2, (UInt64,))]
            println(io, only(code_lowered(f,t)))
        end
    end
    programs = [Export.Program(nextpow, () -> Any[2,x]) for x in (0, 3, typemax(Int64))]
    Export.begin_the_world()
    Export.begin_with_the_known()
    foreach(Export.try_out!, programs)
    Export.settle!(programs)
    for p in programs
        isempty(p.why) || error(p.why)
        isempty(p.note) || error(p.note)
    end
    v = Export.val(nextpow)
    g = Export.gather(programs, Any[v])
    isempty(g.left_out) || error(g.left_out)
    all(first(item) != :handed_over for item in g.lent) || error("unsupported call")
    Export.write_file(path, g,
        io -> println(io, "-- nextpow(2, x::Int64)"),
        io -> println(io, "\nabbrev pub callee : Val\ncallee = ", Export.whole(v)))
    Export.report(basename(path), g, "nextpow")
end
save(ARGS[1])
