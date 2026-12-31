# Ask the running Julia which definition each probe reaches.
for (i, row) in enumerate(eachline(joinpath(@__DIR__, "probes.tsv")))
    name, args = split(row, '\t')[1:2]
    f = Core.eval(Main, Meta.parse("Base." * name))
    xs = Core.eval(Main, Meta.parse("(" * args * ",)"))
    m = which(f, typeof(xs))
    ts = join([t === Int ? "Int" : string(t) for t in typeof(xs).parameters], ",")
    println(join((i, m.name, basename(string(m.file)), m.line, ts), '\t'))
end
