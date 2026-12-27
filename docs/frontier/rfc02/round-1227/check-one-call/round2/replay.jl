include("corpus.jl")
# Run compiled and interpreted closures made from the very IR in the proof.
function closures(r)
    code = C.copy(r.ir)
    code.argtypes[1] = Tuple{}
    compiled = Core.OpaqueClosure(code)
    interp = Core.OpaqueClosure(code; do_compile=false)
    @assert getfield(compiled,:invoke) != getfield(interp,:invoke)
    compiled, interp
end

function replay(r)
    compiled,interp = closures(r)
    for xs in (r.i == 12 ? (r.t.args, Any[typemin(Int)], Any[typemax(Int)]) : (r.t.args,))
        @assert Base.invokelatest(compiled,xs...) === Base.invokelatest(interp,xs...) === r.t.f(xs...)
    end
    println(r.i," closures agree")
end

function attempt(t, pair, xs)
    a, b = Base.invokelatest(pair[1],xs...), Base.invokelatest(pair[2],xs...)
    @assert a === b
    isnothing(a) && return false
    @assert a === t.f(xs...)
    true
end

function checkguard(r,sites,io)
    t = Picking.ticket(r.i == 110 ? 10 : r.i)
    pair = closures(r)
    @assert attempt(t,pair,t.args)
    # All other sites in the very same inventory. Use their isolated
    # arguments, including invalid UTF-8. Only invoke Base on a guard hit.
    chosen = join(split(readlines(joinpath(@__DIR__,"lot.tsv"))[t.i],'\t')[1:3],'\t')
    rest = copy(sites[t.tt])
    deleteat!(rest, something(findfirst(==(chosen),rest)))
    hits = 0
    distinct = Set()
    for (j,line) in enumerate(rest)
        x = Meta.parse(split(line,'\t')[3])
        f, xs = Picking.readcall(x)
        @assert f === t.f && Tuple{Core.Typeof(f), map(Core.Typeof,xs)...} === t.tt
        hit = attempt(t,pair,xs)
        hits += hit
        hit && push!(distinct,Tuple(xs))
        isnothing(io) || certify(io,r.i,t,j,xs,hit)
    end
    println(r.i," guard other sites ",hits,"/", length(rest)," distinct hit arguments ",length(distinct))
    if r.i == 110
        @assert attempt(t,pair,Any["abcde",1])
        @assert !attempt(t,pair,Any[t.args[1],6])
    elseif r.i == 10
        @assert !attempt(t,pair,Any["abcde",1])
        @assert !attempt(t,pair,Any[t.args[1],6])
    elseif r.i == 14
        @assert !attempt(t,pair,Any["julé"])
    end
    # Sweep every byte value in every position, plus lengths and index edges.
    probes = Any[]
    for j in 1:5, b in 0:255
        s = collect(codeunits(t.args[1]))
        s[j] = b
        push!(probes,Any[String(s),t.args[2:end]...])
    end
    for n in 0:12
        push!(probes,Any[repeat("x",n),t.args[2:end]...])
    end
    if t.i == 10
        for i in (typemin(Int),-1,0,2,5,6,typemax(Int))
            push!(probes,Any[t.args[1],i])
        end
    end
    k = count(xs -> attempt(t,pair,xs),probes)
    println(r.i," guard probes ",k,"/",length(probes)," hits, no disagreement")
end

function guard_trials(guards,io=nothing)
    sites = Picking.inventory()
    isnothing(io) || corpus_header(io)
    foreach(r -> checkguard(r,sites,io),guards)
end
if abspath(PROGRAM_FILE) == @__FILE__()
    include("picking.jl")
    include("../passes.jl")
    include("guards.jl")
    open(only(ARGS),"w") do io
        guard_trials(guard.((10,14,110)),io)
    end
end

# Replay the other drawn programs' nested calls. Keep the emitting ticket
# in each declaration's name. Only argument data is passed between runs.
function other_callers(guards,io,file)
    pairs = Dict(g.i => closures(g) for g in guards if g.i in (14,110))
    ts = Dict(110 => Picking.ticket(10),14 => Picking.ticket(14))
    hits = 0
    lines = readlines(file)
    for (j,line) in enumerate(lines)
        caller, raw, bytes, pos = split(line,'\t')
        g = parse(Int,raw)
        xs = Any[String(hex2bytes(bytes))]
        g == 110 && push!(xs,parse(Int,pos))
        hit = attempt(ts[g],pairs[g],xs)
        hits += hit
        certify(io,g,ts[g],"$(j)_from$(parse(Int,caller))",xs,hit)
    end
    println("inside other tickets ",hits,"/",length(lines)," guarded returns")
end
