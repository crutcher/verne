# One fresh rc1 process per program. Reconstruct the wrapper and observe
# the binding and method events made by evaluating the original file.
include("reader.jl")
module Check
using Main.Read
const R = Read
const need = R.check
const def = joinpath(@__DIR__, "../../../definition")
VERSION == v"1.14.0-rc1" || error("expected rc1")
Base.include_string(Main, read(joinpath(def,"prelude/Prelude.jl"), String), "Prelude.jl")
include("bindings.jl")

function prepare(file)
    xs = filter(x -> !(x isa LineNumberNode), Meta.parseall(read(file,String); filename="program.jl").args)
    @assert first(xs).head === :struct
    # These five scripts have no macros, imports or nested top levels.
    for x in xs
        y = Meta.lower(Main, x)
        need(Meta.isexpr(y, :thunk), "cannot lower statement")
        push!(R.infos, y.args[1])
    end
    step(ci) = :(ccall(:jl_eval_thunk, Any, (Any, Any, Cint), Main, $(QuoteNode(ci)), 1))
    body = Expr(:block, LineNumberNode(1, Symbol("program.jl")), map(step,R.infos)..., nothing)
    Core.eval(Main, Expr(:function, :(t001()), body))
    xs
end

hasname(m,s) = isdefinedglobal(m,s)

function execute(xs)
    need(!hasname(Main,first(xs).args[2]),"preexisting struct binding")
    assignment=nothing
    if length(xs)==3
        need(Meta.isexpr(xs[2],:(=)) && xs[2].args[1] isa Symbol,"expected a global assignment")
        assignment=xs[2].args[1]
        need(!hasname(Main,assignment),"preexisting global")
    end
    start = Base.get_world_counter()
    points = UInt[start]
    live = Core.CodeInfo[]
    err = nothing
    for x in xs
        ci = Meta.lower(Main, x).args[1]
        push!(live, ci)
        try
            Core.eval(Main, x)
        catch e
            e isa InterruptException && rethrow()
            err = e
        end
        push!(points,Base.get_world_counter())
        err === nothing || break
    end
    need(length(xs)==length(live), "source stopped before last statement")
    (; points, live, err, assignment, typename=first(xs).args[2])
end

function code(b, ci, name)
    need(length(b[:code])==length(ci.code), name, " statement count ", length(b[:code]), "/", length(ci.code))
    need(Symbol.(R.text.(b[:slots]))==ci.slotnames, name, " slots ", Symbol.(R.text.(b[:slots])), " / ", ci.slotnames)
    for (i,stmt) in enumerate(b[:code])
        note(ci.code[i])
        actual = R.stmt(stmt)
        need(R.same(actual,ci.code[i]), name," statement ", i, " ", repr(actual), " vs ", repr(ci.code[i]))
    end
end

function body(m, winner)
    b = R.present(m[:body])
    need(m[:table].head == "none" && m[:generator].head=="none" &&
         !isdefined(winner,:generator), "generator or overlay")
    for part in (m,b)
        need(R.text(part[:name])==String(winner.name) && R.module_of(part[:home]) === winner.module, "method name ",winner)
    end
    need(winner.nargs==b[:nargs] && string(winner.isva)==b[:isva].head, "arity")
    vars = TypeVar[]
    sig = winner.sig
    while sig isa UnionAll
        push!(vars,sig.var)
        sig=sig.body
    end
    R.bind(b[:statics],vars)
    need(R.ty(m[:sig]) == winner.sig, "signature ",winner)
    code(b,Base.uncompressed_ir(winner),winner.name)
end

