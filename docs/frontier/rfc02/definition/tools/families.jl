# questions.jl --families N SEED FOLDER NAME...     N questions of each of these families, or of all
# questions.jl --pairs FILE...                      pairs from files, `left <: right` or with a tab between, one on a line; or lines of six cells as in
#                                                   flood-pairs.tsv: what is asked, rc1's answer, ours, the two types, a group. Prints what differs, and counts
# questions.jl --shrink FILE OUT                    differences that --families wrote, each cut down as far as it stays one
# questions.jl --contradictions FILE OUT            does rc1 contradict itself in these pairs: by a value, or by a type that lies between the two? And what do
#                                                   values say about each pair? They are a sample: they can miss one, so their word is no proof
# questions.jl --judge FILE OUT                     who is right in each: does a value lie in the left type and not in the right one? And does the
#                                                   definition say the same if the types are taken apart before anything is asked?
#
# flood.jl draws two tuples of one layout. These families draw what it leaves out: unions on both sides, types inside types, a `where` in every place. Half
# of the right sides are made from the left one by a few small changes, since the rules differ on pairs that are nearly the same.
# Each pair is put to rc1 and to the definition at once, both ways round. Two families ask for `===`: a union built of its members, and a `where` applied to a
# type. rc1 finds a type in its cache by `==`, so how it writes one can depend on what the process built before: ask such a difference again in a new process.
# choices.jl adds two families: which method a call runs, and `typeintersect`.
# Needs AnTT (ANTT) and `antt-project.json` beside check.sh, or a DEFINITION elsewhere.

# ---- Parts of a type

is_type_of(@nospecialize(t)) = t isa Core.TypeEq
named(@nospecialize(t)) = t isa DataType && !isempty(t.parameters)
is_part(@nospecialize(x)) = x isa Union{Type,TypeVar,Core.TypeofVararg}

"The types that stand directly in this one."
function parts(@nospecialize(t))
    t isa Union && return Any[t.a, t.b]
    t isa UnionAll && return Any[t.body]
    t isa Core.TypeofVararg && return Any[t.T]
    is_type_of(t) && return is_part(t.T) ? Any[t.T] : Any[]
    named(t) ? Any[p for p in t.parameters if is_part(p)] : Any[]
end
"The same type with these in their places."
function with_parts(@nospecialize(t), xs)
    t isa Union && return Union{xs...}
    t isa UnionAll && return UnionAll(t.var, xs[1])
    t isa Core.TypeofVararg && return isdefined(t, :N) ? Vararg{xs[1],t.N} : Vararg{xs[1]}
    is_type_of(t) && return Type{xs[1]}
    i = 0
    params = Any[is_part(p) ? xs[i+=1] : p for p in t.parameters]
    t.name === Tuple.name ? Tuple{params...} : t.name.wrapper{params...}
end
"The type with `x` for the variable `v`, in the bounds of others too."
function put(@nospecialize(t), v::TypeVar, @nospecialize(x))
    t === v && return x
    if t isa UnionAll
        t.var === v && return t
        w, body = t.var, t.body
        if v in Export.open_vars(w.lb) || v in Export.open_vars(w.ub)
            u = TypeVar(w.name, put(w.lb, v, x), put(w.ub, v, x))
            body, w = put(body, w, u), u
        end
        return UnionAll(w, put(body, v, x))
    end
    v in Export.open_vars(t) || return t
    t isa Core.TypeofVararg && isdefined(t, :N) && return Vararg{put(t.T, v, x),t.N === v ? x : t.N}
    named(t) && t.name !== Tuple.name && return t.name.wrapper{Any[p === v ? x : is_part(p) ? put(p, v, x) : p for p in t.parameters]...}
    with_parts(t, Any[put(p, v, x) for p in parts(t)])
end
bounded(t::UnionAll, @nospecialize(lo), @nospecialize(hi)) = (w = TypeVar(t.var.name, lo, hi); UnionAll(w, put(t.body, t.var, w)))

"What it costs to read: shrinking makes it less."
function cost(@nospecialize(t))
    t === Int || t === Any || t isa TypeVar && return 1
    t === Nothing || t === Float64 && return 2
    t isa UnionAll && return cost(t.body) + 1 + (t.var.lb === Union{} ? 0 : 1 + cost(t.var.lb)) + (t.var.ub === Any ? 0 : cost(t.var.ub))
    t isa Core.TypeofVararg && return cost(t.T) + 1 + isdefined(t, :N)
    t isa Type && !isempty(parts(t)) ? 1 + sum(cost, parts(t)) : t === Tuple{} ? 1 : 3
end

"A type as Julia reads it, its variables called by the order of their binders."
function plain_text(@nospecialize(t), names = IdDict{TypeVar,String}())
    say(@nospecialize(x)) = plain_text(x, names)
    if t isa UnionAll
        v, name = t.var, string("ABCDEFGHJKLMPQRSUWXYZ"[mod1(length(names) + 1, 21)], length(names) >= 21 ? "2" : "")
        lo, hi = say(v.lb), say(v.ub)
        names[v] = name
        bound = v.lb === Union{} ? (v.ub === Any ? name : "$name<:$hi") : v.ub === Any ? "$name>:$lo" : "$lo<:$name<:$hi"
        return string(say(t.body), " where ", occursin(':', bound) ? "{$bound}" : bound)
    end
    in_place(@nospecialize(x)) = x isa UnionAll ? "($(say(x)))" : say(x)
    t isa TypeVar && return get(names, t, string(t.name))
    t isa Union && return "Union{$(join(map(in_place, Base.uniontypes(t)), ","))}"
    t isa Core.TypeofVararg && return isdefined(t, :N) ? "Vararg{$(in_place(t.T)),$(t.N isa TypeVar ? say(t.N) : t.N)}" : "Vararg{$(in_place(t.T))}"
    is_type_of(t) && return is_part(t.T) ? "Type{$(in_place(t.T))}" : string(t)
    t isa Core.TypeEgal && return "Core.TypeEgal{$(in_place(t.T))}"
    named(t) || return t === Union{} ? "Union{}" : string(t)
    t.name === Array.body.body.name && t.parameters[2] in (1, 2) && return string(t.parameters[2] == 1 ? "Vector" : "Matrix", "{", in_place(t.parameters[1]), "}")
    string(t.name === Base.RefValue.body.name ? "Base.RefValue" : t.name.name, "{", join((is_part(p) ? in_place(p) : string(p) for p in t.parameters), ","), "}")
end

# ---- Drawing one side

const PLAINS = Any[Int, Int, Float64, Nothing, Integer, Real, Any]
const HIGHS = Any[Any, Any, Any, Any, Real, Integer, Int, Union{Int,Nothing}, Union{Int,Float64}]
const LOWS = Any[Union{}, Union{}, Union{}, Union{}, Union{}, Union{}, Int, Integer, Union{Int,Nothing}]

"A new variable. Its bounds may name one from outside, by itself or in something."
function variable(name, vars)
    near() = (v = draw(vars); draw(Any[v, v, v, Union{v,Int}, Union{v,Nothing}, Vector{v}]))
    lo, hi = draw(LOWS), draw(HIGHS)
    isempty(vars) || !chance(0.4) || (chance(0.7) ? (hi = near(); lo = Union{}) : (lo = near(); hi = Any))
    TypeVar(name, lo, hi)
end

"A type grown from these shapes. Names occur as often as they shall be drawn."
function grow(shapes, vars, depth)
    more() = grow(shapes, vars, depth - 1)
    several(ns) = Any[more() for _ in 1:draw(ns)]
    shape = depth == 0 ? draw((:plain, :var)) : draw(shapes)
    shape == :var && return isempty(vars) ? draw(PLAINS) : draw(vars)
    shape == :union && return Union{several((2, 2, 3))...}
    shape == :tuple && return Tuple{several((1, 2, 2, 3))...}
    shape == :pair && return Tuple{(isempty(vars) || chance(0.2) ? more() : draw(vars) for _ in 1:2)...}
    shape == :tail && return Tuple{several((0, 1, 1, 2))...,Vararg{more()}}
    shape == :twice && (v = isempty(vars) ? draw(PLAINS) : draw(vars); return draw(Any[Tuple{v,v}, Tuple{v,v}, Tuple{v,Vararg{v}}, Tuple{Vararg{v}}, Tuple{v,v,draw(PLAINS)}, Tuple{Vector{v},v,v}]))
    shape == :vector && return Vector{more()}
    shape == :ref && return Ref{more()}
    shape == :type && return Type{more()}
    shape == :dict && return Dict{more(),more()}
    shape == :two && return Pair{more(),more()}
    shape == :array && return Array{more(),draw((1, 2))}
    shape == :below && return (v = TypeVar(:P, more()); UnionAll(v, draw(Any[Vector{v}, Type{v}, Ref{v}, Tuple{v,v}])))
    shape == :some && return (v = variable(:P, vars); UnionAll(v, grow(shapes, Any[vars; v; v], depth - 1)))
    draw(PLAINS)
