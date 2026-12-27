# Read the sealed programs only for the final experiment. As on the old
# grid, record the two predictions before the first actual call.
include("order.jl")

# Observe the method body independently of both predictions. A thrown
# read reveals its name and scope, but cannot reveal the next slot.
function call_body(f, args)
    @nospecialize f args
    try
        value = string(Base.invokelatest(f, args...))
        return value, value
    catch e
        if e isa UndefVarError && e.scope === :static_parameter
            return "missing " * string(e.var), "undefined"
        end
        e isa MethodError && e.f === f || rethrow()
        return "miss", "miss"
    end
end

function heldout()
    path = joinpath(ENV["EVAL_WORK"], "paths-new")
    lines = readlines(joinpath(@__DIR__, "heldout.txt"))
    @assert length(unique(lines)) == length(lines) == 5000
    rows = []
    open(path * ".predicted", "w") do io
        for source in lines
            head, args = inputs(source)
            f = install(head)
            sig = only(methods(f)).sig
            rule, retry = predict(sig, Any[args...])
            predicted = join(("random", source, rule, retry), '\t')
            println(io, predicted)
            push!(rows, (f, args, head, predicted, retry))
        end
    end
    surprises = 0
    open(path * ".tsv", "w") do io
        for (f, args, head, predicted, retry) in rows
            observed, actual = call_body(f, args)
            println(io, join((predicted, observed, actual), '\t'))
            body = last(split(head, " = "))
            names = split(body[2:end-1], ",")
            i = retry === :miss ? nothing : findfirst(==(:undefined), retry)
            expected = isnothing(i) ? outcome(retry) : "missing " * names[i]
            surprises += observed != expected
        end
    end
    println("programs ", length(rows), " unexpected Julia outcomes ", surprises)
end

heldout()
