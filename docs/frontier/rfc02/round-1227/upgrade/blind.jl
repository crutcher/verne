# Exercise two saved worlds of each function. Declare the new types only
# after saving every world. With a lot and pattern, print every matching pair.
using InteractiveUtils: subtypes
VERSION == v"1.14.0-rc2" && Int === Int64 || error("Use 64-bit Julia 1.14.0-rc2")
length(ARGS) in (0, 2) || error("Use blind.jl [lot pattern]")
const out = @__DIR__
rows(file) = [split(line, '\t') for line in readlines(joinpath(out, file))[2:end]]
const types = Dict('A'=>Any, 'Z'=>Integer, 'S'=>Signed, 'U'=>Unsigned, 'I'=>Int64,
                   'W'=>UInt64, 'B'=>Bool, 'L'=>Union{Int64,Bool}, 'R'=>Union{Signed,UInt64})

# Descend inside both modules, including Base.GMP. An open concrete
# constructor would require infinitely many instantiations. Stop on one.
function descendants(t)
    isconcretetype(t) && return Type[t]
    t isa DataType && isabstracttype(t) || error("Open family $t")
    children = union(subtypes(Base, t), subtypes(Core, t))
    return reduce(vcat, descendants.(children); init=Type[])
end
const original = sort!(unique(descendants(Integer)), by=string)
const expected = [Bool, Int8, Int16, Int32, Int64, Int128, BigInt,
                  UInt8, UInt16, UInt32, UInt64, UInt128]
Set(original) == Set(expected) || error("Unexpected integer declarations $original")

function install(scope, spec, n)
    x, y = spec
    b = types[y]
    if x == '='
        Core.eval(scope, :(f(::T, ::T) where {T<:$b} = $n))
    else
        a = types[x]
        Core.eval(scope, :(f(::$a, ::$b) = $n))
    end
end

function loadtable(row)
    id, prefix, added, patterns = row
    scope = Module()
    before, after = split(prefix), split(added)
    for (j,s) in enumerate(before)
        install(scope, s, j-1)
    end
    w = Base.get_world_counter()
    for (j,s) in enumerate(after)
        install(scope, s, length(before)+j-1)
    end
    v = Base.get_world_counter()
    f = Base.invoke_in_world(v, getglobal, scope, :f)
    signatures = Set{Type}()
    Base.visit(Core.methodtable) do m
        m.module === scope && m.name === :f && push!(signatures, m.sig)
    end
    length(signatures) == length(before)+length(after) || error("Incomplete lot $id")
    return (;id, f, w, v, old=length(before), new=length(signatures), patterns=split(patterns))
end
const tables = loadtable.(rows("DRAW.tsv"))
struct FreshSigned <: Signed end
struct Direct <: Integer end
struct Tagged{T} <: Integer end
const values = Any[zero(t) for t in original]
append!(values, Any[FreshSigned(), Direct(), Tagged{Int64}()])
name(t) = t === Tagged{Int64} ? "Tagged{Int64}" : string(nameof(t))
function band(t)
    t === Int64 && return "I"
    t === UInt64 && return "W"
    t === Bool && return "B"
    t <: Signed && return "s"
    t <: Unsigned && return "u"
    return "z"
end

function answer(@nospecialize(f), world, @nospecialize(x), @nospecialize(y))
    try
        return string('m', Base.invoke_in_world(world, f, x, y))
    catch e
        e isa MethodError && e.f === f && e.args === (x,y) || rethrow()
        # Same ambiguity test as errorshow, at the saved world.
        tt = Tuple{typeof(f),typeof(x),typeof(y)}
        hits = Base._methods_by_ftype(tt, nothing, -1, world, true,
            Ref(typemin(UInt)), Ref(typemax(UInt)), Ref(Int32(0)))
        isempty(hits) && return "none"
        length(hits) > 1 && return "ambiguous"
        rethrow()
    end
end

function replay()
    labels = split(first(readlines(joinpath(out, "CELLS.tsv"))), '\t')[3:end]
    scores = Dict((r[1],parse(Int,r[2])) => Dict(zip(labels,r[3:end])) for r in rows("CELLS.tsv"))
    predictions = Dict((r[1],r[2])=>r for r in rows("PATTERNS.tsv"))
    failures = String[]
    unsafe = String[]
    replaying = !isempty(ARGS)
    println(replaying ? "left\tright\tcell\tbefore\tafter" :
        "lot\tpattern\tverdict\tpairs\twith_new\tchanged\tchanged_with_new\tscore_errors")
    count_rows = 0
    for lot in tables
        replaying && ARGS[1] != lot.id && continue
        old, new = scores[(lot.id,lot.old)], scores[(lot.id,lot.new)]
        seen = Set{String}()
        results = []
        # The square contains all four strips. Evaluate each pair once.
        for x in values, y in values
            a, b = typeof(x), typeof(y)
            l, r = band(a), band(b)
            cell = l * r * (l == r && a !== b ? "!" : "")
            push!(seen, cell)
            before = answer(lot.f, lot.w, x, y)
            after = answer(lot.f, lot.v, x, y)
            fresh = !(a in original && b in original)
            mismatch = before != old[cell] || after != new[cell]
            if mismatch
                push!(failures, "lot $(lot.id) $a $b predicted $(old[cell]) → $(new[cell]), got $before → $after")
            end
            push!(results, (;a,b,cell,before,after,fresh,mismatch))
        end
        seen == Set(labels) || error("Missing cell in $(lot.id)")
        for p in lot.patterns
            replaying && ARGS[2] != p && continue
            count_rows += 1
            _, _, verdict, nc, left, right, expected_old, expected_new = predictions[lot.id,p]
            sample = filter(t -> t.a <: types[p[1]] && t.b <: types[p[2]], results)
            changed = filter(t -> t.before != t.after, sample)
            if verdict == "safe" && !isempty(changed)
                push!(unsafe, "UNSAFE lot $(lot.id) $p $(changed[1])")
            end
            if verdict == "change" && !any(t -> (name(t.a),name(t.b),t.before,t.after) ==
                                           (left,right,expected_old,expected_new), changed)
                push!(failures, "Lost witness $(lot.id) $p $left $right")
            end
            length(Set(t.cell for t in changed)) == parse(Int,nc) ||
                push!(failures, "Different cell count $(lot.id) $p")
            if replaying
                for t in sample
                    println(join((name(t.a),name(t.b),t.cell,t.before,t.after), '\t'))
                end
            else
                println(join((lot.id,p,verdict,length(sample),count(t->t.fresh,sample),
                    length(changed),count(t->t.fresh,changed),count(t->t.mismatch,sample)), '\t'))
            end
        end
    end
    count_rows == (replaying ? 1 : 200) || error("Bad selection")
    for msg in [unsafe; Base.first(failures,10)]
        println(stderr, msg)
    end
    isempty(unsafe) && isempty(failures) || error("$(length(unsafe)) unsafe, $(length(failures)) discrepancies")
end
replay()
