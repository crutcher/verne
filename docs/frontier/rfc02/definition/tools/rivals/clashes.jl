# The test "no value of type a is in t" (Rivals.clashes), clause for clause, against Julia's own `<:`:
#     julia --startup-file=no clashes.jl         slot types of all methods, 2,500 of them drawn, against all: about 70 million pairs
#     julia --startup-file=no clashes.jl FILE    the types in an audit's table (run.ts) against all slots, and each call against all methods
# It prints WRONG and the pair where the test rules out something that Julia accepts. What the test leaves open costs a stop, never an answer.
const KINDS = (DataType, UnionAll, Union, Core.TypeofBottom, Core.TypeEq, Core.TypeEgal)
isany(t) = t === Any
upperv(v) = v.ub
isobj(t) = t isa Core.TypeEgal
va(x) = x isa Core.TypeofVararg
function places(test, xs, ys)
    for i in 1:max(length(xs), length(ys))
        i > length(xs) && return !va(ys[i]) && ys[i] isa Union{Type,TypeVar}
        i > length(ys) && return !va(xs[i]) && xs[i] isa Union{Type,TypeVar}
        va(xs[i]) && return false
        if va(ys[i])
            isdefined(ys[i], :T) || return false
            return !any(va, xs[i:end]) ? any(x -> x isa Union{Type,TypeVar} && test(x, ys[i].T), xs[i:end]) :
                any(x -> x isa Union{Type,TypeVar} && test(x, ys[i].T), xs[i:findfirst(va, xs)-1])
        end
        x, y = xs[i], ys[i]
        if x isa Union{Type,TypeVar} && y isa Union{Type,TypeVar}
            test(x, y) && return true
        elseif isbits(x) && isbits(y) || x isa Symbol && y isa Symbol
            typeof(x) === typeof(y) && x !== y && return true
        end
    end
    false
end
istypeof(@nospecialize(t)) = t isa Core.TypeEq
named(@nospecialize(t)) = t isa DataType
roomy(@nospecialize(t)) = t isa DataType && isempty(t.parameters)
function many(a, t)
    loose = TypeVar[]
    while t isa UnionAll
        t.var.lb === Union{} || return false
        roomy(t.var.ub) && push!(loose, t.var)
        t = t.body
    end
    t isa DataType || return false
    a.name !== t.name || a.name !== Tuple.name && any(v -> any(p -> p === v, t.parameters), loose)
end
function lacks(@nospecialize(l), a)
    l isa Union && return lacks(l.a, a) || lacks(l.b, a)
    roomy(l) && clashes(l, a)
end
function invariant(a, b, k=32)
    k == 0 && return false
    named(a) || return false
    plain = a.name !== Tuple.name || isconcretetype(a)
    b isa TypeVar && return plain && (clashes(a, b.ub) || lacks(b.lb, a))
    named(b) && return a.name !== b.name || places((x,y)->invariant(x,y,k-1), collect(Any,a.parameters), collect(Any,b.parameters))
    b isa Union && return plain && clashes(a, b)
    b === Union{} && return a.name !== Tuple.name
    istypeof(b) && return supertype(a) === Function
    b isa UnionAll && return many(a, b)
    false
end
function diagonal(@nospecialize(a), v, @nospecialize(t))
    named(a) && named(t) && a.name === Tuple.name && t.name === Tuple.name && v.lb === Union{} || return false
    ps, qs = collect(Any, a.parameters), collect(Any, t.parameters)
    rest = !isempty(qs) && va(qs[end]) && !isdefined(qs[end], :N) && qs[end].T isa TypeVar ? pop!(qs).T : nothing
    all(q -> q isa TypeVar || roomy(q), qs) || return false
    any(va, ps) && return false
    found = Any[p for (p, q) in zip(ps, qs) if q === v]
    rest === v && append!(found, ps[length(qs)+1:end])
    ok(x) = named(x) && x.name !== Tuple.name && isconcretetype(x)
    any(i -> ok(found[i]) && ok(found[i+1]) && found[i].name !== found[i+1].name, 1:length(found)-1)
