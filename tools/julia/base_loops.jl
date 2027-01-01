# The definitions that a loop of Base's makes (#4424): `for op in (:+, :-) @eval function $op(a::Integer, b::Integer) …`
# and a single `@eval`. Verne has no `@eval` yet, so the prelude holds what the reference evaluates there, each
# definition under a pin `#@ base/FILE.jl:A-B made L`: the statement's lines, and the line of the definition's methods (`in Math` after it, for
# one of `Base.Math`).
#
#   tools/shell/julia_probe.sh tools/julia/base_loops.jl FILE   # each line of FILE: file, A, B, the module in Base
#
# The text isn't written by hand: the reference runs the statement with each `@eval X` handing X over in place of
# evaluating it, and prints what it got. A definition counts only if its printed text reads back as the same
# expression (a value spliced in, such as a type, as an expression that evaluates to it), and if the reference has
# methods of its signatures from those lines. A docstring and a hint to the compiler's constant propagation are left off:
# neither changes an answer. The definitions of a `let` at the top whose names are all types (`range.jl`'s `length`) are
# handed over in the same way, with the types in the names' place. Lines of the output: file, A, B, L, names, how many methods, the text in hex.

const LOOP_BASE = normpath(joinpath(Sys.BINDIR, "..", "share", "julia", "base"))
const EVALUATED = Any[]

struct Made
    line::Int
    name::String
    methods::Vector{Method}
    text::String
end

# `@eval X` as the statement that hands X over.
function handing(x)
    x isa Expr || return x
    if x.head === :macrocall && x.args[1] === Symbol("@eval")
        length(x.args) == 3 || error("an @eval into another module")
        return Expr(:call, push!, EVALUATED, Expr(:quote, x.args[3]))
    end
    Expr(x.head, map(handing, x.args)...)
end

hint(x) = x isa Expr && x.head === :meta && length(x.args) == 1 && x.args[1] in (:aggressive_constprop, :no_constprop)

# An expression without its line numbers and hints, and a block of one expression as that expression.
function plain(x)
    x isa Expr || return x
    x.head === :macrocall && return Expr(:macrocall, x.args[1], nothing, map(plain, x.args[3:end])...)
    if x.head === :block
        as = Any[plain(a) for a in x.args if !(a isa LineNumberNode) && !hint(a)]
        return length(as) == 1 ? as[1] : Expr(:block, as...)
    end
    Expr(x.head, map(plain, x.args)...)
end

# Whether `b`, read from the text of `a`, is `a`: a value in `a` is what `b` evaluates to there.
function same(m::Module, a, b)
    a isa Expr && return b isa Expr && a.head === b.head && length(a.args) == length(b.args) &&
        all(i -> same(m, a.args[i], b.args[i]), eachindex(a.args))
    (a isa Symbol || a isa QuoteNode || a === nothing) && return a == b
    a === b && return true
    b isa Union{Expr, Symbol} || return false
    try Core.eval(m, b) === a catch; false end
end

isdef(x) = x isa Expr && (x.head === :function || (x.head === :(=) && x.args[1] isa Expr && x.args[1].head in (:call, :where, :(::))))
# The definition that a statement makes: under `@inline`, and the like.
inner(x) = isdef(x) ? x : x isa Expr && x.head === :macrocall ? inner(x.args[end]) : nothing

# The text of `p` that reads back as `p`, or nothing. Julia prints `function &(a)`, which it doesn't read, and
# `x[var"end"]`.
function text_of(m::Module, p)
    s = string(p)
    e = replace(s, "var\"end\"" => "end")
    for t in (e, replace(e, r"^function ([^\s\w(]+)\(" => s"function (\1)("; count = 1), s)
        x = try Meta.parse(t; mod = Base) catch; continue end
        same(m, p, plain(x)) && return t
    end
    nothing
end

# The signatures of a definition, its function's type first, one for each number of optional arguments given.
function signatures(m::Module, d::Expr)
    s, vars = d.args[1], Any[]
    while s.head in (:where, :(::))
        s.head === :where && append!(vars, s.args[2:end])
        s = s.args[1]
    end
    s.head === :call || return nothing
    args = Any[a for a in s.args[2:end] if !(a isa Expr && a.head === :parameters)]
    ty(a) = a isa Expr && a.head === :(...) ? Expr(:curly, :Vararg, ty(a.args[1])) :
            a isa Expr && a.head === :(::) ? a.args[end] : a isa Expr && a.head === :kw ? ty(a.args[1]) : Any
    least = something(findfirst(a -> a isa Expr && a.head === :kw, args), length(args) + 1) - 1
    f = s.args[1]
    c = f isa Expr && f.head === :(::) ? f.args[end] : Expr(:call, Core.Typeof, f)
    map(least:length(args)) do k
        t = Expr(:curly, Tuple, c, map(ty, args[1:k])...)
        Core.eval(m, isempty(vars) ? t : Expr(:where, t, vars...))
    end
