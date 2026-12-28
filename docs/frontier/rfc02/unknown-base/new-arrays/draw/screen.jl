# Which loops of Base fill a new vector that the call gives back? The search for the draw of DRAW.md. It proves nothing.
include(joinpath(@__DIR__, "..", "..", "learned-loops", "calls.jl"))
using Random, Serialization

const Key = Tuple{String,String,Int}
const Edge = Tuple{Key,Int,Int}
const widths = (Int32, UInt8)
const jobs = unique([(string(f),string(s)) for (sigs,names) in API
                     for s in split(sigs) for f in split(names)])
const Counts = Dict{Edge,NTuple{3,Int}}
const targets = IdDict{Core.CodeInfo,BitSet}()

function applicable_root(name,sig,t)
    s=Symbol(name)
    isdefined(Base,s) && !Base.isdeprecated(Base,s) || return false
    f=getglobal(Base,s)
    f isa Function && !(f isa Core.Builtin) &&
        applicable(f,makeargs(sig,t.(1:5))...)
end

function inbase(m)
    while m !== Base
        parentmodule(m)===m && return false
        m=parentmodule(m)
    end
    true
end

function heads(ci)
    get!(targets,ci) do
        d=BitSet()
        for (i,x) in enumerate(ci.code)
            x isa Core.GotoNode && x.label<=i && push!(d,x.label)
            x isa Core.GotoIfNot && x.dest<=i && push!(d,x.dest)
        end
        d
    end
end

buffer(x::Array)=x.ref.mem
buffer(x::SubArray{<:Any,1,<:Array})=buffer(parent(x))
buffer(x::BitVector)=x.chunks.ref.mem
buffer(x::GenericMemory)=x
buffer(x::AbstractVector)=nothing

# The stores between two visits of a jump's target, with those of the calls inside. Only after the return is it known which of them went
# into the storage of the result.
function trace(name,sig,a,b)
    a0,b0,am,bm=copy(a),copy(b),buffer(a),buffer(b)
    f=getglobal(Base,Symbol(name))
    starts=IdDict{T.Frame,Dict{Int,Int}}()
    visits=IdDict{T.Frame,Dict{Int,Int}}()
    stores=Any[]
    laps=Tuple{Edge,Int,Int,Int}[]
    _,failed,y=T.run(f,makeargs(sig,a,b),Export.WORLD[]) do st
        st.run.steps<60000 || throw(T.Stop("limit"))
        fr=last(st.frames)
        pc=fr.pc
        ci=fr.code.info
        if pc in heads(ci)
            get!(()->Dict{Int,Int}(),starts,fr)[pc]=length(stores)
        end
        x=ci.code[pc]
        d=edge(fr,x)
        m=fr.code.method
        if d!=0 && !isnothing(m) && inbase(m.module) && haskey(starts,fr) && haskey(starts[fr],d)
            k=((string(m.name),basename(string(m.file)),Int(m.line)),pc,d)
            v=get!(()->Dict{Int,Int}(),visits,fr)
            v[pc]=get(v,pc,0)+1
            push!(laps,(k,v[pc],starts[fr][d],length(stores)))
        end
        x isa Expr && x.head==:(=) && (x=x.args[2])
        if x isa Expr && x.head==:call && T.value(fr,x.args[1])===Core.memoryrefset!
            push!(stores,T.value(fr,x.args[2]).mem)
        end
    end
    failed && return ("exception",Counts())
    y isa AbstractVector || return ("nonvector",Counts())
    a==a0 && b==b0 || return ("changed",Counts())
    mem=buffer(y)
    if isnothing(mem)
        category=isempty(stores) ? "other-vector-no-stores" :
            y isa AbstractRange ? "range" : "other-vector-stores"
        return (category,Counts())
    end
    if y===a || y===b || mem===am || mem===bm || mem===buffer(a) || mem===buffer(b)
        return ("alias",Counts())
    end
    tally=Counts()
    for (k,visits,lo,hi) in laps
        c,mx,w=get(tally,k,(0,0,0))
        written=count(j->stores[j]===mem,lo+1:hi)
        tally[k]=(c+1,max(mx,visits),w+written)
    end
    ("fresh",tally)
end

function screen(shard,parts)
    candidates=Tuple[]
    open("probes$shard","w") do io
        for (ix,(name,sig)) in enumerate(jobs), (kind,t) in enumerate(widths)
            mod1(2ix+kind-2,parts)==shard || continue
            applicable_root(name,sig,t) || continue
            valid=name in ("permute!","invpermute!","invperm","invperm!") ||
                  (sig=="ab" && name in ("deleteat!","keepat!","getindex","view"))
            for r in (valid ? (1,) : (1,2,3,4,5))
                pair=Counts[]
                for n in (5,11)
                    a=t.(first(vectors(n,r)))
                    status,tally=try
                        trace(name,sig,a,copy(a))
                    catch e
                        e isa InterruptException && rethrow()
                        (e isa T.Stop && e.why=="limit" ? "limit" : string(nameof(typeof(e))), Counts())
                    end
                    println(io,join((ix,name,sig,kind,r,n,status),'\t'))
                    push!(pair,tally)
                end
                for k in intersect(keys(pair[1]),keys(pair[2]))
                    c,mx,w=pair[1][k]
                    d,my,z=pair[2][k]
                    max(mx,my)>=2 && c!=d && w>0 && z>0 || continue
                    push!(candidates,(k[1],kind,ix,r,k[2],k[3],name,sig,c,d,mx,my,w,z))
                end
            end
            flush(io)
        end
    end
    serialize("part$shard",candidates)
end

function summarize(parts)
    totals=Dict{String,Int}()
    roots=Set()
    open("probes","w") do io
        for i in 1:parts, line in eachline("probes$i")
            f=split(line,'\t')
            push!(roots,(f[1],f[4]))
            totals[f[7]]=get(totals,f[7],0)+1
            println(io,line)
        end
    end
    xs=sort!(reduce(vcat,[deserialize("part$i") for i in 1:parts]))
    groups=unique(first,xs)
    for (file,rows) in (("routes",xs),("groups",groups))
        open(file,"w") do io
            for x in rows
                println(io,join((first(x)...,Base.tail(x)...),'\t'))
            end
        end
    end
    open("summary","w") do io
        println(io,length(roots)," calls, by element type, and ",sum(values(totals))," runs, by how they ended")
        for k in sort!(collect(keys(totals)))
            println(io,k," ",totals[k])
        end
        for (i,t) in enumerate(widths)
            println(io,"loops with ",t," ",length(unique(x[1] for x in xs if x[2]==i)))
        end
        println(io,length(xs)," routes to ",length(groups)," loops")
        if length(groups)>=20
            println(io,"twenty are drawn")
            open("reserve","w") do f
                for x in first(shuffle!(Xoshiro(20270109),groups),20)
                    println(f,join((first(x)...,Base.tail(x)...),'\t'))
                end
            end
        else
            println(io,"fewer than twenty: no draw")
        end
    end
end

@assert VERSION==v"1.14.0-rc1"
if length(ARGS)==1
    summarize(parse(Int,ARGS[1]))
else
    Export.begin_the_world()
    Export.begin_with_the_known()
    screen(parse(Int,ARGS[2]),parse(Int,ARGS[1]))
end
