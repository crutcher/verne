# The M4 type checker's coverage (#2127): a mirror of `crates/verne/lower/proofs/CheckSound.antt`'s `chk` over
# Julia's own `Meta.parseall`, with the checker's table of rows computed here from `Base.return_types`.
#
#   julia check_coverage.jl rows                       the table, `name<TAB>types<TAB>type` a line, as Check.antt's
#                                                      generator reads it (`none`/`bottom`: no method, `Union{}`)
#   julia check_coverage.jl measure PROGRAMS [DUMP]    coverage of the programs (separated by `#==CASE==#` lines);
#                                                      DUMP gets each statement's declarations and answer
#
# Run it through tools/shell/julia_probe.sh, or as tools/typescript/src/check_coverage.ts does. Each program's
# declarations come from its own code: a global is declared at its first top-level assignment whose right side
# checks, with that side's type. The mirror is checked against the kernel's `chk`: `check_coverage.ts --agree`
# writes `proofs/CheckAgree.antt`, each statement's answer as a `refl` proof.
const TS = Dict(Int64 => "tint", Bool => "tbool", Float64 => "tfloat", Nothing => "tnothing")
const NUM = (Int64, Bool, Float64)
const ALL = (Int64, Bool, Float64, Nothing)
tuples(ts, n) = n == 0 ? [()] : [(t, rest...) for t in ts for rest in tuples(ts, n - 1)]
specs = Any[]
# `!=`/`≠`, `>` and `>=`/`≥` are Base's source since #2730: no builtin, so no row (the tree evaluator refuses them).
const BIN = ("+", "-", "*", "/", "÷", "div", "%", "rem", "&", "|", "xor", "⊻", "==", "<", "<=", "≤",
             "===", "!==", "mod", "fld", "cld", "<<", ">>", ">>>", "^")
const UN = (BIN..., "!", "~", "Float64", "Int64", "Bool")
for n in BIN
    push!(specs, (n, ALL, 2))
end
for n in UN
    push!(specs, (n, ALL, 1)); push!(specs, (n, ALL, 0))
end
for n in ("+", "*", "&", "|", "xor", "⊻", "÷", "div", "%", "rem", "mod", "fld", "cld")
    push!(specs, (n, ALL, 3))
end
for n in ("Float64", "Int64", "Bool")
    push!(specs, (n, ALL, 2)); push!(specs, (n, ALL, 3))
end
for n in ("+", "*")
    push!(specs, (n, NUM, 4))
end
for n in ("println", "print")
    push!(specs, (n, ALL, 0)); push!(specs, (n, ALL, 1)); push!(specs, (n, ALL, 2)); push!(specs, (n, ALL, 3))
end
fn(n) = n == "%" ? rem : n == "÷" ? div : n == "⊻" ? xor : n == "≠" ? (!=) : n == "≤" ? (<=) : n == "≥" ? (>=) : getfield(Base, Symbol(n))

const TYPES = Dict("tint" => :Int, "tbool" => :Bool, "tfloat" => :Float, "tnothing" => :Nothing, "none" => :None, "bottom" => :None)
const CMP = (:(==), :!=, :≠, :<, :<=, :≤, :>, :>=, :≥, :(===), :!==)

# Left out of the table: `Int64(::Float64)`, whose builtin (`Float64.to_int`) the kernel can't yet split into its
# cases on a symbolic float, so its row isn't proved.
const LEFT_OUT = (("Int64", (Float64,)),)

function row_lines()
    out = String[]
    for (n, ts, k) in specs, tt in tuples(ts, k)
        (n, tt) in LEFT_OUT && continue
        rt = Base.return_types(fn(n), Tuple{tt...})
        ret = isempty(rt) ? "none" : (length(rt) == 1 && haskey(TS, rt[1])) ? TS[rt[1]] :
              (length(rt) == 1 && rt[1] === Union{}) ? "bottom" : "other:" * string(rt)
        push!(out, string(n, "\t", join([TS[t] for t in tt], " "), "\t", ret))
    end
    out
end

if ARGS[1] == "rows"
    foreach(println, row_lines())
    exit(0)
end

const ROWS = Dict{Tuple{Symbol,Vector{Symbol}},Symbol}()
for line in row_lines()
    n, ts, r = split(line, '\t')
    haskey(TYPES, r) || continue
    ROWS[(Symbol(n), [TYPES[t] for t in split(ts)])] = TYPES[r]
end
const CROWS = Dict(k => v for (k, v) in ROWS if k[1] in CMP)

reason = Ref{Union{Nothing,String}}(nothing)
refuse(r) = (reason[] === nothing && (reason[] = r); nothing)

