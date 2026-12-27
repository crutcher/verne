# Resolve names in the earlier image independently of how Julia showed
# signatures there. Ask whether the exact new signature already existed.
function lookup(s)
    x = Main
    for part in split(s, '.')
        k = Symbol(part)
        x isa Module && isdefined(x,k) || return nothing
        x = getfield(x,k)
    end
    x
end
function earlier(file)
    for row in eachline(file)
        kind, id, sig = split(row, '\t')
        kind == "plain" || continue
        f = lookup(id)
        @assert f isa Function
        fields = split(chop(split(sig, "), "; limit=2)[2]), ", ")
        ts = lookup.(fields)
        unavailable = fields[findall(isnothing, ts)]
        if isempty(unavailable)
            @assert all(plain, ts)
            target = Tuple{typeof(f), ts...}
            @assert !any(m -> m.sig == target, methods(f))
            state = "absent row"
            answer = assess(f, Tuple{ts...})
        else
            state = "unresolved " * join(unique(unavailable), ",")
            answer = unknown(state)
        end
        println(join((VERSION, id, sig, state, values(answer)...), '\t'))
    end
end
