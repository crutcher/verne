# Parse calls without running the documentation. Each position is one ticket.
using SHA
const yard = ARGS[1]
const tables = joinpath(yard, "..", "main-pace", "tables")
rows(path) = (split(s,'\t') for s in eachline(joinpath(tables,path*".tsv")))
plain = Set(r[1] for r in rows("head-plain") if r[2]=="refused")
ids = sort([i for (i,g,r,v) in rows("cross") if g=="D" && r=="right" && v=="refused" && i in plain])

function named(x)
    x isa Symbol && x in names(Base) && return x
    Meta.isexpr(x,:.,2) && x.args[1]===:Base && x.args[2] isa QuoteNode && return x.args[2].value
    nothing
end
function value(x)
    x isa Union{Int,Bool} && return x
    x isa QuoteNode && x.value isa Symbol && return x.value
    if Meta.isexpr(x,:vect) && 1 <= length(x.args) <= 8 && all(a -> a isa Int, x.args)
        return Int[x.args...]
    end
    n=named(x)
    if n!==nothing && isdefined(Base,n)
        v=getfield(Base,n)
        v isa Union{Function,Type} && return v
    end
    nothing
end
function collectcalls!(out, x)
    x isa Expr || return
    x.head in (:quote,:function,:macro,:macrocall,:struct,:module,:->,:where) && return
    Meta.isexpr(x,:(=),2) && Meta.isexpr(x.args[1],:call) && return
    x.head===:call && push!(out,x)
    for a in x.args; collectcalls!(out,a); end
end
function tickets(prior)
    pool = []
    for id in ids
        k=0
        env=Dict{Symbol,Any}()
        for s in split(read(joinpath(yard,"in",id*".in"),String),"\n\x01\n"; keepempty=false)
            ast=Meta.parseall(String(s))
            calls=Expr[]
            collectcalls!(calls,ast)
            for ex in calls
                k+=1
                f=value(ex.args[1])
                f isa Function || continue
                args=[prior && haskey(env,a) ? env[a] : a for a in ex.args[2:end]]
                vs=map(value,args)
                any(isnothing,vs) && continue
                any(v -> v isa Vector{Int},vs) || continue
                m=try which(f,Tuple{map(Core.Typeof,vs)...}) catch; continue end
                m.module in (Base,Core) || startswith(string(m.module),"Base.") || continue
                key=bytes2hex(sha256("bridge3/$id/$k"))
                call=Expr(:call,ex.args[1],args...)
                push!(pool,(key,id,k,string(nameof(f)),string(call),string(m.file),m.line))
            end
            for a in ast.args
                if Meta.isexpr(a,:(=),2) && a.args[1] isa Symbol
                    delete!(env,a.args[1])
                    value(a.args[2]) isa Vector{Int} && (env[a.args[1]]=a.args[2])
                end
            end
        end
    end
    sort!(pool)
    lot=[]
    for more in (false,true), t in pool
        length(lot)==10 && break
        more || (length(lot)<5 && endswith(t[4],"!")) || continue
        any(w -> w[2]==t[2] || w[4]==t[4],lot) || push!(lot,t)
    end
    println("programs ",length(ids)," prior ",prior," tickets ",length(pool)," selected ",length(lot))
    lot
end
let lot=tickets(false)
    length(lot)<10 && (lot=tickets(true))
    length(lot)==10 || error("insufficient pool")
    open(ARGS[2],"w") do io
        foreach(t -> println(io,join(t,'\t')),lot)
    end
end