end

struct Family
    shapes::Tuple
    tops::Tuple        # the outermost shape
    vars::Tuple        # how many variables around a side
    depth::Int
end
const FAMILIES = [
    "unions of tuples" => Family((:plain, :plain, :plain, :union, :tuple), (:union, :tuple, :tuple), (0,), 3),
    "nested unions" => Family((:plain, :plain, :union, :union, :tuple, :vector), (:union, :union, :tuple, :vector), (0, 0, 1), 4),
    "unions that share a variable" => Family((:plain, :var, :var, :var, :union, :union, :tuple, :vector), (:tuple, :tuple, :tuple, :union), (1, 1, 2, 2), 3),
    "a where inside and outside of unions" => Family((:plain, :var, :var, :union, :union, :tuple, :some, :some, :vector), (:tuple, :tuple, :union, :some), (0, 1, 1, 2), 4),
    "Vararg in unions" => Family((:plain, :var, :var, :union, :union, :tail, :tail, :tuple), (:tail, :tail, :tuple, :union), (0, 1, 1, 2), 3),
    "invariant places" => Family((:plain, :var, :union, :union, :tuple, :vector, :type, :ref, :below), (:vector, :vector, :type, :ref, :tuple, :union), (0, 1, 1, 2), 3),
    "two parameters and linked bounds" => Family((:plain, :var, :var, :var, :two, :two, :array, :dict, :union, :tuple), (:two, :two, :two, :dict, :tuple, :tuple, :array), (1, 2, 2, 3), 3),
    "a where in an invariant place" => Family((:twice, :twice, :twice, :some, :some, :some, :pair, :union, :vector, :type), (:vector, :vector, :ref, :type, :dict, :tuple), (0, 0, 1), 4),
]

function one_side(f::Family)
    vars = TypeVar[]
    foreach(i -> push!(vars, variable((:T, :S, :R)[i], vars)), 1:draw(f.vars))
    foldr(UnionAll, vars; init = with_top(f, vars))
end
"The top by its own shape, and what's inside by the family's."
function with_top(f, vars)
    top, more = draw(f.tops), () -> grow(f.shapes, vars, f.depth - 1)
    several(ns) = Any[more() for _ in 1:draw(ns)]
    top == :union ? Union{several((2, 2, 3))...} : top == :tuple ? Tuple{several((1, 2, 2, 3))...} : top == :tail ? Tuple{several((0, 1, 1, 2))...,Vararg{more()}} :
        top == :vector ? Vector{more()} : top == :type ? Type{more()} : top == :ref ? Ref{more()} : top == :two ? Pair{more(),more()} : top == :dict ? Dict{more(),more()} :
        top == :array ? Array{more(),draw((1, 2))} : (v = variable(:P, vars); UnionAll(v, grow(f.shapes, Any[vars; v; v], f.depth - 1)))
end

# ---- The other side, made from the first by small changes

is_tuple(@nospecialize(t)) = t isa DataType && t.name === Tuple.name
members_of(t::DataType) = collect(Any, t.parameters)
replaced(xs, i, new...) = Any[xs[1:i-1]; new...; xs[i+1:end]]

"Changes of this very type. Some leave its values as they are, some add or take away a few. No closure holds a type, but only a list with one in it."
function changes(@nospecialize(t), vars)
    found, it = Any[], Any[t]
    may(f, times = 1) = foreach(_ -> push!(found, f), 1:times)
    if !(t isa Core.TypeofVararg)
        may(() -> Union{it[1],draw(PLAINS)})
        isempty(vars) || (may(() -> draw(vars)); may(() -> Union{it[1],draw(vars)}))
        t isa Type && isempty(Export.open_vars(t)) && (wider = between(PLAINS, t, Any); may(() -> draw(wider)))
        may(() -> draw(PLAINS))
    end
    ps = t isa Union ? Base.uniontypes(t) : named(t) ? members_of(t) : parts(t)
    n = length(ps)
    if t isa Union
        may(() -> it[1].a); may(() -> it[1].b)
        both = filter(is_tuple, ps)
        length(both) >= 2 && length(both[1].parameters) == length(both[2].parameters) > 0 && may(() -> joined_tuples(ps, both), 3)
    elseif is_tuple(t) && n > 0
        for i in 1:n
            may(() -> Tuple{replaced(ps, i)...})
            ps[i] isa Union && may(() -> Union{Any[Tuple{replaced(ps, i, m)...} for m in Base.uniontypes(ps[i])]...}, 4)        # one with a union as a union
            ps[i] isa UnionAll && may(() -> (w = again(ps[i].var); UnionAll(w, Tuple{replaced(ps, i, put(ps[i].body, ps[i].var, w))...})), 3)
        end
        if Base.isvarargtype(ps[n])
            may(() -> Tuple{ps[1:n-1]...,ps[n].T,ps[n]})
            may(() -> Union{Tuple{ps[1:n-1]...},Tuple{ps[1:n-1]...,ps[n].T,ps[n]}})
            may(() -> Tuple{ps[1:n-1]...,ps[n].T})
            ps[n].T isa Union && may(() -> Union{Any[Tuple{ps[1:n-1]...,Vararg{m}} for m in Base.uniontypes(ps[n].T)]...})
        else
            may(() -> Tuple{ps[1:n-1]...,Vararg{ps[n]}})
            may(() -> Tuple{ps...,Vararg{ps[n]}})
            n == 2 && may(() -> Tuple{ps[2],ps[1]})
        end
    elseif t isa UnionAll
        v = t.var
        may(() -> bounded(it[1], Union{}, v.ub)); may(() -> bounded(it[1], v.lb, Any)); may(() -> bounded(it[1], Union{}, draw(HIGHS)))
        may(() -> put(ps[1], v, v.ub)); may(() -> put(ps[1], v, draw(PLAINS)))
        v.ub isa Union && v.lb === Union{} && may(() -> Union{Any[bounded(it[1], Union{}, m) for m in Base.uniontypes(v.ub)]...}, 2)
        may(() -> inwards(it[1]), 3)
    elseif named(t)
        t.name === Array.body.body.name && (may(() -> AbstractArray{ps...}); may(() -> Array{ps[1]}))
        for i in 1:n
            ps[i] isa UnionAll && may(() -> (w = again(ps[i].var); UnionAll(w, it[1].name.wrapper{replaced(ps, i, put(ps[i].body, ps[i].var, w))...})), 4)
            is_part(ps[i]) && may(() -> (w = TypeVar(:Q, ps[i]); UnionAll(w, it[1].name.wrapper{replaced(ps, i, w)...})))
        end
    elseif is_type_of(t) && n > 0
        ps[1] isa UnionAll && may(() -> (w = again(ps[1].var); UnionAll(w, Type{put(ps[1].body, ps[1].var, w)})), 4)
        may(() -> (w = TypeVar(:Q, ps[1]); UnionAll(w, Type{w})))
    end
    found
end
again(v::TypeVar) = TypeVar(v.name, v.lb, v.ub)
"Of the members `ms` of a union, two tuples as one tuple of unions."
function joined_tuples(ms, both)
    a, b = members_of(both[1]), members_of(both[2])
    (Base.isvarargtype(a[end]) || Base.isvarargtype(b[end])) && return Union{ms...}
    Union{filter(m -> !(m === both[1] || m === both[2]), ms)...,Tuple{Any[Union{x,y} for (x, y) in zip(a, b)]...}}
end
"`F{X} where T` with a `where` of its own in each part that mentions T."
function inwards(t::UnionAll)
    v, body = t.var, t.body
    body isa UnionAll && return UnionAll(body.var, inwards(UnionAll(v, body.body)))
    own(@nospecialize(p)) = p isa Core.TypeofVararg ? with_parts(p, Any[own(p.T)]) : v in Export.open_vars(p) && p !== v ? (w = TypeVar(v.name, v.lb, v.ub); UnionAll(w, put(p, v, w))) : p
    all(p -> p !== v, parts(body)) ? with_parts(body, map(own, parts(body))) : t
end

"One change somewhere in there."
function changed(@nospecialize(t), vars)
    ps = parts(t)
    (isempty(ps) || chance(0.4)) && (cs = changes(t, vars); return isempty(cs) ? t : draw(cs)())
    i = draw(1:length(ps))
    t isa UnionAll && (vars = Any[vars; t.var])
    with_parts(t, replaced(ps, i, changed(ps[i], vars)))
