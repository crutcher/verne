# Predict reads by walking the stored signature in order, then call the method.
# Run from the root with EVAL_WORK set, as in README.md. No compiler environment
# or applicability query is used. This grid has independent upper bounds.
using Random
@assert VERSION == v"1.14.0-rc1"

# A path contributes lower bounds and equality constraints. Expand each actual
# tail argument separately. Never join alternative arms before checking them.
struct Use
    var::TypeVar
    tag::Any
    widened::Any
    pin::Bool
end
const Path = Vector{Use}

function expand(xs, pats)
    @nospecialize xs pats
    paths = Path[Use[]]
    i = 1
    for p in pats
        tail = Base.isvarargtype(p)
        n = tail ? length(xs) - i + 1 : 1
        0 <= n && i+n-1 <= length(xs) || return Path[]
        tail && isdefined(p, :N) && error("unexpected length")
        for _ in 1:n
            alts = parts(xs[i], tail ? p.T : p)
            paths = Path[vcat(a,b) for a in paths for b in alts]
            i += 1
        end
    end
    i == length(xs)+1 ? paths : Path[]
end

function parts(x, p)
    @nospecialize x p
    if p isa Union
        return vcat(parts(x,p.a), parts(x,p.b))
    elseif p isa TypeVar
        return Path[[Use(p,x isa Type ? Core.TypeEgal{x} : typeof(x),typeof(x),false)]]
    elseif Base.isType(p)
        x isa Type || return Path[]
        return Path[[Use(only(p.parameters),x,x,true)]]
    elseif p isa DataType && p.name === Tuple.name
        return x isa Tuple ? expand(x, p.parameters) : Path[]
    end
    @assert !Base.has_free_typevars(p)
    x isa p ? Path[Use[]] : Path[]
end

# Invariance is a property of the entire signature, including unused arms.
function invariant(p, v)
    @nospecialize p
    p isa Union && return invariant(p.a,v) || invariant(p.b,v)
    Base.isvarargtype(p) && return invariant(p.T,v)
    Base.isType(p) && return only(p.parameters) === v
    p isa DataType && p.name === Tuple.name && return any(q -> invariant(q,v), p.parameters)
    false
end

function predict(sig, xs)
    @nospecialize sig
    vars = TypeVar[]
    while sig isa UnionAll
        push!(vars, sig.var)
        @assert sig.var.lb === Union{} && !Base.has_free_typevars(sig.var.ub)
        sig = sig.body
    end
    previous = Dict{Symbol,Any}()
    for path in expand(xs, sig.parameters[2:end])
        values = Any[]
        fail = 0
        for (i,v) in enumerate(vars)
            pins = Any[u.tag for u in path if u.var === v && u.pin]
            cov = Any[u.tag for u in path if u.var === v && !u.pin]
            diagonal = length(cov) > 1 && !invariant(sig,v)
            t = isempty(pins) ? Union{cov...} : first(pins)
            if !(t <: v.ub && all(a -> a === t,pins) && all(a -> a <: t,cov))
                fail = -1 # mismatch before exiting binders
                break
            end
            # Widen a singleton only at exit. A union widens only when
            # every arm has the same tag (subtype.c:1540–1565,2010–2014).
            if isempty(pins) && (length(cov) == 1 || diagonal)
                wide = unique(Any[u.widened for u in path if u.var === v])
                length(wide) == 1 && (t = only(wide))
            end
            if diagonal && !isconcretetype(t)
                fail = i # the innermost failing diagonal exits first
            end
            push!(values, isempty(pins) && isempty(cov) ? :undefined : t)
        end
        fail == -1 && continue
        for i in length(vars):-1:fail+1
            k = vars[i].name
            previous[k] = get(previous,k,values[i]) === values[i] ? values[i] : :undefined
        end
        fail == 0 && return (Tuple(values), Tuple(previous[v.name] for v in vars))
    end
    (:miss, :miss)
end

# Keep the method names distinct. Read both slots separately even if one
# throws. @isdefined alone need not say whether a direct read succeeds.
function make(id, pats, bounds)
    names = first.(split.(bounds, r"[<>]:"))
    args = join(["x$i::$p" for (i,p) in enumerate(pats)], ",")
    head = "($args) where {" * join(bounds,",") * "}"
    f = Function[Core.eval(Main, Meta.parse("probe$(id)$v$head = $v")) for v in names]
    sig = only(methods(first(f))).sig
    @assert length(Base.unwrap_unionall(sig).parameters) == length(pats)+1
    showbody = length(names) == 1 ? only(names) : "(" * join(names,",") * ")"
    (names, f), sig, "p$head = $showbody"
end

literal(x) = x isa Tuple ? "(" * join(literal.(x),",") * ",)" : repr(x)
function slot(f,xs,name)
    @nospecialize f
    try
        Base.invokelatest(f, xs...)
    catch e
        if e isa UndefVarError && e.scope === :static_parameter && e.var === Symbol(name)
            return :undefined
        end
        e isa MethodError && e.f === f || rethrow()
        :miss
    end
