# Run before comparing any answers. Nothing here tests signature inclusion.
const state = Ref(UInt32(29122026))
function shuffle_indices!(items)
    for i in length(items):-1:2
        z = state[]
        z ⊻= z << 13
        z ⊻= z >> 17
        z ⊻= z << 5
        state[] = z
        j = 1 + Int(z % UInt32(i))
        items[i], items[j] = items[j], items[i]
    end
    items
end

function candidates(ms, mod)
    indices = findall(m -> m.module === mod, ms)
    pairs = Tuple{Int,Int}[]
    for i in indices, j in indices
        i >= j && continue
        a, b = ms[i], ms[j]
        lo = max(a.nargs - a.isva, b.nargs - b.isva)
        (a.isva || lo <= a.nargs) && (b.isva || lo <= b.nargs) && push!(pairs, (i,j))
    end
    length(indices), pairs
end

include("libraries.jl")
# Exclude both earlier samples, even though there are no comparisons
# here against the first one.
old = Set(split(line, '\t')[2] for file in ("sample.tsv","second.tsv")
          for line in eachline(joinpath(@__DIR__,file)))

function take25(modules)
    data = Dict{String,Tuple{Vector{Method},Vector{Tuple{Int,Int}}}}()
    for mod in modules, s in names(mod, all=true, imported=false)
        name = String(s)
        (occursin('#', name) || startswith(name, "@")) && continue
        (!isdefined(mod,s) || Base.isdeprecated(mod,s)) && continue
        mod === Base && name in old && continue
        f = getglobal(mod,s)
        f isa Function && nameof(f) === s && parentmodule(f) === mod || continue
        ms = collect(methods(f))
        _, ps = candidates(ms,mod)
        isempty(ps) || (data[string(mod,"/",s)] = (ms,ps))
    end
    n = 0
    for name in shuffle_indices!(sort!(collect(keys(data))))
        n == 25 && break
        ms, ps = data[name]
        for (i,j) in Iterators.take(shuffle_indices!(ps),64)
            if n >= 10 && typeintersect(ms[i].sig,ms[j].sig) === Union{}
                continue
            end
            println(n < 10 ? "arity" : "overlap", '\t', name, '\t', i, '\t', j)
            n += 1
            break
        end
    end
    println(stderr,"eligible=",length(data)," pairs=",n)
    @assert n == 25
end
take25((Base,))
take25(libraries)
