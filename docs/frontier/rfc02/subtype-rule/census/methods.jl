# Run with JULIA_LOAD_PATH=@stdlib. Read ordinary method definitions,
# including internal functions, constructors, keyword methods and extensions.
const libraries = sort(readdir(Sys.STDLIB))
for name in libraries
    Base.require(Main, Symbol(name))
end
const snapshot = Base.get_world_counter()

include("count.jl")

function report()
    rows = Base.IdSet{Method}()
    Base.visit(Core.methodtable) do m
        m.primary_world <= snapshot && push!(rows,m)
    end
    groups = Dict{String,Tuple{Int,Vector{Int},Vector{Int}}}()
    owners = Set{Module}()
    details = String[]
    for m in rows
        root = Base.moduleroot(m.module)
        root === Main && continue
        push!(owners,root)
        group = root === Base ? "Base" :
                root === Core ? "Core" : string(root) == "Compiler" ? "Compiler" : "stdlib"
        c = count_method(m.sig)
        n, nm, nv = get(groups,group,(0,zeros(Int,7),zeros(Int,7)))
        groups[group] = n+1, nm .+ (c .> 0), nv .+ c
        if c[3] > 0
            push!(details,join((group,m.module,m.name,basename(string(m.file)),m.line,
                               join(c,","),sprint(show,m.sig)),"\t"))
        end
    end
    extra = sort!(string.(filter(x->!(string(x) in libraries),collect(owners))))
    println("loaded ",length(libraries)," libraries, other roots ",join(extra,", "))
    println("group\ttotal\tunit\tbound\trepeat\tlower\tmentions2\tslots2\tpinned2\tfree2")
    for k in sort!(collect(keys(groups)))
        n, nm, nv = groups[k]
        for (unit,c) in (("methods",nm),("variables",nv))
            println(join((k,n,unit,c...),"\t"))
        end
    end
    foreach(println,sort!(details))
end
report()
