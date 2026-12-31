# How often each macro is called in Julia's own sources: Base, the Compiler, and the standard library, without
# folders named `test`, `docs` and `perf`. A line a macro: name, the three counts, the first place.
#
#   julia --startup-file=no count.jl JULIA/share/julia
using Base.JuliaSyntax
const ROOT = ARGS[1]
const COUNTS = Dict{String,Dict{String,Int}}()
const FIRST = Dict{String,String}()

name(x) = x isa Symbol ? string(x) : x isa GlobalRef ? string(x.name) : x isa QuoteNode ? name(x.value) :
    x isa Expr && x.head === :. ? name(x.args[2]) : "?"

function count(e, part, file)
    e isa Expr || return
    if e.head === :macrocall
        n = name(e.args[1])
        d = get!(Dict{String,Int}, COUNTS, n)
        d[part] = get(d, part, 0) + 1
        at = e.args[2]
        get!(FIRST, n, string(file, ':', at isa LineNumberNode ? at.line : 0))
    end
    foreach(a -> count(a, part, file), e.args)
end

const PARTS = ("base" => "base", "Compiler" => "Compiler/src", "stdlib" => "stdlib")
for (part, folder) in PARTS, (dir, _, files) in walkdir(joinpath(ROOT, folder); follow_symlinks = true), f in files
    endswith(f, ".jl") && !occursin(r"/(test|docs|perf)(/|$)", dir) || continue
    path = joinpath(dir, f)
    count(Meta.parseall(read(path, String)), part, relpath(path, ROOT))
end
for (n, d) in sort!(collect(COUNTS); by = x -> -sum(values(x[2])))
    println(join((n, (get(d, first(p), 0) for p in PARTS)..., FIRST[n]), '\t'))
end
