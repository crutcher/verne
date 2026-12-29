using Serialization

function rank(t)
    s = string(t)
    v = 0xcbf29ce484222325
    for b in codeunits(s)
        v = (v ⊻ b) * 0x100000001b3
    end
    v, s
end

function pick(pool, previous, limit)
    chosen = Type[]
    for t in sort!(pool; by=rank)
        s = string(t)
        s in previous && continue
        push!(chosen, t)
        push!(previous, s)
        length(chosen) == limit && break
    end
    chosen
end

if abspath(PROGRAM_FILE) == @__FILE__
    seen, limit = ARGS
    chosen = pick(deserialize("pool.jls"), Set(readlines(seen)), parse(Int, limit))
    open(seen, "a") do io
        foreach(t -> println(io, t), chosen)
    end
    serialize("chosen.jls", chosen)
    println(length(chosen))
end
