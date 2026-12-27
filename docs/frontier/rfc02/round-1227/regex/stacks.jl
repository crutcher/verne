# Observe the same Julia calls as the exporter. Only the toy's stack is
# being counted. A new frame opens an interval, a return closes it.
module CountStacks
const work = ENV["EVAL_WORK"]
Base.include(Main, joinpath(work,"definition/tools/export.jl"))
const E = Main.Export
const T = E.K
mutable struct Meter
    prior::Vector{T.Frame}
    starts::Vector{Int}
    hits::Dict{Symbol,Int}
    costs::Dict{Symbol,Int}
    active::Dict{Symbol,Int}
    files::Vector{Bool}
    rxdepth::Int
    regex::Int
    inputs::Vector{String}
end
Meter()=Meter(T.Frame[],Int[],Dict{Symbol,Int}(),Dict{Symbol,Int}(),Dict{Symbol,Int}(),Bool[],0,0,String[])
name(f) = f.code.method === nothing ? :thunk : f.code.method.name
function closeframe(m, i)
    n = name(pop!(m.prior))
    first = pop!(m.starts)
    m.active[n] -= 1
    if m.active[n] == 0
        m.costs[n] = get(m.costs,n,0)+i-first
    end
    m.rxdepth -= pop!(m.files)
end
function (m::Meter)(st::T.State)
    i = st.run.steps
    v = st.frames
    while length(m.prior)>length(v) || (!isempty(m.prior) && m.prior[end] !== v[length(m.prior)])
        closeframe(m,i)
    end
    for k in length(m.prior)+1:length(v)
        f=v[k]
        push!(m.prior,f)
        push!(m.starts,i)
        n=name(f)
        m.hits[n]=get(m.hits,n,0)+1
        m.active[n]=get(m.active,n,0)+1
        method=f.code.method
        rx=method !== nothing && (method.module===Base.PCRE || method.file===Symbol("regex.jl"))
        push!(m.files,rx)
        m.rxdepth+=rx
        if n===:match_rc && method.module===Base.PCRE
            r=findlast(fr->length(fr.slots)>=2 && fr.slots[2] isa Regex,m.prior)
            re=m.prior[r].slots[2]
            push!(m.inputs,join((bytes2hex(codeunits(re.pattern)),re.compile_options,bytes2hex(codeunits(f.slots[3])),f.slots[4],f.slots[5]),"\t"))
        end
    end
    m.regex+=m.rxdepth>0
    nothing
end
function measure(label)
    id=first(split(label,"."))
    file=joinpath(work,"docs/lowered",id*".jl")
    empty!(E.SETUP)
    Base.include_string(Main,read(file,String),basename(file))
    m=Meter()
    T.Recorded.ANSWERS.first=nothing
    Base.invokelatest(E.begin_the_world)
    empty!(T.LOANS)
    entry=Base.invokelatest(getglobal,Main,:t001)
    (steps,threw,value),streams=E.captured() do
        Base.invokelatest(T.run,m,entry,Any[],Base.get_world_counter())
    end
    while !isempty(m.prior)
        closeframe(m,steps)
    end
    path=joinpath(work,"round2",label)
    write(path*".queries",join(m.inputs,"\n")*"\n")
    write(path*".out",streams[1])
    write(path*".errtoy",streams[2])
    open(path*".stacks","w") do io
        for n in sort!(collect(keys(m.costs)),by=n->-m.costs[n])
            println(io,n,'\t',m.hits[n],'\t',m.costs[n])
        end
    end
    row=join((id,steps,threw,get(m.hits,:make_typealias,0),get(m.costs,:make_typealias,0),
        get(m.costs,:isconst,0),get(m.costs,:isdeprecated,0),m.regex,get(T.LOANS,(:c_function,:pcre2_match_8),0)),'\t')
    println(row)
    write(path*".counts",row*"\n")
end
function main(ids)
    E.plain_streams()
    for id in ids
        measure(id)
    end
end
end
CountStacks.main(ARGS)
