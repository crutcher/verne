# questions.jl --flood N SEED DIRECTORY
# Draw two tuples with the same layout. Draw their variables and bounds independently.
# Keep the answer from <: itself, even when a value contradicts it.
const ATOMS = Any[Int, Nothing, Float64, Integer, Real, Number, Union{Int,Nothing}, Union{Int,Float64}]

function chain()
    root = draw(ATOMS)
    a = draw((TypeVar(:A), TypeVar(:A), TypeVar(:A, root), TypeVar(:A, root, Any)))
    vs = TypeVar[a]
    for name in (:B, :C)[1:draw((0, 0, 1, 1, 1, 2, 2))]
        p = last(vs)
        edge = chance(0.17) ? Union{p,draw((Nothing, Int))} : p
        push!(vs, chance(0.5) ? TypeVar(name, edge) : TypeVar(name, edge, Any))
    end
    vs
end

function side(layout, count)
    vs = chain()
    n = TypeVar(:N)
    parts = Any[]
    count == :value && push!(parts, Val{n})
    count == :length && push!(parts, NTuple{n,draw(ATOMS)})
    for shape in layout
        x = chance(0.12) ? draw(ATOMS) : chance(0.6) ? last(vs) : draw(vs)
        push!(parts, shape == :vector ? Vector{x} : shape == :tuple ? Tuple{x} :
            shape == :union ? Union{x,draw((Int, Nothing, Float64))} : x)
    end
    if count != :none
        chance(0.35) && push!(parts, draw(ATOMS))
        x = chance(0.6) ? last(vs) : draw(ATOMS)
        push!(parts, Vararg{x,n})
    end
    foldr(UnionAll, vs; init = UnionAll(n, Tuple{parts...}))
end

function drawn_pair()
    # Reserve some draws for plain positions so that a wrapper cannot mask a bound.
    if chance(0.25)
        layout = fill(:plain, draw(1:3))
        return side(layout, :none), side(layout, :none)
    end
    count = draw((:none, :none, :none, :none, :none, :value, :length, :free))
    layout = [draw((:plain, :plain, :plain, :plain, :vector, :tuple, :union))
        for _ in 1:draw(count == :none ? (1, 2, 2, 2, 3) : (0, 1, 2))]
    side(layout, count), side(layout, count)
end

# Print the constructed types without abbreviations. Number variables by binder
# order so that a dropped binder cannot make an old question look new.
function spelling(@nospecialize(t), names = IdDict{TypeVar,String}())
    spell(@nospecialize(x)) = spelling(x, names)
    if t isa UnionAll
        bounds = String[]
        while t isa UnionAll
            v = t.var
            name = string('A' + length(names))
            names[v] = name
            lo, hi = v.lb, v.ub
            push!(bounds, lo === Union{} ? (hi === Any ? name : "$name<:$(spell(hi))") :
                hi === Any ? "$name>:$(spell(lo))" : "$(spell(lo))<:$name<:$(spell(hi))")
            t = t.body
        end
        return string(spell(t), " where {", join(bounds, ","), "}")
    end
    t isa TypeVar && return names[t]
    t isa Union && return "Union{$(spell(t.a)),$(spell(t.b))}"
    t isa Core.TypeofVararg && return isdefined(t, :N) ? "Vararg{$(spell(t.T)),$(spell(t.N))}" : "Vararg{$(spell(t.T))}"
    if t isa DataType && !isempty(t.parameters)
        t.name === Base.unwrap_unionall(Array).name && t.parameters[2] === 1 && return "Vector{$(spell(t.parameters[1]))}"
        return string(t.name.name, "{", join((spell(x) for x in t.parameters), ","), "}")
    end
    string(t)
end

# Count occurrences in the actual tuple, after Julia has removed unused binders.
function shapes(@nospecialize(t))
    found, depth = Set{String}(), IdDict{TypeVar,Int}()
    while t isa UnionAll
        v = t.var
        depth[v] = 1
        for (edge, x) in (("lower", v.lb), ("upper", v.ub))
            x isa Union && push!(found, "union")
            for p in Export.open_vars(x)
                push!(found, edge)
                depth[v] = max(depth[v], depth[p] + 1)
                depth[v] >= 3 && push!(found, "three")
            end
        end
        t = t.body
    end
    seen = TypeVar[]
    for p in t.parameters
        p isa Core.TypeofVararg && isdefined(p, :N) && p.N isa TypeVar && push!(found, "count")
        p isa TypeVar || continue
        p in seen && push!(found, "repeat")
        push!(seen, p)
    end
    found
end

# Named terms are shared by the exporter. Count their uses anew for each file.
function batch(path, seed, below, more = Tuple[])
    for x in Export.NAMED
        x.times = 0
    end
    empty!(Export.NAMED)
    Export.COUNTING[] = true
    for (a, b, _, _) in Iterators.flatten((below, more))
        written(a, b) || error("unexportable pair")
    end
    write_questions(length(below), seed, path, below, more, [], [], [])
end

function flood(size, seed_text, folder)
    n, seed = parse(Int, size), parse(Int, seed_text)
    Random.seed!(RNG, seed)
    start_export()
    mkpath(folder)
    seen, below = Set{Tuple{String,String}}(), Tuple[]
    open(joinpath(folder, "pairs.tsv"), "w") do io
        for _ in 1:100n
            a, b = drawn_pair()
            left, right = spelling(a), spelling(b)
            (left == right || (left, right) in seen) && continue
            push!(seen, (left, right))
            tags = join(sort!(collect(union(shapes(a), shapes(b)))), ",")
            yes = a <: b
            i = length(seen)
            println(io, join((i, left, right, yes, tags), '\t'))
            push!(below, (a, b, yes, tags))
            if length(below) == 250 || i == n
                batch(joinpath(folder, "$(cld(i,250)).antt"), seed, below)
                empty!(below)
                flush(io)
            end
            i == n && return
        end
        error("ran out of distinct questions")
    end
end
