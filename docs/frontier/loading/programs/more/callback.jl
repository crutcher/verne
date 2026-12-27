push!(Base.include_callbacks, (m, path) -> println(m === Main))
include("resources/payload.jl")
