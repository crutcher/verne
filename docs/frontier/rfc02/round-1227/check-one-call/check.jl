# Search with normalization. A match on printed text earns only a check.
# The last theorem compares the runs directly, without using that text.
function series(plan)
    f = plan.f
    xs = ["x$i" for i in eachindex(plan.args)]
    vs = "[ " * join(("int " * x for x in xs), ", ") * " ]"
    call = "In.f_$f $vs"
    results = ["source prior $call In.n_$f"]
    for (m, ir) in zip(plan.masks, plan.versions)
        body = m == 0 ? "opt_$f" : "retry_$(f)_$m"
        push!(results, "candidate prior $call In.$body $(length(straight(ir)))")
    end
    return (; xs, call, results)
end

const header = """
from Prim.Native.Nat use ℕ
from std.List use [], ◌∷◌
from julia.Rows use int
use own.Inputs as In
"""

function queries(path, plans)
    open(path, "w") do io
        println(io, header, "from std.Option use Option\nfrom own.Effects use source, candidate, guess\n")
        for plan in plans
            (; xs, results) = series(plan)
            types = join(fill("Option (ℕ × ℕ)", length(results)), " × ")
            println(io, "abbrev q_$(plan.f) : (prior $(join(xs,' ')) : ℕ) → $types")
            println(io, "q_$(plan.f) prior $(join(xs,' ')) = (")
            println(io, join(("  guess ($s)" for s in results), ",\n"), ")\n")
        end
    end
end

function search(antt, plan)
    raw = strip(read(`$antt nf -j 2 --process-memory 4GiB --whole src/Queries.antt $("q_" * string(plan.f))`, String))
    write("$(plan.f).nf", raw * "\n")
    if isempty(plan.masks)
        raw *= ")"  # The one-answer projection lacks the outer tuple delimiter.
    end
    # In this straight-line fragment the payloads are words. An expression
    # with a comma inside a word is outside this little reader.
    answers = [m.captures for m in eachmatch(r"std\.Option\.some \(([^,]*), ([^,]*?)\)(?=, std\.Option\.|\)$)", raw)]
    length(answers) == 1 + length(plan.masks) || error("unreadable or incomplete run of $(plan.f)")
    best = findfirst(==(first(answers)), answers[2:end])
    return (; plan, answers, best)
end

function certificate(io, row, ir)
    (; plan, answers, best) = row
    (; xs, call, results) = series(plan)
    println(io, "mod _ (prior $(join(xs,' ')) : ℕ) where")
    # For projections and constants we can also state each exact result.
    for (i, answer) in enumerate(answers)
        all(x -> x == "prior" || x in xs || occursin(r"^[0-9]+$", x), answer) || continue
        id = i == 1 ? "source" : "mask$(plan.masks[i-1])"
        println(io, "  pub $(plan.f)_$id : Result $call ($(results[i])) $(join(answer,' '))")
        println(io, "  $(plan.f)_$id = (refl, refl, refl)\n")
    end
    # A stop, an unknown return, or an extra change to an old object fails.
    function compare(label, target)
        println(io, """
          pub $(label)_$(plan.f) :
            let a = $(first(results)) in
            let b = $target in
            let v = words a in
            Result $call a v.0 v.1 × (a.over ≡ b.over) × (initial a.heap ≡ initial b.heap)
          $(label)_$(plan.f) = ((refl, refl, refl), refl, refl)
        """)
    end
    isnothing(best) || compare("approve", results[1+best])
    compare("synth", "candidate prior $call In.replay_$(plan.f) $(length(straight(ir)))")
end

function check(antt, plans)
    queries("src/Queries.antt", plans)
    open("src/Lib.antt", "a") do io
        println(io, "pub mod Queries")
    end
    rows = [search(antt, p) for p in plans]
    irs = [residual(r.plan, r.answers, series(r.plan).xs) for r in rows]
    open("src/Decision.antt", "w") do io
        println(io, header, "from std.Path use refl, ◌≡◌\nfrom own.Effects use source, candidate, initial, Result, words\n")
        for (r, ir) in zip(rows, irs)
            certificate(io, r, ir)
        end
    end
    open("src/Lib.antt", "a") do io
        println(io, "pub mod Decision")
    end
    flush(stdout)
    run(`$antt check --no-cache -j 2 --process-memory 4GiB src`)
    return rows, irs
end

# The opaque closure has an empty environment as self. The operand reader
# refused all uses of self. Copy the same IR that went into the image.
function closures(ir)
    code = C.copy(ir)
    code.argtypes[1] = Tuple{}
    compiled = Core.OpaqueClosure(code)
    interpreted = Core.OpaqueClosure(code; do_compile=false)
    # Even the default constructor can fall back to the interpreter. In
    # rc1 src/opaque_closure.c the interpreter always sets the same invoke
    # pointer. The wrapper in specptr is no evidence of a compiled body.
    @assert getfield(compiled, :invoke) != getfield(interpreted, :invoke)
    return compiled, interpreted
end

function execute(row, ir)
    (; plan, answers, best) = row
    (; f, args, sites, masks, versions) = plan
    for (i, a) in enumerate(answers)
        label = i == 1 ? "source" : masks[i-1] == 0 ? "stock optimizer" :
            "protect $([s for (j,s) in enumerate(sites) if isodd(masks[i-1] >> (j-1))])"
        pair = join(a, ", ")
        println(f, " ", label, " -> ", length(pair) > 90 ? "see $f.nf" : pair,
                best == i - 1 ? "  chosen" : "")
    end
    tests = closures(ir)
    isnothing(best) || (tests = (tests..., closures(versions[best])...))
    println("  distinct compiled and interpreter entries for each pair")
    world = Base.get_world_counter()
    edge = ntuple(i -> isodd(i) ? typemin(Int)+i : typemax(Int)-i, length(args))
    for (prior, input) in ((51,args), (0,map(_ -> 0, args)), (-1,edge))
        LAST[] = prior
        _, threw, v = E.K.run(_ -> nothing, f, Any[input...], world)
        threw && error("toy threw")
        wanted = (v, LAST[])
        function observe(g)
            LAST[] = prior
            (g(input...), LAST[])
        end
        usual = observe(f)
        checked = map(observe, tests)
        @assert all(==(wanted), checked)
        println("  prior ", prior, " input ", input, " ordinary ", usual,
                " replay ", first(checked), isnothing(best) ? "" : " chosen $(checked[3])", " toy ", wanted)
    end
end
