# From the repository root with Julia 1.14.0-rc2 and EVAL_WORK set to a scratch directory,
# run nice -n 19 julia -O1 --startup-file=no --threads=1 docs/frontier/rfc02/world-reuse/corpus.jl [--details].
# This runs reviewed fixture code. Recheck changes to that code before updating the checksum.
# I expect most edits to miss the names used. One changed replay of an
# accepted call would refute the check on this sample. See corpus.md for the denominator.
module Corpus
include("Journal.jl")
using .Journal

const root = "tests/conformance/run"
const details = "--details" in ARGS

function sources()
    fs = filter(endswith(".jl"), readdir(root))
    programs = [f => read(joinpath(root,f), String) for f in fs]
    checksum = Base._crc32c(join(f * "\0" * s * "\0" for (f,s) in programs))
    checksum == 696520686 || error("Recheck the fixture sources before running them")
    programs
end

# Semicolons can put more than one statement in a parser top level. Leave blocks intact.
function forms(file, source)
    result = Any[]
    function splitforms(x)
        if Meta.isexpr(x, :toplevel)
            foreach(splitforms, x.args)
        elseif !(x isa LineNumberNode)
            push!(result, x)
        end
    end
    splitforms(Meta.parseall(source; filename=file))
    # All definitions precede these call-only tails. Avoid 50,000-deep recursion and an
    # out-of-range native float-to-int intrinsic. Neither tail can have a next definition.
    if file in ("deep_recursion.jl", "intrinsics.jl")
        i = findfirst(x -> Meta.isexpr(x, :call) && x.args[1] === :println, result)
        @assert all(x -> Meta.isexpr(x, :call) && x.args[1] === :println, result[i:end])
        resize!(result, i-1)
    end
    result
end

# Inspect the method rows themselves, including constructors and generated wrappers.
# Walk the same nodes as Base.visit in base/runtime_internals.jl:2057-2111 but retain
# the world bounds from TypeMapEntry as well as the Method.
function collectrows!(rows, modules, x)
    if x isa Core.TypeMapEntry
        while x !== nothing
            x.func.module in modules && push!(rows, x)
            x = x.next
        end
    elseif x isa Memory{Any}
        for i in 3:2:length(x)
            isassigned(x, i) && collectrows!(rows, modules, x[i])
        end
    elseif x isa Core.TypeMapLevel
        for field in fieldnames(Core.TypeMapLevel)
            collectrows!(rows, modules, getfield(x, field))
        end
    else
        @assert x === nothing
    end
end

struct Program
    file::String
    mod::Module
    exprs::Vector{Any}
    worlds::Vector{UInt}
    offsets::Vector{Int}
    output::String
    rows::Dict{Int,Vector{Core.TypeMapEntry}}
end

function baseline(file, source, io)
    exprs = forms(file, source)
    mod = Module(:Main)
    seekstart(truncate(io, 0))
    worlds = UInt[Base.get_world_counter()]
    offsets = Int[]
    for x in exprs
        try
            Core.eval(mod, x)
        catch e
            e isa Union{InterruptException,OutOfMemoryError,StackOverflowError} && rethrow()
            break  # Julia errors end the program. Count only completed defining statements.
        end
        push!(worlds, Base.get_world_counter())
        push!(offsets, position(io))
    end
    output = read(seekstart(io), String)
    expected = readline(joinpath(root, replace(file, ".jl" => ".out"))) == "ok"
    (length(exprs) == length(offsets)) == expected || error("Unexpected status in $file")
    Program(file, mod, exprs, worlds, offsets, output, Dict())
end

definitions(p) = findall(!iszero, diff(p.worlds))
methodrows(p) = sum(length, values(p.rows); init=0)

