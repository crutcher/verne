# Two controls asking for the same write loop under different callers.
include("common.jl")
include("live.jl")
function samples(f,n,x)
    a=collect(11:10+n)
    f===fill! ? Any[a,x] : Any[a]
end
function identify(f)
    backs=Dict{Tuple{Method,Int},Int}()
    T.run(f,samples(f,5,2),Export.WORLD[]) do st
        fr=last(st.frames)
        dest=edge(fr,fr.code.info.code[fr.pc])
        dest==0 && return
        key=(fr.code.method,dest)
        backs[key]=get(backs,key,0)+1
    end
    m,pc=only(k for (k,v) in backs if v==4)
    slots,info=[],nothing
    for n in (1,2,3,5), x in (-1,3)
        input=samples(f,n,x)
        idx=0
        _,failed,y=T.run(f,input,Export.WORLD[]) do st
            fr=last(st.frames)
            fr.pc==pc && fr.code.method===m || return
            idx+=1
            info=fr.code.info
            push!(slots,(idx,copy(fr.slots)))
        end
        @assert !failed && idx==n && y==fill(f===fill! ? x : 0,n)
    end
    l,w=live_at(info,pc),writes_in(info,pc)
    it=only(j for j in intersect(l.slots,w.slots) if all(s->s[2][j]===(s[1],s[1]),slots))
    dead=setdiff(eachindex(info.slotnames),l.slots)
    println(f," loop ",m.name," pc ",pc," live ",l," iteration slot ",it)
    (pc,length(info.code),it,join(dead,","),join(l.ssa,","))
end
function main()
    Export.begin_the_world()
    Export.begin_with_the_known()
    rows=[(f,identify(f)) for f in (fill!,zero)]
    ps=[Export.Program(f,()->samples(f,n,42)) for (f,_) in rows for n in 0:3]
    foreach(Export.try_out!,ps)
    Export.settle!(ps)
    all(p->isempty(p.why)&&isempty(p.note),ps) || error("export refusal")
    calls=[Export.val(f) for (f,_) in rows]
    g=Export.gather(ps,Any[calls...])
    Export.report("BatchWrites",g,"constant stores")
    isempty(g.left_out) || error(g.left_out)
    all(first(item)!=:handed_over for item in g.lent) || error("unsupported")
    all(0 < o.start < 1_000_000 for o in Export.OBJECTS) || error("input name collision")
    Export.write_file("src/BatchWrites.antt",g,io->println(io,"-- Constant stores"),function(io)
        for (j,v) in enumerate(calls)
            println(io,"\nabbrev pub call$j : Val\ncall$j = ",Export.whole(v))
        end
    end)
    open("stores","w") do io
        for (j,(f,m)) in enumerate(rows)
            println(io,join((j,length(samples(f,1,7)),m...),'\t'))
        end
    end
end
main()
