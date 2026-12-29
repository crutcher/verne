# Recount the published file without an exporter or proof checker.
lines = readlines(only(ARGS))
columns = Tuple(Symbol.(split(first(lines), '\t')))
rows = [NamedTuple{columns}(Tuple(split(line, '\t'))) for line in lines[2:end]]
group(r) = r.image in ("Sparse", "Full") ? r.image : "Scripts"
which_call(r) = (r.image, r.q)
hits = filter(r -> r.image != "Full", rows)
@assert length(unique(which_call.(hits))) == 200
@assert length(unique(r.query for r in hits)) == 197
@assert all(r -> r.missing == (r.held == r.listed == r.mandatory == "0" ? "1" : "0"),rows)
@assert all(r -> r.fit == "yes", rows)
@assert all(r -> r.guard in ("same","stop"), rows)
@assert all(r -> r.missing == "0" || (r.guard == "stop" && r.leaf == "0"), rows)
@assert [(r.q,r.query,r.rank,r.signature) for r in rows if r.image == "Sparse"] ==
        [(r.q,r.query,r.rank,r.signature) for r in rows if r.image == "Full"]
println("group\tcalls\tmatches\theld\tlisted\tdefeated\tmissing\twinners missing\taccepted\tstopped")
for g in ("Scripts","Sparse","Full")
    rs = filter(r -> group(r) == g,rows)
    qs = filter(r -> r.rank == "1",rs)
    @assert length(qs) == length(unique(r.query for r in rs)) == 100
    println(join((g, length(qs), length(rs), count(r -> r.held == "1",rs),
        count(r -> r.listed == "1" || r.mandatory == "1",rs),
        count(r -> r.defeated == "1",rs), count(r -> r.missing == "1",rs),
        count(r -> r.missing == "1",qs), count(r -> r.guard == "same",qs),
        count(r -> r.guard == "stop",qs)), '\t'))
end
stopped = filter(r -> r.rank == "1" && r.guard == "stop",hits)
for x in ("same","other","none")
    println(count(r -> r.raw == x,stopped), " stopped with raw choice ", x)
end

# The two halves share three signatures. For a second comparison,
# keep the grid and use three further script queries.
additional = joinpath(dirname(only(ARGS)), "additional.tsv")
extra = [NamedTuple{columns}(Tuple(split(line,'\t'))) for line in readlines(additional)[2:end]]
grid = Set(r.query for r in hits if r.image == "Sparse")
distinct = [filter(r -> r.image == "Sparse" || !(r.query in grid), hits); extra]
@assert length(unique(r.query for r in distinct)) == 200
@assert length(unique(which_call.(distinct))) == 200
@assert all(r -> r.guard == "same" && r.held == "1" && r.fit == "yes", extra)
println("With 200 distinct tuples, ",count(r -> r.missing == "1",distinct),
        " of ",length(distinct)," matches missing")
