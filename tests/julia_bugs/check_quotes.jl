# Optional audit for maintainers. Read the tag without switching branches.
include("cases.jl")
normalize_space(s) = join(split(s), " ")

function audit(root, stdlib)
    count = 0
    files = Dict{String,Vector{String}}()
    for (name, (repo, commit)) in LIBRARIES
        version = read(`git -C $root show v$RC:stdlib/$name.version`, String)
        occursin("_SHA1 = $commit\n", version) || error("Check the $name revision")
        occursin("https://github.com/$repo.git", version) || error("Check the $name repository")
    end
    for c in CASES, s in c.sources
        lines = get!(files, s.file) do
            name = first(split(s.file, '/'))
            if haskey(LIBRARIES, name)
                readlines(joinpath(stdlib, s.file))
            else
                readlines(`git -C $root show v$RC:$(s.file)`)
            end
        end
        # Match a contiguous passage beginning on the cited line, allowing line wrapping.
        firstline = normalize_space(lines[s.line])
        passage = normalize_space(join(lines[s.line:min(end, s.line + 5)], " "))
        match = findfirst(s.text, passage)
        if isnothing(match) || first(match) > ncodeunits(firstline)
            error("Issue #$(c.id) has a stale quotation at $(s.file):$(s.line)")
        end
        count += 1
    end
    println("$count quotations match Julia v$RC and the supplied standard libraries.")
end

1 <= length(ARGS) <= 2 || error("usage: julia check_quotes.jl JULIA_SOURCE [RC2_STDLIB]")
audit(ARGS[1], get(ARGS, 2, Sys.STDLIB))
