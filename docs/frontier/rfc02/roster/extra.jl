# Separate check after seeing the draw. Keep every original query.
# For each overlap between halves, add the next available query
# from that same script using the original order.
include("pick.jl")
include("grid.jl")
function extend(ids)
    probes = Set(string.(grid()))
    seen = union(probes, Set(readlines("seen.txt")))
    for id in ids
        selected = deserialize(joinpath(id,"chosen.jls"))
        n = count(t -> string(t) in probes, selected)
        extra = n == 0 ? Type[] : pick(deserialize(joinpath(id,"pool.jls")), seen, n)
        @assert length(extra) == n
        serialize(joinpath(id, "all.jls"), [selected; extra])
    end
    @assert length(seen) == 200
end
extend(ARGS)
