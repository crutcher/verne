# Two more kinds of question for `questions.jl --families`, which decide what a call runs: which one of a few methods, and where two types meet.

# ---- Which method of a new function runs?

const CHOICE = "method choice"
"The signatures of one function. In a row they stand with ` ; ` between them."
struct Methods
    sigs::Vector{Any}
end
plain_text(m::Methods) = join(map(plain_text, m.sigs), " ; ")
cost(m::Methods) = sum(cost, m.sigs)
Base.string(m::Methods) = plain_text(m)

"A signature of one to three arguments. They share the variables, and what they are comes from a family."
function some_signature(f, n = draw((1, 1, 2, 2, 3)))
    vars = TypeVar[]
    foreach(i -> push!(vars, variable((:T, :S)[i], vars)), 1:draw((0, 1, 1, 2)))
    one() = (k = draw(1:10); k <= 5 ? with_top(f, vars) : k <= 7 && !isempty(vars) ? draw(vars) : k == 8 ? Type{isempty(vars) ? with_top(f, vars) : draw(vars)} : draw(PLAINS))
    args = Any[one() for _ in 1:n]
    chance(0.15) && (args[n] = Vararg{args[n]})
    foldr(UnionAll, vars; init = Tuple{args...})
end
is_signature(@nospecialize(t)) = (u = Base.unwrap_unionall(t); is_tuple(u) && all(p -> p !== Union{}, u.parameters))
function some_methods()
    f = draw(last.(FAMILIES))
    sigs = Any[accepted(() -> some_signature(f), 22)]
    n = length(Base.unwrap_unionall(sigs[1]).parameters)
    for _ in 1:draw((1, 1, 2, 2, 3, 4, 5))
        old = Any[draw(sigs)]
        push!(sigs, accepted(() -> chance(0.3) ? some_signature(f, n) : chance(0.35) ? reused(old[1]) : chance(0.3) ? changed(changed(old[1], Any[]), Any[]) : changed(old[1], Any[]), 24))
    end
    all(is_signature, sigs) || error("not a signature")
    different = Any[]
    foreach(s -> any(t -> same_type(s, t), different) || push!(different, s), sigs)
    Methods(different)
end

"A type that a value has, below `t`. It throws if this finds none."
function type_of_value(@nospecialize(t))
    t isa UnionAll && return type_of_value(filled_simply(t.body, TypeVar[t.var]))
    t isa Union && return type_of_value(draw(Base.uniontypes(t)))
    is_type_of(t) && return Core.Typeof(chance(0.3) ? changed(t.T, Any[]) : t.T)
    t === Any && return draw(Any[Int, Float64, Nothing, String, Vector{Int}, Vector{Any}, Tuple{Int}, Core.Typeof(Int), Core.Typeof(Any)])
    t === Real && return draw(Any[Int, Float64])
    t === Integer && return draw(Any[Int, Bool])
    is_tuple(t) && return Tuple{arguments_below(t)...}
    t isa DataType && t.name === Ref.body.name && return Base.RefValue{t.parameters[1]}
    t isa DataType && isconcretetype(t) ? t : error("no value")
end
function arguments_below(t::DataType)
    found = Any[]
    for p in t.parameters, _ in 1:(p isa Core.TypeofVararg ? draw(0:2) : 1)
        push!(found, type_of_value(p isa Core.TypeofVararg ? p.T : p))
    end
    found
end
"The types of a call that may fit this signature."
function some_call(@nospecialize(sig))
    vs, body = TypeVar[], sig
    while body isa UnionAll
        push!(vs, body.var); body = body.body
    end
    types = arguments_below(filled_simply(body, vs))
    all(closed_argument, types) || error("open")
    types
end

"A new function with these methods, each at the line of its place in the list. `nothing` if Julia doesn't take one, or if one replaces another."
new_function(m::Methods) = get!(() -> made_function(m), MADE, plain_text(m))
const MADE = Dict{String,Any}()
function made_function(m::Methods)
    name = gensym(:choice)
    f = Core.eval(Main, Expr(:function, name))
    for (i, sig) in enumerate(m.sigs)
        wheres, body = Any[], Meta.parse(plain_text(sig))
        while body isa Expr && body.head == :where
            append!(wheres, body.args[2:end]); body = body.args[1]
        end
        call = Expr(:call, name, (Expr(:(::), a) for a in body.args[2:end])...)
        foreach(w -> call = Expr(:where, call, w), wheres)
        try
            Core.eval(Main, Expr(:function, call, Expr(:block, LineNumberNode(i, :choice), nothing)))
        catch e
            e isa InterruptException && rethrow()
            return nothing
        end
    end
    ms = sort!(collect(Method, Base.invokelatest(methods, f)); by = x -> x.line)
    [x.line for x in ms] == eachindex(m.sigs) ? (f, ms) : nothing
