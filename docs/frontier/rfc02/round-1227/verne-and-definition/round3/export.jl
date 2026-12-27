# One stock export over the union of the sampled traces. All entry points
# are Julia's own methods. Fresh arguments on each run isolate mutation.
module Sample
include("../../../definition/tools/export.jl")
const E = Export
function lot()
    rows = [split(l,'\t')[2:5] for l in eachline(joinpath(@__DIR__,"lot.tsv"))]
    push!(rows, ["Control","1","reverse!","reverse!([1:10;], 1, 4)"])
    rows
end
function main(folder)
    program = E.Program[]
    entries = []
    E.begin_the_world()
    E.begin_with_the_known()
    for (id,_,name,call) in lot()
        f = getfield(Base,Symbol(name))
        x = Meta.parse(call)
        args = Any[Core.eval(Main,a) for a in x.args[2:end]]
        for mode in 0:2
            mode > 0 && id=="Control" && continue
            vs = deepcopy(args)
            for a in vs
                a isa Vector || continue
                mode == 1 && fill!(a,0)
                mode == 2 && (a .= sort(a,rev=true))
            end
            p = E.Program(f,() -> deepcopy(vs))
            E.try_out!(p)
            isempty(p.why) || error(id," ",p.why)
            push!(program,p)
            mode==0 && push!(entries,(id,p,args))
        end
    end
    E.settle!(program)
    @assert all(p->isempty(p.why),program)
    vals = []
    open(joinpath(folder,"info.tsv"),"w") do io
        for (id,p,args) in entries
            callee, argv = E.val(p.f), Any[E.val(a) for a in args]
            push!(vals,(id,callee,argv))
            mem=join([string(E.held(getfield(a,:ref).mem).start,":",length(a)) for a in args if a isa Vector],",")
            println(io,join((id,p.steps,mem,p.ended[2]),'\t'))
            println(id," ",p.steps," ",p.ended)
        end
    end
    g=E.gather(program,Any[v for t in vals for v in t[2:end]])
    E.write_file(joinpath(folder,"src","Cases.antt"),g,io->println(io,"-- Ten calls and the write control."),function(io)
        for (id,c,a) in vals
            println(io,"\nabbrev pub f$id : Val\nf$id = ",E.whole(c))
            println(io,"abbrev pub a$id : List Val\na$id = ",E.whole(a))
        end
    end)
end
end
Sample.main(ARGS[1])
