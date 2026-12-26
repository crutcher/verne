# julia forms.jl DIR... > forms.tsv : `ID form` for every form of the language that the programs' texts use; it only parses.
# An ID that is in two folders is read from the last one.
include("record.jl")
files = Dict(f[1:end-3] => joinpath(d, f) for d in ARGS for f in readdir(d) if endswith(f, ".in"))
for id in sort!(collect(keys(files)))
    b = IOBuffer(); Rec.out[] = b; empty!(Rec.seen)
    todo = Any[Meta.parseall(read(files[id], String)).args...]
    while !isempty(todo)
        x = popfirst!(todo); x isa Expr || continue
        x.head === :toplevel && (prepend!(todo, x.args); continue)
        x.head in (:error, :incomplete) && break
        x.head === :macrocall && x.args[1] isa GlobalRef && x.args[1].name === Symbol("@doc") && (Rec.form("docstring"); push!(todo, x.args[end]); continue)
        Rec.walk(x, false)
    end
    for l in split(String(take!(b)), '\n'; keepempty = false); println(id, '\t', split(l, '\t')[2]); end
end
