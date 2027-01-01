# Included by export.jl. A trace suggests which inventories would be
# useful. It cannot tell us that a method is absent. Visit the ordinary
# table itself, including shadowed and possibly deleted entries.
#
# A non-type value can only fit a nominal slot through the name of its
# own declaration or of a supertype. Ignore parameters and correlations
# between slots. Any uncertainty must keep the method in the inventory.
function may_accept(@nospecialize(slot), names)
    slot isa DataType && return slot.name in names
    slot isa Union && return may_accept(slot.a, names) || may_accept(slot.b, names)
    slot isa UnionAll && return may_accept(slot.body, names)
    slot isa TypeVar && return (slot.lb !== Union{} || may_accept(slot.ub, names))
    slot isa Core.TypeofVararg && return !isdefined(slot, :T) || may_accept(slot.T, names)
    !(slot isa Union{Core.TypeEq,Core.TypeEgal} || slot === Union{})
end

function ancestors(@nospecialize(t))
    names = Core.TypeName[]
    while true
        push!(names, t.name)
        t === Any && return names
        t = supertype(t)
    end
end

# An old signature cannot name the new declaration. Its first chance
# of accepting this argument by name is at the parent. Check the arity
# before the argument, allowing every length of a trailing Vararg.
function could_apply(m, @nospecialize(f), heads, arity, parents)
    ps = Base.unwrap_unionall(m.sig).parameters
    isempty(ps) && return true
    may_accept(ps[1], heads) || return false
    # A callable struct can fix an integer parameter in the callee's
    # own invariant slot. Different constants cannot name this instance.
    slot = Base.unwrap_unionall(ps[1])
    if slot isa DataType && slot.name === f.name
        for (p, actual) in zip(slot.parameters, f.parameters)
            p isa Int && p !== actual && return false
        end
    end
    arity == 0 && return true
    if ps[end] isa Core.TypeofVararg
        arity + 1 >= length(ps) - 1 || return false
    else
        arity + 1 == length(ps) || return false
    end
    length(ps) == 1 || may_accept(ps[2], parents)
end

# `methods(f)` and the text of a MethodError ask for every method of a function.
whole_query(tt) = tt isa DataType && tt <: Tuple && length(tt.parameters) == 2 && tt.parameters[2] === Vararg{Any} &&
    tt.parameters[1] isa DataType && isconcretetype(tt.parameters[1]) && !is_new(tt.parameters[1])

# They go into the image without their code: the query reads their signatures.
function all_of(@nospecialize(f))
    heads, found = ancestors(f), Method[]
    Base.visit(Core.methodtable) do m
        is_old(m) && could_apply(m, f, heads, 0, Core.TypeName[]) && push!(found, m)
    end
    found
end

# The order of Julia's own answer.
in_order(@nospecialize(f)) = Method[m.method for m in Base._methods_by_ftype(Tuple{f,Vararg{Any}}, -1, WORLD[]) if is_old(m.method)]

function inventories(calls, methods)
    domains = Set{Tuple{DataType,Int,Any}}()
    for tt in calls
        tt isa DataType && tt <: Tuple && length(tt.parameters) >= 2 || continue
        f, x = tt.parameters[1], tt.parameters[2]
        f isa DataType && isconcretetype(f) && !(f <: Core.AnyType || f <: Tuple || is_new(f)) || continue
        if x isa DataType && isempty(x.parameters) && isconcretetype(x) && is_new(x)
            tt.parameters[end] isa Core.TypeofVararg && continue
            p = supertype(x)
            (p === Function || p === Any) && push!(domains, (f, length(tt.parameters)-1, p))
        elseif x isa Core.TypeofVararg && length(tt.parameters) == 2
            push!(domains, (f, 0, Union{}))
        end
    end
    entries = Any[]
    isempty(domains) && return entries
    exported = IdDict(r.method => r.object for r in methods if r.method.module !== K.Recorded)
    old = Method[]
    Base.visit(Core.methodtable) do m
        is_old(m) && push!(old, m)
    end
    for (f, n, p) in sort!(collect(domains); by=string)
        heads = ancestors(f)
        parents = n == 0 ? Core.TypeName[] : ancestors(p)
        possible = filter(m -> could_apply(m, f, heads, n, parents), old)
        # Listing a signature failed, a method was deleted, or the trace
        # never saw it. In all three cases omit the certificate.
        all(m -> haskey(exported, m), possible) || continue
        if n == 0
            listed = in_order(f)
            Set(listed) == Set(possible) && length(listed) == length(possible) || continue
            possible = listed
        end
        refs = [exported[m] for m in possible]
        n == 0 || sort!(unique!(refs))
        push!(entries, (ty(f), n, ty(p), refs))
    end
    entries
end

function inventory_event(entries, first; aliases=false)
    # The alias directory needs the first fresh type number even without any certified calls.
    isempty(entries) && return aliases ? [("inventory $first []", "initial type count")] : Tuple{String,String}[]
    items = map(entries) do (f, n, p, refs)
        rs = isempty(refs) ? "[]" : "[ " * join(("start $i" for i in refs), ", ") * " ]"
        "($(whole(f)), $n, $(whole(p)), $rs)"
    end
    [("inventory $first [ " * join(items, ",\n    ") * " ]", "complete families of calls")]
end
