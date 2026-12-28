# An in-memory certificate for a single pinned Julia world. Only the decoder
# interprets local numbers. The cache has no image-number keys.
VERSION == v"1.14.0-rc1" || error("requires Julia 1.14.0-rc1")
include("Source.jl")
include("Inference.jl")
include("Read.jl")
module Check
using Main.Source
const R=Main.Read
const need=R.check
const Proxy=Main.Export.Toy.Recorded
include("Environment.jl")

struct Body
    id::Int
    method::Method
    vars::Vector{TypeVar}
    code::Core.CodeInfo
end
struct Answer
    id::Int
    query::DataType
    body::Body
    statics::Core.SimpleVector
end
mutable struct Certificate
    world::UInt
    current::UInt
    bodies::IdDict{Method,Body}
    queries::IdDict{DataType,Answer}
    signatures::Dict{Any,Method}
    owned::Dict{Symbol,IdDict{DataType,Answer}}
    sealed::Bool
    next_body::Int
    next_query::Int
end
Certificate(world)=Certificate(world,Base.get_world_counter(),IdDict{Method,Body}(),IdDict{DataType,Answer}(),
                          Dict{Any,Method}(),Dict{Symbol,IdDict{DataType,Answer}}(),false,0,0)

struct Missing <: Exception
    kind::Symbol
    key::Any
end

# Reuse no answer for program-generated variables or the program entry.
# Removing these entries leaves the numbering of the library undisturbed.
function seal!(c)
    empty!(c.owned)
    for m in collect(keys(c.bodies))
        category(m)=="entry" && delete!(c.bodies,m)
    end
    c.sealed=true
    println("Sealed ",length(c.queries)," queries, ",length(c.bodies),
            " methods and ",length(c.signatures)," additional signature lookups")
end

function reading(c,m)
    get!(c.bodies,m) do
        c.sealed && !(m.module===Main && m.name===R.wrapper[]) && throw(Missing(:body,m))
        vars=TypeVar[]
        t=m.sig
        while t isa UnionAll
            push!(vars,t.var)
            t=t.body
        end
        Body(c.next_body+=1,m,vars,Base.uncompressed_ir(m))
    end
end

function lookup(c,tt,owned=false)
    table=owned ? get!(IdDict{DataType,Answer},c.owned,R.wrapper[]) : c.queries
    get!(table,tt) do
        c.sealed && !owned && throw(Missing(:dispatch,tt))
        match=Base._which(tt;world=owned ? c.current : c.world,raise=false)
        need(match!==nothing && match.fully_covers,"no unique covering winner ",tt)
        m=match.method
        body=reading(c,m)
        Answer(c.next_query+=1,tt,body,match.sparams)
    end
end

function signature(sig,@nospecialize(live))
    vars=R.Term[]
    actual=TypeVar[]
    while sig.head=="every"
        need(live isa UnionAll,"unexpected signature binder")
        push!(vars,sig.args[1])
        push!(actual,live.var)
        sig=sig.args[2]
        live=live.body
    end
    need(!(live isa UnionAll),"missing signature binder")
    R.bind(vars,actual)
    vars
end

# No lookup permission comes from this check. The extra methods are
# present either as unused code or just names with signatures.
function remaining(c,refs,events,methods,bodies)
    extra=Dict{Int,Body}()
    omit=Int[]
    for i in sort!(collect(values(methods)))
        haskey(bodies,i) && continue
        local_method=only(events[i].args)
        sig=R.ty(local_method[:sig])
        m=get!(c.signatures,sig) do
            c.sealed && throw(Missing(:signature,sig))
            only(x.method for x in Base._methods_by_ftype(sig,-1,c.world) if x.method.sig==sig)
        end
        detached=local_method[:body].head=="some" && m.module===Main.Prelude && m.name===:splat
        detached=detached && length(R.present(local_method[:body])[:code])!=length(reading(c,m).code.code)
        if local_method[:body].head=="some" && !detached
            extra[i]=method(refs,local_method,reading(c,m))
        else
            signature(local_method[:sig],m.sig)
            need(local_method[:generator].head=="none" && local_method[:table].head=="none","nonstandard stub")
            handle=obj(local_method[:object])
            need(R.ty(handle[:type])===Method && isempty(handle[:cells]),"stub object")
            need(m.module===R.module_of(local_method[:home]) && Symbol(R.text(local_method[:name]))===m.name &&
                 m.sig==sig,"stub identity ",m)
            if detached
                old=length(R.present(local_method[:body])[:code])
                new=length(reading(c,m).code.code)
                need(old==105 && new==162,"check prelude revision ",old,"/",new)
                push!(omit,i-1)
            end
        end
    end
    extra,omit