end

# `x` with each name of `vs` as its value.
put_in(x, vs) = x isa Symbol ? get(vs, x, x) : x isa Expr ? Expr(x.head, Any[put_in(a, vs) for a in x.args]...) : x

# The names that a definition binds itself: its arguments, its variables and what it assigns.
function binds(x, out = Symbol[])
    x isa Expr || return out
    name(a) = a isa Symbol ? push!(out, a) : a isa Expr && a.head in (:(::), :(<:), :kw, :(=), :(...), :tuple) ? foreach(name, a.head === :tuple ? a.args : a.args[1:min(1, end)]) : nothing
    x.head in (:call, :(=), :local) && foreach(name, x.head === :call ? filter(a -> a isa Expr, x.args) : x.head === :(=) ? x.args[1:1] : x.args)
    x.head === :where && foreach(name, x.args[2:end])
    foreach(a -> binds(a, out), x.args)
    out
end

# A `let` at the top whose names are types, and what it holds is definitions of global functions: each is handed over
# with the types in the names' place. Any other `let` hands nothing over.
function let_made(m::Module, x::Expr)
    vs = Dict{Symbol, Any}()
    bind(b) = b isa Expr && b.head === :(=) && b.args[1] isa Symbol && (v = Core.eval(m, put_in(b.args[2], vs)); v isa Type) && (vs[b.args[1]] = v; true)
    bs = x.args[1] isa Expr && x.args[1].head === :block ? x.args[1].args : Any[x.args[1]]
    all(b -> b isa LineNumberNode || bind(b), bs) || return
    ds = Any[]
    for s in x.args[2].args
        s isa LineNumberNode && continue
        s isa Expr && s.head === :global && length(s.args) == 1 && s.args[1] isa Expr && (s = s.args[1])
        s isa Expr && s.head === :global && continue
        if inner(s) === nothing
            bind(s) || return
        else
            any(n -> haskey(vs, n), binds(s)) && return
            push!(ds, put_in(s, vs))
        end
    end
    append!(EVALUATED, ds)
end

const BASE_METHODS = Method[]
function made(file, a::Int, b::Int, m::Module)
    isempty(BASE_METHODS) && Base.visit(x -> push!(BASE_METHODS, x), Core.methodtable)
    lines = readlines(joinpath(LOOP_BASE, file))[a:b]
    empty!(EVALUATED)
    try
        x = Meta.parse("\n"^(a - 1) * join(lines, "\n"); filename = file, mod = Base)
        x isa Expr && x.head === :let ? let_made(m, x) : Core.eval(m, handing(x))
    catch e
        e isa ErrorException || rethrow()
        return Made[]
    end
    here = filter(x -> (f = string(x.file); f == file || endswith(f, "/base/" * file)) && a <= x.line <= b, BASE_METHODS)
    out = Made[]
    function take(x)
        x isa Expr || return
        if x.head in (:block, :toplevel)
            foreach(take, x.args)
        elseif x.head === :macrocall && occursin("@doc", string(x.args[1]))
            take(x.args[end])
        else
            p = plain(x)
            d = inner(p)
            d === nothing && return
            t = text_of(m, p)
            t === nothing && return
            s = try signatures(m, d) catch; nothing end
            s === nothing && return
            ms = [x for x in here if any(==(x.sig), s)]
            isempty(ms) || push!(out, Made(minimum(x -> Int(x.line), ms), string(ms[1].name), ms, t))
        end
    end
    foreach(take, copy(EVALUATED))
    out
end

base_module(path) = foldl((m, n) -> getglobal(m, Symbol(n)), split(path, '.'; keepempty = false); init = Base)

if abspath(PROGRAM_FILE) == @__FILE__
    for l in eachline(ARGS[1])
        file, a, b, path = split(l, '\t')
        for x in made(String(file), parse(Int, a), parse(Int, b), base_module(path))
            println(join((file, a, b, x.line, x.name, length(x.methods), bytes2hex(codeunits(x.text))), '\t'))
        end
    end
end
