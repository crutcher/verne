# The image for the eight reductions of the three draws of loops that go through `_mapreduce`, and the file "gates": a line for each
# with its number, its name, the number of its arguments, + or * if it looks like a sum or a product and - if not,
# and the number of its signature.
#     julia images.jl TABLE...
include("../folds/common.jl")
function main()
    Export.begin_the_world()
    Export.begin_with_the_known()
    programs = Export.Program[]
    saved = []
    for path in ARGS, line in eachline(path)
        startswith(line,"#") && continue
        fields = split(line,'\t')
        fields[5] == "_mapreduce" || continue
        name,k = fields[2],parse(Int,fields[3])
        f = getglobal(Base,Symbol(name))
        ps = [Export.Program(f,()->args(k,fill(x,n))) for n in (0,1,2,3,15,16,17) for x in (1,-1)]
        foreach(Export.try_out!,ps)
        Export.settle!(ps)
        all(p->isempty(p.why) && isempty(p.note),ps) || error("incomplete image for $name")
        append!(programs,ps)
        y = (f(args(k,[3,4,5])...),f(args(k,[2,2,2])...))
        op = y === (12,6) ? "+" : y === (60,8) ? "*" : "-"
        push!(saved,(name,k,op,[Export.val(f),map(Export.val,args(k,[1])[1:end-1])...]))
    end
    g = Export.gather(programs,Any[v for (_,_,_,vs) in saved for v in vs])
    Export.report("Reductions",g,"length switch")
    isempty(g.left_out) && all(first(x) != :handed_over for x in g.lent) || error("export")
    all(0 < o.start < 1_000_000 for o in Export.OBJECTS) || error("input name collision")
    Export.write_file("src/Reductions.antt",g,io->println(io,"-- Eight reductions"),function(io)
        for (i,(_,_,_,vs)) in enumerate(saved), (j,v) in enumerate(vs)
            println(io,"\nabbrev pub call",i,"x",j," : Val\ncall",i,"x",j," = ",Export.whole(v))
        end
    end)
    write("gates",join((join((i,name,length(vs),op,k),'\t') for (i,(name,k,op,vs)) in enumerate(saved)),"\n"),"\n")
end
main()