end

function code(refs,b,ci,name)
    need(length(b[:code])==length(ci.code), name," statement count")
    need(Symbol.(R.text.(b[:slots]))==ci.slotnames,name," slots")
    for (i,s) in enumerate(b[:code])
        x=R.stmt(s)
        y=ci.code[i]
        need(R.same(x,y),name," statement ",i," ",x," vs ",y)
        note(refs,y)
    end
end

function method(refs,local_method,body)
    m=body.method
    need(local_method[:table].head=="none","overlay")
    if isdefined(m,:generator)
        g=R.present(local_method[:generator])
        need(g.head=="struct" && R.ty(g.args[1])===typeof(m.generator),"generator type")
        fields=R.vals(g.args[2])
        need(length(fields)==nfields(m.generator) && all(R.same_value(x,getfield(m.generator,i))
             for (i,x) in enumerate(fields)),"generator fields")
    else
        need(local_method[:generator].head=="none","spurious generator")
    end
    handle=obj(local_method[:object])
    need(R.ty(handle[:type])===Method && isempty(handle[:cells]),"method object")
    b=R.present(local_method[:body])
    for part in (local_method,b)
        name=Symbol(R.text(part[:name]))
        name=name===:t001 && part[:home]==2 ? R.wrapper[] : name
        need(R.module_of(part[:home])===m.module && name===m.name,"method identity ",m)
    end
    need(m.nargs==b[:nargs] && string(m.isva)==b[:isva].head,"arity ",m)
    need(b[:statics]==signature(local_method[:sig],m.sig),"statics and signature disagree ",m)
    R.bind(b[:statics],body.vars)
    if m.module===Proxy && m.name===:return_type
        need(R.ty(local_method[:sig])===Tuple{typeof(Core.Compiler.return_type),Vararg{Any}} &&
             m.sig===Tuple{typeof(Proxy.return_type),Vararg{Any}},"adapter signature")
    else
        need(R.ty(local_method[:sig])==m.sig,"signature ",m)
    end
    code(refs,b,body.code,m.name)
    body
end

# The wire form here is for AnTT, within an image. It is never a cache key
# across images. Reject references or free-standing heap objects in queries.
emit(i::Integer)=string(i)
emit(xs::Vector)=isempty(xs) ? "[]" : "[ "*join(emit.(xs),", ")*" ]"
function emit(t::R.Term)
    t.head in ("named","type","only","typ","empty","more","sym","bits","def","struct",
               "union","bottom","every","var","tvar","start","made","vararg","varargs") ||
        error("unknown key: $(t.head)")
    isempty(t.args) ? "S."*t.head : "(S."*t.head*" "*join(emit.(t.args)," ")*")"
end

function argument(t)
    # TypeEgal rejects an argument with free variables. Ask rc1 for
    # the real dispatch kind, also for such an intermediate type.
    t.head=="only" ? Core.Typeof(R.val(only(t.args))) : R.ty(t)
end