end
function observe(readers,xs)
    names,fs = readers
    slots = Tuple(slot(f,xs,name) for (name,f) in zip(names,fs))
    :miss in slots || return slots
    @assert all(==(:miss),slots)
    :miss
end
function outcome(t)
    t === :miss && return "miss"
    :undefined in t && return "undefined"
    string(length(t) == 1 ? only(t) : t)
end

function plans(seed)
    rng = Xoshiro(seed)
    tags = Any[1, true, nothing, 1.0, 'q']
    objects = Any[Int, Bool, Nothing, Integer, Any, Union{}, Tuple{Int,Bool}, Union{Int,Bool}]
    pairs = collect(Iterators.product(tags,tags))
    rows = Tuple{String,Tuple,Vector{Any},String,Any,Any}[]
    seen = Set()
    function add(family, pats, bounds, samples)
        key = (Tuple(pats),Tuple(bounds))
        key in seen && return
        push!(seen,key)
        f,sig,source = make(length(seen), pats, bounds)
        length(seen) % 100 == 0 && println("methods=", length(seen))
        for args in samples
            xs = Any[args...]
            rule,retry = predict(sig,xs)
            program = source * "; println(p(" * join(literal.(xs), ",") * "))"
            push!(rows,(family,f,xs,program,rule,retry))
        end
    end
    for arms in ("S,T","T,S","Float64,S,T","Float64,T,S"), s in ("S","S<:Integer"),
        t in ("T","T<:Integer"), b in ([s,t],[t,s])
        u = "Union{$arms}"
        add("pair",[u,"T"],b,pairs)
        add("nested",["Tuple{$u,T}"],b,((x,) for x in pairs))
        add("tail",["T",u*"..."],b,((x,y,z) for x in tags for y in tags for z in tags))
    end
    for b in (["S","T"],["T","S"])
        add("swap",["Union{Tuple{T,S},Tuple{S,T}}","T"],b,
            ((x,y) for x in pairs for y in tags))
    end
    for a in ("Type{T}","Union{Type{T},T}","Union{T,Type{T}}","T","Union{Int,T}"),
        b in (["T"],["T<:Integer"])
        values = vcat(tags,objects)
        add("object",[a],b,((x,) for x in values))
        add("pin",[a,"T"],b,((x,y) for x in values for y in tags))
    end
    for a in ("T","Union{Int,T}","Union{Float64,T}")
        add("empty",[a*"..."],["T"],
            Iterators.flatten(Iterators.product(ntuple(_ -> tags,i)...) for i in 0:3))
    end
    # Draw the positions, arity, arm order, grouping and upper bounds independently.
    pool = ["S","T","Union{Bool,T}","Union{Int,S}","Union{Float64,S,T}",
            "Union{T,S}","Union{S,T}","Integer","Union{Nothing,T,S}"]
    for _ in 1:450
        n = rand(rng,3:5)
        pats = rand(rng,pool,n)
        all(v -> any(p -> occursin(v,p),pats), ["S","T"]) || continue
        bounds = shuffle(rng,[rand(rng,["T","T<:Integer","T<:Real"]),rand(rng,["S","S<:Real","S<:Integer"])])
        nested = rand(rng,Bool)
        nested && (pats = vcat(["Tuple{" * join(pats[1:2],",") * "}"],pats[3:end]))
        xs = unique(x -> map(typeof,x), [rand(rng,tags,n) for _ in 1:54])
        add("random",pats,bounds,nested ? ((Tuple(x[1:2]),x[3:end]...) for x in xs) : xs)
    end
    rows
end

function compare(seed, rows=plans(seed))
    path = joinpath(ENV["EVAL_WORK"], "paths-$seed")
    open(path * ".predicted","w") do io
        for (family,_,_,program,rule,retry) in rows
            println(io,join((family,program,rule,retry),'\t'))
        end
    end
    println("seed=$seed planned=$(length(rows))")
    counts = Dict{String,Vector{Int}}()
    open(path * ".tsv","w") do io
        for (family,f,xs,program,rule,retry) in rows
            got = observe(f,xs)
            a = get!(counts,family,zeros(Int,5))
            a .+= [1,got === :miss,outcome(got) == "undefined",rule !== got,retry !== got]
            println(io,join((family,program,rule,retry,got,outcome(got)),'\t'))
        end
    end
    println("family calls miss undefined rule_diff retry_diff")
    for family in sort(collect(keys(counts)))
        println(family, " ", join(counts[family]," "))
    end
    println("total ",join(sum(values(counts))," "))
    @assert sum(values(counts))[5] == 0
end
abspath(PROGRAM_FILE) == @__FILE__() && compare(isempty(ARGS) ? 1485 : parse(Int,only(ARGS)))
