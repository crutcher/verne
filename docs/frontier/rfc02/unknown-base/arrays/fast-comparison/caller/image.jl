# Write VWorld.antt, the compiled code of f(a, t) = sum(a) > t with all it calls, as data for the definition. The calls below are samples:
# they make sure that every way through Base's reduction is in it.
include(joinpath(ENV["DEFINITION"], "tools", "export.jl"))
using .Export

f(a::Vector{Float64}, t::Float64) = sum(a) > t

function main()
    Export.begin_the_world()
    Export.begin_with_the_known()
    ps = Export.Program[]
    for n in (0, 1, 2, 3, 15, 16, 17)
        push!(ps, Export.Program(f, () -> Any[Float64.(1:n), 1.0]))
        push!(ps, Export.Program(sum, () -> Any[Float64.(1:n)]))
    end
    for n in (1, 2, 4, 5, 8, 9)
        push!(ps, Export.Program(Base.mapreduce_impl,
            () -> Any[identity, Base.add_sum, Float64.(1:n), 1, n, 4]))
    end
    foreach(Export.try_out!, ps)
    Export.settle!(ps)
    all(p -> isempty(p.why) && isempty(p.note), ps) || error("incomplete image")
    saved = [(name, Export.val(v)) for (name, v) in
             (("call1x1", sum), ("kernel", Base.mapreduce_impl),
              ("id", identity), ("add", Base.add_sum), ("test", f))]
    g = Export.gather(ps, Any[last.(saved)...])
    Export.report("VWorld", g, "sum(a) > t on a Float64 vector and threshold")
    isempty(g.left_out) && all(first(x) != :handed_over for x in g.lent) || error("export")
    all(0 < o.start < 1_000_000 for o in Export.OBJECTS) || error("input name collision")
    Export.write_file("src/VWorld.antt", g, io -> println(io, "-- Float64 threshold"), function(io)
        for (name, v) in saved
            println(io, "\nabbrev pub $name : Val\n$name = ", Export.whole(v))
        end
    end)
end

main()
