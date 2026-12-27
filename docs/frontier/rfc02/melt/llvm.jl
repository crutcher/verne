# Get the optimised Julia code for the same dispatch as each successful
# graph. Read these dumps to check the loops, including early exits.
include("vectors.jl")
using InteractiveUtils
module Previous
include("../unknown-inputs/programs.jl")
end
function llvm(dir)
    for (id,f) in (("P11",Previous.fill_with!),("P49",Base._fill!))
        open(joinpath(dir,id*".ll"),"w") do io
            code_llvm(io,f,Tuple{Vector{Int},Int}; optimize=true,debuginfo=:none)
        end
    end
    variants = VectorCalls.candidates()
    for row in eachline(stdin)
        id, source, name, args = split(row,'\t')
        ks = Tuple(Symbol.(split(args,',')))
        r = only(r for r in variants if r.ks == ks && string(r.m.name) == name &&
                 string(r.m.file,":",r.m.line) == source)
        tt = Tuple{map(k -> Core.Typeof(VectorCalls.arguments(k)), ks)...}
        @assert which(r.f,tt) === r.m
        open(joinpath(dir, id*".ll"),"w") do io
            code_llvm(io,r.f,tt; optimize=true,debuginfo=:none)
        end
    end
end
llvm(ARGS[1])
