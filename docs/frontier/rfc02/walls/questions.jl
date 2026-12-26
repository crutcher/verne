# Count calls in lowered rc1 code before its compiler can remove them.
module Census
function methods_in_image()
    ms = Method[]
    Base.visit(Core.methodtable) do m
        m.module === @__MODULE__() || push!(ms, m)
    end
    ms
end
end
const image = Census.methods_in_image()
println("rc1 methods including the compiler\t", length(image))
println("methods by outer function\t", map(f -> length(methods(f)), (+, println, sort)))

# Observe code_for before its cache lookup. Keep the original source file untouched.
const calls = Tuple{UInt, Any}[]
const path = joinpath(@__DIR__, "../definition/tools/toy.jl")
const src = read(path, String)
const hit = "    question(tt)\n"
@assert count(hit, src) == 1
Base.include_string(Main, replace(src, hit => hit * "    push!(Main.calls, (w, tt))\n"), path)

addition() = 1 + 2
line() = println("x")
ordering() = sort([3, 1, 2])

function family(key)
    w, tt = key
    # Ask for every arity so that more specific methods do not hide general ones.
    length(Base._methods_by_ftype(Tuple{tt.parameters[1], Vararg{Any}}, -1, w))
end

function trace(out, f, expected)
    empty!(calls)
    empty!(Toy.CODES)
    empty!(Toy.QUESTIONS)
    w = Base.get_world_counter()
    _, threw, value = Toy.run(identity, f, Any[], w)
    @assert !threw && value == expected
    @assert Set(calls) == Set((world, tt) for (world, d) in Toy.CODES for tt in keys(d))
    @assert popfirst!(calls) == (w, Tuple{typeof(f)})
    delete!(Toy.QUESTIONS, Tuple{typeof(f)})
    keys_seen = unique(calls)
    sizes = Dict(k => family(k) for k in keys_seen)
    @assert all(>(0), values(sizes))
    for key in keys_seen
        println(out, join((nameof(f), key[1], key[2], count(==(key), calls), sizes[key]), '\t'))
    end
    println(join((nameof(f), length(calls), length(keys_seen), length(Toy.QUESTIONS),
        sum(values(sizes)), sum(k -> sizes[k], calls), 17000 * length(keys_seen),
        length(image) * length(keys_seen), 17000 * length(calls)), '\t'))
end

println("expression\tcalls\tkeys\tToy questions\tfamily once\tfamily uncached\t17k once\timage once\t17k uncached")
open(joinpath(ENV["EVAL_WORK"], "questions.tsv"), "w") do out
    println(out, "expression\tworld\tcall tuple\tcalls\tfamily")
    trace(out, addition, 3)
    trace(out, line, nothing)
    trace(out, ordering, [1, 2, 3])
end