function census(programs)
    mods = Dict(p.mod => p for p in programs)
    rows = Core.TypeMapEntry[]
    collectrows!(rows, keys(mods), Core.methodtable.defs)
    # Cross-check the private traversal against Julia's visitor, including retired rows.
    methods = Method[]
    Base.visit(Core.methodtable) do m
        haskey(mods, m.module) && push!(methods, m)
    end
    @assert length(rows) == length(methods) && Set(r.func for r in rows) == Set(methods)
    replaced = deleted = partial = 0
    replacements = Set{Tuple{String,Int}}()
    sort!(rows, by = r -> r.min_world)
    prior = Dict{Type,Core.TypeMapEntry}()
    for r in rows
        p = mods[r.func.module]
        if r.min_world <= last(p.worlds)
            i = searchsortedfirst(p.worlds, r.min_world) - 1
            @assert i >= 1
            push!(get!(p.rows, i, Core.TypeMapEntry[]), r)
        else
            partial += 1
        end
        # In rc2 replacement wins by recency, even though the older row has no
        # upper bound. An explicit deletion caps the row. See src/gf.c:4046-4056,3334-3344.
        old = get(prior, r.sig, nothing)
        if old !== nothing && r.min_world <= old.max_world
            replaced += 1
            push!(replacements, (p.file, searchsortedfirst(p.worlds, r.min_world) - 1))
            @assert old.min_world < r.min_world
            @assert Base._which(r.sig; world=r.min_world-1).method === old.func
            @assert Base._which(r.sig; world=r.min_world).method === r.func
            println(p.file, " ", r.sig, " replaced")
        end
        prior[r.sig] = r
        if r.max_world < typemax(UInt)
            deleted += 1
            println(p.file, " ", r.sig, " deleted")
        end
    end
    println(length(replacements), " replacement forms in ", length(Set(first(r) for r in replacements)), " programs")
    multi = filter(p -> length(definitions(p)) >= 2, programs)
    println(length(programs), " programs, ", length(multi), " with >=2 defining forms, ",
            count(p -> length(p.rows) >= 2, programs), " with >=2 forms introducing methods")
    println(sum(p -> length(definitions(p)), programs), " defining forms, ",
            sum(p -> length(p.rows), programs), " introducing methods")
    println(sum(methodrows, multi), " method rows in programs with at least two defining statements")
    println(length(rows), " method rows (", partial, " in failed forms), ",
            replaced, " replaced, ", deleted, " explicitly deleted")
    multi
end

# Instrument ordinary positional calls in the source, leaving signatures and syntax
# with special lowering intact. This counts repeated calls at one site separately.
function traceexpr(x, site)
    x isa Expr || return x
    h, a = x.head, x.args
    h in (:quote, :inert, :macrocall, :struct, :abstract, :primitive, :curly) && return x
    if h in (:function, :->, :(=))
        length(a) == 2 || return x
        return Expr(h, a[1], traceexpr(a[2],site))
    elseif h == :do && Meta.isexpr(a[1], :call)
        f, args... = a[1].args
        return traceexpr(Expr(:call, f, a[2], args...), site)
    elseif h == :call && a[1] !== :^ && !any(y -> y isa Expr && y.head in (:kw, :parameters), a)
        site[] += 1
        return Expr(:call, GlobalRef(@__MODULE__, :observe), site[],
                    map(y -> traceexpr(y,site), a)...)
    end
    Expr(h, map(y -> traceexpr(y,site), a)...)
end

# Strings, symbols and type objects are values here. Reject every reachable mutable
# struct, even if this call happened not to write it.
function stable(@nospecialize(x))
    (isbits(x) || x isa Union{Type,String,Symbol}) && return true
    ismutable(x) && return false
    for i in 1:fieldcount(typeof(x))
        isdefined(x,i) && stable(getfield(x,i)) || return false
    end
    true
end

mutable struct Footprint
    queries::Dict{Type,Method}
    allmethods::Dict{Type,Tuple{Method,Tuple}}
    globals::Dict{GlobalRef,Tuple{Core.BindingPartition,Any}}
    safe::Bool
end
Footprint() = Footprint(Dict(), Dict(), Dict(), true)

struct Card
    site::Int
    world::UInt
    callee::Any
    args::Tuple
    answer::Any
    facts::Footprint
end

