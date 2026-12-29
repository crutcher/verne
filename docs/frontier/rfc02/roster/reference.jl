# Run in a fresh Julia with no exporter or program loaded. Only the
# chosen tuples enter this part of the experiment.
using Serialization
include("questions.jl")

function reference(tt, f, table)
    @assert Core.Typeof(f) === tt.parameters[1]
    @assert !Base.has_free_typevars(tt)
    matches = unique([m for m in table if tt <: m.sig])
    # The visitor also sees methods outside the current world. Check
    # that no such difference matters to the present query.
    @assert Set(matches) == Set(m for m in methods(f) if tt <: m.sig) tt
    winner = which(f, Tuple{tt.parameters[2:end]...})
    @assert winner in matches
    @assert all(m -> !Base.has_free_typevars(m.sig), matches)
    others = sort!(filter(!=(winner), matches); by=m -> string(m.sig))
    [winner.sig; [m.sig for m in others]]
end

function survey(ids)
    table = Method[]
    Base.visit(m -> push!(table, m), Core.methodtable)
    for id in ids
        queries = questions(id)
        answers = map(queries) do t
            reference(t, callee(t), table)
        end
        open(joinpath(id, "matches.tsv"), "w") do io
            for (i, (t, ss)) in enumerate(zip(queries, answers)), (j,s) in enumerate(ss)
                println(io, join((id, i, t, j, s), '\t'))
            end
        end
        serialize(joinpath(id, "reference.jls"), (queries, answers))
        println(id, " ", length(queries), " queries, ", sum(length, answers), " matches")
    end
end
survey(ARGS)