end
function clashes(@nospecialize(a), @nospecialize(t), k=32)
    k == 0 && return false
    t isa UnionAll && return diagonal(a, t.var, t.body) || clashes(a, t.body, k-1)
    t isa Union && return clashes(a, t.a, k-1) && clashes(a, t.b, k-1)
    t isa TypeVar && return clashes(a, t.ub, k-1)
    isobj(a) && istypeof(t) && return a.T isa DataType && t.T isa Union{Type,TypeVar} && invariant(a.T, t.T)
    istypeof(t) && return named(a) && a !== Core.AnyType && (isany(a) || (p = supertype(a); named(p) && clashes(p, t, k-1)))
    named(t) || return false
    if isobj(a)
        return !(isany(t) || typeof(a.T) === t || t === Core.AnyType)
    end
    named(a) || return false
    a.name === t.name && return places(a.name === Tuple.name ? ((x,y)->clashes(x,y,k-1)) : invariant, collect(Any,a.parameters), collect(Any,t.parameters))
    isany(a) && return !(t in KINDS || t === Core.AnyType)
    clashes(supertype(a), t, k-1)
end
ms = Method[]; Base.visit(m -> push!(ms, m), Core.methodtable)
heads = Dict{Any,Vector{Method}}()
for m in ms
    p = Base.unwrap_unionall(m.sig).parameters
    k = isempty(p) ? nothing : (x = Base.unwrap_unionall(p[1]); x isa DataType ? x.name : nothing)
    push!(get!(() -> Method[], heads, k), m)
end
calls = Any[]
for f in ARGS, l in eachline(f)
    s = split(l, '\t')[1]; startswith(s, "Tuple{") || continue
    t = try Core.eval(Main, Meta.parse(s)) catch; continue end
    t isa DataType && push!(calls, t)
end
unique!(calls)
n = c = ruled = bad = 0
# each argument of any call, against each slot type of any method: the strongest use of the test
args = unique(Any[p for t in calls for p in t.parameters if !(p isa Core.TypeofVararg)])
slots = unique(Any[Base.rewrap_unionall(p, m.sig) for m in ms for p in Base.unwrap_unionall(m.sig).parameters if !(p isa Core.TypeofVararg)])
using Random; Random.seed!(parse(Int, get(ENV, "SEED", "1231")))
if isempty(ARGS)
    more = shuffle!([s for s in slots if !Base.has_free_typevars(s)])[1:min(end,2500)]
    append!(empty!(args), more); append!(args, Any[Core.TypeEgal{s} for s in more])
end
println(length(calls), " calls, ", length(args), " argument types, ", length(slots), " slot types")
for a in args, s in slots
    global n += 1
    if clashes(a, s)
        global c += 1
        if a <: s
            global bad += 1
            bad <= 20 && println("WRONG ", a, " <: ", s)
        end
    end
end
println(n, " pairs, ", c, " ruled out, ", bad, " wrongly")
for t in calls, m in ms
    if t <: m.sig
        global ruled += 1
        clashes(t, m.sig) && println("WRONG CALL ", t, " ", m.sig)
    end
end
println(ruled, " applicable pairs of calls and methods, none ruled out unless named above")
# The calls that Julia compiled for its own image, each against all methods of the same function
object(@nospecialize(p)) = p isa Core.TypeEq && p.T isa Type && !Base.has_free_typevars(p.T) ? Core.TypeEgal{p.T} : p
told = fits = out = 0
for m in ms, mi in Base.specializations(m)
    isempty(ARGS) || break
    t = mi.specTypes
    t isa DataType && !any(va, t.parameters) || continue
    t = try Tuple{map(object, collect(Any, t.parameters))...} catch; continue end
    x = Base.unwrap_unionall(Base.unwrap_unionall(m.sig).parameters[1])
    for n in get(heads, x isa DataType ? x.name : nothing, Method[])
        global told += 1
        ruled_out = clashes(t, n.sig)
        global out += ruled_out
        if t <: n.sig
            global fits += 1
            ruled_out && println("WRONG CALL ", t, " ", n.sig)
        end
    end
end
println(told, " pairs of a compiled call and a method: ", fits, " fit, ", out, " ruled out, none of them wrongly unless named above")