end

"All places in there where `x` stands, counted, with `y` in one of them, or in each with `chosen` 0."
function instead(@nospecialize(t), @nospecialize(x), @nospecialize(y), chosen, seen = Ref(0))
    t === x && return (seen[] += 1; chosen == 0 || seen[] == chosen ? y : t)
    isempty(parts(t)) && return t
    with_parts(t, Any[instead(p, x, y, chosen, seen) for p in parts(t)])
end
function places(@nospecialize(t), @nospecialize(x))
    seen = Ref(0)
    instead(t, x, x, -1, seen)
    seen[]
end
function inner_types(@nospecialize(t), found = Any[])
    t isa Core.TypeofVararg || push!(found, t)
    foreach(p -> inner_types(p, found), parts(t))
    found
end

"One use of a variable by another one, two variables as one, or a new variable for something."
function reused(@nospecialize(t))
    vs, body = TypeVar[], t
    while body isa UnionAll
        push!(vs, body.var); body = body.body
    end
    around(ws, @nospecialize(b)) = foldr(UnionAll, ws; init = b)
    if !isempty(vs) && chance(0.6)
        v = draw(vs)
        n = places(body, v)
        n == 0 && return t
        w = draw(Any[TypeVar(:W, v.lb, v.ub), TypeVar(:W, v), TypeVar(:W, v, Any), TypeVar(:W), draw(vs)])
        return around(w in vs ? vs : [vs; w], instead(body, v, w, chance(0.2) ? 0 : draw(1:n)))
    end
    x = draw(inner_types(body))
    x isa TypeVar && return t
    hi = !isempty(Export.open_vars(x)) || chance(0.5) ? Any : x
    w = TypeVar(:W, chance(0.15) && isempty(Export.open_vars(x)) ? x : Union{}, hi)
    around([vs; w], instead(body, x, w, chance(0.6) ? 0 : draw(1:places(body, x))))
end

"Can each variable in there be something? None whose lower bound isn't below its upper one."
has_room(@nospecialize(t)) = (!(t isa UnionAll) || t.var.lb === Union{} || lowest(t.var) <: highest(t.var)) && all(has_room, parts(t))
lowest(@nospecialize(x)) = x isa TypeVar ? lowest(x.lb) : x
highest(@nospecialize(x)) = x isa TypeVar ? highest(x.ub) : x

"The first of `f`'s results that Julia accepts, is closed and isn't too long."
function accepted(f, most)
    for _ in 1:200
        t = try
            f()
        catch e
            e isa Union{InterruptException,StackOverflowError} && rethrow()
            continue
        end
        t isa Type && t !== Union{} && isempty(Export.open_vars(t)) && cost(t) <= most && has_room(t) && return t
    end
    nothing
end
const LONGEST = 26
function family_pair(f::Family)
    first_one = Any[accepted(() -> one_side(f), LONGEST)]
    first_one[1] === nothing && return nothing
    b = chance(0.35) ? accepted(() -> one_side(f), LONGEST) : accepted(() -> varied(first_one[1]), LONGEST + 4)
    b === nothing ? nothing : (first_one[1], b)
end
function varied(@nospecialize(t))
    for _ in 1:draw((1, 1, 2, 2, 3))
        t = chance(0.3) ? reused(t) : changed(t, Any[])
    end
    t
end

# ---- Asking the definition

const ASKED = dirname(@__DIR__)
const ASKER = """
from Prim.Native.Nat use ℕ
from std.Bool use Bool
from std.List use List, [], ◌∷◌
from julia.State use Text, Ty
from julia.Rows use Verdict, fails, holds, unsure
from julia.Lists use each, from, upto
from julia.Choice use is_below
from asked.Questions use defs, subtypes

abbrev said : Verdict → ℕ × Text
said fails = (0, [])
said holds = (1, [])
said (unsure why) = (2, why)

abbrev below : Ty × Ty × Bool → ℕ × Text
below (a, b, _) = said (is_below defs a b)
"""
const PROJECT = Ref("")
function start_asking(folder)
    definition = realpath(get(ENV, "DEFINITION", ASKED))
    isfile(joinpath(definition, "antt-project.json")) || run(pipeline(ignorestatus(`$(joinpath(definition, "check.sh")) check src/Lists.antt`); stdout = devnull, stderr = devnull))
    config = read(joinpath(definition, "antt-project.json"), String)
    PROJECT[] = folder
    mkpath(joinpath(folder, "src"))
    write(joinpath(folder, "antt-project.json"), replace(config, "\"name\": \"julia\", \"mounts\": {" => "\"name\": \"asked\", \"mounts\": {\"julia\": \"$definition\", "))
    write(joinpath(folder, "src", "Lib.antt"), "pub mod Questions\npub mod Ask\n")
end

"The normal form of a term of src/Ask.antt; `nothing` if there's none in so many seconds."
function normal(name, seconds)
    antt = get(ENV, "ANTT", joinpath(homedir(), ".local/share/rattle-toolchains/3237c149/antt"))
    out, err = IOBuffer(), IOBuffer()
    p = run(pipeline(Cmd(`nice -n 19 $antt nf --whole src/Ask.antt $name`; dir = PROJECT[], ignorestatus = true); stdin = devnull, stdout = out, stderr = err); wait = false)
    timer = Timer(_ -> kill(p), seconds)
    wait(p)
    close(timer)
    said = String(take!(out))
    why = String(take!(err))
    isempty(said) && process_exited(p) && p.termsignal == 0 && !occursin("step limit", why * said) && error(first(why, 800))
    p.exitcode == 0 && p.termsignal == 0 ? said : nothing
end

"What the definition says to each question that src/Questions.antt has under `list`: what `read` makes of a number and the numbers beside it, or why it can't tell."
function answered(asker, list, how, count, read; seconds = 60)
    answers = Vector{Any}(undef, count)
    function some_of(i, n, seconds)
        write(joinpath(PROJECT[], "src", "Ask.antt"), string(asker, "\nabbrev pub answers : List (ℕ × Text)\nanswers = each $how (upto $n (from $(i - 1) $list))\n"))
        said = normal("answers", seconds)
        if said === nothing
            n == 1 && return (answers[i] = "no answer in $seconds s or 50 million steps"; nothing)
            k = max(1, n ÷ 8)
            foreach(j -> some_of(j, min(k, i + n - j), min(seconds, 20)), i:k:i+n-1)
        else
            got = [(m[1], m[2]) for m in eachmatch(r"\((\d+), (\[\]|\(?[\d ∷\[\]]*\)?)\)", said)]
            length(got) == n || error("$(length(got)) answers to $n questions")
            for (j, (code, why)) in enumerate(got)
                beside = [parse(Int, m.match) for m in eachmatch(r"\d+", why)]
                answers[i+j-1] = code == "2" ? String(UInt8.(beside)) : read(parse(Int, code), beside...)
            end
        end
        nothing
    end
    count == 0 || some_of(1, count, seconds)
    answers
end
questions_file() = joinpath(PROJECT[], "src", "Questions.antt")

"What the definition says to each `(a, b)`: true, false, or why it can't tell."
function definition(pairs; seconds = 60)
    isempty(pairs) && return Any[]
    batch(questions_file(), 0, Tuple[(a, b, false, "") for (a, b) in pairs])
    answered(ASKER, "subtypes", "below", length(pairs), ==(1); seconds)
end

"Both ways round, with rc1's answers and the definition's: `(a, b, rc1, ours, family)`."
function ask_both(pairs, about)
    turned = Tuple[]
    foreach(p -> push!(turned, p, (p[2], p[1])), pairs)
    [(p[1], p[2], p[1] <: p[2], ours, about) for (p, ours) in zip(turned, definition(turned))]
end
row(q) = join((q[5], q[3], q[4], plain_text(q[1]), plain_text(q[2])), '\t')

# ---- Which method runs, with types as arguments: does a call fit each of two signatures, with which static parameters, and which one is more specific?

