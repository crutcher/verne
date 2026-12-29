# Included in Export. Group by the outer declaration. A type object has
# two ways to match, as a value of its kind or through Type{...}.
slot(m, i) = begin
    ps = Base.unwrap_unionall(m.sig).parameters
    isempty(ps) ? Any : ps[min(i, length(ps))]
end

function accepts_length(m, n)
    ps = Base.unwrap_unionall(m.sig).parameters
    isempty(ps) || (ps[end] isa Core.TypeofVararg ? n >= length(ps) - 1 : n == length(ps))
end

function possible(@nospecialize(s), @nospecialize(x))
    s isa UnionAll && return possible(s.body, x)
    s isa Union && return possible(s.a, x) || possible(s.b, x)
    s isa TypeVar && return (s.lb !== Union{} || possible(s.ub, x))
    s isa Core.TypeofVararg && return !isdefined(s, :T) || possible(s.T, x)
    # A UnionAll value admits every singleton constraint until checked.
    # Test only ordinary nominal requirements against its kind.
    x === :binder && return s isa Union{Core.TypeEq,Core.TypeEgal} || may_accept(s, ancestors(UnionAll))
    if x isa Union{Core.TypeEq,Core.TypeEgal,NamedTuple}
        if s isa Union{Core.TypeEq,Core.TypeEgal}
            a, b = first_old(Base.unwrap_unionall(x.T)), s.T
            if a isa DataType
                b === Union{} && return false
                b isa TypeVar && return (b.lb !== Union{} || a <: Core.AnyType || may_accept(b.ub, ancestors(a)))
                b = Base.unwrap_unionall(b)
                b isa DataType && return a.name === b.name
            end
            return true
        end
        return may_accept(s, ancestors(typeof(x.T)))
    end
    x = first_old(x)
    x isa DataType && !(x <: Core.AnyType) || return true
    may_accept(s, ancestors(x))
end

include("live.jl")

# Keep the kind separate. A child of an old parametric type need not
# have any parameters itself. Only the declaration and its ancestors
# are used by the filter, never the child's parameters.
function first_old(@nospecialize(a))
    while a isa DataType &&
            of_programs(a.name.module) && !(a.name in OLD_TYPES)
        a = supertype(a)
    end
    a
end

# The toy calls this proxy to read the compiler's recorded answer. It
# must represent a particular method, not shadow the entire generic.
const SOURCE = typeof(Core.Compiler.return_type)
const PROXY = typeof(K.Recorded.return_type)
const BRIDGE = Tuple{SOURCE, Any, DataType}
function original(@nospecialize(tt))
    p = tt.parameters
    !isempty(p) && p[1] === PROXY ? Tuple{SOURCE, p[2:end]...} : tt
end

# The same numbers as Rivals.key. Do not add declarations for new
# program types. Unknown slots (zero) never eliminate a method.
# Core.Typeof on an open body can give TypeEq. Its head can guide
# lookup too. No such open tuple may serve as point evidence.
function slotkey(@nospecialize(x))
    a = x isa Union{Core.TypeEq,Core.TypeEgal} ? Base.unwrap_unionall(x.T) : x
    a = first_old(a)
    a isa DataType || return 0
    3 * number(a.name) + (x isa DataType ? 1 : x.T isa DataType ? 2 : 3)
end

function divide(xs)
    isempty(xs) && return app("Rv.absent")
    length(xs) == 1 && return app("Rv.take", xs[1]...)
    i = length(xs) ÷ 2
    app("Rv.fork", first(xs[i+1]), divide(xs[1:i]), divide(xs[i+1:end]))
end

# Only use unrestricted residuals for simple, fixed signatures.
# This includes Tuple{} with no elements or length variables.
# All other nonempty leaves need a second test against the old table.
flat(m) = m.sig isa DataType && all(p -> p === Any ||
    (p isa DataType && isempty(p.parameters) && isconcretetype(p) &&
     !(p <: Core.AnyType)), m.sig.parameters)

# A matching invariant parameter must have the same nominal head.
# A closed upper bound must admit it. For Type{<:B}, look inside B.
function admits_part(m, i, object, a, j, p)
    s = Base.unwrap_unionall(slot(m, i))
    if object
        s isa Core.TypeEq && s.T isa TypeVar && s.T.lb === Union{} || return true
        s = Base.unwrap_unionall(s.T.ub)
    end
    s isa DataType && s.name === a.name && j <= length(s.parameters) || return true
    b = s.parameters[j]
    b isa TypeVar && return b.lb !== Union{} || Base.has_free_typevars(b.ub) || p <: b.ub
    !(b isa DataType) || p.name === b.name
end

