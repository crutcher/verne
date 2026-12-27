# Compare tagged answers. Pass bit patterns so even typemin needs no parsing convention.
VERSION == v"1.14.0-rc1" || error("expected Julia 1.14.0-rc1")
op = getfield(Base, Symbol(first(ARGS)))
edges = parse.(UInt64, ARGS[2:end])
for x in edges, y in edges
    v = op(reinterpret(Int64, x), reinterpret(Int64, y))
    v isa Union{Bool,Int64} || error("unexpected type")
    bits = v isa Bool ? UInt64(v) : reinterpret(UInt64, v)
    println("edge ", x, " ", y, " ", Int(v isa Bool), " ", bits)
end