const FIT_ASKER = """
from Prim.Native.Nat use ℕ
from native.Bool use eqb
from std.Bool use Bool, cond, false, true, ◌&&◌, ◌||◌
from std.List use List, [], ◌∷◌
from std.Option use Option, none, some
from julia.State use Text, Ty, Val, named, typ, var
from julia.Known use Tuple′
from julia.Types use has_ty, members, pack, same_ty, same_val
from julia.Rows use Verdict, fails, holds, unsure
from julia.Lists use each, from, len, upto
from julia.Choice use PATIENCE, ask, beats, doubtful, fit, fits, misses
from asked.Questions use defs, fitted, specific

abbrev said : Verdict → ℕ × Text
said fails = (0, [])
said holds = (1, [])
said (unsure why) = (2, why)

abbrev before : Ty × Ty × Bool → ℕ × Text
before (a, b, _) = said (beats (ask PATIENCE defs) defs a b)

-- the members of a union may stand in any order
abbrev same_given : Val → Val → Bool
same_given (typ t) (typ u) = same_ty t u || eqb (len (members t [])) (len (members u [])) && all_in (members t [])
  where
    all_in : List Ty → Bool
    all_in [] = true
    all_in (x ∷ xs) = has_ty x (members u []) && all_in xs
same_given a b = same_val a b

abbrev all_given : List Val → List (Option Val) → Bool
all_given [] [] = true
all_given (typ (var v) ∷ l) (none ∷ m) = all_given l m
all_given (a ∷ l) (some b ∷ m) = same_given a b && all_given l m
all_given _ _ = false

-- 1 it fits as in rc1, 0 it doesn't, 3 it fits with other static parameters
abbrev one_fits : List Ty × Ty × Option (List (Option Val)) → ℕ × Text
one_fits (ts, sig, want) = elim (fit (ask PATIENCE defs) defs [] (named Tuple′ (pack (each typ ts))) sig) [
    fits vs _ _ ↦ elim want [ some ws ↦ cond (all_given vs ws) ((1, [])) ((3, [])) | none ↦ (1, []) ]
  | misses ↦ (0, [])
  | doubtful why ↦ (2, why)
  ]
"""
const TYPES_AS_ARGUMENTS = "types as arguments of methods"
const ARGUMENT = Dict(FAMILIES)["a where in an invariant place"]
"A signature with one or two arguments, of which the first is a type, and the `where`s around the whole."
function method_signature()
    f = draw((ARGUMENT, ARGUMENT, Dict(FAMILIES)["unions that share a variable"], Dict(FAMILIES)["two parameters and linked bounds"]))
    vars = TypeVar[]
    foreach(i -> push!(vars, variable((:T, :S)[i], vars)), 1:draw((0, 1, 1, 2)))
    x = chance(0.3) && !isempty(vars) ? draw(vars) : with_top(f, vars)
    first_one = chance(0.15) && !(x isa TypeVar) ? UnionAll(TypeVar(:P, x), Type{TypeVar(:P, x)}) : Type{x}
    rest = chance(0.6) ? Any[] : Any[draw(Any[(isempty(vars) ? Any : draw(vars)), Any, Type{isempty(vars) ? Int : draw(vars)}, Int, Vector{isempty(vars) ? Int : draw(vars)}])]
    foldr(UnionAll, vars; init = Tuple{first_one,rest...})
end
closed_argument(@nospecialize(t)) = t isa Type && t !== Union{} && isempty(Export.open_vars(t))
"The types of a call that may fit this signature: a type stands for its variables, or its `where`s move inside the argument."
function type_call(@nospecialize(sig))
    vs, body = TypeVar[], sig
    while body isa UnionAll
        push!(vs, body.var); body = body.body
    end
    bound_inside = chance(0.4)
    types = Any[]
    for p in body.parameters
        p isa UnionAll && (p = Type{p.var.ub})
        t = is_type_of(p) ? p.T : p
        for v in reverse(vs)
            bound_inside && (t = UnionAll(v, t))
        end
        t = filled_simply(t, vs)
        chance(0.35) && (t = changed(t, Any[]))
        push!(types, is_type_of(p) ? Core.Typeof(t) : isconcretetype(t) ? t : draw(Any[Int, Float64, Nothing, Vector{Int}, Core.Typeof(Int)]))
    end
    all(closed_argument, types) || error("open")
    types
end
function filled_simply(@nospecialize(t), vs)
    for v in reverse(vs)
        v in Export.open_vars(t) && (t = put(t, v, draw(Any[Int, Int, Any, Real, Nothing, Union{Int,Nothing}, Integer])))
    end
    t
end

function method_batch(n, seen)
    fitting, more = Tuple[], Tuple[]
    for _ in 1:200n
        length(fitting) + length(more) >= n && break
        q = try
            two = Any[accepted(method_signature, 24)]
            push!(two, accepted(() -> chance(0.5) ? reused(two[1]) : changed(two[1], Any[]), 28))
            (two..., type_call(chance(0.7) ? two[1] : two[2]))
        catch e
            e isa Union{InterruptException,StackOverflowError} && rethrow()
            continue
        end
        a, b, types = q
        all(s -> Base.unwrap_unionall(s) isa DataType && is_tuple(Base.unwrap_unionall(s)), (a, b)) || continue
        written(a, b, types...) || continue
        tt = Tuple{types...}
        tt isa DataType && sum(cost, types; init = 0) <= 24 || continue
        for sig in (a, b)
            name = string(plain_text(tt), "|", plain_text(sig))
            name in seen && continue
            push!(seen, name)
            push!(fitting, fit_question(types, sig))
        end
        name = string(plain_text(a), "|", plain_text(b))
        (name in seen || typeintersect(a, b) === Union{}) && continue
        push!(seen, name)
        push!(more, (a, b, more_specific(a, b), ""), (b, a, more_specific(b, a), ""))
    end
    fitting, more
end

function fit_question(types, @nospecialize(sig))
    tt = Tuple{types...}
    env = ccall(:jl_type_intersection_with_env, Any, (Any, Any), tt, sig)[2]
    (types, sig, tt <: sig ? Any[unset(p) isa TypeVar ? app("none") : app("some", val(unset(p))) for p in env] : nothing, env)
end
"The rows of one batch: `fits` for a call against a signature, and `beats` for two signatures."
ask_methods(n, seen) = method_answers(method_batch(n, seen)...)
function method_answers(fitting, more)
    foreach(x -> x.times = 0, Export.NAMED); empty!(Export.NAMED); Export.COUNTING[] = true
    foreach(q -> written(q[1], q[2]), more); foreach(q -> written(q[1]..., q[2]), fitting)
    write_questions(0, 0, questions_file(), [], more, [], [], fitting)
    theirs = answered(FIT_ASKER, "fitted", "one_fits", length(fitting), i -> (false, true, nothing, "fits with other static parameters")[i+1])
    ours = answered(FIT_ASKER, "specific", "before", length(more), ==(1))
    [[(Tuple{q[1]...}, q[2], q[3] !== nothing, o, "fits") for (q, o) in zip(fitting, theirs)]; [(a, b, yes, o, "beats") for ((a, b, yes, _), o) in zip(more, ours)]]
end

# ---- Is a type built as rc1 builds it, so that `===` says the same?

const BUILT_ASKER = """
from Prim.Native.Nat use suc, zero, ℕ
from native.Bool use eqb
from std.Bool use Bool, cond, false, true, ◌&&◌, ◌||◌
from std.List use List, [], ◌∷◌
from julia.State use Text, Ty, Val, Vals, empty, every, gave_up, more, named, typ, type, union, var, vararg
from julia.Lists use each, from, upto
from julia.Types use same_ty
from julia.Verbs use Do, give, known, stop
from julia.TypeRows use apply_type_row
from julia.Choice use ours
from asked.Questions use built, defs

-- The same but for the order in which unions name their members? It goes forty steps deep, and it's loose about variables: it only sorts what differs.
abbrev mutual
  pub like : ℕ → Ty → Ty → Bool
  like zero t u = false
  like (suc k) (union a b) u = like k a u && like k b u
  like (suc k) t (union a b) = like k t a || like k t b
  like (suc k) (named n ps) (named m qs) = eqb n m && like_all k ps qs
  like (suc k) (every v t) (every w u) = like k t u
  like (suc k) (type v) (type w) = like_val k v w
  like (suc k) (vararg t) (vararg u) = like k t u
  like (suc k) (var v) (var w) = true
  like (suc k) t u = same_ty t u

  pub like_val : ℕ → Val → Val → Bool
  like_val (suc k) (typ t) (typ u) = like k t u
  like_val k v w = same_ty (type v) (type w)

  pub like_all : ℕ → Vals → Vals → Bool
  like_all k empty empty = true
  like_all (suc k) (more v vs) (more w ws) = like_val k v w && like_all k vs ws
  like_all k vs ws = false

-- 1 the same type, 0 another one, 2 can't tell, 3 it throws or ends, 4 only the order of a union's members differs
abbrev one_built : List Val × Ty → ℕ × Text
one_built (vs, want) = done (apply_type_row ours vs)
  where
    done : Do Val → ℕ × Text
    done (give (typ t)) = cond (same_ty t want) ((1, [])) (cond (like 40 t want && like 40 want t) ((4, [])) ((0, [])))
    done (known k) = done (k defs)
    done (stop (gave_up why)) = (2, why)
    done d = (3, [])
"""
const UNION_OF = "a union built of its members"
const APPLIED_TO = "a type applied to another"
is_built(name) = name in (UNION_OF, APPLIED_TO)
"What stands in the row is `Tuple{A,B,C}` for `Union{A,B,C}` and `Tuple{F,A}` for `F{A}`."
function built_of(name, @nospecialize(t))
    ps = members_of(t)
    name == UNION_OF ? Union{ps...} : ps[1]{ps[2:end]...}
