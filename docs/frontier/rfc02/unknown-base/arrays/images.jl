# One independent image per batch. The input objects are built in AnTT.
include(joinpath(ENV["DEFINITION"], "tools", "export.jl"))
using .Export
same_length(a,b) = length(a) == length(b)
# ARGS[1] is the folder to write to. It has no name here: a constant of this module would become a part of the image, with its letters.
const cases = Dict{Int,Tuple{String,String}}()
for l in eachline(ARGS[2])
    startswith(l,"#") && continue
    i,name,key = split(l,'\t')
    cases[parse(Int,i)] = (name,key)
end
for (i,(name,key)) in enumerate([("first","V"), ("last","V"), ("isempty","V"), ("getindex","VI"), ("setindex!","VII"), ("same_length","VV"), ("digits","I"), ("any","V"), ("any","FV")])
    cases[20+i] = (name,key)
end
const predicates = (iszero, isone, isnegative, ==(3))
function inputs(key,n,i,pred)
    key=="FV" && return Any[pred,Int64[k == i ? 0 : k for k in 1:n]]
    a = 0
    Any[if c=='V'
            a += 1
            Int64[7*k + a for k in 1:(key=="VV" && a==2 ? i : n)]
        else
            a += 1
            key=="VII" && a==3 ? (i==1 ? 2 : 1) : key=="I" ? n : i
        end for c in key]
end
function emit(ids)
    Export.begin_the_world()
    Export.begin_with_the_known()
    programs = Export.Program[]
    calls = []
    for id in ids
        name,key = cases[id]
        f = name == "same_length" ? same_length : getglobal(Base,Symbol(name))
        pairs = key=="I" ? [(7,0),(37,0)] : key=="V" ? [(0,0),(1,0),(2,0),(3,0)] : [(0,1),(1,1),(2,1),(2,2),(2,0),(2,3),(3,2)]
        key=="FV" && push!(pairs, (3,5))
        choices = key=="FV" ? predicates : (nothing,)
        ps = [Export.Program(f, ()->inputs(key,n,i,pred)) for pred in choices for (n,i) in pairs]
        foreach(Export.try_out!,ps)
        Export.settle!(ps)
        for p in ps
            println(id," ",name," ",p.given()," ",p.steps," ",isempty(p.why) && isempty(p.note) ? (p.ended[1] ? typeof(p.ended[2]) : p.ended[2]) : string("SKIP ",p.why,p.note))
        end
        kept = filter(p -> isempty(p.why) && isempty(p.note),ps)
        length(kept) == length(ps) || error("incomplete export for $name")
        push!(calls,(id,Export.val(f),maximum(p.steps for p in kept)))
        append!(programs,kept)
    end
    isempty(calls) && return
    filters = 29 in ids ? [Export.val(p) for p in predicates] : []
    # any(p, A) calls the body that has the keyword `dims`, with a colon, and that calls _any.
    body = Base.bodyfunction(which(any,Tuple{Function,Vector{Int64}}))
    parts = 29 in ids ? [("any_body",Export.val(body)),("colon",Export.val(:)),("any_inner",Export.val(Base._any))] : []
    g = Export.gather(programs,Any[[c[2] for c in calls]...,filters...,last.(parts)...])
    all(0 < o.start < 1_000_000 for o in Export.OBJECTS) || error("input name collision")
    name = "Batch"*string(first(ids))
    Export.report(name,g,"array calls")
    isempty(g.left_out) || error(g.left_out)
    all(first(item) != :handed_over for item in g.lent) || error("unsupported call")
    Export.write_file(joinpath(ARGS[1],name*".antt"),g,io->println(io,"-- Calls ",ids), function(io)
        for (i,p) in enumerate(filters)
            println(io,"\nabbrev pub pred$i : Val\npred$i = ",Export.whole(p))
        end
        for (part,v) in parts
            println(io,"\nabbrev pub $part : Val\n$part = ",Export.whole(v))
        end
        for (id,v,m) in calls
            println(io,"\nabbrev pub call$id : Val\ncall$id = ", Export.whole(v))
            println(io,"\nabbrev pub fuel$id : ℕ\nfuel$id = ",m+20)
        end
    end)
end
emit(parse.(Int,ARGS[3:end]))
