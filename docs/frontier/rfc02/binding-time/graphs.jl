@assert VERSION == v"1.14.0-rc2"
# Generate small import graphs and compare observed bindings with their declarations.
# Compare the stock results with predictions for three changes to a binding.
using Random
const seed = parse(Int, ARGS[1])
const rng = Xoshiro(seed)
const trials = parse(Int, get(ARGS, 2, "30"))
const failures = Dict{Symbol,Int}()
const counts = Dict{Symbol,Int}()
function check(label, ok, i)
    counts[label] = get(counts, label, 0) + 1
    ok && return
    failures[label] = get(failures, label, 0) + 1
end

# Defining an already exported name should leave the old lookup alone.
function past(i)
    root = Module()
    n = rand(rng, 0:2)
    alt = rand(rng, Bool)
    v = rand(rng, 1:100)
    Core.eval(root, :(module A; export x; end))
    Core.eval(root, :(module Alt; export x; const x = $v; end))
    parent = :A
    for k in 1:n
        child = Symbol(:Link, k)
        Core.eval(root, :(module $child; using ..$parent; export x; end))
        parent = child
    end
    for name in (:Warm, :Cold)
        Core.eval(root, :(module $name; using ..$parent; end))
        alt && Core.eval(invokelatest(getglobal, root, name), :(using ..Alt))
    end
    warm, cold = invokelatest(getglobal, root, :Warm), invokelatest(getglobal, root, :Cold)
    check(:before, invokelatest(isdefined, warm, :x) == alt, i)
    w = Base.get_world_counter()
    Core.eval(invokelatest(getglobal, root, :A), :(const x = $(-v)))
    for m in (warm, cold)
        has = Base.invoke_in_world(w, isdefined, m, :x)
        same = has == alt && (!has || Base.invoke_in_world(w, getglobal, m, :x) == v)
        if !same
            @assert m === cold && n == 0
        end
        check(:past, same, i)
        has = invokelatest(isdefined, m, :x)
        check(:latest, has != alt && (!has || invokelatest(getglobal, m, :x) == -v), i)
    end
end

# Only an independent route can ground a cycle. An explicit first import
# stays in place in edition 1.13 if the second import needs it.
function cycle(i)
    root = Module()
    edition = rand(rng, 13:14)
    grounded = rand(rng, Bool)
    mutable_source = rand(rng, Bool)
    n = rand(rng, 1:4)
    v = rand(rng, 1:100)
    def = mutable_source ? :(x = $v) : :(const x = $v)
    Core.eval(root, :(module A; export x; $def; end))
    Core.eval(root, :(module M; export x; end))
    m = invokelatest(getglobal, root, :M)
    Core.set_edition(m, (1, edition))
    Core.eval(m, rand(rng, Bool) ? :(import ..A: x) : :(using ..A: x))
    parent = :M
    implicit = rand(rng, 1:n)
    for k in 1:n
        child = Symbol(:Link, k)
        indirect = k == implicit || rand(rng, Bool)
        use = indirect ? :(using ..$parent) : :(import ..$parent: x)
        Core.eval(root, :(module $child; $use; export x; end))
        grounded && k == implicit && Core.eval(invokelatest(getglobal, root, child), :(using ..A))
        parent = child
    end
    rand(rng, Bool) && invokelatest(isdefined, invokelatest(getglobal, root, parent), :x)
    Core.eval(m, rand(rng, Bool) ? :(import ..$parent: x) : :(using ..$parent: x))
    has = invokelatest(isdefined, m, :x)
    check(:cycle, has == (grounded || edition == 13) && (!has || invokelatest(getglobal, m, :x) == v), i)
    Core.eval(root, :(module Other; export x; const x = $(-v); end))
    Core.eval(invokelatest(getglobal, root, Symbol(:Link, implicit)), :(using ..Other))
    has = invokelatest(isdefined, m, :x)
    expected = edition == 13 ? v : -v
    check(:added, has != grounded && (!has || invokelatest(getglobal, m, :x) == expected), i)
end

# A new declaration after deletion starts empty. Writes in the old
# world still belong to the old declaration, even for the same type.
function lifetime(i)
    root = Module()
    initial = rand(rng, Bool) ? :(global x) : :(global x::Int)
    Core.eval(root, :(module A; $initial; export x; end))
    Core.eval(root, :(module B; using ..A; end))
    a, b = invokelatest(getglobal, root, :A), invokelatest(getglobal, root, :B)
    w = Base.get_world_counter()
    v = rand(rng, 1:100)
    Base.invoke_in_world(w, Core.setglobal!, a, :x, v)
    check(:assigned, Base.invoke_in_world(w, getglobal, b, :x) == v, i)
    try
        Core.eval(a, :(global x::String))
        check(:typed, false, i)
    catch e
        check(:typed, e isa ErrorException && occursin("cannot set type", e.msg), i)
    end
    Base.delete_binding(a, :x)
    Core.eval(a, rand(rng, Bool) ? :(global x::String) : :(global x))
    check(:deleted, !invokelatest(isdefined, b, :x), i)
    invokelatest(Core.setglobal!, a, :x, "live")
    Base.invoke_in_world(w, Core.setglobal!, a, :x, -v)
    check(:separate, invokelatest(getglobal, b, :x) == "live" && Base.invoke_in_world(w, getglobal, b, :x) == -v, i)
end

for i in 1:trials
    past(i)
    cycle(i)
    lifetime(i)
end
# Count observations by kind. A mismatch tests the proposed rule.
@assert trials == 30 && sum(values(counts)) == 330
@assert keys(failures) == Set([:added,:cycle,:deleted,:past,:separate,:typed])
println(join([failures[k] for k in (:past,:cycle,:added,:deleted,:separate,:typed)], " "))
