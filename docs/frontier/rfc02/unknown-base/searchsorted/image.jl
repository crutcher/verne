# The world of searchsortedfirst(A, x), from calls at the lengths 0, 1 and 5 with a small and a large x.
include(joinpath(ENV["ARRAYS"], "folds", "common.jl"))

function main()
    Export.begin_the_world()
    Export.begin_with_the_known()
    programs = [Export.Program(searchsortedfirst, () -> Any[collect(1:n), x]) for x in (-2, 6) for n in (0, 1, 5)]
    foreach(Export.try_out!, programs)
    Export.settle!(programs)
    all(p -> isempty(p.why) && isempty(p.note), programs) || error("not every call is exported")
    f = Export.val(searchsortedfirst)
    world = Export.gather(programs, Any[f])
    Export.report("World", world, "searchsortedfirst")
    isempty(world.left_out) || error("left out: ", world.left_out)
    any(first(x) == :handed_over for x in world.lent) && error("handed over: ", world.lent)
    all(0 < o.start < 1_000_000 for o in Export.OBJECTS) || error("an object has the name of an input")
    Export.write_file("src/World.antt", world, io -> println(io, "-- The world of searchsortedfirst(A, x)."), function(io)
        println(io, "\nabbrev pub search : Val\nsearch = ", Export.whole(f))
    end)
end

main()
