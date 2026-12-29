# Replay only the reviewed inputs. Their identifiers come from the image names.
using SHA
include("../census/count.jl")

function inputs()
    root = joinpath(ENV["YARDSTICK"], "corrected")
    ids = [String(chopsuffix(s, "Image.antt")) for s in readdir(joinpath(root, "images"))
           if endswith(s, "Image.antt") && s != "C105Image.antt"]
    scripts = [read(joinpath(root, "in", id * ".in"), String) for id in ids]
    @assert length(ids) == 1163
    pairs = collect(zip(ids, scripts))
    digest = sha256(join(id * "\n" * script for (id, script) in pairs))
    @assert bytes2hex(digest) == "a5fd8d58c012dae43af41385c3e73d2316c7e55bdc4d0fd752c56f5b7fd7211c"
    # Look even after a throw or a parse error. Check the short list by hand.
    @assert !any(s -> occursin(r">:|TypeVar|UnionAll", s), scripts)
    println("Two or more <: tokens in ", join((id for (id, s) in pairs if count("<:", s) >= 2), ", "))
    pairs
end

# A script ends on a throw. The documentation carries on at the next prompt.
function install(id, script)
    mod = Module(Symbol(id), true, false)
    doc = startswith(id, "D")
    doc && Core.eval(mod, :(global ans))
    parts = doc ? split(script, "\n\x01\n"; keepempty=false) : [script]
    throws = 0
    mktempdir() do dir
        cd(dir) do
            for part in parts
                result = try
                    Base.include_string(mod, String(part), id)
                catch e
                    e isa LoadError || rethrow()
                    throws += 1
                    continue
                end
                doc && Base.invokelatest(Core.setglobal!, mod, :ans, result)
            end
        end
    end
    # The file loaded by this example returns 2.
    id == "D0432" && @assert Base.invokelatest(getglobal, mod, :x) == 2
    mod, throws
end

function census()
    programs = inputs()
    roots = Set{Module}()
    failures = zeros(Int, 2)
    before = Base.get_world_counter()
    redirect_stdio(stdout=devnull, stderr=devnull) do
        # Resolve evalfile relative to each program's working directory.
        task_local_storage(:SOURCE_PATH, nothing) do
            for (id, script) in programs
                mod, throws = install(id, script)
                push!(roots, mod)
                failures[startswith(id, "D") ? 2 : 1] += throws
            end
        end
    end
    after = Base.get_world_counter()
    # Retain earlier definitions of the same signature, too.
    methods = Base.IdSet{Method}()
    Base.visit(Core.methodtable) do m
        before < m.primary_world <= after && push!(methods, m)
    end
    @assert all(m -> m.module in roots, methods)
    println("scripts and prompts that threw: ", failures)
    println("group\tinputs\tdefining\tdefinitions\tdistinct\tbound\trepeat\tlower\tmentions2\tslots2\tpinned2\tfree2")
    for group in ("C", "D", "U", "")
        belongs(m) = startswith(string(nameof(m.module)), group)
        rows = filter(belongs, collect(methods))
        counts = sum(count_method(m.sig) .> 0 for m in rows)
        println(join((isempty(group) ? "all" : group,
                      count(p -> startswith(first(p), group), programs),
                      length(unique(m.module for m in rows)), length(rows),
                      length(IdDict(m.sig => true for m in rows)), counts...), "\t"))
    end
    repeated = Base.IdSet{Method}()
    for m in sort(collect(methods), by=m -> m.primary_world)
        c = count_method(m.sig)
        walk(m.sig) do _, u
            max(u.slots, u.other) >= 2 && push!(repeated, m)
        end
        if "--list" in ARGS || m in repeated || c[3] > 0
            println(nameof(m.module), "\t", m.name, "\t", m.sig)
        end
    end
    println("Repeated even if also invariant ", length(repeated))
end

@assert count_method(Tuple{Tuple{T,T} where T>:Integer})[7] == 1
census()
