# Run the same source files through Julia and the AnTT machine.
include("lower.jl")

const fuel = 32
const samples = [3, 0, 1, -1, typemin(Int), typemax(Int)]
const policies = ("pinned", "eager")
const antt = `timeout 105 $(ENV["ANTT"])`
const flags = `-j 2 --process-memory 4GiB`
include("checker.jl")

function project(dir, name="samples")
    mkdir(joinpath(dir, "src"))
    std = joinpath(ENV["RATTLE"], "antt", "lib")
    write(joinpath(dir, "antt-project.json"), """
    {"name":"$name","mounts":{"own":"$(@__DIR__)","std":"$std","native":"$std/native"},"native-extensions":["nat"]}
    """)
    joinpath(dir, "src", "Lib.antt")
end

const imports = """
from Prim.Native.Nat use ℕ, suc, zero
from native.Bool use eqb
from std.Bool use true, false, not
from std.Path use refl, sym, ap, ◌≡◌, ◌∙◌
from own.Machine use Expr, World, bits, addE, anyK, boolK, boolT, captured, constant,
  eager, empty, failure, ifZero, input, install, intK, intT, integral, invalid,
  key, latest, leave, lit, localV, on, ordinary, pinned, plus, put, raised,
  returned, send, tBool, tInt, truth, types, x, y
from own.Observe use Pair, Plan, agree, direct, emit, err, miss, pair, plan, play, ret, sound, test
"""

include("batch.jl")

function experiments(file, sources)
    open(file, "w") do io
        println(io, imports)
        terms = String[]
        for (j, source) in enumerate(sources)
            println(io, "abbrev w$j : World Expr\nw$j = ", lower(source), "\n")
            append!(terms, ["plan $fuel $p w$j" for p in policies])
        end
        println(io, "plans : ", join(fill("Plan", length(terms)), " × "))
        println(io, "unfolding plan\nplans = (", join(terms, ", "), ")")
        batches(io, length(sources))
    end
end

# The normal form is prefix notation with qualified constructor names.
# Re-emit the parsed trees as AnTT and check equality with the originals.
struct Term
    op::String
    args::Vector{Term}
end
const arities = Dict("input"=>0, "constant"=>1, "addE"=>2, "test"=>3, "emit"=>2,
                     "ret"=>1, "err"=>1, "miss"=>0)
function decode!(tokens)
    op = pop!(tokens)
    arity = all(isdigit, op) ? 0 : arities[op]
    Term(op, [decode!(tokens) for _ in 1:arity])
end
function parseplans(raw, n)
    text = replace(raw, r"own\.(Machine|Observe)\." => "")
    tokens = reverse(String.(split(text, r"[\s(),]+"; keepempty=false)))
    plans = [decode!(tokens) for _ in 1:n]
    @assert isempty(tokens)
    plans
end
literal(t) = isempty(t.args) ? t.op : "($(t.op) $(join(literal.(t.args), ' ')))"

# Only constructors in arities can reach here. Generate a Julia closure
# containing integer addition, a zero test and construction of answer pairs.
function native(t)
    op, a = t.op, t.args
    op == "input" && return :u
    op == "constant" && return parse(Int, only(a).op)
    op == "addE" && return :($(native(a[1])) + $(native(a[2])))
    op == "test" && return :(iszero($(native(a[1]))) ? $(native(a[2])) : $(native(a[3])))
    op == "emit" && return :(($(native(a[1])), $(native(a[2]))))
    op == "ret" && return :((:ret, $(native(only(a)))))
    op == "err" && return :((:err, $(native(only(a)))))
    op == "miss" && return :((:miss, 0))
    error("unexpected term $op")
end
host(t) = Core.eval(@__MODULE__, :(u -> $(native(t))))

function invoke_case(m, name, x)
    f = Base.invokelatest(getfield, m, name)
    try
        v = Base.invokelatest(f, x, true)
        @assert v isa Int
        (:ret, v)
    catch e
        e isa MethodError && return (:miss, 0)
        e isa Int || rethrow()
        (:err, e)
    end
end

function reference(source, x)
    m = Module()
    Base.include_string(m, source)
    a = invoke_case(m, :entry, x)
    (a, invoke_case(m, :f, 5))
end

