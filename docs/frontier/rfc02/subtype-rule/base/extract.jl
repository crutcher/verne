include("shape.jl")
out = ARGS[1]
sample = get(ARGS, 2, "sample.tsv")
open(joinpath(out,"pairs.tsv"), "w") do io
    for row in eachline(joinpath(@__DIR__, sample))
        group, name, i, j = split(row, '\t')
        a, b = signatures(name, i, j)
        println(io, row, '\t', tree(a), '\t', tree(b))
    end
end

# Each expression is a closed value from our small constructor list.
# Keep the exact type object as well as its representation tag.
open(joinpath(out,"values.tsv"), "w") do io
    for list in ("values.txt","extra.txt"), expr in eachline(joinpath(@__DIR__, list))
        x = Core.eval(Main, Meta.parse(expr))
        println(io, expr, '\t', observation(x))
        x isa Base.SecretBuffer && Base.shred!(x)
    end
    if fresh_draw
        for expr in eachline(joinpath(@__DIR__,"library.txt"))
            x = Core.eval(Main, Meta.parse(expr))
            println(io, expr, '\t', observation(x))
        end
    end
    for line in eachline(joinpath(@__DIR__, "recipes.tsv"))
        _, expr = split(line, '\t')
        x = Core.eval(Main, Meta.parse(expr))
        println(io, expr, '\t', observation(x))
    end
    if fresh_draw && get(ENV, "WIDER", "") == "1"
        for expr in eachline(joinpath(@__DIR__, "wider.txt"))
            x = Core.eval(Main, Meta.parse(expr))
            println(io, expr, '\t', observation(x))
        end
    end
end

# Register the parent of each nominal constructor with its parameters
# left symbolic. Walking parents can itself discover other constructors.
function parents(io)
    done = Set{String}()
    while length(done) != length(heads)
        for name in sort!(collect(keys(heads)))
            name in done && continue
            push!(done, name)
            d = Base.unwrap_unionall(heads[name].name.wrapper)
            d isa DataType || error(name)
            args = TypeVar[v for v in d.parameters if v isa TypeVar]
            isempty(args) || @assert length(args) == length(d.parameters)
            println(io, name, '\t', isabstracttype(d), '\t', tree(d.super, args))
        end
    end
end
open(parents, joinpath(out, "parents.tsv"), "w")
