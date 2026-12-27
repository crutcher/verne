# Collect the sample from real calls. Keep multiple paths and both
# checked division intrinsics in this same world.
include(joinpath(ENV["DEFINITION"], "tools", "export.jl"))
using .Export
function emit(path)
    fs = [isnegative, zero, digits, fldmod1, firstindex, (|), (<<), iterate, size, min, div, rem]
    args = [
        [(1,),(-1,)], [(2,)], [(37,)], [(5,2),(-3,2),(1,0),(typemin(Int64),-1)],
        [(2,1),(2,0)], [(2,3)], [(5,2),(-1,-1)], [(true,)],
        [(true,true),(true,false)], [(true,false),(false,true)],
        [(1,0),(5,2),(typemin(Int64),-1)], [(1,0),(5,2),(typemin(Int64),-1)]
    ]
    ids = [1:2;4:12]
    calls = [(i,a,Export.Program(fs[i], ()->Any[a...])) for i in ids for a in args[i]]
    ps = last.(calls)
    Export.begin_the_world()
    Export.begin_with_the_known()
    foreach(Export.try_out!, ps)
    Export.settle!(ps)
    for (i,a,p) in calls
        println(i," ",a," toy moves ", p.steps, " rc1 ",repr(p.ended), " ",p.why," ",p.note)
        isempty(p.why) && isempty(p.note) || error("unsupported or disagreeing observation")
    end
    vals = [Export.val(fs[i]) for i in ids]
    g = Export.gather(ps, Any[vals...])
    isempty(g.left_out) || error(g.left_out)
    all(first(item) != :handed_over for item in g.lent) || error("unsupported call")
    Export.write_file(path, g, io -> println(io,"-- Small scalar methods, Julia 1.14.0-rc1."), function(io)
        for (i,v) in zip(ids, vals)
            println(io,"\nabbrev pub call",i," : Val\ncall",i," = ",Export.whole(v))
        end
    end)
    Export.report("Sample",g,"all entry points")
end
emit(only(ARGS))