function inspect(c,dir,id,thunks)
    entries=R.load(dir,id,thunks)
    events=R.IMAGE[:events]
    hidden=declarations()
    refs=Set{GlobalRef}([GlobalRef(Main,:t001)])
    methods=Dict{Int,Int}()
    for (i,e) in enumerate(events)
        e.head=="adds" || continue
        r=e.args[1][:object]
        k=Int(only(r.args))
        need(r.head=="start" && !haskey(methods,k),"duplicate method handle")
        methods[k]=i
    end
    bodies=Dict{Int,Body}()
    seen=Dict{Tuple{String,Int},Int}()
    rows=NamedTuple[]
    fits=NamedTuple[]
    queries=Set{DataType}()
    visits=0
    n=0
    for e in entries
        w=first(e.args)
        need(w==length(events),"unexpected world ",w)
        if e.head=="thunk"
            n+=1
            b=e.args[2]
            need(b[:home]==2 && b[:nargs]==0 && b[:isva].head=="false" && isempty(b[:statics]),"thunk metadata")
            code(refs,b,thunks[n],"thunk $n")
            continue
        end
        need(e.head=="hit","unknown event")
        _,ts,r,vs=e.args
        need(r.head=="start","new method")
        i=methods[only(r.args)]
        visits+=1
        key=(emit(ts),i)
        if haskey(seen,key)
            row=rows[seen[key]]
            need(row.event==i-1 && row.ss==vs,"two answers for ",row.a.query," ",row.event,"/",i-1," ",emit(row.ss)," vs ",emit(vs))
            continue
        end
        tt=Tuple{map(argument,ts)...}
        owned=tt===Tuple{typeof(getglobal(Main,R.wrapper[]))} || occursin("S.made ",key[1])
        a=lookup(c,tt,owned)
        local_method=only(events[i].args)
        scope=ts
        # Explicit invoke can enter a broader method on the same values.
        # Allow only the binder-free case with an independently checked
        # requested signature and a separate fit for the actual types.
        if tt.parameters[1]===typeof(Core.Compiler.return_type)
            push!(queries,tt)
            a=lookup(c,Tuple{typeof(Proxy.return_type),tt.parameters[2:end]...})
        elseif a.body.method.sig != R.ty(local_method[:sig])
            sig=local_method[:sig]
            need(sig.head=="named" && isempty(vs),"unsupported invoke ",tt)
            args=sig.args[2]
            scope=R.Term[]
            while args.head=="more"
                v,args=args.args
                need(v.head=="typ","invoke type")
                push!(scope,only(v.args))
            end
            need(args.head=="empty","invoke tuple")
            requested=Tuple{map(R.ty,scope)...}
            need(tt <: requested && requested===R.ty(sig),"invoke applicability")
            a=lookup(c,requested)
            need(a.body.method.sig===requested && isempty(a.statics),"invoke winner")
            push!(fits,(;w,ts,event=i-1,ss=vs,a))
        end
        need(length(vs)==length(a.statics) && all(R.val(x)===v for (x,v) in zip(vs,a.statics)),
             "static arguments ",tt)
        get!(bodies,i) do
            method(refs,local_method,a.body)
        end === a.body || error("two bodies for the same event")
        push!(rows,(;w,ts=scope,event=i-1,ss=vs,a))
        seen[key]=length(rows)
    end
    need(n==length(thunks)==length(R.handles),"wrong thunk count")
    need(first(rows).a.body.method.name===R.wrapper[],"entry")
    extra,omit=remaining(c,refs,events,methods,bodies)
    count=length(queries)
    nb=bindings(events,refs,queries,c)
    need(length(Base.IdSet{TypeVar}(values(R.THEIRS)))==length(R.THEIRS),
         "two image references for one Julia variable")
    need(Base.get_world_counter()==c.current,"world moved")
    (;id,rows,fits,bodies,visits,n,nb,hidden,count,extra,omit,total=length(methods))
end

include("Generate.jl")