# Match every event after the starting prefix. A method's primary world
# has to agree with its position between independently observed bindings.
# This intentionally refuses unrelated world changes and redefinitions.
function timeline(live,events,start)
    initial, final = first(live.points), last(live.points)
    name = live.typename
    T = getglobal(Main,name)
    constructors=sort!(collect(methods(T)); by=m->m.primary_world)
    n = length(constructors)
    expected = 2 + n + (length(live.live)==3)
    need(length(events)-start == expected, "unexpected number of additions")
    worlds = Dict(start=>initial)
    p = Base.lookup_binding_partition(final,GlobalRef(Main,name))
    need(Base.binding_kind(p)==Base.PARTITION_KIND_CONST, "struct binding")
    pre = Base.lookup_binding_partition(p.min_world-1, GlobalRef(Main,name))
    need(pre.max_world+1==p.min_world && Base.binding_kind(pre)==Base.PARTITION_KIND_BACKDATED_CONST &&
         pre.restriction===T, "no backdated declaration interval")
    # Compare a separate observation after execution, in the declaration
    # world, then again in the world that published the constant.
    for w in (pre.min_world,p.min_world)
        need(Base.invoke_in_world(w,hasname,Main,name),"rc1 cannot see ",name," in ",w)
    end
    function binding(i,k,x)
        e=events[i]
        need(e.head=="means" && e.args[1]==2 && R.text(e.args[2])==String(x) &&
             e.args[3].head==k, "binding mismatch at ",i)
        e.args[3]
    end
    binding(start+1,"declared",name)
    worlds[start+1]=pre.min_world
    val=binding(start+2,"constant",name)
    need(R.val(R.present(val.args[1])) === T, "different type")
    worlds[start+2]=p.min_world
    typeval=R.present(val.args[1])
    identities(typeval)
    decl=R.IMAGE[:types][typeval.args[1].args[1]+1]
    need(Symbol.(R.text.(decl[:fields]))==collect(fieldnames(T)) &&
         map(R.ty,decl[:types])==collect(fieldtypes(T)) &&
         (decl[:kind].head=="mutable")==ismutabletype(T), "different struct")
    probes=NamedTuple[]
    for (j,m) in enumerate(constructors)
        i = start+2+j
        need(events[i].head=="adds" && m.module===Main && m.name===name, "constructor ",j)
        body(events[i].args[1],m)
        worlds[i]=m.primary_world
        # Probe either side of the installation, even for uncalled
        # constructors. For P(x::Int,y), Bool selects the converting one.
        args=fill(16,fieldcount(T))
        j==2 && (args[1]=12)
        ts=R.Term[R.Term("only",Any[typeval])]
        append!(ts, [R.Term("named",Any[a,R.Term("empty",Any[])]) for a in args])
        identities(ts)
        tt=Tuple{map(R.ty,ts)...}
        need(Base.isdispatchtuple(tt) && isempty(Base._methods_by_ftype(tt,-1,worlds[i-1])),
             "expected no method at previous world for ",tt)
        after=Base._which(tt;world=worlds[i],raise=false)
        need(after!==nothing && after.method===m && isempty(after.sparams),"new winner for ",tt)
        push!(probes,(;i,ts,tt))
    end
    need(worlds[start+2+n]==live.points[2],"world after struct")
    if length(live.live)==3
        i=length(events)
        x=live.assignment
        b=binding(i,"variable",x)
        part=Base.lookup_binding_partition(final,GlobalRef(Main,x))
        need(Base.binding_kind(part)==Base.PARTITION_KIND_GLOBAL && part.min_world==live.points[3] &&
             R.ty(b.args[2])===Core.get_binding_type(Main,x), "global type or world")
        worlds[i]=part.min_world
    end
    need(worlds[length(events)]==final && all(worlds[i]==worlds[i-1]+1 for i in start+1:length(events)),
         "unmapped world")
    worlds,probes
end

# A key is a closed type tree, never a printed Julia type name. Restrict
# the grammar here so the equality in World.antt never erases a binder.
emit(n::Integer)=string(n)
emit(xs::Vector)=isempty(xs) ? "[]" : "[ " * join(emit.(xs),", ") * " ]"
function emit(t::R.Term)
    t.head in ("named","only","type","typ","more","empty","sym","bits","def") || error("open key: $(t.head)")
    isempty(t.args) ? "S."*t.head : "(S."*t.head*" "*join(emit.(t.args)," ")*")"
