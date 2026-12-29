Base.include(@__MODULE__, joinpath(@__DIR__, "grid.jl"))
function questions(id)
    id == "Reduced" && return grid()[26:26]
    id == "Listed" && return Type[Tuple{typeof(isodd), BigInt}, Tuple{typeof(isodd), Missing}]
    id in ("Sparse","Full") && return grid()
    deserialize(joinpath(id, "all.jls"))
end
function callee(tt)
    f = tt.parameters[1]
    f isa Core.TypeEgal ? f.T : f.instance
end
