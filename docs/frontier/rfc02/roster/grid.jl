const families = (Vector{Int}, Vector{Bool}, Vector{Float64}, Matrix{Int},
    Array{String,3}, BitVector, UnitRange{Int}, StepRange{Int,Int},
    Base.OneTo{Int}, LinRange{Float64,Int})
const instances = ("[1]", "[true]", "[1.0]", "Int[1;;]",
    "Array{String,3}(undef,1,1,1)", "BitVector(undef,1)", "1:2", "1:2:4",
    "Base.OneTo(2)", "LinRange(1.,2.,3)")
const functions = (eltype, ndims, IndexStyle, Base.IteratorSize, Base.IteratorEltype,
    length, size, axes, firstindex, lastindex)

grid() = Type[Tuple{Core.Typeof(f),i <= 5 ? Core.Typeof(t) : t}
              for (i,f) in enumerate(functions) for t in families]

if abspath(PROGRAM_FILE) == @__FILE__
    for (t, exp) in zip(families, instances)
        @assert typeof(eval(Meta.parse(exp))) === t
    end
    for id in ("Sparse","Full")
        mkpath(id)
        open(joinpath(id,id*".jl"), "w") do io
            for (i,f) in enumerate(functions), (j,t) in enumerate(families)
                id == "Sparse" && j > 1 && continue
                arg = i <= 5 ? string(t) : instances[j]
                n = lpad(10*(i-1)+j,3,'0')
                println(io, "t$n() = (Base.", nameof(f), "(", arg, "); true)")
            end
            println(io, "t999() = (", join(families, ", "), ") isa Tuple")
        end
    end
end