function chk(x, g)
    x isa Bool && return :Bool
    x isa Int64 && return :Int
    x isa Float64 && return :Float
    if x isa Symbol
        haskey(g, x) && return g[x]
        x === :nothing && return :Nothing
        x in (:Inf, :NaN) && return :Float
        # `base_name`: a builtin's function or a type is a value the checker doesn't type, and any other name
        # throws. Base's names stand in for the builtins' here, which differs only on names M4 programs don't use.
        isdefined(Base, x) && return refuse("Base's function or type as a value")
        return :None
    end
    x isa Expr || return refuse("a literal of another type")
    h = x.head
    if h in (:block, :toplevel)
        t = :Nothing
        for a in x.args
            a isa LineNumberNode && continue
            t = chk(a, g); t === nothing && return nothing
            t === :None && return :None
        end
        return t
    elseif h === :call
        f = x.args[1]
        f isa Symbol || return refuse("a call of a non-name")
        haskey(g, f) && return refuse("a call of a declared name")
        any(a -> a isa Expr && a.head === :parameters, x.args[2:end]) && return refuse("arguments after `;`")
        # A keyword call may return a value (`string(n; base)`, #2046), and the kernel doesn't type it yet.
        any(a -> a isa Expr && a.head === :kw, x.args[2:end]) && return refuse("a keyword call")
        ts = Symbol[]
        for a in x.args[2:end]
            t = chk(a, g); t === nothing && return nothing
            push!(ts, t)
        end
        :None in ts && return :None
        r = get(ROWS, (f, ts), nothing)
        r === nothing && return refuse("no row: $(f)($(join(ts, ", ")))")
        return r
    elseif h === :(=)
        x.args[1] isa Symbol || return refuse("assignment to a non-name")
        t = chk(x.args[2], g); t === nothing && return nothing
        t === :None && return :None
        haskey(g, x.args[1]) || return refuse("assignment to an undeclared name")
        t == g[x.args[1]] || return refuse("assignment of another type")
        return t
    elseif h in (:&&, :||)
        a = chk(x.args[1], g); a === nothing && return nothing
        a === :Bool || return :None    # a `TypeError` (or the left throws); the right never runs
        b = chk(x.args[2], g); b === nothing && return nothing
        b in (:Bool, :None) || return refuse("`&&`/`||` on a non-Bool")
        return :Bool
    elseif h === :comparison
        # The kernel's `chk_chain`: a step that always throws stops the chain; in the first comparison, which
        # always runs, the chain throws (`None`); later, it is a `Bool` or throws. Nothing after a stop runs, so
        # nothing after it is checked.
        stop(k) = k == 1 ? :None : :Bool
        u = chk(x.args[1], g); u === nothing && return nothing
        u === :None && return :None
        for (k, i) in enumerate(2:2:length(x.args))
            op = x.args[i]
            w = chk(x.args[i+1], g); w === nothing && return nothing
            w === :None && return stop(k)
            r = get(CROWS, (op, [u, w]), nothing)
            r === :None && return stop(k)
            r === :Bool || return refuse("chain: no Bool row $(op)($(u), $(w))")
            u = w
        end
        return :Bool
    end
    return refuse("form $(h)")
end

function stmts(ex)
    out = Any[]
    for a in ex.args
        a isa LineNumberNode && continue
        if a isa Expr && a.head === :toplevel
            append!(out, stmts(a))
        else
            push!(out, a)
        end
    end
    out
end

progs = split(read(ARGS[2], String), "\n#==CASE==#\n")
nst = 0; ndecl = 0; acc = 0; full = 0; np = 0
reasons = Dict{String,Int}()
dump = length(ARGS) >= 3 ? ARGS[3] : ""
dumpio = isempty(dump) ? nothing : open(dump, "w")
for (pi, p) in enumerate(progs)
    ex = try Meta.parseall(p) catch; continue end
    any(a -> a isa Expr && a.head in (:error, :incomplete), ex.args) && continue
    global np += 1
    g = Dict{Symbol,Symbol}()
    all_ok = true
    for (si, s) in enumerate(stmts(ex))
        # The kernel's `chk_top`: a top-level `x = e` has `e`'s type, checked under the declarations before
        # it, and (re-)declares `x` with it from then on (`env_top`), unless it is `None`; any other statement
        # is `chk`'s. The dump gives the declarations before the statement.
        env = join(["$(k)=$(v)" for (k, v) in g], ",")
        reason[] = nothing
        declaring = false
        if s isa Expr && s.head === :(=) && s.args[1] isa Symbol
            t = chk(s.args[2], g)
            t !== nothing && t !== :None && (g[s.args[1]] = t; declaring = true)
        else
            t = chk(s, g)
        end
        global nst += 1
        declaring && (global ndecl += 1)
        dumpio === nothing || println(dumpio, pi, "\t", si, "\t", env, "\t", t === nothing ? "refused" : t)
        if t === nothing
            all_ok = false
            r = something(reason[], "?")
            r = startswith(r, "no row") ? "no row: " * split(r, "(")[1][9:end] * "(…)" : r
            r = startswith(r, "chain: no") ? "chain with a non-Bool row" : r
            reasons[r] = get(reasons, r, 0) + 1
        else
            global acc += 1
        end
    end
    all_ok && (global full += 1)
end
println("top-level assignments that (re-)declare: $ndecl; the rest: $(acc - ndecl) of $(nst - ndecl) ($(round(100(acc-ndecl)/(nst-ndecl), digits=1))%)")
dumpio === nothing || close(dumpio)
println("programs: $np, statements: $nst, accepted: $acc ($(round(100acc/nst, digits=1))%), whole programs accepted: $full ($(round(100full/np, digits=1))%)")
for (r, n) in sort(collect(reasons), by = x -> -x[2])[1:min(15, end)]
    println("  $n\t$r")
end
