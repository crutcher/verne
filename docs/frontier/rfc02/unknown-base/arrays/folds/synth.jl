# Run each drawn call at small lengths, and describe its loop: which cells are alive at the start of a turn, and what each of
# them holds. Write the image and the file "meta", from which probe.ts and generate.ts go on.    julia synth.jl DRAW
include("draw.jl")
include("live.jl")
function selection(path)
    rows = []
    for line in eachline(path)
        startswith(line,"#") && continue
        t = split(line,'\t')
        push!(rows,(; id=parse(Int,t[1]), name=t[2], f=getglobal(Base,Symbol(t[2])),
              k=parse(Int,t[3]), r=parse(Int,t[4]), loop=Symbol(t[5]),
              line=parse(Int,t[7]), pc=parse(Int,t[9]), skip=parse(Int,t[10])))
    end
    rows
end
function heads(row,a)
    visits = []
    _,failed,v = T.run(row.f,args(row.k,a),Export.WORLD[]) do st
        fr = last(st.frames)
        fr.pc == row.pc || return
        m = fr.code.method
        m !== nothing && m.name == row.loop && m.line == row.line || return
        push!(visits,(;time=st.run.steps, info=fr.code.info, slots=copy(fr.slots), ssa=copy(fr.ssa)))
    end
    visits,failed,v
end

# Candidate recurrences on a prefix. The same grammar proposes live cells
# and answers. A winner can be returned whole or projected to its index.
function prefix_value(key,a,n)
    acc = key==:every ? true : key==:exists ? false :
          key==:forwardSum ? 0 : (a[1],1)
    for i in 1:n
        x = a[i]
        acc = if key==:exists
            acc || x==0
        elseif key==:every
            acc && x==0
        elseif key==:forwardSum
            acc+x
        elseif key==:high ? x>acc[1] : x<acc[1]
            (x,i)
        else
            acc
        end
    end
    acc
end

# Fit a live slot across visits to the same header. u is the accumulator
# before consuming cell i. Samples include equal, increasing and negative
# values so that the winner and iterator are distinguishable.
function guess(samples,j)
    laws = [
        :iterator => ((a,i)->(a[i],i+1)),
        :indexed  => ((a,i)->(i=>a[i],i)),
        (key=>((a,i)->prefix_value(key,a,i-1)) for key in (:forwardSum,:low,:high))...]
    for (key,test) in laws
        all(t -> t.i<=length(t.a) && (t.i>1 || key in (:iterator,:indexed)) &&
                  t.slot[j] === test(t.a,t.i),samples) && return key
    end
    all(t -> t.slot[j] === samples[1].slot[j], samples) && return :fixed
    :unknown
end
function outputs(runs)
    for (key,value) in ((:unit,nothing),(:yes,true),(:no,false))
        all(t->t.failed || t.y===value,runs) && return key
    end
    for key in (:every,:exists,:forwardSum,:low,:high)
        key in (:low,:high) && !runs[1].failed && continue
        vals = [(t.y,prefix_value(key,t.a,length(t.a))) for t in runs if !t.failed]
        all(p->p[1]===p[2],vals) && return key
        if key in (:low,:high) && all(p->p[1]===p[2][2],vals)
            return :index
        end
    end
    :unknown
end
function analyze(row)
    row.k in (6,7) && return "array is not last"
    # Check that the early loop has not disappeared on a longer input.
    visits = first(heads(row,family(17,row.r)))
    isempty(visits) && return "missing at 17"
    inputs = [Int[]]
    for n in (1,2,3,5)
        append!(inputs,[family(n,r) for r in 1:4])
        push!(inputs,[7,-8,7,-8,0][1:n],[-5,-5,0,6,10][1:n])
    end
    samples,runs = [],[]
    for a in inputs
        vs,failed,y = heads(row,a)
        push!(runs,(;a,failed,y))
        for (h,v) in enumerate(vs)
            push!(samples,(;a,i=h+row.skip-1,slot=v.slots))
        end
    end
    info = visits[1].info
    l,w = live_at(info,row.pc),writes_in(info,row.pc)
    changing = intersect(l.slots,w.slots)
    roles = [(j,guess(samples,j)) for j in changing]
    out = outputs(runs)
    println("  live ",l," changing ",roles," output ",out," observations ",length(samples))
    any(p->last(p)==:unknown,roles) && return "unmodelled slot"
    out==:unknown && return "unmodelled result"
    it = findfirst(p->last(p) in (:iterator,:indexed),roles)
    isnothing(it) && return "no iterator"
    acc = filter(p->!(last(p) in (:iterator,:indexed,:fixed)),roles)
    length(acc)<=1 || return "two accumulators"
    aj,law=isempty(acc) ? (0,:plain) : only(acc)
    nvals = length(info.code)
    dead = setdiff(eachindex(info.slotnames),l.slots)
    (;it=roles[it][1], shape=roles[it][2], aj, law, out, nvals, dead, kept=l.ssa, failed=runs[1].failed)
end
function emit(rows)
    programs = Export.Program[]
    saved = []
    for r in rows
        println("Analyze ",r.id," ",r.name)
        m = analyze(r)
        if m isa String
            println("Skip ",r.id," ",m)
            continue
        end
        ps = [Export.Program(r.f,()->args(r.k,family(n,b))) for (n,b) in
              [(0,1),(1,1),(2,1),(3,1),(3,2),(3,4)]]
        foreach(Export.try_out!,ps)
        Export.settle!(ps)
        if any(p->!isempty(p.why)||!isempty(p.note),ps)
            println("Skip ",r.id," export ",[(p.why,p.note) for p in ps])
            continue
        end
        append!(programs,ps)
        vs = [Export.val(r.f),map(Export.val,args(r.k,[1])[1:end-1])...]
        push!(saved,(r,m,vs))
    end
    g = Export.gather(programs, Any[v for (_,_,vs) in saved for v in vs])
    Export.report("BatchFolds",g,"streaming folds")
    isempty(g.left_out) || error(g.left_out)
    all(first(item) != :handed_over for item in g.lent) || error("unsupported call")
    all(0 < o.start < 1_000_000 for o in Export.OBJECTS) || error("input name collision")
    Export.write_file("src/BatchFolds.antt",g,io->println(io,"-- Single-pass calls"),function(io)
        for (r,m,vs) in saved
            for (j,v) in enumerate(vs)
                println(io,"\nabbrev pub call",r.id,"x",j," : Val\ncall",r.id,"x",j," = ",Export.whole(v))
            end
        end
    end)
    open("meta","w") do io
        for (r,m,v) in saved
            println(io,join([r.id,r.r,r.pc,length(v),m.it,m.shape,m.aj,m.law,m.out,m.nvals,
                              join(m.dead,","),join(m.kept,","),m.failed],'\t'))
        end
    end
end
function prepare()
    Export.begin_the_world()
    Export.begin_with_the_known()
    rows = selection(ARGS[1])
    # One more call than was drawn: findmin, whose loop is found as in the draw.
    r,m,file,line,pc,dest,c = single(findmin,1)
    push!(rows,(;id=length(rows)+1,name="findmin",f=findmin,k=1,r,loop=Symbol(m),line,pc=dest,skip=c))
    emit(rows)
end
abspath(PROGRAM_FILE) == (@__FILE__) && prepare()