end

function expected(e)
    text(s) = emit(collect(codeunits(String(s))))
    if e isa FieldError
        need(e.type.name.module===Main,"foreign type")
        return "W.field 2 $(text(nameof(e.type))) $(text(e.field))"
    end
    e isa ErrorException || error("unexpected outcome $(typeof(e))")
    "W.message (letter_cells $(emit([collect(codeunits(e.msg)); UInt8(0)])))"
end

function generate(dir,id,rows,live,probes,start,schedule,cut)
    open(joinpath(dir,"src","Proof$id.antt"),"w") do io
        println(io,"""
        from std.List use List, [], ◌∷◌
        from std.Path use refl, ◌≡◌
        from std.Bool use true
        from own.Order use in_order
        from text.TextBytes use bytes
        use julia.State as S
        use own.World as W
        from julia.Choice use ours
        from julia.Rows use runs, nobody
        from julia.Verbs use perform, got
        from julia.Globals use isdefinedglobal_row
        use julia.Known as K
        from own.$(id)Image use image
        from own.See$id use root
        """)
        live.err isa ErrorException && println(io,"from julia.Rows use letter_cells")
        for (name,items) in (("initial",filter(r->r.w==first(rows).w,rows)), ("all",rows))
            println(io,"\nabbrev $name : List W.Ticket\n$name = [")
            lines=["  ($(r.w), $(emit(r.ts)), $(r.event), $(emit(r.ss)))" for r in items]
            println(io,join(lines,",\n")," ]")
        end
        println(io,"""
        pub entry : root ≡ S.struct $(emit(only(first(rows).ts))) S.empty
        entry = refl

        pub blocked : W.check image root initial ≡ W.denied (bytes "no ticket in this world")
        blocked = refl

        pub result : W.check image root all ≡ $(expected(live.err))
        result = refl

        pub prefix_order : in_order image root initial $(emit(reverse(schedule[1:cut-1]))) ≡ true
        prefix_order = refl

        pub full_order : in_order image root all $(emit(reverse(schedule))) ≡ true
        full_order = refl

        abbrev d : S.Defs
        d = (W.final image root all).defs

        -- These two observations are outside the script. The definition
        -- keeps the old declaration empty. rc1 reports true for both.
        pub earlier : (perform (S.start 0) (isdefinedglobal_row $(start+1) (S.def K.Module 2) (S.sym (bytes "$(live.typename)")) []) (W.final image root all)).0 ≡ got (S.bits K.Bool 0)
        earlier = refl
        pub published : (perform (S.start 0) (isdefinedglobal_row $(start+2) (S.def K.Module 2) (S.sym (bytes "$(live.typename)")) []) (W.final image root all)).0 ≡ got (S.bits K.Bool 1)
        published = refl
        """)
        for (j,p) in enumerate(probes)
            println(io,"""
            pub before$j : ours.choose d $(p.i-1) $(emit(p.ts)) ≡ nobody
            before$j = refl
            pub after$j : ours.choose d $(p.i) $(emit(p.ts)) ≡ runs $(p.i-1) []
            after$j = refl
            """)
        end
    end
end

