# Loaded by pairs.ts after defining Root, I and Cell. Verify the inputs
# as Julia stores them, both as tuple types and as method signatures.
# The order of union arms has no role in inclusion.
function verify_shape(sig, method, bound, x, y, p)
    @assert sig isa UnionAll
    t = sig.var
    @assert t.name === :T && t.lb === Union{} && t.ub === Root
    body = sig.body
    s = nothing
    if body isa UnionAll
        s = body.var
        @assert s.name === :S
        @assert s.lb === (bound === :lower ? I : Union{})
        @assert s.ub === (bound === :dep ? t : Root)
        body = body.body
    else
        # A type expression may drop a binder that became unused.
        @assert !method && !occursin("s", x*y*p)
    end
    @assert body isa DataType && body.name === Base.unwrap_unionall(Tuple).name
    @assert length(body.parameters) == (method ? 4 : 3)
    a, b, cell = body.parameters[(method ? 2 : 1):end]
    @assert cell isa DataType && cell.name === Base.unwrap_unionall(Cell).name
    function atom(u)
        u === I && return "i"
        u === Root && return "root"
        u === t && return "t"
        u === s && return "s"
        error("unrecognized type in the stored signature")
    end
    for (slot, expected) in ((a,x), (b,y), (only(cell.parameters),p))
        want = expected == "root" ? ["root"] : sort!(string.(collect(expected)))
        got = slot === Union{} ? String[] : sort!(atom.(Base.uniontypes(slot)))
        @assert got == want
    end
end
