# Learn what a loop writes that fills the caller's vector from the front, one word at each turn, and gives that vector back.
include(joinpath(@__DIR__,"..","calls.jl"))
include(joinpath(ENV["ARRAYS"],"folds","live.jl"))
include(joinpath(ENV["ARRAYS"],"trials.jl"))
problem(s) = throw(T.Stop(s))

function visit(row,a,b)
    vs=[]; backs=0
    events=[]
    steps,failed,y=T.run(row.f,makeargs(row.sig,a,b),Export.WORLD[]) do st
        st.run.steps < 70_000 || problem("position: trace limit")
        fr=last(st.frames)
        m=fr.code.method
        if m!==nothing && string(m.name)==row.method &&
                basename(string(m.file))==row.file && m.line==row.line
            if fr.pc==row.back && edge(fr,fr.code.info.code[fr.pc])==row.pc
                backs+=1
            end
            fr.pc==row.pc && push!(vs,(;m,info=fr.code.info,slots=copy(fr.slots),seen=length(events)))
        end
        x=fr.code.info.code[fr.pc]
        x isa Expr && x.head==:(=) && (x=x.args[2])
        x isa Expr && x.head==:call || return
        g=T.value(fr,x.args[1])
        g===Core.memoryrefunset! && problem("write: unset cells")
        g===Core.memoryrefset! || g===Core.memoryrefget || return
        ref=T.value(fr,x.args[2])
        tgt=ref.mem===a.ref.mem ? :a : ref.mem===b.ref.mem ? :b : :other
        wr=g===Core.memoryrefset!
        push!(events,(;tgt,wr,idx=Core.memoryrefoffset(ref),val=wr ? T.value(fr,x.args[3]) : nothing))
    end
    failed && problem("exception: $(typeof(y)) on length $(length(a))")
    length(vs)>1 && backs!=length(vs)-1 && problem("position: back edge count differs")
    vs,events,y
end

function fit(row)
    any(c->c in ('n','r'),row.sig) && problem("position: length-dependent argument")
    count(==('a'),row.sig)==1 && count(==('b'),row.sig)<=1 || problem("write: repeated vector")
    words=Set([:source,:negsource,:input,:neginput,:constant,:zero,:index,:testzero,:testsource])
    visits=[]
    reads=nothing
    for n in (3,5,7,2,1,0)
        original=[12-4*i for i in 1:n]
        src=[-20+5*i for i in 1:n]
        a,b=copy(original),copy(src)
        vs,events,y=visit(row,a,b)
        ws=filter(e->e.wr,events)
        all(e->e.tgt===:a,ws) || problem("write: temporary storage or second destination")
        length(ws)==n || problem("write: cells $(join((w.idx for w in ws),',')) for n=$n")
        all(j->ws[j].idx==j,1:n) || problem("write: positions $(join((w.idx for w in ws),',')) for n=$n")
        y===a || problem("exit: result is not destination")
        if !isempty(vs) && vs[1].seen>0
            firstwrites=count(e->e.wr,events[1:vs[1].seen])
            firstwrites>0 && problem("write: seeded prefix of $firstwrites then $(length(vs)) visits at n=$n")
        end
        length(vs)==n || problem("position: $(length(vs)) visits at n=$n")
        for (i,v) in enumerate(vs)
            stop=i==n ? length(events) : vs[i+1].seen
            es=events[v.seen+1:stop]
            !isempty(es) && last(es)==ws[i] && count(e->e.wr,es)==1 || problem("write: store outside lap")
            all(e->e.idx==i,es) || problem("position: reads another index at $i")
            rs=join(e.tgt for e in es[1:end-1])
            reads===nothing && (reads=rs)
            rs==reads && rs in ("","a","b","ab","ba") || problem("position: nonuniform reads ($rs)")
            push!(visits,(i,v))
            vals=(source=src[i],negsource=-src[i],input=original[i],neginput=-original[i],constant=7,zero=0,index=i,testzero=Int(iszero(original[i])),testsource=Int(iszero(src[i])))
            filter!(k->ws[i].val===getproperty(vals,k),words)
        end
    end
    info=visits[1][2].info
    pc=row.pc
    l,w=live_at(info,pc),writes_in(info,pc)
    changing=intersect(l.slots,w.slots)
    roles=String[]
    for j in changing
        role = all(t->t[2].slots[j]===(t[1],t[1]),visits) ? "range" :
               all(t->t[2].slots[j]===t[1],visits) ? "scalar" :
               all(t->t[2].slots[j]===(t[1],t[1]+1),visits) ? "stride" :
               all(t->t[2].slots[j]===((t[1],t[1]),(t[1],t[1])),visits) ? "zip" :
               problem("position: unknown live slot $j")
        push!(roles,"$j=$role")
    end
    isempty(roles) && problem("position: no changing index slot")
    if !occursin("b",row.sig)
        delete!(words,:source)
        delete!(words,:testsource)
        delete!(words,:negsource)
    end
    length(words)==1 || problem("update: no unique pointwise value")
    dead=join(setdiff(eachindex(info.slotnames),l.slots),",")
    owner=visits[1][2].m
    all(v->v[2].m===owner,visits) || problem("position: ambiguous owner")
    (row.id,row.sig,row.pc,length(info.code),join(roles,","),dead,join(l.ssa,","),reads,only(words),row.back),owner