function inspect(live,events,start,entries,dir,id)
    worlds,probes=timeline(live,events,start)
    rows=NamedTuple[]
    bodies=Dict{Int,Method}()
    seen=Dict{String,Int}()
    methodid=Dict{String,Int}()
    for (i,e) in enumerate(events)
        e.head=="adds" || continue
        r=repr(e.args[1][:object])
        need(!haskey(methodid,r),"method handle alias")
        methodid[r]=i
    end
    n=0
    sequence=Int[]
    schedule=Int[]
    positions=Int[]
    for entry in entries
        if entry.head=="thunk"
            n+=1
            w,b=entry.args
            need(worlds[w]==live.points[n],"thunk world ",n)
            need(b[:home]==2 && b[:nargs]==0 && b[:isva].head=="false" &&
                 isempty(b[:statics]), "thunk metadata ",n)
            code(b,live.live[n],"thunk $n")
            push!(positions,length(sequence))
            push!(schedule,0)
            continue
        end
        need(entry.head=="hit","unknown entry")
        w,ts,r,vs=entry.args
        i=methodid[repr(r)]
        need(i<=w,"invisible event")
        k=string(w," ",emit(ts))
        if haskey(seen,k)
            j=seen[k]
            need(rows[j].event==i-1 && rows[j].ss==vs,"winner changed at fixed key")
            push!(sequence,j)
            push!(schedule,j)
            continue
        end
        identities(ts)
        identities(vs)
        tt=Tuple{map(R.ty,ts)...}
        need(Base.isdispatchtuple(tt), "not a dispatch tuple ",tt)
        match=Base._which(tt;world=worlds[w],raise=false)
        need(match !== nothing,"no unique winner for ",tt)
        winner=match.method
        need(length(vs)==length(match.sparams) &&
             all(v===R.val(a) for (v,a) in zip(match.sparams,vs)), "static args for ",tt)
        get!(bodies,i) do
            body(events[i].args[1],winner)
            winner
        end === winner || error("event has two winners")
        push!(rows,(;w=Int(w),ts,event=i-1,ss=vs,tt,winner,world=worlds[w],first=length(sequence)+1))
        seen[k]=length(rows)
        push!(sequence,length(rows))
        push!(schedule,length(rows))
    end
    need(n==length(live.live)==length(R.handles),"top-level count")
    constants(events,start,live)
    need(first(rows).winner.name===:t001 && first(rows).w==start,"entry")
    stop=findfirst(j->rows[j].w!=start,sequence)
    need(stop!==nothing,"no late-world call")
    distinct=length(unique(emit(r.ts) for r in rows))
    println(id, " ",length(sequence)," entries ", length(rows)," tickets ",length(bodies),
        " bodies ",n," thunks ",typeof(live.err)," prefixes ",start,"..",length(events),
        " tuples ignoring world ",distinct)
    println("  first omitted entry ",stop," ",rows[sequence[stop]].tt)
    println("  method entries before each statement ",positions)
    println("  distinct tickets before statement two ",length(unique(sequence[1:positions[2]])))
    cut=findfirst(j->j!=0 && rows[j].w!=start,schedule)
    generate(dir,id,rows,live,probes,start,schedule,cut)
    println("  rc1 isdefinedglobal(Main, :",live.typename,") after execution at mapped prefixes ",
            start+1,", ",start+2," = true, true")
    for p in probes
        println("  ",p.tt," prefix ",p.i-1," -> ",p.i," no method -> event ",p.i-1)
    end
    open(joinpath(dir,"$id.tsv"),"w") do io
        println(io,"ticket\tfirst\tvisits\tprefix\trc1\tevent\tquery\tmethod\tstatics")
        for (j,r) in enumerate(rows)
            println(io,join((j,r.first,count(==(j),sequence),r.w,r.world,r.event,r.tt,r.winner.sig,map(R.val,r.ss)),'\t'))
        end
    end
    write(joinpath(dir,"$id.order"),join(sequence," ")*"\n")
end

function test(file,dir,id)
    a=R.parsed(read(joinpath(dir,"$id.log"),String))
    need(a[:ending].head=="some" && R.present(a[:ending]).head=="uncaught","incomplete discovery")
    merge!(R.IMAGE,a[:defs])
    R.IMAGE[:heap]=a[:initial]
    entries=reverse(a[:entries])
    xs=prepare(file)
    live=Base.invokelatest(execute,xs)
    Base.invokelatest(inspect,live,R.IMAGE[:events],Int(a[:first]),entries,dir,id)
end
end
Check.test(ARGS...)
