# Construct commands only. The word in command position is never run.
import Markdown
const input = Markdown.parse("a\n\n---\n\nb")
const blank = Markdown.parse("")
const outer = which(Base.arg_gen, (Markdown.MD,))
function arguments(doc)
    try
        args = `example $doc`.exec
        return (length(args) - 1, args)
    catch err
        err isa MethodError && err.f === iterate || rethrow()
        return (:missing, typeof(err.args))
    end
end
function observe(stage)
    @assert which(Base.arg_gen, (Markdown.MD,)) === outer
    for doc in (input, blank)
        text = string(doc)
        @assert `example $text`.exec == ["example", doc === input ? "a\n\n---\n\nb\n" : ""]
    end
    entry, step = applicable(iterate, input), applicable(iterate, input, 2)
    full, emptydoc = arguments(input), arguments(blank)
    @assert first(full) == (entry ? (step ? 3 : :missing) : 1)
    @assert first(emptydoc) == (entry ? 0 : 1)
    println(stage, " ", (entry, step), " ", full, " empty ", emptydoc)
end
observe(VERSION)
if !isempty(ARGS)
    @assert VERSION == v"1.13.5"
    source = joinpath(homedir(), ".local/opt/julia-1.14.0-rc2/share/julia/stdlib/v1.14/Markdown/src/parse/parse.jl")
    for step in only(ARGS)
        line = readlines(source)[step == 'E' ? 38 : 39]
        @assert startswith(line, "Base.iterate(md::MD")
        Base.include_string(Markdown, line, source)
        Base.invokelatest(observe, step)
    end
end
