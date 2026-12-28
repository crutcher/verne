include(joinpath(@__DIR__, "..", "calls.jl"))
include(joinpath(ENV["ARRAYS"],"trials.jl"))
include(joinpath(ENV["ARRAYS"],"folds","live.jl"))

# Learn what a loop that only reads keeps from turn to turn, and when it leaves. One run: the state at each turn, and each read as
# (which vector, place).
function observe(r,a,b)
    f=getglobal(Base,Symbol(r.name))
    xs=makeargs(r.sig,copy(a),copy(b))
    buffers=[x.ref.mem for x in xs if x isa V]
    vs,reads=[],Tuple{Int,Int}[]
    frame=nothing
    jumps=0
    _,failed,y=T.run(f,xs,Export.WORLD[]) do st
        st.run.steps<30000 || throw(T.Stop("limit"))
        fr=last(st.frames)
        ci=fr.code.info
        x=ci.code[fr.pc]
        if owner(fr.code.method,r)
            if fr.pc==r.pc
                isnothing(frame) && (frame=fr)
                frame===fr || throw(T.Stop("multiple activations"))
                push!(vs,(;m=fr.code.method,info=ci,read=length(reads),time=st.run.steps,slots=copy(fr.slots),ssa=copy(fr.ssa)))
            end
            fr.pc==r.back && edge(fr,x)==r.pc && (jumps+=1)
        end
        x isa Expr && x.head==:(=) && (x=x.args[2])
        if x isa Expr && x.head==:call
            g=T.value(fr,x.args[1])
            if g===Core.memoryrefget
                ref=T.value(fr,x.args[2])
                j=findfirst(m->m===ref.mem,buffers)
                isnothing(j) || push!(reads,(j,Core.memoryrefoffset(ref)))
            elseif g===Core.memoryrefset! || g===Core.memoryrefunset!
                throw(T.Stop("write during scan"))
            end
        end
    end
    (;a,b,y,failed,vs,reads,jumps)
end

# The kinds of loop that are tried: at the first place that passes a test, the answer is true, false, the place, or the order of the two
# words. If there is none, it is a Bool or nothing.
function predicts(rule,a,b,first)
    for i in first:length(a)
        v=a[i]
        rule=="locate" && v==0 && return i
        rule=="backward" && a[end-i+1]==0 && return length(a)-i+1
        rule=="ordered" && v<a[i-1] && return false
        rule=="alike" && v!=a[1] && return false
        rule=="repeat" && v!=a[i-1] && return false
        rule=="eq" && v!=b[i] && return false
        rule=="ne" && v!=b[i] && return true
        rule=="lex" && v!=b[i] && return v<b[i]
        rule=="exists" && v==0 && return true
        rule=="every" && v!=0 && return false
    end
    rule in ("locate","backward","unit") && return nothing
    rule in ("ordered","alike","repeat","eq","every")
end
function laws(second,both)
    out=String[]
    second && append!(out,["ordered","alike","repeat"])
    both && append!(out,["eq","ne","lex"])
    [out;"exists";"every";"locate";"backward";"unit"]
end

# What a variable of the loop holds, from i, the number of places already tested: a place, a word that has been read, or a tuple of these.
function fit(ss,vs)
    if all(x->x isa Tuple,vs) && all(x->length(x)==length(vs[1]),vs)
        parts=[fit(ss,getindex.(vs,k)) for k in eachindex(vs[1])]
        all(!isnothing,parts) || return nothing
        return "("*join(parts,",")*")"
    end
    all(x->x isa Int,vs) || return nothing
    for k=0:2
        all(j->ss[j].i+k==vs[j],eachindex(ss)) && return "i$k"
    end
    all(j->length(ss[j].a)-ss[j].i==vs[j],eachindex(ss)) && return "rev"
    for (p,label) in enumerate(("a","b")), k in (1,0)
        all(eachindex(ss)) do j
            t=ss[j]
            pos=t.i+k
            1<=pos<=length(t.a) && vs[j]==(p==1 ? t.a : t.b)[pos] &&
                (p,pos) in @view(t.reads[1:t.v.read])
        end && return label*string(k)
    end
    nothing
end
function learn(r)
    restricted(r) && return "position: index precondition"
    all(c->c in "abfpogdehxlqi",r.sig) || return "position: argument layout"
    both='b' in r.sig
    witness=observe(r,vectors(5,r.r)...)
    witness.failed && return "exception: witness"
    y=witness.y
    y isa Union{Int,Nothing,Bool} || return "exit: outside Boolean and unit"
    witness.jumps>=2 && witness.jumps==length(witness.vs)-1 || return "position: non-recurrent header"
    all(p->[i for (q,i) in witness.reads if q==p] in (collect(1:5),collect(5:-1:1)),1:(both ? 2 : 1)) ||
        return "position: not a forward pass"
    runs=[observe(r,a,b) for (a,b) in samples()]
    any(t->t.failed,runs) && return "exception: non-total sample"
    info=witness.vs[1].info
    live,writes=live_at(info,r.pc),writes_in(info,r.pc)
    slots=intersect(live.slots,writes.slots)
    isempty(intersect(live.ssa,writes.ssa)) || return "update: live changing SSA"
    sentinel=any(j->isnothing(witness.vs[end].slots[j]) && !isnothing(witness.vs[1].slots[j]),slots)
    start=5-length(witness.vs)+Int(sentinel)
    start in 0:1 || return "position: start $start"
    ss=[]
    for t in runs, (h,v) in enumerate(t.vs)
        i=h-1+start
        i==length(t.a) && sentinel && continue
        push!(ss,(;t.a,t.b,t.reads,i,v))
    end
    labels=String[]
    for j in slots
        vals=[t.v.slots[j] for t in ss]
        all(x->x===vals[1],vals) && continue
        f=fit(ss,vals)
        isnothing(f) && return "update: slot $j"
        push!(labels,"$j=$f")
    end
    rule=findfirst(rule->all(t->t.y===predicts(rule,t.a,t.b,start+1),runs),laws(start==1,both))
    isnothing(rule) && return "exit: no pointwise law"
    kind=laws(start==1,both)[rule]
    dead=setdiff(eachindex(info.slotnames),live.slots)
    w=witness.vs
    function code(rs)
        join(["$k:$i" for (k,i) in rs],",")
    end
    prefix=code(witness.reads[1:w[1].read])
    lap=code(witness.reads[w[1].read+1:w[2].read])
    last=code(witness.reads[w[5-start].read+1:end])
    println("Plan ",r.id," ",kind," roles ",labels," prefix ",prefix," lap ",lap," last ",last," exhausted ",sentinel)
    (;kind,info,m=witness.vs[1].m,start,sentinel,labels,live,dead,prefix,lap,last,runs)
