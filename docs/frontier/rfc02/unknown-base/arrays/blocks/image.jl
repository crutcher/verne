# The image World: sum(A), mapreduce(identity, -, A), sum(x -> x + 3, A) and maximum(x -> x + 3, A), with `Base.Fix2(+, 3)` as the
# function. `mapreduce_impl` is also called alone with blocks of 4, so that short vectors reach both of its calls of itself.
include("../folds/common.jl")
function main()
    Export.begin_the_world()
    Export.begin_with_the_known()
    shift = Base.Fix2(+,3)
    ps = Export.Program[]
    for n in (0,1,2,3,15,16,17)
        push!(ps,Export.Program(sum,()->Any[collect(1:n)]),
                 Export.Program(mapreduce,()->Any[identity,-,collect(1:n)]),
                 Export.Program(sum,()->Any[shift,collect(1:n)]),
                 Export.Program(maximum,()->Any[shift,collect(1:n)]))
    end
    for (f,op) in ((identity,Base.add_sum),(shift,-)), n in (1,2,4,5,8,9)
        push!(ps,Export.Program(Base.mapreduce_impl,()->Any[f,op,collect(1:n),1,n,4]))
    end
    foreach(Export.try_out!,ps)
    Export.settle!(ps)
    all(p->isempty(p.why) && isempty(p.note),ps) || error("incomplete image")
    saved = [(name,Export.val(v)) for (name,v) in (
        ("call1x1",sum),("call2x1",mapreduce),("call2x2",identity),("call2x3",-),("call3x1",sum),("call4x1",maximum),
        ("kernel",Base.mapreduce_impl),("id",identity),("shift",shift),("add",Base.add_sum),("sub",-),("max",max))]
    g = Export.gather(ps,Any[last.(saved)...])
    Export.report("World",g,"reductions in blocks")
    isempty(g.left_out) && all(first(x) != :handed_over for x in g.lent) || error("export")
    all(0 < o.start < 1_000_000 for o in Export.OBJECTS) || error("input name collision")
    Export.write_file("src/World.antt",g,io->println(io,"-- Reductions in blocks"),function(io)
        for (name,v) in saved
            println(io,"\nabbrev pub $name : Val\n$name = ",Export.whole(v))
        end
    end)
end
main()
include("../calls/message.jl")
