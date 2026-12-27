# Draw only the inputs. Mirror the random grid of paths.jl, without
# installing a Julia method, predicting an answer or running a call.
include("given/generators/paths.jl")

function draw(seed)
    rng = Xoshiro(seed)
    tags = Any[1, true, nothing, 1.0, 'q']
    pool = ["S","T","Union{Bool,T}","Union{Int,S}","Union{Float64,S,T}",
            "Union{T,S}","Union{S,T}","Integer","Union{Nothing,T,S}"]
    rows = String[]
    seen = Set()
    for _ in 1:450
        n = rand(rng,3:5)
        pats = rand(rng,pool,n)
        all(v -> any(p -> occursin(v,p),pats), ["S","T"]) || continue
        bounds = shuffle(rng,[rand(rng,["T","T<:Integer","T<:Real"]),rand(rng,["S","S<:Real","S<:Integer"])])
        nested = rand(rng,Bool)
        nested && (pats = vcat(["Tuple{" * join(pats[1:2],",") * "}"],pats[3:end]))
        xs = unique(x -> map(typeof,x), [rand(rng,tags,n) for _ in 1:54])
        key = (Tuple(pats),Tuple(bounds))
        key in seen && continue
        push!(seen,key)
        args = join(["x$i::$p" for (i,p) in enumerate(pats)], ",")
        names = first.(split.(bounds, r"[<>]:"))
        head = "p($args) where {" * join(bounds,",") * "} = (" * join(names,",") * ")"
        for x in xs
            values = nested ? (Tuple(x[1:2]),x[3:end]...) : x
            push!(rows,head * "; println(p(" * join(literal.(values), ",") * "))")
        end
    end
    rows
end

fresh = setdiff(draw(3053), draw(1485), draw(1503))
shuffle!(Xoshiro(20261227), fresh)
open(joinpath(@__DIR__, "heldout.txt"), "w") do io
    foreach(row -> println(io,row), fresh[1:5000])
end
