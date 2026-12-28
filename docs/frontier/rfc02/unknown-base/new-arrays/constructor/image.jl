# The world of map(F, A) for a type F whose constructor gives back its argument, from calls at the lengths 0 to 2; and what Julia does.
include(joinpath(ENV["ARRAYS"], "folds", "common.jl"))
struct F end
F(x::Int64) = x

function world()
    Export.begin_the_world()
    Export.begin_with_the_known()
    programs = [Export.Program(map, () -> Any[F, collect(1:n)]) for n in 0:2]
    foreach(Export.try_out!, programs)
    Export.settle!(programs)
    all(p -> isempty(p.why) && isempty(p.note), programs) || error("not every call is exported")
    saved = [("map", Export.val(map)), ("ctor", Export.val(F)), ("bound", Export.val(AbstractVector{F}))]
    world = Export.gather(programs, Any[last.(saved)...])
    Export.report("World", world, "map of a type")
    isempty(world.left_out) || error("left out: ", world.left_out)
    any(first(x) == :handed_over for x in world.lent) && error("handed over: ", world.lent)
    all(0 < o.start < 1_000_000 for o in Export.OBJECTS) || error("an object has the name of an input")
    Export.write_file("src/World.antt", world, io -> println(io, "-- The world of map(F, A)."), function(io)
        for (name, v) in saved
            println(io, "\nabbrev pub $name : Val\n$name = ", Export.whole(v))
        end
    end)
end

function julia()
    @assert map(F, Int64[]) isa Vector{F}
    words = (typemin(Int64), -37, 0, 1, typemax(Int64))
    for x in words
        @assert F(x) === x
        a = [x]
        e = try map(F, a) catch e e end
        @assert e isa TypeError && e.func === :typeassert && e.expected === AbstractVector{F} && isempty(e.context)
        @assert e.got isa Vector{Int64} && e.got == a == [x] && e.got !== a && e.got.ref.mem !== a.ref.mem
    end
    println("Julia: map(F, Int64[]) is F[], and map(F, [x]) throws a TypeError that holds [x], for $(length(words)) words")
end

julia()
world()
