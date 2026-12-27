# Make numbered probes from the argument types. The result of the call
# can be an object, so return a comparable scalar to the batch exporter.
const samples = Dict(
    "Int64" => ["0", "1", "-1", "2", "3", "-2"],
    "Bool" => ["false", "true"],
    "UInt64" => ["UInt64(0)", "UInt64(1)", "UInt64(2)", "UInt64(3)"],
    "Char" => ["'0'", "'A'", "'g'", "'λ'", "'\\xff'", "' '"],
    "Vector{Int64}" => ["Int[]", "[1]", "[1,2]", "[0,-1]", "[3,1,2]", "[2,2]"])
for row in eachline(get(ARGS, 2, joinpath(@__DIR__, "lot.txt")))
    startswith(row, "#") && continue
    rank, call, _, where_, _ = split(row, '\t')
    name, args = split(chop(call), "(::")
    types = split(args, ", ::")
    f = getglobal(Base, Symbol(name))
    ts = map(t -> t == "Vector{Int64}" ? Vector{Int64} : getglobal(Base, Symbol(t)), types)
    m = which(f, Tuple{ts...})
    @assert string(basename(string(m.file)), ":", m.line) == where_
    println(rank, '\t', m.name)
    dir = joinpath(ARGS[1], rank)
    mkdir(dir)
    open(joinpath(dir, "probe.jl"), "w") do io
        for i in 1:6
            xs = [samples[t][mod1(i, length(samples[t]))] for t in types]
            println(io, "t00", i, "() = (Base.:(", name, ")(", join(xs, ", "), "); 0)")
        end
    end
end