end
function built_answers(name, tuples)
    foreach(x -> x.times = 0, Export.NAMED); empty!(Export.NAMED); Export.COUNTING[] = true
    qs = Any[]
    for t in tuples
        ps = members_of(t)
        push!(qs, (t, name == UNION_OF ? Any[Union,ps...] : ps, built_of(name, t)))
    end
    foreach(q -> (foreach(ty, q[2]); ty(q[3])), qs)
    declarations = Export.declarations([]; with_fields = true)
    path = questions_file()
    Export.write_module(path, io -> println(io, "-- Types to build, with what Julia 1.14.0-rc1 makes of them. Written by tools/families.jl."), function (io)
        Export.write_declarations(io, declarations)
        println(io, "\nabbrev pub defs : S.Defs\ndefs = record { types = declarations; modules = modules; events = [] }")
        Export.a_list(io, "pub built", "(List Val × Ty)", [(string("(", whole(Any[val(x) for x in q[2]]), ", ", whole(ty(q[3])), ")"), string(i - 1)) for (i, q) in enumerate(qs)])
    end)
    ours = answered(BUILT_ASKER, "built", "one_built", length(qs), i -> (false, true, nothing, "it doesn't build one", "the members in another order")[i+1])
    [(q[1], q[3], true, o, name) for (q, o) in zip(qs, ours)]
end
function ask_built(name, n, seen)
    found = Any[]
    for _ in 1:200n
        length(found) == n && break
        t = accepted(() -> name == UNION_OF ? some_members() : some_application(), 26)
        t === nothing && continue
        fits_in = try
            u = built_of(name, t)
            u isa Type && u !== Union{} && written(t, u) && !(plain_text(t) in seen)
        catch e
            e isa Union{InterruptException,StackOverflowError} && rethrow()
            false
        end
        fits_in && (push!(seen, plain_text(t)); push!(found, t))
    end
    built_answers(name, found)
end
"Two to four types that are alike, and in the order in which they were drawn."
function some_members()
    f = draw(last.(FAMILIES))
    ms = Any[with_top(f, TypeVar[])]
    for _ in 1:draw((1, 1, 2, 3))
        push!(ms, chance(0.6) ? changed(draw(ms), Any[]) : chance(0.5) ? with_top(f, TypeVar[]) : draw(Any[Vector{Int}, Matrix{Int}, Vector{Any}, Vector, Int, Nothing, Real, Type{Int}, DataType, Symbol, String]))
    end
    Tuple{Random.shuffle(RNG, ms)...}
end
"A type with a free variable, and what is put in for that."
function some_application()
    f = draw(last.(FAMILIES))
    v = TypeVar(:Q)
    x = draw(Any[Int, Int, Any, Nothing, Real, Union{Int,Nothing}, Union{Int,Float64}, with_top(f, TypeVar[])])
    w = UnionAll(v, with_top(f, TypeVar[v]))
    w isa UnionAll && w.var === v || error("nothing to put in")
    Tuple{w,x}
end

# ---- A flood

"What rc1 and the definition say to questions of one kind: `fits`, `beats`, a type to build, or else `<:`."
function rows_of(about, pairs)
    isempty(pairs) && return Any[]
    is_built(about) && return built_answers(about, Any[p[1] for p in pairs])
    about == CHOICE && return choice_answers(Any[(members_of(p[1]), p[2]) for p in pairs])
    about == MEETING && return meeting_answers(pairs)
    about == "fits" && return method_answers(Any[fit_question(members_of(p[1]), p[2]) for p in pairs], Any[])
    about == "beats" && return method_answers(Any[], Any[(p[1], p[2], more_specific(p[1], p[2]), "") for p in pairs])
    ours = definition(pairs)
    Any[(p[1], p[2], p[1] <: p[2], o, about) for (p, o) in zip(pairs, ours)]
end

"Julia's own printing of a type may not come to an end, or throw."
can_print(types...) = try
    foreach(string, types)
    true
catch e
    e isa InterruptException && rethrow()
    false
end
"So many new pairs of a family."
function new_pairs(family, n, seen)
    pairs = Tuple[]
    for _ in 1:100_000
        length(pairs) == n && break
        p = family_pair(family)
        p === nothing && continue
        a, b = plain_text(p[1]), plain_text(p[2])
        (a == b || string(a, "|", b) in seen || !can_print(p...) || !written(p...)) && continue
        push!(seen, string(a, "|", b), string(b, "|", a))
        push!(pairs, p)
    end
    pairs
end

function families(size, seed_text, folder, names...)
    n, seed = parse(Int, size), parse(Int, seed_text)
    start_export()
    start_asking(joinpath(abspath(folder), "project-$seed"))
    all_families = [FAMILIES; TYPES_AS_ARGUMENTS => nothing; UNION_OF => nothing; APPLIED_TO => nothing; CHOICE => nothing; MEETING => nothing]
    chosen = filter(p -> isempty(names) || p.first in names, all_families)
    length(chosen) == length(isempty(names) ? all_families : names) || error("the families are: ", join(first.(all_families), "; "))
    open(joinpath(folder, "all-$seed.tsv"), "w") do all_of; open(joinpath(folder, "differences-$seed.tsv"), "w") do io
        for (name, family) in chosen
            Random.seed!(RNG, seed)
            seen, asked, wrong, unsure = Set{String}(), 0, 0, 0
            while asked < n
                rows = is_built(name) ? ask_built(name, min(250, n - asked), seen) : name == CHOICE ? ask_choices(min(120, n - asked), seen) : name == MEETING ? ask_meetings(min(250, n - asked), seen) : family === nothing ? ask_methods(min(250, n - asked), seen) : ask_both(new_pairs(family, min(125, cld(n - asked, 2)), seen), name)
                isempty(rows) && error("ran out of distinct questions")
                for q in rows
                    asked += 1
                    println(all_of, row(q))
                    q[4] === q[3] && continue
                    is_other(q) ? (wrong += 1) : (unsure += 1)
                    println(io, row(q))
                end
                flush(io); flush(all_of)
            end
            println("seed $seed, $name: $asked questions, $wrong differ, $unsure can't tell")
            flush(stdout)
        end
    end; end
end

# ---- Pairs written by hand, or found before

"The type that this text says. A `T` that no `where` binds is an error."
read_type(s) = Core.eval(Main, Meta.parse(s))::Type
function read_pairs(path)
    found = Tuple[]
    for line in eachline(path)
        (isempty(strip(line)) || startswith(line, '#')) && continue
        cells = split(line, '\t')
        a, b = length(cells) >= 5 ? cells[4:5] : length(cells) >= 2 ? cells[1:2] : split(line, " <: "; limit = 2)
        about(i) = length(cells) >= max(i, 5) ? String(cells[i]) : ""
        try
            push!(found, (read_type(a), about(1) == CHOICE ? Methods(map(read_type, split(b, " ; "))) : read_type(b), about(1), about(2), about(6)))
        catch e
            e isa InterruptException && rethrow()
            println("Julia can't read this one: ", line)
        end
    end
    found
end
"Asks these again, and says where rc1 and the definition differ. A row of --families keeps its kind. A sixth cell names a group; those are counted."
function pairs_again(paths...)
    start_export()
    start_asking(mktempdir())
    kind(about) = same_kind(about)
    for path in paths
        asked = filter(p -> p[2] isa Methods || written(p[1], p[2]), read_pairs(path))
        rows, groups = Any[], String[]
        for k in unique(kind(p[3]) for p in asked), some_of in Iterators.partition(filter(p -> kind(p[3]) == k, asked), 250)
            answers = rows_of(k, Tuple[(p[1], p[2]) for p in some_of])
            for (p, q) in zip(some_of, answers)
                !isempty(p[4]) && p[4] != string(q[3]) && println("This Julia says ", q[3], " and the file ", p[4], ": ", row(q))
            end
            append!(rows, answers); append!(groups, last.(some_of))
        end
        foreach((q, g) -> q[3] === q[4] || println(row(q), isempty(g) ? "" : "\t", g), rows, groups)
        said(rows) = "$(length(rows)) questions, $(count(is_other, rows)) differ, $(count(q -> q[4] isa String && !is_other(q), rows)) can't tell"
        foreach(g -> isempty(g) || println(g, ": ", said(rows[groups .== g])), unique(groups))
        println("$path: ", said(rows))
    end
