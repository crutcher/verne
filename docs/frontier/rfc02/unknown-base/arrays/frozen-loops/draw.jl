# A draw by the rule of DRAW.md, without the names of the tables that are given.    julia draw.jl SEED TABLE...
include("../folds/draw.jl")
function draw_next()
    Export.begin_the_world()
    Export.begin_with_the_known()
    skip = Set(["findmin"])
    for path in ARGS[2:end], l in eachline(path)
        startswith(l,"#") || push!(skip,split(l,'\t')[2])
    end
    fresh(p) = filter(t->!(string(t[1]) in skip),p)
    # Beyond the first source files the trial runs also call functions that print.
    p = redirect_stdout(devnull) do
        p = fresh(pool(1:7))
        length(p) < 12 && (p = fresh(pool(1:11)))
        length(p) < 12 && (p = fresh(pool(1:11,true)))
        p
    end
    println("# eligible ",length(p))
    shuffle!(Xoshiro(parse(Int,ARGS[1])),p)
    for (i,row) in enumerate(p[1:min(end,12)])
        println(i,'\t',join(row,'\t'))
    end
end
draw_next()
