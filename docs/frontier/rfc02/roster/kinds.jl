# A separate survey of getproperty on open type objects. Visit each
# successive body, including any inner body that still binds variables.
function calls()
    groups = Dict{Type,Set{Type}}()
    for mod in (Core, Base), n in names(mod; all=true)
        isdefined(mod,n) && !Base.isdeprecated(mod,n) || continue
        x = getglobal(mod,n)
        x isa Type || continue
        while x isa UnionAll
            x = x.body
            Base.has_free_typevars(x) || continue
            q = Tuple{typeof(getproperty), Core.Typeof(x), Symbol}
            push!(get!(groups, typeof(x), Set{Type}()), q)
        end
    end
    groups
end

# Widening to all of Type changes an observable result. Keep this
# control outside the counts, which concern signatures and winners.
function field(x, v)
    @assert getproperty(x,:parameters)[1] === v
    err = try
        invoke(getproperty, Tuple{Type,Symbol}, x, :parameters)
    catch e
        e
    end
    @assert err isa FieldError
end
field(Core.Type.body, Core.Type.var)
field(Core.TypeEgal{Int}, Int)

function survey(groups)
    methods_seen = Method[]
    Base.visit(m -> push!(methods_seen,m), Core.methodtable)
    unique!(methods_seen)
    matches(q) = Set(m for m in methods_seen if q <: m.sig)
    partial(q) = Set(m for m in methods_seen if !(q <: m.sig) &&
                     typeintersect(q, m.sig) !== Union{})
    winner(q) = which(getproperty,Tuple{q.parameters[2], Symbol})
    broad = Tuple{typeof(getproperty), Type, Symbol}
    alltypes = matches(broad)
    fallback = winner(broad)
    @assert Set(m.sig for m in partial(broad)) ==
        Set(Tuple{typeof(getproperty), t, Symbol} for t in (Core.TypeEq, Core.TypeEgal))
    println("kind\tqueries\twhole\tpartial\tdifferent_from_kind\tdifferent_from_Type")
    for t in sort!(collect(keys(groups)); by=string)
        kind = Tuple{typeof(getproperty), t, Symbol}
        whole = matches(kind)
        exceptions = partial(kind)
        w = winner(kind)
        changed = lost = 0
        for q in groups[t]
            @assert q <: kind <: broad
            exact = matches(q)
            actual = winner(q)
            @assert actual in exact
            changed += exact != whole || actual !== w
            @assert (exact != alltypes) == (actual !== fallback)
            lost += exact != alltypes
        end
        @assert isempty(exceptions) && changed == 0
        println(join((t, length(groups[t]), length(whole), length(exceptions), changed, lost), '\t'))
    end
end
survey(calls())
