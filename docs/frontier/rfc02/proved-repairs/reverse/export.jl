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

# Load the two complete historical methods into Base only in this process.
let
    if length(ARGS) == 2
        lines = readlines(ARGS[2], keep=true)
        k = only(findall(startswith("_isemptyrange(start, step, stop) ="), lines))
        Base.include_string(Base, "\n"^(k-1) * lines[k], "range.jl")
        a = only(findall(startswith("_reverse(r::OrdinalRange, ::Colon) ="), lines))
        Base.include_string(Base, "\n"^(a-1) * lines[a], "range.jl")
    end
end

# Give the one-line expression a stable source location in the image.
Base.include_string(Main, "reverse_min(a::Int64, b::Int64) = reverse(a:typemin(Int64):b)", "public.jl")

function save(path)
    sig = (StepRange{Int64,Int64}, Colon)
    println(which(Base._reverse, sig))
    open(path * ".lowered", "w") do io
        println(io, only(code_lowered(Base._reverse, sig)))
    end
    open(path * ".support", "w") do io
        println(io, only(code_lowered(Base._isemptyrange, (Int64,Int64,Int64))))
        println(io, only(code_lowered(reverse_min, (Int64,Int64))))
    end
    m = typemin(Int64)
    ranges = StepRange{Int64,Int64}[1:m:2,1:m:1,1:m:m]
    length(ARGS) == 1 && append!(ranges, [1:2:7, 7:-2:1])
    programs = [Export.Program(Base._reverse, () -> Any[r, Colon()]) for r in ranges]
    for (a,b) in ((1,2), (1,1), (1,0), (1,m), (0,m))
        push!(programs, Export.Program(Colon(), () -> Any[a,m,b]))
        push!(programs, Export.Program(reverse_min, () -> Any[a,b]))
    end
    Export.begin_the_world()
    Export.begin_with_the_known()
    foreach(Export.try_out!, programs)
    Export.settle!(programs)
    for p in programs
        isempty(p.why) || error(p.why)
        isempty(p.note) || error(p.note)
    end
    v = Export.val(Base._reverse)
    c = Export.val(Colon())
    w = Export.val(reverse_min)
    g = Export.gather(programs, Any[v,c,w])
    isempty(g.left_out) || error(g.left_out)
    all(first(item) != :handed_over for item in g.lent) || error("unsupported call")
    Export.write_file(path, g,
        io -> println(io, "-- Base._reverse(r::StepRange{Int64,Int64}, ::Colon)"),
        io -> println(io, "\nabbrev pub callee : Val\ncallee = ", Export.whole(v),
            "\nabbrev pub colon : Val\ncolon = ", Export.whole(c),
            "\nabbrev pub public_entry : Val\npublic_entry = ", Export.whole(w)))
    Export.report(basename(path), g, "_reverse")
end
save(ARGS[1])
include("attack.jl")