end
"Is this a difference, and no \"can't tell\"?"
is_other(q) = is_text(q[5]) ? q[4] != q[3] && any(s -> startswith(q[4], s), ("runs", "none fits", "ambiguous", "in ")) : q[4] isa Bool ? q[4] != q[3] : any(s -> startswith(q[4], s), ("fits", "it doesn't", "the members"))

# ---- Cutting a difference down

"This type with one thing in it taken away or made simpler."
function smaller(@nospecialize(t))
    found, it = Any[], Any[t]
    may(f) = try
        push!(found, f())
    catch e
        e isa Union{InterruptException,StackOverflowError} && rethrow()
    end
    ps = parts(t)
    foreach(p -> push!(found, p isa Core.TypeofVararg ? p.T : p), ps)
    if is_tuple(t)
        qs = members_of(t)
        n = length(qs)
        foreach(i -> may(() -> Tuple{replaced(qs, i)...}), 1:n)
        n > 0 && Base.isvarargtype(qs[n]) && (may(() -> Tuple{replaced(qs, n, qs[n].T)...}); may(() -> Tuple{replaced(qs, n, Vararg{qs[n].T})...}))
    elseif t isa UnionAll
        v = t.var
        v.lb === Union{} || may(() -> bounded(it[1], Union{}, v.ub))
        v.ub === Any || may(() -> bounded(it[1], v.lb, Any))
        others, lows, highs = Any[v.ub, v.lb, Int, Any], smaller(v.lb), smaller(v.ub)
        foreach(i -> may(() -> put(ps[1], v, others[i])), 1:4)
        foreach(i -> may(() -> bounded(it[1], lows[i], v.ub)), eachindex(lows)); foreach(i -> may(() -> bounded(it[1], v.lb, highs[i])), eachindex(highs))
    elseif t isa Union
        ms = Base.uniontypes(t)
        append!(found, ms)
        length(ms) > 2 && foreach(i -> may(() -> Union{replaced(ms, i)...}), eachindex(ms))
    elseif named(t) && t.name !== Array.body.body.name
        foreach(i -> may(() -> Vector{ps[i]}), eachindex(ps))
    elseif t isa Type
        foreach(x -> cost(x) < cost(t) && push!(found, x), Any[Int, Any, Nothing])
    end
    for i in eachindex(ps)
        qs = smaller(ps[i])
        foreach(j -> may(() -> with_parts(it[1], replaced(ps, i, qs[j]))), eachindex(qs))
    end
    found
end
closed_type(@nospecialize(t)) = t isa Type && t !== Union{} && isempty(Export.open_vars(t)) && has_room(t)
"Without the place `i` in each tuple of `n` types that stands this deep."
function without(@nospecialize(t), i, n, depth)
    is_tuple(t) && depth == 0 && return length(t.parameters) == n ? Tuple{replaced(members_of(t), i)...} : t
    isempty(parts(t)) && return t
    with_parts(t, Any[without(p, i, n, depth - !(t isa Union || t isa UnionAll)) for p in parts(t)])
end
swapped(@nospecialize(t), @nospecialize(x), @nospecialize(y)) = try
    instead(t, x, y, 0)
catch
    t
end

"Pairs that are a step simpler than this one."
function steps(@nospecialize(a), @nospecialize(b))
    found = Tuple[]
    foreach(x -> closed_type(x) && push!(found, (x, b)), smaller(a))
    foreach(y -> closed_type(y) && push!(found, (a, y)), smaller(b))
    for x in unique(inner_types(a)), y in Any[Int, Any, Nothing]      # the same thing on both sides
        x isa Type && isempty(Export.open_vars(x)) && cost(y) < cost(x) && places(b, x) > 0 || continue
        p = (swapped(a, x, y), swapped(b, x, y))
        all(closed_type, p) && push!(found, p)
    end
    for depth in 0:2, n in 1:4, i in 1:n
        p = try
            (without(a, i, n, depth), without(b, i, n, depth))
        catch
            continue
        end
        all(closed_type, p) && push!(found, p)
    end
    before = cost(a) + cost(b)
    sort!(unique(p -> (plain_text(p[1]), plain_text(p[2])), filter(p -> cost(p[1]) + cost(p[2]) < before, found)); by = p -> cost(p[1]) + cost(p[2]))
end

"The steps for a question of this kind. The left side of `fits` stays a tuple of types that values have."
function steps(about, @nospecialize(a), @nospecialize(b))
    if is_built(about)
        ok = Any[t for t in smaller(a) if is_tuple(t) && cost(t) < cost(a) && length(t.parameters) >= 2 && all(closed_type, t.parameters) && (about == UNION_OF || t.parameters[1] isa UnionAll && length(t.parameters) == 2)]
        found = Tuple[]
        for t in sort!(ok; by = cost)
            u = try
                built_of(about, t)
            catch
                continue
            end
            u === Union{} || push!(found, (t, u))
        end
        return found
    end
    about == CHOICE && return choice_steps(a, b)
    about in ("fits", "beats") || return steps(a, b)
    a_signature(@nospecialize(t)) = closed_type(t) && is_tuple(Base.unwrap_unionall(t))
    about == "beats" && return filter(p -> all(a_signature, p) && typeintersect(p...) !== Union{}, steps(a, b))
    given = members_of(a)
    found = Tuple[(a, y) for y in smaller(b)]
    for (i, x) in enumerate(given)
        push!(found, (without(a, i, length(given), 0), without(b, i, length(given), 0)))
        x isa Core.TypeEgal && foreach(y -> closed_type(y) && push!(found, (Tuple{replaced(given, i, Core.Typeof(y))...}, b)), smaller(x.T))
    end
    append!(found, filter(p -> p[1] isa DataType && all(x -> x isa Core.TypeEgal || isconcretetype(x), p[1].parameters), steps(a, b)))
    before = cost(a) + cost(b)
    sort!(filter(p -> all(a_signature, p) && cost(p[1]) + cost(p[2]) < before, found); by = p -> cost(p[1]) + cost(p[2]))
end
"rc1's answer. A type can be so odd that it throws."
is_sub(@nospecialize(a), @nospecialize(b)) = try
    a <: b
catch e
    e isa InterruptException && rethrow()
    nothing
end
same_kind(about) = is_built(about) || is_text(about) || about in ("fits", "beats") ? about : "<:"

function shrink(path, out)
    start_export()
    start_asking(mktempdir())
    left = Any[]
    for line in eachline(path)
        about, rc1, ours, a, b = split(line, '\t')
        is_text(about) || ours in ("true", "false") || any(s -> startswith(ours, s), ("fits", "it doesn't", "the members")) || continue
        push!(left, Any[read_type(a), about == CHOICE ? Methods(map(read_type, split(b, " ; "))) : read_type(b), is_text(about) ? String(rc1) : rc1 == "true", String(about), 1, line, ours in ("true", "false") ? ours == "true" : String(ours)])
    end
    done = Any[]
    for round in 1:60
        isempty(left) && break
        next = Dict{Int,Tuple}()
        for kind in unique(same_kind(q[4]) for q in left)
            tried = Tuple[]
            for (i, q) in enumerate(left)
                same_kind(q[4]) == kind || continue
                hits = filter(p -> can_print(p...) && (p[2] isa Methods ? all(written, p[2].sigs) && written(p[1]) : written(p...)) && (kind != "<:" || is_sub(p...) === q[3]), steps(kind, q[1], q[2]))
                foreach(p -> push!(tried, (p..., i)), first(hits, 40))
            end
            for some_of in Iterators.partition(tried, 250)
                rows = rows_of(kind, Tuple[(a, b) for (a, b, _) in some_of])
                kind == CHOICE && (some_of = filter(p -> any(r -> r[1] === p[1] && r[2] === p[2], rows), collect(some_of)))     # Julia didn't take some functions
                for (r, (a, b, i)) in zip(rows, some_of)
                    is_other(r) && sort_of(kind, r[4]) === sort_of(kind, left[i][7]) && sort_of(kind, r[3]) == sort_of(kind, left[i][3]) || continue
                    haskey(next, i) || (next[i] = (a, b, r[3], r[4]))
                end
            end
        end
        kept = Dict{String,Any}()
        for (i, q) in enumerate(left)
            haskey(next, i) || (push!(done, q); continue)
            q[1], q[2], q[3], q[7] = next[i]
            name = string(same_kind(q[4]), plain_text(q[1]), "|", plain_text(q[2]), "|", q[3], q[7])
            haskey(kept, name) ? (kept[name][5] += q[5]) : (kept[name] = q)
        end
        left = collect(values(kept))
        println("round $round: $(length(left)) go on, $(length(done)) are done"); flush(stdout)
    end
    sums = Dict{String,Any}()
    for q in [done; left]
        name = string(q[3], "\t", q[7], "\t", plain_text(q[1]), "\t", plain_text(q[2]))
        name = same_kind(q[4]) * name
        haskey(sums, name) ? (sums[name][5] += q[5]) : (sums[name] = q)
    end
    open(out, "w") do io
        for (_, q) in sort!(collect(sums); by = p -> (-p[2][5], p[1]))
            println(io, join((q[5], q[3], q[7], plain_text(q[1]), plain_text(q[2]), q[6]), '\t'))
        end
    end
