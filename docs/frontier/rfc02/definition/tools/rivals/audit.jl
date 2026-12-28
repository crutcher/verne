# Included inside Export in an isolated copy. Run after selecting the image.
# The insertion into Toy records exactly the dispatch lookups, including the
# first call and the requested tuple of an explicit invoke.

# Re-use the image for further calls of the same type. Limit the probes
# where only a specific input or a short prefix has a theorem.
function probes(@nospecialize(f), args, image)
    lo, hi = typemin(Int64), typemax(Int64)
    f === digits && return [Any[7], Any[37]]
    if image == "Reductions"
        f in (reduce, prod, sum, mapreduce) || return []
        return [Any[args[1:end-1]..., Int64[(lo,hi,3)[mod1(i,3)] for i in 1:n]] for n in 0:15]
    end
    values = (lo, lo+1, -65, -1, 0, 1, 2, 37, 65, hi)
    words = (Int64[], [lo], [0], [1], [hi, -1], [1, 0], [-1, 0, 3, -1, 3], fill(0,17), collect(17:-1:1))
    if image in ("Scans", "FirstScans") && f in (findnext, findprev)
        return [Any[iszero, xs, f === findnext ? 1 : length(xs)] for xs in words]
    end
    variations(x) = x isa Bool ? (true, false) : x isa Int64 ? values :
        x isa Vector{Int64} ? words : x isa typeof(==(3)) ? map(==, values) : (x,)
    [Any[xs...] for xs in Iterators.product(map(variations, args)...)]
end

stamp(m) = string(m.name, "@", basename(String(m.file)), ":", m.line, " ", m.sig)
line(io, xs...) = println(io, join(xs, '\t'))

function audit(programs, held)
    image = ENV["THEOREM_IMAGE"]
    @assert VERSION == v"1.14.0-rc1"
    live = live_methods()
    refs = IdDict(r.method => r for r in held)
    rows = Dict{Any,Vector{Int}}()
    tested = Set{Any}()
    total = [0, 0]
    function run_one(f, xs, i)
        total[i] += 1
        calls = K.LOG_CALLS[] = Any[]
        K.run(f, deepcopy(xs), WORLD[]) do st
            st.run.steps < PATIENCE || error("probe step limit")
        end
        K.LOG_CALLS[] = nothing
        for (tt, w) in calls
            @assert w == WORLD[]
            get!(() -> [0, 0], rows, tt)[i] += 1
        end
    end
    for p in programs
        xs = p.given()
        run_one(p.f, xs, 1)
        key = Tuple{Core.Typeof(p.f), map(Core.Typeof, xs)...}
        key in tested && continue
        push!(tested, key)
        for args in probes(p.f, xs, image)
            @assert Tuple{Core.Typeof(p.f), map(Core.Typeof, args)...} === key
            run_one(p.f, args, 2)
        end
    end
    traced = union((p.trace.calls for p in programs)...)
    @assert all(tt in traced for (tt, (n,_)) in rows if n>0)
    open("held.tsv", "w") do io
        line(io, "image", "name", "ref", "method")
        for r in held
            line(io, image, r.name, r.object, stamp(r.method))
        end
    end
    families = Dict{Any,Vector{Method}}()
    open("calls.tsv", "w") do io
        line(io, "image", "call", "entry_hits", "probe_hits", "old", "omitted", "applicable", "omitted_applicable", "omitted_winner", "ambiguous_with_omission", "winner", "callee", "omitted_matches")
        for tt in sort!(collect(keys(rows)), by=string)
            f = tt.parameters[1]
            family = get!(families, f) do
                domain = Tuple{f, Vararg{Any}}
                filter(m -> typeintersect(domain, m.sig) !== Union{}, live)
            end
            # Do not trust the intersection prefilter for actual applicability.
            matches = filter(m -> tt <: m.sig, live)
            @assert issubset(matches, family)
            missing = filter(m -> !haskey(refs, m), matches)
            result = K.choose(tt, WORLD[])
            result === nothing || @assert result.method in matches
            absent = result !== nothing && !haskey(refs, result.method)
            ambiguous = result === nothing && !isempty(missing) && length(matches)>1
            answer = result !== nothing ? stamp(result.method) : isempty(matches) ? "miss" : "unresolved"
            line(io, image, tt, rows[tt]..., length(family), count(m -> !haskey(refs,m),family),
                 length(matches), length(missing), Int(absent), Int(ambiguous), answer, f, join(stamp.(missing)," | "))
        end
    end
    open("families.tsv", "w") do io
        line(io, "image", "callee", "ref_or_omitted", "method")
        for f in sort!(collect(keys(families)), by=string), m in sort!(families[f], by=stamp)
            line(io, image, f, haskey(refs,m) ? refs[m].object : "omitted", stamp(m))
        end
    end
    println("AUDIT ", image, " runs ", total, " tuples ", length(rows), " live ", length(live))
    # A second pass in AnTT needs names for the types in the dispatch
    # question. Asking twice tells the exporter to give the term a name.
    # This must never add declarations, heap cells or methods.
    @assert COUNTING[]
    before = (length(DECLARED), length(OBJECTS))
    open("lookups.tsv", "w") do io
        for tt in sort!(collect(keys(rows)), by=string)
            terms = map(ty, tt.parameters)
            foreach(whole, terms)
            result = K.choose(tt, WORLD[])
            name = result === nothing ? "unresolved" :
                haskey(refs,result.method) ? refs[result.method].name : "omitted"
            line(io, tt, name, join(map(whole, terms), ", "))
        end
    end
    @assert before == (length(DECLARED), length(OBJECTS))
    if image == "Batch29"
        b = Base.bodyfunction(which(any,Tuple{Function,Vector{Int64}}))
        open("generic.tsv", "w") do io
            line(io, "question", "matching_signature", "ref_or_omitted")
            for domain in (Tuple{typeof(any), Any, Vector{Int64}},
                           Tuple{typeof(b), Colon, typeof(any), Any, Vector{Int64}},
                           Tuple{typeof(Base._any), Any, Vector{Int64}, Colon})
                for m in sort!(filter(m -> typeintersect(domain,m.sig) !== Union{},live),by=stamp)
                    line(io, domain, stamp(m), haskey(refs,m) ? refs[m].object : "omitted")
                end
            end
        end
    end
end