# One unnamed closure need not hide a known argument elsewhere.
# The full list is always checked. Only reduce the extra obligations
# when the checker sees the same part, including its declaration.
function focus(ms, ts, sigs, pts)
    ps = first(ts).parameters
    function smaller(i, k, j, part, rest)
        narrow = Any[ty(m.sig) for m in rest]
        app("Rv.focus", i-1, k, j, ty(part), sigs, pts, narrow)
    end
    for i in 2:length(ps)
        x = ps[i]
        object = x isa Core.TypeEgal
        if object && !is_new(x) && !Base.has_free_typevars(x)
            rest = filter(ms) do m
                s = slot(m, i)
                s isa Core.TypeofVararg || x <: Base.rewrap_unionall(s, m.sig)
            end
            length(rest) < length(ms) && return smaller(i, 0, 0, x, rest)
        end
        a = object ? x.T : x
        a isa DataType && a.name !== Tuple.name && first_old(a) === a && is_new(a) || continue
        for (j, p) in enumerate(a.parameters)
            p isa DataType && isconcretetype(p) && !is_new(p) || continue
            rest = filter(m -> admits_part(m, i, object, a, j, p), ms)
            length(rest) < length(ms) && return smaller(i, slotkey(x), j, p, rest)
        end
    end
    app("Rv.reserve", sigs, pts)
end

function leaf(ms, ts)
    try
        sigs = Any[ty(m.sig) for m in ms]
        all(flat, ms) && return app("Rv.check", sigs)
        pts = Any[(ty(t), Any[ty(m.sig) for m in ms if t <: m.sig]) for t in ts if !is_new(t) && !Base.has_free_typevars(t)]
        any(is_new, ts) && return focus(ms, ts, sigs, pts)
        isempty(pts) ? app("Rv.absent") : app("Rv.points", sigs, pts)
    catch e
        e isa NoPlace || rethrow()
        println(stderr, "no leaf: ", e.what)
        app("Rv.absent")
    end
end

# Each step either narrows the domain or writes all remaining rivals.
# A leaf immediately after the callee covers every arity and argument.
function branches(ts, ms, i)
    (isempty(ms) || i > length(first(ts).parameters) ||
        (i == 1 && length(ms) <= 2 && all(flat, ms))) && return leaf(ms, ts)
    parts = Dict{Int,Vector{Any}}()
    for t in ts
        k = i == 1 ? length(t.parameters)-1 : slotkey(t.parameters[i])
        push!(get!(() -> Any[], parts, k), t)
    end
    xs = map(sort!(collect(keys(parts)))) do k
        group = parts[k]
        rest = if i == 1
            filter(m -> accepts_length(m, k+1), ms)
        else
            x = first(group).parameters[i]
            k == 0 ? ms : filter(m -> possible(slot(m, i), x), ms)
        end
        branch = branches(group, rest, i+1)
        if k == 0 && i > 1
            # No declaration key for a binder over a union. Split only
            # for a complete exclusion. Keep the full path otherwise.
            if !isempty(rest) && !any(m -> possible(slot(m, i), :binder), rest)
                branch = app("Rv.binder", i-1, app("Rv.check", Any[]), branch)
            end
        end
        (k, branch)
    end
    # Looking up a free body can give the toy a kind where the
    # definition sees the type object. Try the DataType body of
    # every observed UnionAll too, but only close an empty branch.
    if i > 1
        for k in keys(parts)
            k > 0 && k % 3 == 0 && !haskey(parts, k-1) || continue
            x = first(parts[k]).parameters[i]
            body = (; T = Base.unwrap_unionall(x.T))
            any(m -> possible(slot(m, i), body), ms) || push!(xs, (k-1, app("Rv.check", Any[])))
        end
        sort!(xs; by=first)
    end
    divide(xs)
end

# The callee filter only needs to scan method heads on the callee's
# parent chain plus every non-nominal head. Keep the latter even for
# closures. A broad kind may be asked about every constructor.
function indexed(old)
    groups = IdDict{Any,Vector{Method}}()
    for m in old
        s = Base.unwrap_unionall(slot(m,1))
        push!(get!(() -> Method[], groups, s isa DataType ? s.name : nothing), m)
    end
    function family(@nospecialize(f))
        a = f isa Union{Core.TypeEq,Core.TypeEgal} ? typeof(f.T) : first_old(f)
        a isa DataType || return old
        candidates = copy(get(groups,nothing,Method[]))
        for n in ancestors(a)
            append!(candidates, get(groups,n,Method[]))
        end
        filter(m -> possible(slot(m,1), f), candidates)
    end
end