# A correct transcript can hide a wrong alias graph. Show the rejected
# identity in the archived data as well as asking for its repair.
function check_before(dir,id)
    path=joinpath(dir,"before",id,"trace")
    isfile(path) || return
    ds=R.parsed(read(path,String))[:defs]
    fix=only(d for d in ds[:types] if d[:home]==1 && R.text(d[:name])=="Fix")
    e=only(e for e in ds[:events] if e.head=="means" && e.args[1]==1 &&
           R.text(e.args[2]) in ("Fix1","Fix2"))
    alias=Symbol(R.text(e.args[2]))
    t=only(R.present(only(e.args[3].args)).args)
    live=getglobal(Base,alias)
    actual=Base.Fix.body
    for i in (2,3)
        need(t.head=="every" && t.args[1]==fix[:params][i] && live.var!==actual.var,
             "different original fault in ",id)
        t,live,actual=t.args[2],live.body,actual.body
    end
    println("Rejected original ",id," sharing F and T across Base.Fix and Base.",alias)
end

function prepare(c,dir,ids,inputs)
    for id in ids
        check_before(dir,id)
    end
    println("Collecting the library from odd ranks, world ",c.world," before wrapper installation")
    for id in ids[1:2:end]
        inspect(c,dir,id,inputs[id])
    end
    seal!(c)
    absent=String[]
    held=ids[2:2:end]
    open(joinpath(dir,"held.tsv"),"w") do io
        println(io,"id\tfirst_missing\tkey")
        for id in held
            try
                inspect(c,dir,id,inputs[id])
                println(io,id,"\tnone\t-")
            catch err
                err isa Missing || rethrow()
                push!(absent,id)
                println(io,id,"\t",err.kind,"\t",err.key)
            end
        end
    end
    println(length(held)-length(absent),"/",length(held)," held out programs need no library additions")
    # Only now admit new facts. No answers from the first reading of
    # program-specific variables or wrappers may enter the final pass.
    seal!(c)
    c.sealed=false
    for id in absent
        inspect(c,dir,id,inputs[id])
    end
    seal!(c)
    # Confirm that installing the wrappers did not change any shared
    # answer. This audit costs one lookup per shared query.
    for a in values(c.queries)
        m=Base._which(a.query;world=c.current,raise=false)
        need(m!==nothing && m.fully_covers && m.method===a.body.method &&
             length(m.sparams)==length(a.statics) && all(x===y for (x,y) in zip(m.sparams,a.statics)),
             "dispatch changed while installing wrappers ",a.query)
    end
end

function run(dir,ids,inputs,strict,world)
    c=Certificate(world)
    if strict
        secs=@elapsed prepare(c,dir,ids,inputs)
        println("Certificate and holdout: ",secs," s")
    end
    start=time_ns()
    stats=open(joinpath(dir,"counts.tsv"),"w")
    links=open(joinpath(dir,"links.tsv"),"w")
    println(stats,"id\tentries\tchoose\tfit\tbodies\tall_methods\tthunks\tbindings\topaque_fields\tinferences\textra\tomitted")
    println(links,"id\tkind\tprefix\tevent\tanswer\tbody")
    ok=0
    for id in ids
        try
            r=inspect(c,dir,id,inputs[id])
            record(dir,r,stats,links)
            println("OK ",id," ",r.visits," entries ",length(r.rows)," rows ",length(r.bodies),"/",r.total," bodies")
            ok+=1
        catch err
            err isa InterruptException && rethrow()
            strict && rethrow()
            println("NO ",id," ",first(sprint(showerror,err),230))
        end
        flush(stdout)
    end
    close(stats)
    close(links)
    indexes(dir,c)
    println("Final pass: ",(time_ns()-start)/1e9," s")
    println(ok,"/",length(ids)," successful. ",length(c.bodies)," bodies ",length(c.queries),
            " shared and ",sum(length,values(c.owned);init=0)," local queries")
end

function main(dir,ids...)
    world=Base.get_world_counter()
    inputs=Dict(id=>Source.program(dir,id) for id in ids)
    Base.invokelatest(run,dir,ids,inputs,get(ENV,"STRICT","1")=="1",world)
end
end
Check.main(ARGS...)