end

"The static parameters of this match. For one without a value rc1 may give a new variable; the definition gives the signature's own."
function statics(best)
    given, sig = Any[], best.method.sig
    for p in best.sparams
        push!(given, val(unset(p) isa TypeVar ? sig.var : unset(p)))
        sig = sig.body
    end
    given
end

const CHOICE_ASKER = replace(FIT_ASKER,
    "from julia.Rows use Verdict, fails, holds, unsure" => "from julia.Rows use Choice, Verdict, fails, holds, nobody, runs, several, unsettled, unsure",
    "use Bool, cond, false, true," => "use Bool, cond, false, not, true,", "ask, beats, doubtful" => "ask, beats, choose, doubtful", "use defs, fitted, specific" => "use choices, defs, fitted, specific") * """

abbrev same_statics : List Val → List Val → Bool
same_statics [] [] = true
same_statics (a ∷ l) (b ∷ m) = same_given a b && same_statics l m
same_statics _ _ = false

-- 0 none fits, 1 ambiguous, 2 can't tell and why, 3 this one runs, 4 the one that rc1 runs, with other static parameters
abbrev one_choice : List Ty × Choice → ℕ × Text
one_choice (ts, want) = elim (choose defs (len defs.events) ts) [
    runs i vs ↦ elim want [ runs j ws ↦ cond (eqb i j && not (same_statics vs ws)) ((4, i ∷ [])) ((3, i ∷ [])) | _ ↦ (3, i ∷ []) ]
  | nobody ↦ (0, [])
  | several ↦ (1, [])
  | unsettled why ↦ (2, why)
  ]
"""
"What rc1 and the definition do with each call, `(types of the arguments, Methods)`. A call whose function Julia doesn't take is left out."
function choice_answers(calls)
    foreach(x -> x.times = 0, Export.NAMED); empty!(Export.NAMED); Export.COUNTING[] = true
    methods_, asked = Method[], Any[]
    for (types, m) in calls
        made = new_function(m)
        made === nothing && continue
        f, ms = made
        world = Base.get_world_counter()
        all(x -> written(x.sig), ms) && written(types...) || continue
        first_one = findfirst(x -> x === ms[1], methods_)
        first_one === nothing && (append!(methods_, ms); foreach(x -> home(x.module), ms); first_one = length(methods_) - length(ms) + 1)
        tt = Tuple{Core.Typeof(f),types...}
        fitting, best = filter(x -> tt <: x.sig, ms), Export.K.choose(tt, world)       # `_methods_by_ftype` leaves out some that are ambiguous
        given = best === nothing ? app(isempty(fitting) ? "nobody" : "several") : app("runs", findfirst(x -> x === best.method, methods_) - 1, statics(best))
        rc1 = best === nothing ? (isempty(fitting) ? "none fits" : "ambiguous") : "runs $(best.method.line)"
        push!(asked, (Any[Core.Typeof(f),types...], given, length(fitting), best, types, m, first_one, rc1))
    end
    empty!(MADE)
    isempty(asked) && return Any[]
    write_questions(0, 0, questions_file(), [], [], Any[q[1:4] for q in asked], methods_, [])
    said = answered(CHOICE_ASKER, "choices", "one_choice", length(asked), (code, place = 0) -> (code, place))
    map(zip(asked, said)) do (q, s)
        ours = s isa String ? s : s[1] == 0 ? "none fits" : s[1] == 1 ? "ambiguous" : string("runs ", s[2] + 2 - q[7], s[1] == 4 ? " with other static parameters" : "")
        (Tuple{q[5]...}, q[6], q[8], ours, CHOICE)
    end
end
function ask_choices(n, seen)
    calls = Any[]
    for _ in 1:200n
        length(calls) >= n && break
        try
            m = some_methods()
            length(m.sigs) > 1 && new_function(m) !== nothing || continue
            some = Any[some_call(draw(m.sigs)) for _ in 1:4]
            for types in some
                sum(cost, types; init = 0) <= 24 && can_print(Tuple{types...}, m.sigs...) && all(written, m.sigs) && written(types...) || continue
                name = string(plain_text(Tuple{types...}), "|", plain_text(m))
                name in seen || (push!(seen, name); push!(calls, (types, m)))
            end
        catch e
            e isa Union{InterruptException,StackOverflowError} && rethrow()
        end
    end
    choice_answers(first(calls, n))
end

