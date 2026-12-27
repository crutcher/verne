# Collect closed calls without evaluating source text or loading tests.
using Random
const C = Base.Compiler
const root = normpath(Sys.BINDIR, "..", "share", "julia")
const trees = ("base", "test", "stdlib")
const nope = Ref(nothing)
const counts = Dict{String, Int}()
bump(s) = counts[s] = get(counts, s, 0) + 1

function literal(@nospecialize(x), depth=0)
    x isa Union{Number,Bool,Char} && return x
    x isa String && ncodeunits(x) <= 80 && return x
    x isa QuoteNode && x.value isa Symbol && return x.value
    x === :nothing && return nothing
    if x isa Symbol && Base.isexported(Base,x) && isdefined(Base,x) && !Base.isdeprecated(Base,x)
        v = getglobal(Base, x)
        v isa Type && return v
    end
    if depth == 0 && Meta.isexpr(x,:tuple) && length(x.args) <= 4
        a = Any[literal(y,1) for y in x.args]
        any(y -> y === nope,a) || return tuple(a...)
    end
    return nope
end

function readcall(e)
    Meta.isexpr(e,:call) && 2 <= length(e.args) <= 5 || return nothing
    n = e.args[1]
    if Meta.isexpr(n, :., 2) && n.args[1] === :Base && n.args[2] isa QuoteNode
        n = n.args[2].value
    elseif !(n isa Symbol && Base.isexported(Base,n))
        return nothing
    end
    n isa Symbol && isdefined(Base,n) && !Base.isdeprecated(Base,n) || return nothing
    f = getglobal(Base,n)
    f isa Function && !(f isa Core.Builtin) || return nothing
    args = Any[literal(x) for x in e.args[2:end]]
    any(x -> x === nope, args) && return nothing
    return f, args
end

function walk!(sites, path, line, @nospecialize(e))
    e isa Expr && !(e.head in (:quote,:inert)) || return
    hit = readcall(e)
    if hit !== nothing
        f,args = hit
        tt = Tuple{Core.Typeof(f), map(Core.Typeof,args)...}
        call = sprint(Base.show_unquoted, e)
        if !occursin(r"[\n\t\r]", call)
            push!(get!(sites, tt, String[]), join((path, line, call),'\t'))
            bump("sites " * first(splitpath(path)))
        end
    end
    for x in e.args
        x isa LineNumberNode && (line = Int(x.line))
        walk!(sites,path,line,x)
    end
end
function inventory()
    sites = Dict{Any, Vector{String}}()
    for t in trees, (dir, _, files) in walkdir(joinpath(root,t)), name in sort(files)
        file = joinpath(dir,name)
        endswith(name, ".jl") && !islink(file) || continue
        bump("files " * t)
        e = try Meta.parseall(read(file,String)) catch; bump("parse failures"); continue end
        walk!(sites, relpath(file,root), 1, e)
    end
    println("signatures ", length(sites))
    sites
end

function fileof(m)
    file = string(m.file)
    path = isabspath(file) ? file : joinpath(root,"base",file)
    file = relpath(normpath(path),root)
    first(splitpath(file)) in trees && isfile(path) ? file : nothing
end
function key(m)
    file = fileof(m)
    file === nothing && return nothing
    string(file, ":", m.line, " ", m.sig)
end

function edge(tt)
    @nospecialize tt
    interp = C.NativeInterpreter()
    matches = C._findall_matches(interp,tt)
    matches === nothing && return
    length(matches.matches) == 1 || return
    mm = only(matches.matches)
    m = mm.method
    key(m) === nothing && return
    bump("resolved")
    frame = C.typeinf_frame(interp, mm, false)
    frame === nothing && return
    bump("inferred")
    for (i,info) in enumerate(frame.stmt_info)
        stmt = frame.src.code[i]
        Meta.isexpr(stmt, :(=)) && (stmt=stmt.args[2])
        Meta.isexpr(stmt, :call) || continue
        C.nsplit(info) == 1 || continue
        ms = C.getsplit(info,1)
        length(ms) == 1 || continue
        hit = ms[1]
        hit.fully_covers || continue
        callee = hit.method
        callee.purity != 0 && key(callee) !== nothing && return m, i, callee
    end
    nothing
end

function draw(out)
    pool = Dict{String,Vector{String}}()
    sites = inventory()
    for tt in sort!(collect(keys(sites)); by=string)
        info = try edge(tt) catch e; bump("inference " * string(typeof(e))); continue end
        info === nothing && continue
        m, i, callee = info
        bump("marked signatures")
        for site in sites[tt]
            push!(get!(pool, key(m), String[]), join((site, tt, key(m), i, key(callee), Int(callee.purity)), '\t'))
            bump("eligible " * first(split(site, '/')))
        end
    end
    for (k,v) in sort(collect(counts)); println(k," ",v); end
    println("distinct callers ", length(pool))
    length(pool)>=20 || error("too few")
    rng = Xoshiro(2026122701)
    tickets = [first(shuffle(rng,sort(unique(pool[k])))) for k in sort(collect(keys(pool)))]
    open(joinpath(out,"population.tsv"),"w") do io
        foreach(x -> println(io,x), tickets)
    end
    open(joinpath(out,"lot.tsv"),"w") do io
        foreach(x -> println(io,x), shuffle(Xoshiro(2026122702),tickets)[1:20])
    end
end
abspath(PROGRAM_FILE) == @__FILE__() && draw(only(ARGS))
