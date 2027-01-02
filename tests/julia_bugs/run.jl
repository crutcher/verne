# A diagnostic report. Wrong answers and exceptions are observations, not CLI failures.
include("cases.jl")
include("history.jl")
include("process.jl")

const USAGE = """Usage: julia run.jl [--compare OTHER_JULIA] [--markdown] [--jobs 1..4] [NUMBER ...]
       julia run.jl --show NUMBER [--compare OTHER_JULIA]
       julia run.jl --help"""

function options(args)
    ids = Int[]
    other = nothing
    jobs = 2
    showcase = markdown = false
    while !isempty(args)
        arg = popfirst!(args)
        if arg == "--compare"
            isnothing(other) && !isempty(args) || error("Expected one comparison binary")
            path = popfirst!(args)
            other = Sys.which(path)
            isnothing(other) && error("Cannot find executable $path")
        elseif arg == "--jobs"
            isempty(args) && error("Expected a process count")
            jobs = parse(Int, popfirst!(args))
            1 <= jobs <= 4 || error("Choose 1 to 4 workers")
        elseif arg == "--show"
            showcase = true
        elseif arg == "--markdown"
            markdown = true
        else
            id = tryparse(Int, arg)
            any(c -> c.id == id, CASES) || error("Unknown option or issue $arg")
            id in ids || push!(ids, id)
        end
    end
    if showcase && (length(ids) != 1 || markdown)
        error("--show needs one issue number and prints plain text")
    end
    cases = isempty(ids) ? filter(c -> !c.open, CASES) :
            [only(c for c in CASES if c.id == id) for id in ids]
    (; cases, other, showcase, markdown, jobs)
end

function measure(binary, label, bits, cases, jobs)
    results = asyncmap(cases; ntasks=jobs) do c
        check(binary, program(c), c.want; applicable=!c.bits64 || bits == 64)
    end
    (; label, results)
end

function compare(path, cases, jobs)
    # Ask the other executable for its own word size before selecting platform cases.
    probe = capture(path, ["-e", "println(VERSION); println(Sys.MACHINE); println(Sys.WORD_SIZE)"])
    if probe.status != "ok" || length(probe.lines) != 3
        error("Cannot identify comparison Julia ($(probe.status) $(probe.detail))")
    end
    version, machine, bits = probe.lines
    measure(path, "Other Julia $version ($machine)", parse(Int, bits), cases, jobs)
end

function observation(c, r)
    r.status == "not for this platform" && return r.status
    control = isempty(r.lines) ? "control missing" :
              r.lines[1] != c.want[1] ? "control failed" : ""
    parts = [r.status, control, join(r.lines, " → "), r.detail]
    join(filter(!isempty, parts), " · ")
end


function details(c, runs)
    println("#$(c.id)  $(c.title)")
    c.open && println("Open question, excluded from all counts.")
    println("\n", read(program(c), String))
    println("Expected (control → case)  ", join(c.want, " → "))
    for run in runs
        println(run.label, "  ", observation(c, only(run.results)))
    end
    println("\n", c.why)
    if !c.open
        println(c.area, " — ", history(c), ".")
        for (build, status) in zip(BUILDS, HISTORY[c.id])
            println("  ", build, "  ", status)
        end
    end
    c.bits64 && println("This input requires a 64-bit Julia.")
    for s in c.sources
        println("\n“", s.text, "”\n", link(s))
    end
    println("\n", issue(c))
    if !isempty(c.variant)
        println("Related case file  https://github.com/crutcher/verne/blob/main/variants/$(c.variant)")
    end
end

function report(cases, runs, markdown)
    println("We chose public reports that failed on Julia $RC and have a safe example, a control and an independent reason. ",
            "They say nothing about how often Julia is wrong.")
    println("Each pair shows the control → case. History covers the stock builds in README.md.")
    any(c -> c.open, cases) && println("Open questions use provisional answers and are excluded from all counts.")
    println()
    function row(fields)
        cells = [replace(f, "|"=>"\\|", "<"=>"&lt;", "`"=>"&#96;") for f in fields]
        println("| ", join(cells, " | "), " |")
    end
    if markdown
        row(["Issue", "Area", "Stock history", "Expected", [run.label for run in runs]...])
        row(fill("---", 4 + length(runs)))
    end
    for (i,c) in enumerate(cases)
        id = markdown ? "[#$(c.id)]($(issue(c)))" : "#$(c.id)"
        title = (c.open ? "Open " : "") * "$id $(c.title)"
        c.bits64 && (title *= " (64-bit)")
        expected = join(c.want, " → ")
        if markdown
            row([title, c.area, history(c), expected,
                 [observation(c, run.results[i]) for run in runs]...])
        else
            println(title, "  [", c.area, " · ", history(c), "]")
            println("  Expected  ", expected)
            for run in runs
                println("  ", run.label, "  ", observation(c, run.results[i]))
            end
        end
    end
    scored = findall(c -> !c.open, cases)
    regressions = filter(i -> regression(cases[i]), scored)
    silent = filter(i -> silent_change(cases[i]), scored)
    println("\nThe 1.14 regressions passed on 1.13.5 and failed on $RC.")
    if !isempty(silent)
        ids = join(["#$(cases[i].id)" for i in silent], ", ")
        println("Cases that changed from an exception to a silent wrong answer — $(length(silent)) ($ids).")
    end
    for run in runs
        println()
        println(run.label, " — ", totals(run.results[scored]))
        markdown && println()
        println("1.14 regressions ($(length(regressions)) selected) — ", totals(run.results[regressions]))
    end
    isempty(scored) && return
    # The group sizes describe the selection. The outcome columns belong to this run.
    function groups(label, key, keys)
        println()
        headings = [label, "Selected", "1.14 regressions", [run.label for run in runs]...]
        emit(fields) = markdown ? row(fields) : println(join(fields, "  |  "))
        emit(headings)
        markdown && row(fill("---", length(headings)))
        for name in keys
            ids = filter(i -> key(cases[i]) == name, scored)
            isempty(ids) && continue
            lost = count(i -> regression(cases[i]), ids)
            emit([name, string(length(ids)), string(lost),
                  [totals(run.results[ids]; compact=true) for run in runs]...])
        end
    end
    println("\nAge starts after the last observed pass in five stock builds. If none passed, the first build gives an upper bound on the start date.")
    groups("Area", c -> c.area, sort(unique([cases[i].area for i in scored])))
    groups("Failing since", age, [RC, BUILDS[4], BUILDS[3], BUILDS[2], OLD])
end

function totals(results; compact=false)
    isempty(results) && return "none selected"
    labels = ("right", "wrong", "error", "timed out", "not for this platform")
    counts = [count(r -> r.status == s, results) for s in labels]
    label(n, s) = s == "error" && n != 1 ? "errors" : s
    join(["$n $(label(n, s))" for (n, s) in zip(counts, labels) if !compact || n > 0], ", ")
end

function main(args)
    opts = options(args)
    runs = [measure(first(Base.julia_cmd().exec), "Julia $VERSION ($(Sys.MACHINE))",
                    Sys.WORD_SIZE, opts.cases, opts.jobs)]
    isnothing(opts.other) || push!(runs, compare(abspath(opts.other), opts.cases, opts.jobs))
    opts.showcase ? details(only(opts.cases), runs) : report(opts.cases, runs, opts.markdown)
end

if abspath(PROGRAM_FILE) == @__FILE__
    if ARGS == ["--help"]
        println(USAGE)
    else
        try
            main(copy(ARGS))
        catch e
            showerror(stderr, e)
            println(stderr, "\n", USAGE)
            exit(2)
        end
    end
end