end

# ---- Who is right?

const VALUES_OF = Any[Int, Float64, Nothing, UInt8, Tuple{}, Tuple{Int}, Vector{Int}]
const STAND_INS = Any[Int, Float64, Nothing, Any, Real, Integer, Union{Int,Nothing}, Union{Int,Float64}, Tuple{Int}]
"Types of values that may lie in this type, a few hundred at most: of each shape some. rc1 says later if they do."
function kinds_in(@nospecialize(t), budget = 400)
    t isa Union && return unique(vcat(kinds_in(t.a, budget ÷ 2), kinds_in(t.b, budget ÷ 2)))
    if t isa UnionAll
        v = t.var
        found = Any[]
        choices = unique(Any[STAND_INS; v.lb === Union{} ? Any[] : Any[v.lb]; v.ub; TypeVar[]])
        for x in choices
            isempty(Export.open_vars(x)) && (v.lb === Union{} || v.lb <: x) && x <: v.ub || continue
            u = try
                put(t.body, v, x)
            catch
                continue
            end
            append!(found, kinds_in(u, max(20, budget ÷ 6)))
        end
        return unique(found)
    end
    if is_tuple(t)
        ps, rows = members_of(t), Any[Any[]]
        open_end = !isempty(ps) && Base.isvarargtype(ps[end])
        fixed = open_end ? ps[1:end-1] : ps
        each = Any[kinds_in(p, 60) for p in fixed]
        most(xs, n) = length(xs) <= n ? xs : xs[1:n]
        width = max(3, floor(Int, budget^(1 / max(1, length(ps) + 2open_end))))
        for xs in each
            rows = Any[Any[r; x] for r in rows for x in most(xs, width)]
        end
        if open_end
            xs = most(kinds_in(ps[end].T, 60), width)
            more, last = copy(rows), rows
            for _ in 1:(isdefined(ps[end], :N) && ps[end].N isa Int ? ps[end].N : 3)
                last = Any[Any[r; x] for r in last for x in xs]
                append!(more, last)
                length(more) > 4budget && break
            end
            rows = more
        end
        return Any[Tuple{r...} for r in rows]
    end
    is_type_of(t) && return is_part(t.T) ? Any[Core.Typeof(t.T)] : Any[]
    isconcretetype(t) && return Any[t]
    t === Any && return VALUES_OF
    t isa DataType && t.name === Ref.body.name && return Any[Base.RefValue{t.parameters...}]
    t isa DataType && t.name === AbstractArray.body.body.name && return Any[Array{t.parameters...}]
    Any[x for x in VALUES_OF if x <: t]
end
"The type of a value that lies in `a` and not in `b`; `nothing` if none of those tried does."
function witness(@nospecialize(a), @nospecialize(b))
    for x in sort!(kinds_in(a); by = cost)
        is_sub(x, a) === true && is_sub(x, b) === false && return x
    end
    nothing
end

"Does `v` stand where only an equal type will do?"
is_tight(@nospecialize(t), v) = t isa Union ? is_tight(t.a, v) || is_tight(t.b, v) : t isa UnionAll ? is_tight(t.body, v) || is_tight(t.var.lb, v) || is_tight(t.var.ub, v) :
    is_tuple(t) ? any(p -> is_tight(p, v), t.parameters) : t isa Core.TypeofVararg ? is_tight(t.T, v) || isdefined(t, :N) && t.N === v : t isa TypeVar ? false : v in Export.open_vars(t)
"The type as a list of types without unions in covariant places. A variable below a union counts as one, unless it stands in an invariant place or has a lower bound."
function arms(@nospecialize(t))
    t isa Union && return vcat(arms(t.a), arms(t.b))
    if t isa UnionAll
        v = t.var
        split_up = v.ub isa Union && v.lb === Union{} && !is_tight(t.body, v)
        split_up && return reduce(vcat, Any[(x = bounded(t, Union{}, m); x isa UnionAll ? Any[UnionAll(x.var, u) for u in arms(x.body)] : arms(x)) for m in Base.uniontypes(v.ub)])
        return Any[UnionAll(v, u) for u in arms(t.body)]
    end
    is_tuple(t) || return Any[t]
    rows = Any[Any[]]
    for p in t.parameters
        qs = p isa Core.TypeofVararg ? Any[p] : arms(p)
        rows = Any[Any[r; q] for r in rows for q in qs]
    end
    Any[Tuple{r...} for r in rows]
end

"The same list, and each `Vararg` at the end of a tuple also as none, one, two and three members."
function arms_and_lengths(@nospecialize(t))
    found = arms(t)
    for u in copy(found), n in 0:3
        v = try
            of_length(u, n)
        catch
            continue
        end
        v === u || append!(found, arms(v))
    end
    found
end
function of_length(@nospecialize(t), n)
    is_tuple(t) || t isa UnionAll || t isa Union || return t
    is_tuple(t) || return with_parts(t, Any[of_length(p, n) for p in parts(t)])
    ps = members_of(t)
    if !isempty(ps) && Base.isvarargtype(ps[end]) && !(isdefined(ps[end], :N))
        ps = Any[ps[1:end-1]; fill(ps[end].T, n)]
    end
    Tuple{Any[of_length(p, n) for p in ps]...}
end
"The same type with each tuple of unions written as a union of tuples, in invariant places too."
function spread_out(@nospecialize(t))
    isempty(parts(t)) && return t
    u = with_parts(t, Any[spread_out(p) for p in parts(t)])
    is_tuple(u) ? Union{arms(u)...} : u
end

# A row of the answer: how many, rc1, ours, the type of a value that only the left has, and what the definition says if the left is taken apart, if that is
# done with each Vararg too, and if both sides are spread out; left, right.
function judge(path, out)
    start_export()
    start_asking(mktempdir())
    rows = [split(line, '\t') for line in eachline(path)]
    asked = Tuple[]
    tries(f, @nospecialize(x)) = try
        f(x)
    catch e
        e isa InterruptException && rethrow()
        Any[]
    end
    for (i, r) in enumerate(rows)
        a, b = read_type(r[4]), read_type(r[5])
        for (how, list) in enumerate((tries(arms, a), tries(arms_and_lengths, a)))
            foreach(x -> closed_type(x) && written(x, b) && push!(asked, (x, b, i, how)), list)
        end
        x, y = tries(spread_out, a), tries(spread_out, b)
        x isa Type && y isa Type && written(x, y) && push!(asked, (x, y, i, 3))
    end
    answers = Any[]
    foreach(c -> append!(answers, definition(Tuple[(a, b) for (a, b, _, _) in c])), Iterators.partition(asked, 250))
    open(out, "w") do io
        for (i, r) in enumerate(rows)
            a, b = read_type(r[4]), read_type(r[5])
            says(how) = (mine = [o for ((_, _, j, h), o) in zip(asked, answers) if j == i && h == how]; any(==(false), mine) ? "false" : isempty(mine) || !all(==(true), mine) ? "unsure" : "true")
            x = witness(a, b)
            println(io, join((r[1:3]..., x === nothing ? "-" : plain_text(x), says(1), says(2), says(3), r[4], r[5]), '\t'))
        end
    end
end

"""
A type between the two by which rc1 contradicts itself, or `nothing`. After its no: `a <: c` and `c <: b`. After its yes: `c <: a`, and not `c <: b`.
What is tried: the two types, each a few small changes away.
"""
function contradiction(@nospecialize(a), @nospecialize(b), yes)
    tried = Set{String}()
    near = Any[smaller(a); smaller(b); spread_out(a); spread_out(b); arms(a); arms(b)]
    for _ in 1:1500
        push!(near, try
            t = chance(0.5) ? a : b
            for _ in 1:draw((1, 1, 2))
                t = chance(0.2) ? reused(t) : changed(t, Any[])
            end
            t
        catch e
            e isa InterruptException && rethrow()
            nothing
        end)
    end
    for c in near
        closed_type(c) && cost(c) <= 40 && can_print(c) || continue
        name = plain_text(c)
        name in tried && continue
        push!(tried, name)
        (yes ? is_sub(c, a) === true && is_sub(c, b) === false : is_sub(a, c) === true && is_sub(c, b) === true) && return c
    end
    nothing