end

function ask(row)
    xs=[reduce(vcat,[WORDS[n] for n in SIZES]); [[1],[0,0],[3,0],[0,-4],[-4,0,2],[typemax(Int),1,typemin(Int)],fill(0,3)]]
    open("src/StoreTrials$(row.id).antt","w") do io
        println(io,TOLD,"\nfrom openbase.Sweep$(row.id) use answer")
        two=occursin("b",row.sig)
        if two
            println(io,"from julia.State use start\nfrom julia.Maps use get\nfrom std.Option use some\nfrom openbase.Vector use header, storage")
        end
        for (j,x) in enumerate(xs)
            other=[isodd(i) ? ~v : -v for (i,v) in enumerate(x)]
            a,b=copy(x),copy(other)
            y=row.f(makeargs(row.sig,a,b)...)
            b==other && y===a || problem("exit: native alias or source changed")
            t="(answer $(length(x)) (given $(list(x))) (given $(list(other))))"
            println(io,"\npub trial$j : after $t ≡ ($(seen(y,a)), $(seen(a,a)))\ntrial$j = refl")
            if two
                println(io,"\npub input$j : get (start 1000002) $t.1 ≡ some (header (start 1000003) $(length(x)))\ninput$j = refl")
                println(io,"\npub source$j : get (start 1000003) $t.1 ≡ some (storage $(length(x)) (shown $(list(b))))\nsource$j = refl")
            end
        end
    end
end

function main(path)
    Export.begin_the_world()
    Export.begin_with_the_known()
    programs=Export.Program[]
    saved=[]
    for line in eachline(path)
        id,name,sig,_,method,file,src,back,pc=split(line,'\t')
        row=(;id,name,sig,f=getglobal(Base,Symbol(name)),method,file,line=parse(Int,src),back=parse(Int,back),pc=parse(Int,pc))
        try
            proposal,owner=fit(row)
            println("fit ",proposal)
            ps=[Export.Program(row.f,()->makeargs(sig,collect(1:n),fill(-4,n))) for n in 0:3]
            foreach(Export.try_out!,ps)
            Export.settle!(ps)
            all(p->isempty(p.why)&&isempty(p.note),ps) || problem("write: export refused")
            proposal=(proposal...,Export.ran(owner).object)
            vs=Any[Export.val(row.f)]
            for (c,arg) in zip(sig,makeargs(sig,[1]))
                c in ('a','b') || push!(vs,Export.val(arg))
            end
            ask(row)
            push!(saved,(row,proposal,vs))
            append!(programs,ps)
        catch e
            e isa InterruptException && rethrow()
            why=e isa T.Stop ? e.why : "write: trace $(typeof(e))"
            println("MISS\t$id\t",first(split(why,'\n')))
            rm("src/StoreTrials$id.antt",force=true)
        end
    end
    isempty(saved) && return
    g=Export.gather(programs,Any[v for (_,_,vs) in saved for v in vs])
    isempty(g.left_out) && all(first(item)!=:handed_over for item in g.lent) || problem("export incomplete")
    all(0<o.start<1_000_000 for o in Export.OBJECTS) || problem("name collision")
    Export.write_file("src/Stores.antt",g,io->println(io,"-- One-pass destination writes"),function(io)
        for (r,_,vs) in saved, (j,v) in enumerate(vs)
            println(io,"\nabbrev pub call",r.id,"x",j," : Val\ncall",r.id,"x",j," = ",Export.whole(v))
        end
    end)
    open("meta","w") do io
        for (_,proposal,_) in saved
            println(io,join(proposal,'\t'))
        end
    end
end
abspath(PROGRAM_FILE)==(@__FILE__) && main(ARGS[1])