mutable struct Trace
    mod::Module
    cards::Vector{Card}
    parent::Union{Footprint,Nothing}
    refs::IdDict{Method,Set{GlobalRef}}
    skipped::Dict{Symbol,Int}
end
const active = Ref{Union{Trace,Nothing}}(nothing)

function gather!(refs, x)
    if x isa GlobalRef
        push!(refs, x)
    elseif x isa Expr
        foreach(y -> gather!(refs,y), x.args)
    elseif x isa Core.ReturnNode && isdefined(x,:val)
        gather!(refs, x.val)
    elseif x isa Core.GotoIfNot
        gather!(refs, x.cond)
    end
end

function binding(world, gr)
    version = Base.lookup_binding_partition(world, gr)
    value = Base.invoke_in_world(world, getglobal, gr.mod, gr.name)
    (version, value)
end

# Record the selected fixture method key and a conservative set of global references
# from its lowered body. Base is fixed for these programs. Nested observed calls pass
# their dependencies up to the parent as they finish.
function record!(trace, facts, world, @nospecialize(f), @nospecialize(args))
    f isa Core.Builtin && return
    tt = Base.typesof(f, args...)
    match = Base._which(tt; world, raise=false)
    if match === nothing
        facts.safe = false
        return
    end
    m = match.method
    facts.allmethods[tt] = (m, Tuple(match.sparams))
    m.module === trace.mod || return
    facts.queries[tt] = m
    refs = get!(trace.refs, m) do
        gs = Set{GlobalRef}()
        foreach(x -> gather!(gs, x), Base.uncompressed_ast(m).code)
        gs
    end
    for g in refs
        if g.mod === trace.mod
            if !Base.invoke_in_world(world, isdefined, g.mod, g.name)
                facts.safe = false
                continue
            end
            b = binding(world, g)
            facts.safe &= stable(b[2])
            facts.globals[g] = b
        elseif g === GlobalRef(Core, :setglobal!)
            facts.safe = false
        end
    end
end

function observe(site, @nospecialize(f), @nospecialize(args...))
    trace = active[]
    trace === nothing && return f(args...)
    parent = trace.parent
    world = Base.tls_world_age()
    facts = Footprint()
    trace.parent = facts
    record!(trace, facts, world, f, args)
    pos = position(stdout)
    answer = f(args...)
    printed = position(stdout) != pos
    immutable = stable(f) && stable(args) && stable(answer)
    facts.safe &= !printed && immutable
    trace.parent = parent
    if parent !== nothing
        merge!(parent.allmethods, facts.allmethods)
        merge!(parent.queries, facts.queries)
        merge!(parent.globals, facts.globals)
        parent.safe &= facts.safe
    end
    if facts.safe
        push!(trace.cards, Card(site, world, f, args, answer, facts))
    else
        why = printed ? :printed : immutable ? :dependency : :mutable
        trace.skipped[why] = get(trace.skipped, why, 0) + 1
    end
    answer
end

# The test reads only the saved names, bindings and the names in the edit. A clash
# returns unknown, even for disjoint signatures. Run the replay only after deciding.
function check(c, births, world)
    any(m -> m.name in births, values(c.facts.queries)) && return :method
    for (g,b) in c.facts.globals
        Base.invoke_in_world(world, isdefined, g.mod, g.name) || return :binding
        binding(world,g) === b || return :binding
    end
    :keep
end

function verify(c, births, world)
    reason = check(c, births, world)
    pos = position(stdout)
    answer = Base.invoke_in_world(world, c.callee, c.args...)
    @assert position(stdout) == pos && Base.get_world_counter() == world
    same = answer === c.answer
    verdict = reason == :keep ? (same ? :valid : :wrong) : (same ? :missed : :changed)
    # Diagnostic only. Would repeating each concrete lookup see the same winner?
    samewinner = all(c.facts.queries) do (tt, m)
        hit = Base._which(tt; world, raise=false)
        hit !== nothing && hit.method === m
    end
    (verdict, reason, answer, samewinner)
end

