# The image World. Of the folds it has foldl with +, * and -, and mapfoldl with five pairs of functions. write.jl puts together
# seven more pairs. `NAME` is the function, and `NAME1`, `NAME2` … are what stands before the vector.
include("../folds/common.jl")
include("calls.jl")
function main()
    Export.begin_the_world()
    Export.begin_with_the_known()
    calls = [("call29",any,Any[iszero]), ("any_equal",any,Any[==(3)]), ("any_short",any,Any[short]),
        ("counts",count,Any[==(3)]), ("count_zero",count,Any[iszero]), ("count_short",count,Any[short]),
        ("sums",seed_sum,Any[Base.Fix2(+,3),5]), ("greatest",seed_max,Any[Base.Fix2(+,3),5]), ("reduces",seed_reduce,Any[Base.Fix2(+,3),-,5]),
        ("core",Base._foldl_impl,Any[+,12]), ("left",foldl,Any[+]), ("left_times",foldl,Any[*]), ("left_minus",foldl,Any[-]),
        ("both",mapfoldl,Any[identity,+]), ("negate",mapfoldl,Any[-,+]), ("shift",mapfoldl,Any[Base.Fix2(+,3),+]),
        ("shift_minus",mapfoldl,Any[Base.Fix2(+,3),-]), ("scale",mapfoldl,Any[Base.Fix2(*,3),+])]
    programs = Export.Program[]
    saved = Any[("any_body",Export.val(Base.bodyfunction(which(any,Tuple{Function,Vector{Int64}})))),("any_inner",Export.val(Base._any)),
        ("pred1",Export.val(iszero)),("short",Export.val(short)),("plus",Export.val(+)),("times",Export.val(*)),("minus",Export.val(-)),
        ("dim",Export.val(Base._mapreduce_dim)),("colon",Export.val(:)),("add_sum",Export.val(Base.add_sum)),("max",Export.val(max))]
    for (name,f,before) in calls
        ps = [Export.Program(f,()->Any[before...,a]) for a in (Int[],[1],[3,1],[3,-5,9])]
        foreach(Export.try_out!,ps)
        Export.settle!(ps)
        all(p->isempty(p.why) && isempty(p.note),ps) || error("incomplete image for $name")
        append!(programs,ps)
        push!(saved,(name,Export.val(f)))
        append!(saved,[(string(name,i),Export.val(v)) for (i,v) in enumerate(before)])
    end
    g = Export.gather(programs,Any[last.(saved)...])
    Export.report("World",g,"folds with one proof")
    isempty(g.left_out) && all(first(x) != :handed_over for x in g.lent) || error("export")
    all(0 < o.start < 1_000_000 for o in Export.OBJECTS) || error("input name collision")
    Export.write_file("src/World.antt",g,io->println(io,"-- Folds with one proof"),function(io)
        for (name,v) in saved
            println(io,"\nabbrev pub $name : Val\n$name = ",Export.whole(v))
        end
        println(io,"\nabbrev pub initialType : Ty\ninitialType = _InitialValue\nabbrev pub bottomTag : ℕ\nbottomTag = BottomRF′")
        println(io,"abbrev pub mapTag : ℕ\nmapTag = MappingRF′")
    end)
end
main()
include("../calls/message.jl")
