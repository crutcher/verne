# See DRAW.md. The arguments are the seed, and the older lots, whose names stay out of the hat.
using Random
@assert VERSION == v"1.14.0-rc1"
const V = Vector{Int64}
const I = Int64
const P = Union{I,UInt64,Bool,V,Nothing}
const files = split("array.jl abstractarray.jl essentials.jl multidimensional.jl indices.jl abstractarraymath.jl reducedim.jl reduce.jl arraymath.jl")
const old = Set(split(split(line,'\t')[2], '(')[1] for path in ARGS[2:end] for line in eachline(path) if !startswith(line,"#"))
function pool(skip, broad)
    rows = []
    for n in sort!(names(Base), by=string)
        s = string(n)
        (s in skip || startswith(s,"@")) && continue
        Base.isexported(Base,n) && isdefined(Base,n) || continue
        f = getglobal(Base,n)
        f isa Function && !(f isa Core.Builtin) && nameof(f) == n || continue
        for (key,ts) in zip(("V","VI","VV","IV","VII"), ((V,), (V,I), (V,V), (I,V), (V,I,I)))
            m = try which(f,Tuple{ts...}) catch; continue end
            file = basename(string(m.file))
            broad || file in files || continue
            r = try Base.return_types(f, Tuple{ts...}) catch; continue end
            length(r)==1 && isconcretetype(r[1]) || continue
            (r[1] <: P || (r[1] <: Tuple{Vararg{P}} && r[1] !== Tuple{})) || continue
            push!(rows,(s,key,r[1],"$file:$(m.line)"))
            break
        end
    end
    rows
end
rng = Xoshiro(parse(Int,ARGS[1]))
rows = shuffle!(rng,pool(old,false))
println("# narrow ",length(rows))
if length(rows)<20
    extra = shuffle!(rng,pool(union(old,first.(rows)),true))
    println("# additional ",length(extra))
    append!(rows,extra)
end
for (i,row) in enumerate(rows[1:20])
    println(i,'\t',join(row,'\t'))
end