end
function inputs(k)
    a,b=vectors(4,1)
    k==1 && return a,b
    k==2 && return zeros(Int,4),zeros(Int,4)
    k==3 && return reverse(a),b
    k==4 && return a,b.+1
    k==5 && return a,b.-1
    k==6 && return fill(7,4),b
    error(k)
end
function trials(r,l,f)
    actual=Set()
    tests=unique([samples();[vectors(17,j) for j in 1:4];[vectors(35,1)]])
    open("Test$(r.id).antt","w") do io
        println(io,TOLD,"\nfrom openbase.Cert$(r.id) use predicted")
        if 'b' in r.sig
            println(io,"from julia.State use start\nfrom julia.Maps use get\nfrom std.Option use some\nfrom openbase.Vector use header, storage")
        end
        for (j,(a,b)) in enumerate(tests)
            u,v=copy(a),copy(b)
            y=f(makeargs(r.sig,u,v)...)
            @assert u==a && v==b && y===predicts(l.kind,a,b,l.start+1)
            push!(actual,y)
            p="(predicted $(length(a)) (given $(list(a))) (given $(list(b))))"
            println(io,"\npub trial$j : after $p ≡ ($(seen(y,a)), $(seen(a,a)))\ntrial$j = refl")
            if 'b' in r.sig
                println(io,"\npub input$j : get (start 1000002) $p.1 ≡ some (header (start 1000003) $(length(a)))\ninput$j = refl")
                println(io,"\npub other$j : get (start 1000003) $p.1 ≡ some (storage $(length(a)) (shown $(list(b))))\nother$j = refl")
            end
        end
        @assert length(tests)>=20 && (l.kind=="unit" ? actual==Set([nothing]) : l.kind in ("locate","backward") ? nothing in actual && any(x->x isa Int,actual) : actual==Set([true,false]))
    end
end
function emit(rows)
    saved,ps=[],Export.Program[]
    for r in rows
        l=try learn(r) catch e
            e isa InterruptException && rethrow()
            e isa T.Stop ? e.why : string(typeof(e))
        end
        if l isa String
            println("MISS\t",r.id,"\t",l)
            continue
        end
        f=getglobal(Base,Symbol(r.name))
        ins=[(Int[],Int[]),([1],[1]),([1,2],[1,2]),[inputs(j) for j=1:6]...]
        xs=[Export.Program(f,()->makeargs(r.sig,copy(a),copy(b))) for (a,b) in ins]
        foreach(Export.try_out!,xs)
        Export.settle!(xs)
        if any(p->!isempty(p.why)||!isempty(p.note),xs)
            println("MISS\t",r.id,"\texit: incomplete export")
            continue
        end
        vs=[Export.val(x) for x in Any[f;makeargs(r.sig,[1])] if !(x isa V)]
        try
            trials(r,l,f)
        catch e
            e isa InterruptException && rethrow()
            println("MISS\t",r.id,"\texit: native disagreement or missing outcome")
            continue
        end
        append!(ps,xs)
        push!(saved,(r,l,vs))
    end
    isempty(saved) && return
    g=Export.gather(ps,Any[v for (_,_,vs) in saved for v in vs])
    Export.report("Scene",g,"scans")
    isempty(g.left_out) || error(g.left_out)
    all(first(item)!=:handed_over for item in g.lent) || error("unsupported call")
    all(0<o.start<1_000_000 for o in Export.OBJECTS) || error("name collision")
    Export.write_file("src/Scene.antt",g,io->println(io,"-- Reads"),function(io)
        for (r,l,vs) in saved, (j,v) in enumerate(vs)
            println(io,"\nabbrev pub call",r.id,"x",j," : Val\ncall",r.id,"x",j," = ",Export.whole(v))
        end
    end)
    open("meta","w") do io
        for (r,l,vs) in saved
            println(io,join((r.id,r.sig,r.pc,length(l.info.code),l.kind,l.start,Int(l.sentinel),
                join(l.labels,";"),join(l.dead,","),join(l.live.ssa,","),l.prefix,l.lap,l.last,r.r,r.back,Export.ran(l.m).object),'\t'))
        end
    end
end
function main()
    Export.begin_the_world()
    Export.begin_with_the_known()
    emit(row.(readlines(ARGS[1])))
end
main()
