# Each definition once more without its mark (name u_N), in Base of this process only.
# What does the compiler find by itself for the row's types?
const BASE = joinpath(Sys.BINDIR, "..", "share", "julia", "base")
ismark(x) = x isa Symbol && (startswith(string(x), "@_") && endswith(string(x), "_meta") || x in (Symbol("@assume_effects"),)) ||
            x isa Expr && x.head === :. && ismark(x.args[2] isa QuoteNode ? x.args[2].value : nothing)
strip(x) = x
function strip(ex::Expr)
    if ex.head === :macrocall && ismark(ex.args[1])
        l = ex.args[end]
        (l isa Expr && !(l.head === :call && l.args[1] === :!)) || return nothing
        return strip(l)
    end
    Expr(ex.head, map(strip, ex.args)...)
end
nodes(f, ex) = nothing
function nodes(f, ex::Expr); f(ex); foreach(a -> nodes(f, a), ex.args); end
function definition(file, line, name)
    ex = Meta.parseall(read(joinpath(BASE, file), String); filename=file, mod=Base)
    found = Any[]
    function walk(e, at)
        for a in e.args
            a isa LineNumberNode && (at = a.line)
            if a isa Expr
                if a.head === :function || (a.head === :(=) && a.args[1] isa Expr && a.args[1].head in (:call, :where, :(::)))
                    b = length(a.args) > 1 ? a.args[2] : nothing; own = b isa Expr && b.head === :block ? findfirst(x -> x isa LineNumberNode, b.args) : nothing
                    push!(found, (own === nothing ? at : b.args[own].line, a))
                end
                walk(a, at)
            end
        end
    end
    walk(ex, 0)
    sort!(found; by = x -> abs(x[1] - line) + (x[1] > line ? 0.5 : 0))
    for (l, d) in found
        c = d.args[1]; while c isa Expr && c.head in (:where, :(::)); c = c.args[1]; end
        c isa Expr && c.head === :call || continue
        n = c.args[1]
        s = n isa Expr ? string(n) : string(n)
        (s == name || endswith(s, "." * name) || occursin(name, s)) && abs(l - line) < 12 && return l, d
    end
    nothing
end
const HOME = Dict("mathconstants.jl"=>Base.MathConstants,"math.jl"=>Base.Math,"hyperbolic.jl"=>Base.Math,"pow.jl"=>Base.Math,"rem_pio2.jl"=>Base.Math,"partr.jl"=>Base.Partr,"unicode.jl"=>Base.Unicode,"boot.jl"=>Core)
const DIR = Dict("hyperbolic.jl"=>"special","pow.jl"=>"special","rem_pio2.jl"=>"special","basic.jl"=>"strings","search.jl"=>"strings","string.jl"=>"strings","substring.jl"=>"strings","unicode.jl"=>"strings","util.jl"=>"strings")
function unmarked(l)
    n, name, file, line, types = Base.split(l, '\t')
    d = definition(joinpath(get(DIR, file, ""), file), parse(Int, line), name)
    d === nothing && return n, name, 0, nothing, nothing
    ex = strip(deepcopy(d[2]))
    c = ex.args[1]; while c.head in (:where, :(::)); c = c.args[1]; end
    c.args[1] = Symbol("u_", n)
    mod = get(HOME, file, Base)
    f = Core.eval(mod, Expr(:block, ex, Symbol("u_", n)))
    n, name, d[1], f, Core.eval(Base, Meta.parse("Tuple{" * types * "}"))
end
if !isinteractive() && abspath(PROGRAM_FILE) == @__FILE__
    for l in eachline(ARGS[1])
        try
            n, name, at, f, T = unmarked(l)
            f === nothing && (println(n, "\t", name, "\tNOT FOUND"); continue)
            println(n, "\t", name, "\t", at, "\t", Base.infer_effects(f, T))
        catch e
            println(l, "\tERROR ", first(sprint(showerror, e), 150))
        end
    end
end
