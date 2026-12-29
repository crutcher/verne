# Run each finite workload in a separate module. See README.md for both commands.
const ROOT = joinpath(@__DIR__, "..")

# Check the source count separately. Reaching the end of the sole while
# body takes a backedge. A return inside the body bypasses this increment.
function counted(path)
    def = Meta.parse(read(path, String))
    signature, body = def.args
    loop = only(stmt for stmt in body.args if Meta.isexpr(stmt, :while))
    counter = gensym(:count)
    push!(signature.args, counter)
    push!(loop.args[2].args, :($counter[] += 1))
    Base.eval(Module(), def)
end

function check_count(f, (input, expected, backedges))
    count = Ref(0)
    @assert f(input, count) === expected
    @assert count[] == backedges
end

function sample(f, (input, expected, _))
    start = time_ns()
    # Keep one runtime call even when the optimizer can replace the loop.
    result = Base.inferencebarrier(f)(input)
    elapsed = time_ns() - start
    @assert result === expected
    elapsed
end

function measure(name, f, with_count, big, tiny)
    check_count(with_count, tiny)
    check_count(with_count, big)
    sample(f, tiny)
    sample(f, big)
    times = [sample(f, big) for _ in 1:5]
    println(join((name, big..., times..., sort(times)[3]), '\t'))
end

function main()
    @assert VERSION == v"1.14.0-rc2"
    @assert Threads.nthreads() == 1 && Base.JLOptions().opt_level == 1
    mode = Dict(1 => "default", 3 => "min")[Base.JLOptions().compile_enabled]
    @assert ARGS[1] == mode
    println("name\tinput\tresult\tbackedges\tns1\tns2\tns3\tns4\tns5\tmedian_ns")
    for line in Iterators.drop(eachline(joinpath(ROOT, "cases.tsv")), 1)
        fields = split(line, '\t')
        name = fields[1]
        length(ARGS) > 1 && !(name in ARGS[2:end]) && continue
        name == "infinite" && continue
        if fields[6] == "DivideError"
            f = Base.include(Module(), joinpath(ROOT, "cases", name * ".jl"))
            try
                Base.invokelatest(f, parse(Int64, fields[5]))
                error("expected a division failure")
            catch ex
                @assert ex isa DivideError
            end
            continue
        end
        path = joinpath(ROOT, "cases", name * ".jl")
        f = Base.include(Module(), path)
        big = parse.(Int64, fields[2:4])
        tiny = parse.(Int64, fields[5:7])
        Base.invokelatest(measure, name, f, counted(path), big, tiny)
    end
end

main()
