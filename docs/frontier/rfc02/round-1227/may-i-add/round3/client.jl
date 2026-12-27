# The cursor carries its own remaining blocks, so any first argument works.
import Markdown
include("check.jl")
struct Cursor
    remaining::Vector{Any}
end
struct BoundCursor
    remaining::Vector{Any}
end
function advance(blocks, C)
    isempty(blocks) && return nothing
    (first(blocks), C(blocks[2:end]))
end
Base.iterate(_, state::Cursor) = advance(state.remaining, Cursor)
Base.iterate(::Markdown.MD, state::BoundCursor) = advance(state.remaining, BoundCursor)

doc = Markdown.parse("a\n\n---\n\nb")
function trial(d, C)
    cursor = C(d.content)
    try
        x, _ = iterate(d, cursor)
        x === first(d.content) || error("unexpected item")
        :item
    catch err
        err isa MethodError && err.f === iterate || rethrow()
        @assert Base.isambiguous(which(iterate, (Any, Cursor)), which(iterate, (Markdown.MD, Any)))
        :ambiguous
    end
end
function both()
    (trial(doc, Cursor), trial(doc, BoundCursor))
end
mode = only(ARGS)
if mode == "installed"
    @assert VERSION == v"1.14.0-rc2"
else
    @assert VERSION == v"1.13.5"
    if mode == "hot"
        println("before ", both())
        @assert both() == (:item, :item)
        proposed = Tuple{Markdown.MD}
        println("entry ", Edit.check(iterate, proposed; watch=[(:applicable, proposed, "Cmd")]))
        println("continuation ", Edit.check(iterate, Tuple{Markdown.MD,Any};
            watch=[(:winner, Tuple{Markdown.MD,Cursor}, "cursor")]))
    end
    source = joinpath(homedir(), ".local/opt/julia-1.14.0-rc2/share/julia/stdlib/v1.14/Markdown/src/parse/parse.jl")
    line = readlines(source)[39]
    @assert startswith(line, "Base.iterate(md::MD, state)")
    Base.include_string(Markdown, line, source)
end
after = Base.invokelatest(both)
@assert after == (:ambiguous, :item)
println(mode, " ", after)
