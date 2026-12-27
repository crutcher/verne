# Repeat the installed rc2 tests verbatim. Their module boundaries
# keep them separate. Check the intermediate world of the split export.
const test = readlines(joinpath(Sys.BINDIR, "../share/julia/test/rebinding.jl"))

function source(name)
    first = findfirst(==("module $name"), test)
    last = findnext(==("end"), test, first)
    join(test[first:last], "\n")
end

println("Julia ", VERSION)
for name in ("RebindingAmbiguousSource", "ExportSeveralNames", "ReimportSource")
    Base.include_string(Module(:Run), source(name))
    println("Passed ", name)
end

# Run the exact definitions from ExportSeveralNames with the two possible
# orders of the same providers, making a read after each export.
function observe(m)
    u = Core.eval(m, :U)
    Core.eval(u, :(isdefined(@__MODULE__, :y) ? y : :undefined))
end

function split_export(reverse)
    m = Module(:Split)
    for name in ("M", "Z", "N", "U")
        row = match(Regex("module $name; .*?; end"), source("ExportSeveralNames")).match
        Base.include_string(m, reverse ? replace(row, "..N, ..M" => "..M, ..N") : row)
    end
    values = Any[observe(m)]
    for x in (:x, :y)
        Core.eval(Core.eval(m, :M), Expr(:export, x))
        push!(values, observe(m))
    end
    @assert values == [:undefined, 1, :undefined]
    println(reverse ? "M then N " : "N then M ", Tuple(values))
end
split_export(false)
split_export(true)

cd(@__DIR__) do
    # Keep the reference probe small and capped independently of AnTT.
    probe = abspath("../../../tools/shell/probe.sh")
    julia = joinpath(Sys.BINDIR, "julia")
    run(`timeout -k 2s 30s $probe taskset -c 17 nice -n 19 $julia -O1 --startup-file=no --threads=1 --depwarn=error bits.jl`)
    antt = "antt"
    run(`timeout -k 2s 95s $antt check -j 1 --process-memory 4GiB --no-cache src`)
end