# The audit is independent of the head filter. It checks the entire
# live table for applicable signatures, even those shadowed at lookup.
function census(programs, calls, held, old, family)
    roles = Dict{Method,Int}()
    ids(ms) = join((get!(() -> length(roles)+1, roles, m) for m in ms), ",")
    folder = ENV["AUDIT"]
    audit_open(folder,programs,old,held)
    hits = Dict{Any,Int}()
    labels = IdDict{Any,String}(t => string(t) for t in calls)
    open(joinpath(folder,"programs.tsv"), "w") do io
        println(io, "program\ttuple")
        for p in programs
            for t in get(asked_calls,p,Base.IdSet{Any}())
                tt = original(t)
                hits[tt] = get(hits,tt,0)+1
                println(io, nameof(p.f), '\t', labels[tt])
            end
        end
    end
    groups = IdDict{Any,Vector{Method}}()
    open(joinpath(folder, "calls.tsv"), "w") do io
        println(io, "tuple\told\tomitted\tby_arity\tresidual\tfit\tchoice\tmissing\tleft\tmatch\tprograms\twinner\tapplicable")
        for tt in calls
            ps = tt.parameters
            f = ps[1]
            broad = get!(() -> family(f), groups, f)
            omitted = filter(m -> !(m in held), broad)
            arity = filter(m -> accepts_length(m, length(ps)), omitted)
            rest = filter(m -> all(i -> slotkey(ps[i]) == 0 || possible(slot(m,i), ps[i]), 2:length(ps)), arity)
            actual = filter(m -> tt <: m.sig, old)
            fits = filter(m -> !(m in held), actual)
            issubset(fits,rest) || error("excluded $tt $(setdiff(fits,rest))")
            r = K.choose(tt, WORLD[])
            result = r === nothing ? (isempty(actual) ? "none" : "no unique") : r.method in held ? "held" : "absent"
            winner = r === nothing ? "" : ids([r.method])
            println(io, join((labels[tt], length(broad), length(omitted), length(arity), length(rest), length(fits), result,
                ids(omitted), ids(rest), ids(fits), get(hits,tt,0), winner, length(actual)), '\t'))
        end
    end
    open(joinpath(folder,"methods.tsv"), "w") do io
        println(io, "id\tfile\tline\tsignature")
        for (m, i) in sort!(collect(roles); by=last)
            println(io, join((i,basename(string(m.file)),m.line,m.sig),'\t'))
        end
    end
end

const asked_calls = IdDict{Any,Base.IdSet{Any}}()

# A constructor with a known identity can be checked even when its
# arguments contain new closures. Require the checker to see this exact
# callee. Bind all variables around the first slot before testing it.
function constructors(group, ms, broad)
    tree = broad
    fs = unique(t.parameters[1] for t in group if is_new(t) || slotkey(t.parameters[1]) == 0)
    for f in fs
        f isa Core.TypeEgal && !is_new(f) && !Base.has_free_typevars(f) || continue
        subset = filter(t -> t.parameters[1] === f, group)
        rest = filter(ms) do m
            s = slot(m,1)
            s isa Core.TypeofVararg || f <: Base.rewrap_unionall(s, m.sig)
        end
        tree = app("Rv.pin", ty(f), branches(subset, rest, 1), tree)
    end
    tree
end

function exclusions(programs, calls, methods, without)
    old = live_methods()
    # A signature can name an old declaration without a global binding.
    # Never look past that declaration to a more general ancestor.
    for m in old
        type_names(tn -> push!(OLD_TYPES, tn), m.sig)
    end
    family = indexed(old)
    held = Base.IdSet{Method}(r.method for r in methods)
    if any(m -> m.module === K.Recorded && m.name === :return_type, held)
        real = only(filter(m -> m.sig === BRIDGE, old))
        real.module === Core.Compiler || error("not the standard compiler method")
        push!(held, real)
    end
    filter!(t -> !any(m -> t <: m.sig, old), without)
    ts = by_text(unique(original(t) for t in calls if t isa DataType && !isempty(t.parameters)))
    haskey(ENV, "AUDIT") && census(programs,ts,held,old,family)
    for p in programs, t in get(open_calls, p, Base.IdSet{Any}())
        t isa DataType && !isempty(t.parameters) && push!(ts, original(t))
    end
    groups = Dict{Int,Vector{Any}}()
    for t in ts
        k = slotkey(t.parameters[1])
        push!(get!(() -> Any[], groups, k), t)
    end
    divide(map(sort!(collect(keys(groups)))) do k
        group = groups[k]
        if k == 0
            (k, constructors(group, filter(m -> !(m in held), old), app("Rv.absent")))
        else
            ms = filter(m -> !(m in held), family(first(group).parameters[1]))
            (k, constructors(group, ms, branches(group, ms, 1)))
        end
    end)
end

function write_index(io, tree)
    # Break at forks so the paths are visible in the generated text.
    println(io, "\nabbrev pub exclusions : Rv.Index\nexclusions = ",
        replace(whole(tree), " (Rv.fork " => "\n  (Rv.fork "))
end

# Keep free variables out of point evidence. Check all the questions
# whose tuple had to be broadened for that index, before broadening.
const open_calls = IdDict{Any,Base.IdSet{Any}}()
function audit_open(folder, programs, old, held)
    open(joinpath(folder,"open.tsv"), "w") do io
        println(io,"program\tquery\tapplicable\tomitted_matches\tchoice\tomitted_signatures")
        for p in programs, t in get(open_calls,p,Base.IdSet{Any}())
            tt = t isa DataType ? original(t) : t
            actual = filter(m -> tt <: m.sig, old)
            missing = filter(m -> !(m in held), actual)
            r = K.choose(tt, WORLD[])
            result = r === nothing ? (isempty(actual) ? "none" : "no unique") : r.method in held ? "held" : "absent"
            println(io,join((nameof(p.f),tt,length(actual),length(missing),result,join((m.sig for m in missing)," | ")),'\t'))
        end
    end
end
