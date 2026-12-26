# The reference Julia's side of eval's builtin audit (#2725): for each row of a builtins table
# (crates/verne/eval/builtins.tsv), what its name is in rc1, and, for a generic function, which of its
# methods rc1 calls for the values Verne has, and what each of those calls in turn.
#
#   tools/shell/probe.sh --mem 1G tools/shell/julia_probe.sh tools/julia/builtins_audit.jl TABLE
#
# Run by tools/typescript/src/builtins_audit.ts, which says what is made of it. Lines out, tab-separated:
#
#   row     KEY  NAME  CLASS  OWNER  METHODS     CLASS is `builtin` (`isa(f, Core.Builtin)`),
#                                                `intrinsic` (`isa(f, Core.IntrinsicFunction)`),
#                                                `generic` (anything else rc1 calls by methods), or
#                                                `missing` (rc1 has no such name); OWNER the module whose
#                                                function it is; METHODS how many methods it has in all
#   method  KEY  FILE:LINE  SIG                   a method rc1 picks for some call of the row's function
#                                                on Verne's values; FILE is under rc1's share/julia
#   callee  KEY  FILE:LINE  KIND  NAME            a function that method's lowered code names: KIND
#                                                `builtin`, `intrinsic`, `generic`, or `foreigncall`
#
# "The values Verne has" is a fixed sample of types (`ONE`, and `THREE` for a third argument): the row's
# function is asked, by `Base._which`, for every tuple of them of each arity from its `min` to its `max`
# (or `min + 2`), at most 3. That is the dispatch rc1 would do for those calls, fallbacks included,
# whether or not Verne's builtin answers them all.

const INTS = (Int8, Int16, Int32, Int64, Int128, UInt8, UInt16, UInt32, UInt64, UInt128)
const ONE = Any[INTS..., Bool, Float64, Char, String, SubString{String}, Symbol, Nothing,
    Tuple{}, Tuple{Int64,Int64}, UnitRange{Int64}, StepRange{Int64,Int64}, Module, DataType,
    (Type{T} for T in (INTS..., Bool, Float64, Char, String, Symbol))...]
const THREE = Any[Int64, UInt8, Bool, Float64, Char, String, Symbol, Tuple{Int64,Int64},
    UnitRange{Int64}, Type{Int64}, typeof(^), Val{2}]
const SHARE = normpath(joinpath(Sys.BINDIR, Base.DATAROOTDIR, "julia"))

function lookup(name::String)
    s = Symbol(name)
    for m in (Main, Base, Core, Core.Intrinsics)
        isdefined(m, s) && return getglobal(m, s)
    end
    nothing
end

class(v) = v === nothing ? "missing" : v isa Core.IntrinsicFunction ? "intrinsic" : v isa Core.Builtin ? "builtin" : "generic"

function owner(v)
    v isa Core.IntrinsicFunction && return "Core.Intrinsics"
    v isa Union{DataType,UnionAll} && return string(parentmodule(v))
    string(parentmodule(v))
end

function where_of(m::Method)
    file, line = functionloc(m)
    f = string(file)
    rel = startswith(f, SHARE) ? relpath(f, SHARE) : f
    string(rel, ":", line)
end

function covered(f, lo::Int, hi::Union{Int,Nothing})
    ms = Set{Method}()
    top = min(hi === nothing ? lo + 2 : hi, 3)
    for k in lo:top
        sample = k <= 2 ? ONE : THREE
        for ts in Iterators.product(ntuple(_ -> sample, k)...)
            mm = Base._which(Tuple{Core.Typeof(f), ts...}; raise = false)
            mm === nothing || push!(ms, mm.method)
        end
    end
    sort!(collect(ms); by = m -> (where_of(m), string(m.sig)))
end

function callee(g)
    g isa GlobalRef || return nothing
    isdefined(g.mod, g.name) || return nothing
    v = getglobal(g.mod, g.name)
    v isa Function || return nothing
    k = class(v)
    k == "generic" ? (k, string(parentmodule(v), ".", nameof(v))) : (k, string(nameof(v)))
end

# A foreign call's C name: `:jl_types_equal`, `(:jl_types_equal,)` (a value or a `tuple` expression) or
# `(:f, "lib")` give `jl_types_equal`.
cname(x) = x isa QuoteNode ? cname(x.value) :
    x isa Tuple && !isempty(x) ? cname(first(x)) :
    x isa Expr && x.head === :tuple && !isempty(x.args) ? cname(x.args[1]) : string(x)

# Each function the method's lowered code names (1.14 lowers a call's callee to a statement of its own,
# `%1 = Base.add_int; (%1)(x, y)`, so every name is counted, called here or passed on), and each foreign call.
function callees(m::Method)
    out = Set{Tuple{String,String}}()
    ci = try
        Base.uncompressed_ir(m)
    catch
        return out
    end
    walk(x) = (c = callee(x); c === nothing || push!(out, c); nothing)
    function walk(e::Expr)
        e.head === :foreigncall && !isempty(e.args) && push!(out, ("foreigncall", cname(e.args[1])))
        foreach(walk, e.args)
    end
    foreach(walk, ci.code)
    out
end

clean(s) = replace(string(s), '\t' => ' ', '\n' => ' ')

for line in eachline(ARGS[1])
    startswith(line, "key\t") && continue
    isempty(line) && continue
    key, name, kind, _, _, lo, hi = split(line, '\t')
    v = lookup(String(name))
    k = class(v)
    println("row\t", key, "\t", name, "\t", k, "\t", v === nothing ? "-" : owner(v), "\t",
        k == "generic" ? length(methods(v)) : (k == "missing" ? 0 : 1))
    k == "generic" || continue
    for m in covered(v, parse(Int, lo), hi == "-" ? nothing : parse(Int, hi))
        at = where_of(m)
        println("method\t", key, "\t", at, "\t", clean(m.sig))
        for (ck, cn) in sort!(collect(callees(m)))
            println("callee\t", key, "\t", at, "\t", ck, "\t", clean(cn))
        end
    end
end
