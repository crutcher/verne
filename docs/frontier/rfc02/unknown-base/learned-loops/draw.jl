# Find the loops of Base that go through a vector, and hold half of them out, by the rule of DRAW.md.
include("calls.jl")
using Random, Serialization
const Key = Tuple{String,String,Int}
const Id = Tuple{Key,Int,Int}
id(m)=(string(m.name),basename(string(m.file)),Int(m.line))
function inbase(m)
    while m !== Base
        parentmodule(m)===m && return false
        m=parentmodule(m)
    end
    true
end
# How many reads and writes of the caller's vectors there are between two visits of a jump's target, with those of the calls inside.
# Only jumps back that are taken count.
const targets=IdDict{Core.CodeInfo,BitSet}()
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
function probe(name,sig,n,r)
    a,b=vectors(n,r)
    am,bm=a.ref.mem,b.ref.mem
    f=getglobal(Base,Symbol(name))
    counts=Dict{Id,NTuple{4,Int}}()
    visits=IdDict{T.Frame,Dict{Int,Int}}()
    starts=IdDict{T.Frame,Dict{Int,Tuple{Int,Int}}}()
    nr=nw=0
    _,failed,_=T.run(f,makeargs(sig,a,b),Export.WORLD[]) do st
        st.run.steps<60000 || throw(T.Stop("limit"))
        fr=last(st.frames)
        pc=fr.pc
        ci=fr.code.info
        if pc in heads(ci)
            get!(()->Dict{Int,Tuple{Int,Int}}(),starts,fr)[pc]=(nr,nw)
        end
        x=ci.code[pc]
        d=edge(fr,x)
        m=fr.code.method
        if d!=0 && !isnothing(m) && inbase(m.module) && haskey(starts,fr) && haskey(starts[fr],d)
            i,j=starts[fr][d]
            key=(id(m),pc,d)
            c,l,w,mx=get(counts,key,(0,0,0,0))
            v=get!(()->Dict{Int,Int}(),visits,fr)
            v[pc]=1+get(v,pc,0)
            counts[key]=(c+1,l+nr-i,w+nw-j,max(v[pc],mx))
        end
        x isa Expr && x.head==:(=) && (x=x.args[2])
        if x isa Expr && x.head==:call
            g=T.value(fr,x.args[1])
            if g===Core.memoryrefget || g===Core.memoryrefset! || g===Core.memoryrefunset!
                ref=T.value(fr,x.args[2])
                if ref.mem===am || ref.mem===bm
                    g===Core.memoryrefget ? (nr+=1) : (nw+=1)
                end
            end
        end
    end
    failed ? nothing : counts
end
function screen(shard,nshards)
    routes=Dict{Key,Vector{Any}}()
    co=Dict{Tuple{String,String},Set{Key}}()
    tested=failed=0
    jobs=calls()
    for (ix,(name,sig)) in enumerate(jobs)
        mod1(ix,nshards)==shard || continue
        roots=co[(name,sig)]=Set{Key}()
        # These calls need valid indices or a permutation.
        restricted=name in ("permute!","invpermute!","invperm!","deleteat!","keepat!") || (name in ("getindex","view") && sig=="ab")
        for r in (restricted ? (1,) : (1,2,3,4,5))
            ds=[]
            for n in (5,11,19,35)
                tested+=1
                c=try probe(name,sig,n,r) catch e
                    e isa InterruptException && rethrow()
                    nothing
                end
                if isnothing(c)
                    failed+=1
                else
                    push!(ds,c)
                    union!(roots,[i[1] for i in keys(c)])
                end
            end
            length(ds)>=2 || continue
            for k in union((keys(d) for d in ds)...)
                v=[get(d,k,(0,0,0,0)) for d in ds]
                ns=first.(v)
                maximum(t->t[4],v)>=2 && minimum(ns)<maximum(ns) || continue
                rd=sum(t->t[2],v)
                wr=sum(t->t[3],v)
                rd+wr>0 || continue
                mode=rd==0 ? "w" : wr==0 ? "r" : "rw"
                push!(get!(routes,k[1],Any[]),(name,sig,r,k[1]...,k[2],k[3],mode,join(ns,","),ix))
            end
        end
    end
    (routes,co,tested,failed)
end
# The loop bodies whose proofs had been studied before: they can be trained on, and never be held out.
const KNOWN=Set(["_all@anyall.jl:207","findnext@array.jl:2496","findprev@array.jl:2694","foreach@abstractarray.jl:3300",
    "_isascii@basic.jl:624","gcd@intfuncs.jl:178","issorted@sort.jl:48","_any@anyall.jl:120","_foldl_impl@reduce.jl:51","_mapreduce@reduce.jl:439"])
known(k)=string(k[1],"@",k[2],":",k[3]) in KNOWN || k[1] in ("_fill!","fill!","_mapreduce_dim","mapreduce_impl")
const HEADER="# id\tcall\targuments\tvectors\tmethod\tfile\tline\tback jump\theader\taccess\tback jumps at the lengths that ran"

# julia draw.jl PARTS PART writes one part of the search. julia draw.jl PARTS then puts the parts together and makes the draw.
function main()
    parts=parse(Int,ARGS[1])
    if length(ARGS)==2
        Export.begin_the_world()
        Export.begin_with_the_known()
        serialize("part"*ARGS[2],screen(parse(Int,ARGS[2]),parts))
        return
    end
    pieces=[deserialize("part$i") for i in 1:parts]
    routes=merge(vcat,(p[1] for p in pieces)...)
    co=merge((p[2] for p in pieces)...)
    println(sum(p->p[3],pieces)," runs of ",length(co)," calls, of which ",sum(p->p[4],pieces)," failed or were stopped: ",length(routes)," loop bodies")
    ks=sort!(collect(keys(routes)))
    new=shuffle!(Xoshiro(20270108),filter(!known,ks))
    held=Set(first(new,cld(length(ks),2)))
    # One call for each body: the one that comes to the fewest other bodies.
    cost(t)=(length(intersect(co[(t[1],t[2])],keys(routes))),length(t[2]),t[end],t[3],t[7],t[8])
    for lot in ("train","shared","held-out")
        rows=String[]
        for (i,k) in enumerate(ks)
            t=first(sort!(routes[k];by=cost))
            of= k in held ? "held-out" : isempty(intersect(co[(t[1],t[2])],held)) ? "train" : "shared"
            of==lot && push!(rows,join((i,t[1:end-1]...),"\t"))
        end
        write("$lot.tsv",join([HEADER;rows],"\n"),"\n")
        println(lot," ",length(rows))
    end
end
main()