end
"The closed types inside some types, what `Any` and the bounds make of their open ones, and with few of them the unions of two."
function pieces(ts...)
    some = Any[Any, Union{}]
    function look(@nospecialize(t))
        t isa Union{Core.TypeofVararg,Core.TypeEq,Core.TypeEgal} && return look(t.T)
        t isa Type || return
        x = t
        for v in Export.open_vars(t)
            x = try UnionAll(v, x){v.ub} catch; return end
        end
        isempty(Export.open_vars(x)) && push!(some, x)
        t isa UnionAll ? foreach(look, (t.var.lb, t.var.ub, t.body)) : foreach(look, parts(t))
    end
    foreach(look, ts)
    some = unique(plain_text, some)
    length(some) <= 20 ? unique(plain_text, Any[some; Any[Union{x,y} for x in some for y in some]]) : some
end
put_in(@nospecialize(t), @nospecialize(x)) = try t{x} catch e; e isa InterruptException && rethrow(); nothing end
"Values from `some` for the variables of `t where …` with which rc1 says yes to `a <: t`, and that type; `nothing` if none of those tried does."
function right_values(@nospecialize(a), @nospecialize(t), some, left = 3)
    t isa UnionAll || return is_sub(a, t) === true ? (Any[], t) : nothing
    left == 0 && return nothing
    for x in (left > 1 ? first(some, 40) : some)
        u = put_in(t, x)
        u === nothing && continue
        found = right_values(a, u, some, left - 1)
        found === nothing || return (Any[x; found[1]], found[2])
    end
    nothing
end
"Values for the variables of `a`, in it or in a parameter of it, that make a type which isn't below `b`, though rc1 said yes to `a <: b`."
function left_values(@nospecialize(a), @nospecialize(b), some)
    if a isa UnionAll
        for x in first(some, 60)
            u = put_in(a, x)
            u !== nothing && (is_tight(a.body, a.var) || is_sub(u, a) === true) && is_sub(u, b) === false && return "$(plain_text(u)) isn't below $(plain_text(b))"
        end
    elseif a isa Union{Core.TypeEq,Core.TypeEgal} && b isa Union{Core.TypeEq,Core.TypeEgal}
        return left_values(a.T, b.T, some)
    elseif a isa DataType && b isa DataType && length(a.parameters) == length(b.parameters) && (a.name === b.name || a.name === Base.RefValue.body.name)
        for (x, y) in zip(a.parameters, b.parameters)
            x isa Type && y isa Type || continue
            found = left_values(x, y, some)
            found === nothing || return found
        end
    end
    nothing
end
"""
How rc1's answer to `a <: b` contradicts others of its own; `nothing` if that isn't found. Its yes: a value or an instance of `a` that isn't in `b`, or no
values for the variables of `b` with which it says yes (with a closed `a`). Its no: values with which it says yes. Also a type between the two.
Second: values that show that its yes is right, as far as was looked.
"""
function against_itself(@nospecialize(a), @nospecialize(b), yes)
    some = pieces(a, b)
    fit = a isa UnionAll ? nothing : right_values(a, b, some)
    names = fit === nothing ? "" : join(map(plain_text, fit[1]), ", ")
    if yes
        x = witness(a, b)
        x === nothing || return "a value of type $(plain_text(x))", ""
        x = left_values(a, fit === nothing ? b : fit[2], some)
        x === nothing || return x, ""
        fit === nothing && b isa UnionAll && !(a isa UnionAll) && return "no values fit", ""
    elseif fit !== nothing
        return "yes with $names", ""
    end
    c = contradiction(a, b, yes)
    c === nothing || return "$(plain_text(c)) lies between", names
    n = instances_below(a, b, some)
    n < 5 ? (nothing, names) : yes ? (nothing, "each of $n instances lies below") : ("each of $n instances lies below", "")
end
"How many types `a` becomes with values for its outer variables, if rc1 says of all of them, or with values for the variables of `b`, that they lie below; otherwise 0."
function instances_below(@nospecialize(a), @nospecialize(b), some)
    a isa UnionAll || return 0
    n = 0
    for x in first(some, 40)
        u = put_in(a, x)
        u === nothing && continue
        m = u isa UnionAll ? instances_below(u, b, first(some, 12)) : Int(is_sub(u, b) === true || right_values(u, b, some) !== nothing)
        m == 0 && return 0
        n += m
    end
    n
end
"Do values show that a closed `a` doesn't lie below `b`? Inside another type: that the two types there aren't equal. rc1 is only asked where a value of one kind lies."
function values_apart(@nospecialize(a), @nospecialize(b))
    a isa UnionAll || b isa UnionAll || a isa Union || b isa Union || return parts_apart(a, b)
    witness(a, b) !== nothing
end
function parts_apart(@nospecialize(a), @nospecialize(b))
    equal(x, y) = !(x isa Type && y isa Type) || !(values_apart(x, y) || values_apart(y, x))
    a isa Union{Core.TypeEq,Core.TypeEgal} && b isa Union{Core.TypeEq,Core.TypeEgal} && return !equal(a.T, b.T)
    a isa DataType && b isa DataType || return witness(a, b) !== nothing
    witness(a, b) === nothing || is_tuple(a) || a.name !== b.name || return any(p -> !equal(p...), zip(a.parameters, b.parameters))
    if is_tuple(a) && is_tuple(b) && length(a.parameters) == length(b.parameters) && !any(Base.isvarargtype, (a.parameters..., b.parameters...))
        return any(p -> p[1] isa Type && p[2] isa Type && values_apart(p...), zip(a.parameters, b.parameters))
    end
    a.name === b.name && !is_tuple(a) && length(a.parameters) == length(b.parameters) && return any(p -> !equal(p...), zip(a.parameters, b.parameters))
    witness(a, b) !== nothing
end
"""
Are there values for the variables of `b` with which it holds the closed `a`, going by values? They are tried from the pieces of the two types: first alone, then
in unions of two. `nothing` if the time runs out.
"""
function fitting(@nospecialize(a), @nospecialize(b), seconds = 8)
    until, late = time() + seconds, false
    function go(@nospecialize(t), some)
        t isa UnionAll || return !values_apart(a, t)
        for v in some
            late |= time() > until
            late && return false
            u = put_in(t, v)
            u === nothing || !is_tight(t.body, t.var) && is_sub(u, t) !== true || !go(u, some) || return true
        end
        false
    end
    some = pieces(a, b)
    go(b, first(some, 20)) || go(b, some) ? true : late ? nothing : false
end
"""
What values say about `a <: b`: `false` if there is a value of `a`, or a choice for its variables, for which none of the choices for the variables of `b` fits;
`nothing` if that can't be told in time.
"""
function by_values(@nospecialize(a), @nospecialize(b), some)
    function closed(@nospecialize(x), n)
        x isa UnionAll || return Any[x]
        # Julia makes no tuple with a `Union{}` in it, so for that value rc1's yes has to do
        reduce(vcat, Any[(u = put_in(x, v); u === nothing || v === Union{} && is_sub(u, b) === true ? Any[] : closed(u, 4)) for v in first(some, n)]; init = Any[])
    end
    # The variables of a tuple may stand for one concrete type, so there it goes by the types of values: first those that rc1 leaves out of `b`
    function kinds()
        a isa DataType && all(p -> p isa Core.TypeEgal || isconcretetype(p), a.parameters) && return Any[a]      # the types of a call's arguments
        inside = filter(x -> is_sub(x, a) === true, sort!(kinds_in(a); by = cost))
        out = filter(x -> is_sub(x, b) === false, inside)
        [first(out, 5); first(filter(x -> !(x in out) && any(p -> !(p isa DataType && isempty(p.parameters)), x.parameters), inside), 12)]
    end
    outside = is_tuple(Base.unwrap_unionall(a)) ? kinds() : closed(a, 8)
    said, until = true, time() + 40
    for x in outside
        fits = time() > until ? nothing : fitting(x, b)
        fits === false && return false
        fits === nothing && (said = nothing)
    end
    said
end
"For each difference in a file: does rc1 contradict itself? The rows go to OUT with the reason in front."
function contradictions(path, out)
    open(out, "w") do io
        for (a, b, kind, rc1, _) in read_pairs(path)
            (is_built(kind) || is_text(kind) || kind == "beats") && continue
            Random.seed!(RNG, 1)
            why, fit = against_itself(a, b, rc1 == "true")
            println(io, something(why, ""), '\t', fit, '\t', join((kind, rc1, "by values: $(by_values(a, b, pieces(a, b)))", plain_text(a), plain_text(b)), '\t'))
            flush(io)
        end
    end
end
