# For one new positional method, protect downstream winning signatures
# and any explicit (kind, concrete tuple type, caller) observations.
module Edit
include("forms.jl")
slots(t) = Any[t.parameters...]
args(m) = Tuple{m.sig.parameters[2:end]...}
head(f, t) = Tuple{typeof(f), t.parameters...}
function pick(rows)
    isempty(rows) && return :missing
    for r in rows
        all(s -> r <: s, rows) && return r
    end
    :ambiguous
end

# A comparison with a complete walk catches rows hidden by reflection.
function snapshot(f)
    f isa Function && !(f isa Core.Builtin) || return nothing
    found = Method[]
    family = Tuple{typeof(f), Vararg{Any}}
    mt = isdefined(Core, :methodtable) ? Core.methodtable : typeof(f).name.mt
    Base.visit(mt) do m
        typeintersect(m.sig, family) === Union{} || push!(found, m)
    end
    listed = collect(methods(f))
    length(found) == length(listed) && Set(found) == Set(listed) || return nothing
    found
end

# Build a direct child in each open slot. These are type arguments to
# reflection only. No instance or user constructor is needed.
function representative(r)
    q = slots(r)
    for (i,t) in enumerate(q)
        if isabstracttype(t)
            n = gensym(:Client)
            Core.eval(@__MODULE__, :(struct $n <: $t end))
            q[i] = Core.eval(@__MODULE__, n)
        end
    end
    Tuple{q...}
end

# Every matching signature has ordinary slots in this projection.
# Reinstall just those signatures on a fresh generic. Check Julia lookup
# on both sides. No body of the library or of a client is invoked.
function replay(q, rows, expected)
    name = gensym(:probe)
    f = Core.eval(@__MODULE__, :(function $name end))
    for row in unique(rows)
        ps = [:(::$t) for t in row.parameters]
        Core.eval(@__MODULE__, :($name($(ps...)) = nothing))
    end
    ok = Base.invokelatest(hasmethod, f, q)
    expected isa Symbol && return !ok
    ok && args(Base.invokelatest(which, f, q)) == expected
end
function observe(f, old, r, q, installed)
    full = head(f, q)
    hits = [m for m in old if full <: m.sig]
    for m in hits
        ordinary(m) && first(m.sig.parameters) == typeof(f) || return "nonplain match $(m.sig)"
    end
    rows = [args(m) for m in hits]
    after = [rows; r]
    a, b = pick(rows), pick(after)
    replay(q, rows, a) && replay(q, after, b) || return nothing
    present = installed ? b : a
    Base.invokelatest(hasmethod, f, q) == !(present isa Symbol) || return nothing
    if !(present isa Symbol)
        actual = Base.invokelatest(which, f, q)
        ordinary(actual) && args(actual) == present || return nothing
    end
    (rows, a, b)
end

# A witness is the intersection of the old matches, narrowed to an
# owned concrete leaf in one position. The unrestricted test skips this.
function candidate(r, q, rows, owned)
    m = Any[Any for _ in r.parameters]
    for s in rows, (i,t) in enumerate(s.parameters)
        t <: m[i] && (m[i] = t)
    end
    for i in (owned ? findall(isabstracttype, slots(r)) : [0])
        c = copy(m)
        i == 0 || (c[i] = q.parameters[i])
        w = Tuple{c...}
        w <: r || return w
    end
    nothing
end

function judge(r, q, rows, owned, complex)
    all(s -> r <: s, rows) || return ("?", "old match does not cover addition")
    slots_r = slots(r)
    owned && !any(isabstracttype, slots_r) && return ("safe", "closed")
    w = candidate(r, q, rows, owned)
    if w !== nothing
        prior = unique([rows; w])
        later = [prior; r]
        lost = pick(later)
        pick(prior) == w && lost != w && replay(q, prior, w) && replay(q, later, lost) ||
            return ("?", "witness disagrees with Julia")
        fmt(t) = "(" * join([isabstracttype(slots_r[j]) && u == q.parameters[j] ?
            "X$j" : string(u) for (j,u) in enumerate(t.parameters)], ",") * ")"
        return ("break", fmt(q) * " wins=" * fmt(w) * (lost === :ambiguous ? " -> ambiguity" : " -> new"))
    end
    complex && return ("?", "nonplain overlap")
    ("safe", "forced")
end

unknown(why) = (verdict="?", owned="?", everyone="?", probe="?", reason=why, unrestricted="-")
function check(f, r; omit=nothing, watch=[], table=snapshot(f))
    table === nothing && return unknown("inconsistent inventory")
    r isa DataType && r <: Tuple && 1 <= length(r.parameters) <= 4 &&
        all(plain, r.parameters) || return unknown("unsupported signature")
    new = head(f, r)
    omit === nothing || (omit in table && omit.sig == new) || return unknown("missing edit")
    old = filter(m -> m !== omit, table)
    any(m -> m.sig == new, old) && return unknown("replacement")
    q = representative(r)
    seen = observe(f, old, r, q, omit !== nothing)
    seen isa String && return unknown(seen)
    seen === nothing && return unknown("lookup disagreement")
    rows, a, b = seen
    b == r || return unknown("new row does not win at representative")
    complex = any(m -> !ordinary(m) && typeintersect(new, m.sig) !== Union{}, old)
    owned, why = judge(r, q, rows, true, complex)
    everyone, full = judge(r, q, rows, false, complex)
    probe = a isa Symbol ? string(a, " -> true") : "true -> true"
    verdict = owned
    for (kind, query, caller) in watch
        kind in (:applicable, :winner) && isconcretetype(query) && query <: Tuple &&
            all(plain, query.parameters) || return unknown("unsupported observation")
        query <: r || continue
        result = observe(f, old, r, query, omit !== nothing)
        result isa Tuple || return unknown("unchecked observation $caller")
        _, x, y = result
        value(t) = kind == :applicable ? !(t isa Symbol) : t
        if value(x) != value(y)
            verdict = "break"
            why = "$caller $kind $query $(value(x)) -> $(value(y))"
            break
        end
    end
    (verdict=verdict, owned=owned, everyone=everyone, probe=probe, reason=why, unrestricted=full)
end
end