function measure!(results, strict, final, allages, trials, stats, p, io)
    mod = Module(:Main)
    trace = Trace(mod, Card[], nothing, IdDict(), Dict())
    seekstart(truncate(io, 0))
    site = Ref(0)
    stop = last(definitions(p))
    before = Base.get_world_counter()
    trials[mod] = (p, before)
    root = Root(before)
    log = Entry[]
    registry = Registry(root)
    subs = Receipt[]
    issued = Int[]
    bymethod = BitSet()
    here = falses(0)
    for i in 1:stop
        expr = traceexpr(p.exprs[i], site)
        active[] = trace
        try
            Core.eval(mod, expr)
        finally
            active[] = nothing
        end
        after = Base.get_world_counter()
        after - before == p.worlds[i+1] - p.worlds[i] || error("World drift in $(p.file) form $i")
        before == after && continue
        rows = get(p.rows, i, Core.TypeMapEntry[])
        births = Set(r.func.name for r in rows)
        pending = filter(c -> c.world < after, trace.cards)
        # A call owns its column until the final edit. Newly issued cards
        # begin at the current tip, and may have the same questions as old ones.
        while length(issued) < length(pending)
            @assert pending[length(issued)+1].world == root.age
            push!(issued, length(log) + 1)
            push!(here, false)
            c = pending[length(issued)]
            push!(subs, subscribe!(registry, Iterators.flatten((c.facts.allmethods, c.facts.globals))))
        end
        lists = [Iterators.flatten((c.facts.allmethods, c.facts.globals)) for c in pending]
        expected, distinct = commit(q -> Journal.answer(after, q), root, after, lists)
        note, changes, visits = commit!(q -> Journal.answer(after, q), registry, after)
        @assert distinct == length(registry.questions) && note.valid == expected.valid
        push!(log, note)
        total = sum(c -> length(c.facts.allmethods) + length(c.facts.globals), pending; init=0)
        stats .+= (1, total, distinct, changes, visits)
        for (col,c) in enumerate(pending)
            first = issued[col] == length(log)
            method = length(p.rows) >= 2 && !isempty(rows) && col ∉ bymethod
            here[col] |= !note.valid[col]
            from = issued[col]
            accepted = accepts(subs[col], @view(log[from:end]), note.root)
            @assert accepted == note.valid[col]
            verdict, reason, answer, samewinner = verify(c, births, after)
            actual = if verdict in (:valid, :missed)
                accepted ? :valid : :missed
            else
                accepted ? :wrong : :changed
            end
            row = (; file=p.file, site=c.site, event=i, method=!isempty(rows),
                      verdict, actual, reason, samewinner, partial=c.world>before,
                      queries=length(c.facts.queries), steps=length(log)-from+1,
                      restored=here[col] && accepted, window=(mod, c.world, after, c.facts.allmethods))
            push!(allages, row)
            first && push!(results, row)
            if method
                push!(strict, row)
                push!(bymethod, col)
            end
            i == stop && push!(final, row)
            if details && ((first && verdict != :valid) || actual != :valid)
                println(reportio, p.file, " form ", i, " site ", c.site, " ", row.steps,
                        " edit(s), name ", verdict, " journal ", actual, " ",
                        reason, " ", c.callee, c.args, " ", c.answer, " -> ", answer)
            end
        end
        root = note.root
        @assert position(io) == p.offsets[i]
        before = after
    end
    output = read(seekstart(io), String)
    expected = String(codeunits(p.output)[1:p.offsets[stop]])
    output == expected || error("Instrumentation changed stdout in $(p.file)")
    (trace.skipped, length(trace.cards) - length(issued))
end

# The birth journal used the plain run. Demand the identical journal in the traced
# run, even for compiler-generated names. World numbers differ by a fixed offset per file.
function checkjournal(trials)
    rows = Core.TypeMapEntry[]
    collectrows!(rows, keys(trials), Core.methodtable.defs)
    expected = [(start + r.min_world - first(p.worlds), r.func.name)
                for (p,start) in values(trials) for group in values(p.rows) for r in group]
    @assert sort(expected) == sort([(r.min_world, r.func.name) for r in rows])
    rows
end

