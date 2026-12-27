# Run before comparing any answers. Nothing here tests signature inclusion.
const state = Ref(UInt32(27122027))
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

function candidates(ms)
    indices = findall(m -> m.module === Base, ms)
    pairs = Tuple{Int,Int}[]
    for i in indices, j in indices
        i >= j && continue
        a, b = ms[i], ms[j]
        lo = max(a.nargs - a.isva, b.nargs - b.isva)
        (a.isva || lo <= a.nargs) && (b.isva || lo <= b.nargs) && push!(pairs, (i,j))
    end
    length(indices), pairs
end

function draw(offset)
    data = Dict{String,Tuple{Vector{Method},Vector{Tuple{Int,Int}}}}()
    functions = signatures = paired = 0
    for s in names(Base, all=true, imported=false)
        name = String(s)
        (occursin('#', name) || startswith(name, "@")) && continue
        (!isdefined(Base, s) || Base.isdeprecated(Base, s)) && continue
        f = getglobal(Base, s)
        f isa Function && nameof(f) === s && parentmodule(f) === Base || continue
        ms = collect(methods(f))
        count, ps = candidates(ms)
        functions += 1
        signatures += count
        paired += length(ps)
        isempty(ps) || (data[name] = (ms, ps))
    end
    println(stderr, "functions=$functions signatures=$signatures compatible_pairs=$paired eligible=", length(data))
    used = visited = tested = 0
    for name in shuffle_indices!(sort!(collect(keys(data))))
        used == 120 + offset && break
        visited += 1
        ms, ps = data[name]
        for (i,j) in Iterators.take(shuffle_indices!(ps), 64)
            if used % 120 >= 40
                tested += 1
                typeintersect(ms[i].sig, ms[j].sig) === Union{} && continue
            end
            if used >= offset
                println(used % 120 < 40 ? "arity" : "overlap", '\t', name, '\t', i, '\t', j)
            end
            used += 1
            break
        end
    end
    println(stderr, "visited=$visited intersections=$tested drawn=$used")
end
draw(ARGS == ["second"] ? 120 : 0)
