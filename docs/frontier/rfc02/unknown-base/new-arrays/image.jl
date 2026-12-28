# The world of the six functions and of the four functions that map gets, from calls at the lengths 0 to 4.
include(joinpath(ENV["ARRAYS"], "folds", "common.jl"))
shift(a, k) = a .+ k

function main()
    Export.begin_the_world()
    Export.begin_with_the_known()
    roots = [("reverse", reverse), ("collect", collect), ("copy", copy), ("diff", diff), ("shift", shift), ("map", map)]
    operators = [("id", identity), ("neg", -), ("add", Base.Fix2(+, 3)), ("barrier", Base.inferencebarrier)]
    programs = Export.Program[]
    for (_, f) in roots, op in (f === map ? last.(operators) : [nothing])
        arguments(n) = f === map ? Any[op, collect(1:n)] : f === shift ? Any[collect(1:n), 3] : Any[collect(1:n)]
        new = [Export.Program(f, () -> arguments(n)) for n in 0:4]
        foreach(Export.try_out!, new)
        Export.settle!(new)
        all(p -> isempty(p.why) && isempty(p.note), new) || error("$f: not every call is exported")
        append!(programs, new)
    end
    saved = [(name, Export.val(v)) for (name, v) in [roots; operators]]
    world = Export.gather(programs, Any[last.(saved)...])
    Export.report("World", world, "calls that make a new vector")
    isempty(world.left_out) || error("left out: ", world.left_out)
    # The only answers taken over from Julia are those of inference.
    all(first(x) != :handed_over || last(x) === :return_type for x in world.lent) || error("handed over: ", world.lent)
    all(0 < o.start < 1_000_000 for o in Export.OBJECTS) || error("an object has the name of an input")
    Export.write_file("src/World.antt", world, io -> println(io, "-- The world of the calls that make a new vector."), function(io)
        for (name, v) in saved
            println(io, "\nabbrev pub $name : Val\n$name = ", Export.whole(v))
        end
    end)
    # For routes.sh: each operator, and whether inference finds a type that isn't concrete.
    open("operators", "w") do io
        for (name, op) in operators
            t = eltype(map(op, Int64[]))
            t in (Any, Int64) || error("another element type: $t")
            println(io, name, " ", !isconcretetype(t))
        end
    end
end

main()
