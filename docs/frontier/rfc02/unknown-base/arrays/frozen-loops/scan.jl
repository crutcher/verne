# For the calls that folds/synth.jl can't describe: does the loop look for the first zero, from the front or from the back, and is an
# index the only thing that changes? Write the image and the file "scans", from which scan.ts goes on.    julia scan.jl DRAW
include("../folds/synth.jl")

function visits(r,a)
    frames = []
    _,failed,y = T.run(r.f,args(r.k,a),Export.WORLD[]) do st
        fr = last(st.frames)
        m = fr.code.method
        m === nothing && return
        m.name == r.loop && m.line == r.line && fr.pc == r.pc && push!(frames,(;slots=copy(fr.slots),info=fr.code.info))
    end
    (;a,frames,y,failed)
end

function describe(r)
    r.k in (2,6,7) || return
    # The loop has to be there at length 17, too.
    isempty(visits(r,family(17,r.r)).frames) && return
    frames = visits(r,family(8,r.r)).frames
    info = frames[1].info
    l,w = live_at(info,r.pc),writes_in(info,r.pc)
    changing = [j for j in intersect(l.slots,w.slots) if any(f->f.slots[j] !== frames[1].slots[j],frames)]
    length(changing) == 1 || return
    j = only(changing)
    inputs = [family(n,d) for n in (0,1,2,3,5) for d in 1:4]
    append!(inputs,[[0,-2],[3,0],[5,0,0,5],[typemin(Int),7,typemax(Int)]])
    runs = [visits(r,a) for a in inputs]
    for dir in (1,-1)
        function matches(run)
            order = dir == 1 ? eachindex(run.a) : reverse(eachindex(run.a))
            turn = findfirst(i->run.a[i] == 0,order)
            seen = order[1:something(turn,length(order))]
            !run.failed && run.y === (turn === nothing ? nothing : order[turn]) && [f.slots[j] for f in run.frames] == seen
        end
        all(matches,runs) || continue
        println("Scan ",r.id," ",r.name,dir == 1 ? " forwards" : " backwards")
        return (;j,dir,dead=setdiff(eachindex(info.slotnames),l.slots),keep=l.ssa,width=length(info.code))
    end
end

function export_scans(picks)
    isempty(picks) && return
    ps=Export.Program[]
    calls=[]
    for (r,m) in picks
        tests=[Export.Program(r.f,()->args(r.k,copy(a))) for a in
               [Int[],[1],[0],[3,0],[0,1],[1,2,3]]]
        foreach(Export.try_out!,tests)
        Export.settle!(tests)
        all(p->isempty(p.why)&&isempty(p.note),tests) || error("missing path")
        append!(ps,tests)
        push!(calls,(r,m,Export.val(r.f)))
    end
    pred=Export.val(iszero)
    g=Export.gather(ps,Any[pred,[v for (r,m,v) in calls]...])
    Export.report("Scans",g,"integer cursor")
    isempty(g.left_out) && all(x->first(x)!=:handed_over,g.lent) || error("export")
    all(0<o.start<1_000_000 for o in Export.OBJECTS) || error("input name collision")
    Export.write_file("src/Scans.antt",g,io->println(io,"-- Cursor scan calls"),function(io)
        println(io,"\nabbrev pub test : Val\ntest = ",Export.whole(pred))
        for (r,m,v) in calls
            println(io,"\nabbrev pub call",r.id," : Val\ncall",r.id," = ",Export.whole(v))
        end
    end)
end

function main_scans()
    Export.begin_the_world()
    Export.begin_with_the_known()
    picks = []
    open("scans","w") do io
        for r in selection(ARGS[1])
            analyze(r) isa String || continue
            t = describe(r)
            isnothing(t) && continue
            push!(picks,(r,t))
            println(io,join((r.id,r.k,r.pc,t.j,t.dir,t.width,join(t.dead,","),join(t.keep,",")),'\t'))
        end
    end
    export_scans(picks)
end
main_scans()