const reportio = stdout
# Independent of the cached lookup, read every still-live birth since
# this card. Do this offline so the extra traversal does not itself warm
# anything before the regular replay. Use the traced module's actual rows.
function vet(allages, rows)
    methods = Dict{Module,Vector{Core.TypeMapEntry}}()
    for row in rows
        push!(get!(methods, row.func.module, Core.TypeMapEntry[]), row)
    end
    extra = touches = 0
    for result in allages
        result.actual == :valid || continue
        mod, age, tip, questions = result.window
        candidates = get(methods, mod, nothing)
        candidates === nothing && continue
        ok = true
        for r in candidates
            age < r.min_world <= tip <= r.max_world || continue
            for (tt, (winner, _)) in questions
                tt <: r.func.sig || continue
                touches += 1
                ok &= uncontested(tt, winner, r.func)
            end
        end
        extra += !ok
        details && !ok && println("Contested ", result.file, " site ", result.site)
    end
    println("Additional refusals after inspecting new live method rows ", extra,
            " across ", length(allages), " comparisons, applicable rivals ", touches)
    @assert extra == 0
end

function summarize(results, title)
    sites = Set((r.file,r.site) for r in results)
    println(title, " (", length(results), " calls, ", length(sites), " sites, ",
            length(Set(r.file for r in results)), " programs)")
    for verdict in (:valid, :changed, :missed, :wrong)
        group = filter(r -> r.verdict == verdict, results)
        println("  ", verdict, " ", length(group), " at ", length(Set((r.file,r.site) for r in group)),
                " sites, ", count(r -> !r.samewinner, group), " with a changed lookup")
    end
end

function main(io)
    programs = redirect_stdout(io) do
        [baseline(f,s,io) for (f,s) in sources()]
    end
    multi = census(programs)
    results, strict, final, allages = NamedTuple[], NamedTuple[], NamedTuple[], NamedTuple[]
    stats = zeros(Int,5)
    trials = Dict{Module,Tuple{Program,UInt}}()
    exclusions = redirect_stdout(io) do
        [measure!(results,strict,final,allages,trials,stats,p,io) for p in multi]
    end
    vet(allages, checkjournal(trials))
    if details
        for p in multi
            println(p.file, " definitions ", length(definitions(p)),
                    ", method forms ", length(p.rows),
                    ", method rows ", methodrows(p),
                    ", cards compared ", count(r -> r.file == p.file, results))
        end
    end
    println("Edit records, question occurrences, distinct queries summed per edit, changed answers, subscribers visited ", stats)
    project(xs) = [merge(r, (; verdict=r.actual)) for r in xs]
    @assert length(final) == length(results)
    summarize(project(results), "Journal")
    summarize(project(strict), "Next method form in programs with multiple method forms")
    summarize(project(final), "Final defining form")
    summarize(project(allages), "Every call and later defining form")
    println(count(r -> r.steps > 1, final), " with multiple steps, maximum ", maximum(r.steps for r in final), ", ", count(r -> r.restored, final), " restored")
    @assert all(r -> r.actual != :wrong, allages)
    summarize(results, "Same-name guard")
    println(count(r -> r.verdict == :wrong, final), " wrong if only the final form is checked by name")
    summarize(filter(r -> r.queries > 0, project(results)), "At least one recorded fixture method")
    println(count(r -> r.queries > 1, results), " cards recorded multiple distinct fixture queries")
    summarize(filter(r -> r.method, project(results)), "Next form introduces a method")
    summarize(filter(r -> r.file != "functions.jl", project(results)), "Except functions.jl")
    println(count(r -> r.partial, results), " calls made partway through their next defining form")
    println(sum(last, exclusions), " further cards with no successor in the observed prefixes")
    for reason in (:printed, :mutable, :dependency)
        println(sum(x -> get(first(x), reason, 0), exclusions), " excluded for ", reason)
    end
    @assert all(r -> r.verdict != :wrong && r.actual != :wrong, results)
end

mktemp(ENV["EVAL_WORK"]) do _,io
    redirect_stderr(devnull) do
        main(io)
    end
end
end