# Try boundary inputs first. Also solve guards of the form x + k == 0.
function witnesses(t)
    xs = Int[]
    if t.op == "test"
        g, l, r = t.args
        if g.op == "addE" && g.args[1].op == "input" && g.args[2].op == "constant"
            push!(xs, -native(g.args[2]))
        end
        append!(xs, witnesses(l))
        append!(xs, witnesses(r))
    end
    xs
end

bits(x::Int) = string(reinterpret(UInt64, x))
answer((op, x)) = op == :miss ? "miss" : "($op $(bits(x)))"
showanswer((op, x)) = op == :miss ? "MethodError" : "$op($x)"
showpair(p) = join(showanswer.(p), "/")

include("impact.jl")

function certificate(io, j, name, a, b)
    for (policy, t) in zip(policies, (a, b))
        println(io, "\nexport$(j)$policy : plan $fuel $policy w$j ≡ ", literal(t))
        println(io, "unfolding plan\nexport$(j)$policy = refl")
    end
    if haskey(predictions, name)
        impact(io, j, predictions[name])
    elseif literal(a) == literal(b)
        println(io, """
        stable$j : (i : ℕ) → direct $fuel i pinned w$j ≡ direct $fuel i eager w$j
        stable$j i = sym (sound i $fuel pinned w$j) ∙
          ap (play i) (export$(j)pinned ∙ sym export$(j)eager) ∙ sound i $fuel eager w$j""")
    else
        error("new distinct plans for $name, add an agreement prediction in impact.jl")
    end
end

function observe(io, j, name, source, a, b)
    certificate(io, j, name, a, b)
    left, right = host(a), host(b)
    xs = unique(vcat(samples, witnesses(a), witnesses(b)))
    differences = String[]
    for (k, x) in enumerate(xs)
        r = reference(source, x)
        u, v = Base.invokelatest(left, x), Base.invokelatest(right, x)
        @assert r == u "program $j, input $x, Julia $r, residual $u"
        if u != v && isempty(differences)
            push!(differences, "x=$x  $(showpair(u)) -> $(showpair(v))")
        end
        for (policy, p) in zip(policies, (u, v))
            println(io, """
            run$(j)at$(k)$policy : direct $fuel $(bits(x)) $policy w$j ≡ pair $(answer(p[1])) $(answer(p[2]))
            unfolding direct
            run$(j)at$(k)$policy = refl""")
        end
    end
    message = if literal(a) == literal(b)
        "same plan"
    elseif isempty(differences)
        "distinct plans, no witness"
    else
        only(differences)
    end
    (length(xs), message)
end

function experiment(dir)
    names = sort(filter(f -> endswith(f, ".jl"), readdir("cases")))
    sources = [read(joinpath("cases", f), String) for f in names]
    file = project(dir)
    experiments(file, sources)
    println("Expect pinned replay to match Julia and eager visibility to change some observations.")
    println("A mismatch, a cut, or an unsupported result defeats this run.")
    flush(stdout)
    raw = normal(file, "plans")
    ts = parseplans(raw, 2 * length(names))
    total = 0
    open(file, "a") do io
        for (j, (name, source)) in enumerate(zip(names, sources))
            count, msg = observe(io, j, name, source, ts[2j-1], ts[2j])
            total += count
            println(rpad(name, 23), msg)
        end
    end
    println("$total Julia runs matched. Checking the exported plans and $(2total) direct computations.")
    check(dirname(file))
    println("Checked agreement for all inputs in $(length(names)) programs.")
    batch(file, length(names))
end

include("stress.jl")

function main()
    @assert Sys.WORD_SIZE == 64
    isempty(ARGS) || ARGS == ["--keep"] || error("usage: run.sh [--keep]")
    println("Julia ", VERSION, " on ", Sys.ARCH)
    println("Expect the general theorems to check without holes, axioms or cached declarations.")
    check("src")
    work = get(ENV, "EVAL_WORK", tempdir())
    function run_both(dir)
        experiment(mkdir(joinpath(dir, "examples")))
        stress(mkdir(joinpath(dir, "stress")))
    end
    if isempty(ARGS)
        mktempdir(run_both, work)
    else
        dir = mktempdir(work; cleanup=false)
        println("Keeping generated AnTT projects in ", dir)
        run_both(dir)
    end
end

main()