"Calls that are a step simpler: a method less, an argument less, or something in a type."
function choice_steps(given::DataType, m::Methods)
    found, args, n = Any[], members_of(given), length(given.parameters)
    length(m.sigs) > 1 && foreach(i -> push!(found, (given, Methods(replaced(m.sigs, i)))), eachindex(m.sigs))
    for i in 1:n
        push!(found, (without(given, i, n, 0), Methods(Any[without(s, i, n, 0) for s in m.sigs])))
        x = args[i]
        ys = x isa Core.TypeEgal ? Any[Core.Typeof(y) for y in smaller(x.T) if closed_type(y)] : filter(y -> closed_type(y) && (y isa Core.TypeEgal || isconcretetype(y)), smaller(x))
        foreach(y -> push!(found, (Tuple{replaced(args, i, y)...}, m)), ys)
    end
    foreach(i -> foreach(y -> closed_type(y) && is_signature(y) && push!(found, (given, Methods(replaced(m.sigs, i, y)))), smaller(m.sigs[i])), eachindex(m.sigs))
    for x in unique(reduce(vcat, map(inner_types, m.sigs))), y in Any[Int, Any, Nothing]      # the same thing everywhere
        x isa Type && isempty(Export.open_vars(x)) && cost(y) < cost(x) || continue
        g, sigs = swapped(given, x, y), Any[swapped(s, x, y) for s in m.sigs]
        closed_type(g) && all(a -> a isa Core.TypeEgal || isconcretetype(a), g.parameters) && all(s -> closed_type(s) && is_signature(s), sigs) && push!(found, (g, Methods(sigs)))
    end
    before = cost(given) + cost(m)
    sort!(filter(p -> cost(p[1]) + cost(p[2]) < before, found); by = p -> cost(p[1]) + cost(p[2]))
end

# ---- Where do two types meet?

const MEETING = "typeintersect"
const MEET_ASKER = """
from Prim.Native.Nat use ℕ
from std.Bool use Bool, cond
from std.List use List, [], ◌∷◌
from std.Option use none, some
from julia.State use Text, Ty, bottom
from julia.Types use same_ty
from julia.Lists use each, from, upto
from julia.Intersect use intersection
from asked.Questions use defs, subtypes

-- 0 nowhere, 1 in the left type, 3 in the right one, 4 in another one, 2 can't tell
abbrev met : Ty × Ty × Bool → ℕ × Text
met (a, b, _) = elim (intersection defs a b) [
    some (t, _) ↦ cond (same_ty t bottom) ((0, [])) (cond (same_ty t a) ((1, [])) (cond (same_ty t b) ((3, [])) ((4, []))))
  | none ↦ (2, [])
  ]
"""
"Names such as those that printing a type compares with."
const ALIASES = Any[Vector, Matrix, Array, Type, Ref, Dict, Pair, Tuple, AbstractVector, AbstractArray, AbstractDict, Vector{<:Real}, Type{<:Real}, NTuple{2}, Any, DataType, Union{Vector,Nothing}]
function meeting_pair(f)
    p = family_pair(f)
    p === nothing && return nothing
    chance(0.25) ? (p[1], draw(ALIASES)) : p
end
same_type(@nospecialize(a), @nospecialize(b)) = a <: b && b <: a
function meeting_answers(pairs)
    isempty(pairs) && return Any[]
    batch(questions_file(), 0, Tuple[(a, b, false, "") for (a, b) in pairs])
    said = answered(MEET_ASKER, "subtypes", "met", length(pairs), code -> code)
    map(zip(pairs, said)) do ((a, b), s)
        r = typeintersect(a, b)
        s isa String && return (a, b, "in $(plain_text(r))", isempty(s) ? "no rule for how these overlap" : s, MEETING)
        other = s == 4 && a isa Union ? filter(is_type_of, Base.uniontypes(a)) : Any[]      # the one arm that is a `Type{X}`
        t = s == 0 ? Union{} : s == 1 ? a : s == 3 ? b : length(other) == 1 ? other[1] : return (a, b, "in $(plain_text(r))", "in another type", MEETING)
        (a, b, "in $(plain_text(r))", same_type(t, r) ? "in $(plain_text(r))" : "in $(plain_text(t))", MEETING)
    end
end
function ask_meetings(n, seen)
    pairs = Tuple[]
    for _ in 1:100_000
        length(pairs) >= n && break
        p = meeting_pair(draw(last.(FAMILIES)))
        p === nothing && continue
        a, b = plain_text(p[1]), plain_text(p[2])
        (a == b || string(a, "|", b) in seen || !can_print(p...) || !written(p...)) && continue
        push!(seen, string(a, "|", b), string(b, "|", a))
        push!(pairs, p, (p[2], p[1]))
    end
    meeting_answers(first(pairs, n))
end

# ---- Both

is_text(about) = about in (CHOICE, MEETING)
"What stays while a difference is cut down: not which method runs, but that one does; not where two types meet, but whether they do."
function sort_of(about, @nospecialize(answer))
    about == CHOICE ? replace(answer, r" \d+" => "") : about == MEETING ? answer == "in Union{}" : answer
end
