# Reconstruct a call as data. Never eval text from the sample.
module Picking
include("draw.jl")
function ticket(i)
    fields = split(readlines(joinpath(@__DIR__, "lot.tsv"))[i], '\t')
    @assert length(fields) == 8
    f,args = readcall(Meta.parse(fields[3]))
    tt = Tuple{Core.Typeof(f), map(Core.Typeof,args)...}
    @assert string(tt) == fields[4]
    m, pc, mark = edge(tt)
    @assert key(m) == fields[5] && string(pc) == fields[6]
    @assert key(mark) == fields[7] && string(Int(mark.purity)) == fields[8]
    (; i, f, args, tt, m, pc, mark)
end
end
