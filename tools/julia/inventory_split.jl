# The inventory's split (#1992, #2541): each `.jl` file under ROOT (`base/`, or `stdlib/`) split into
# top-level statements (descending into `module` bodies), with the byte range of each and the syntactic
# features it holds, in pre-order. Output: one TSV line a statement: file (relative to ROOT's parent),
# module path, index, line, first byte (0-based), byte count, features (space-separated).
# `tools/typescript/src/inventory.ts split` runs it; `lib/inventory.ts`'s `gapOf` maps the features to gaps.
#
#     tools/shell/julia_probe.sh tools/julia/inventory_split.jl ROOT > stmts.tsv
using Base.JuliaSyntax: JuliaSyntax, SyntaxNode, parseall, children, kind, byte_range, @K_str

const ROOT = ARGS[1]

name_of(x) = x isa Symbol ? String(x) : x isa GlobalRef ? String(x.name) :
             x isa Expr && x.head == :. ? name_of(x.args[end]) : x isa QuoteNode ? name_of(x.value) : string(x)

const SCOPES = Vector{Set{Symbol}}()

syms!(acc, x) = (x isa Symbol ? push!(acc, x) : x isa Expr && x.head != :quote && foreach(a -> syms!(acc, a), x.args); acc)
function locals_of(def)
    acc = Set{Symbol}()
    s = def.args[1]
    while s isa Expr && s.head in (:where, :(::)) && s.head != :call; s = s.args[1]; end
    s isa Expr && s.head == :call && foreach(p -> syms!(acc, p isa Expr && p.head == :(::) ? p.args[1] : p), s.args[2:end])
    assigned!(acc, def.args[end])
    acc
end
assigned!(acc, x) = x isa Expr && (x.head == :(=) && length(x.args) == 2 ? (syms!(acc, x.args[1] isa Expr && x.args[1].head == :(::) ? x.args[1].args[1] : x.args[1]); assigned!(acc, x.args[2])) :
    x.head in (:->, :function) ? nothing : foreach(a -> assigned!(acc, a), x.args))

const MODULES = Set{Symbol}(Symbol.(["Core","AnnotatedDisplay","Artifacts","Base","BaseDocs","BinaryPlatforms","BLAS","BlasFlag","Broadcast","Cartesian","Checked","Compiler","CompilerPlugins","CompilerSupportLibraries_jll","CoreDocs","CoreLogging","CPUID","Docs","DSFMT","Enums","EscapeAnalysis","Experimental","FakePTYs","FastMath","Filesystem","FileWatching","GC","GMP","HashArrayMappedTries","IRShow","Iterators","IteratorsMD","JuliaLowering","JuliaSyntax","KeyValue","LAPACK","libblastrampoline_jll","Libc","Libdl","LinearAlgebra","Linking","Main","Math","MathConstants","Meta","MPFR","MPQ","MPZ","Multimedia","MultiplicativeInverses","OpenBLAS_jll","Order","Parsers","Partr","PCRE","PermutedDimsArrays","Pidfile","Precompilation","__precompile_script","Printer","Random","ReinferUtils","_RepeatInnerOuter","Rounding","Ryu","ScopedValues","SHA","SimdLoop","Sockets","Sort","StackTraces","Sys","Terminals","Threads","Timings","Tokenize","TOML","TrimVerifier","Unicode","XoshiroSimd"]))

const OK_LIT = (Int64, Float64, Bool, Char, String, Symbol, Nothing, UInt8, LineNumberNode)

function walk(x, out)
    if x isa QuoteNode
        return
    elseif !(x isa Expr)
        x isa Union{Number,AbstractChar} && !(typeof(x) in OK_LIT) && push!(out, "lit:$(typeof(x))")
        return
    end
    h = x.head
    if h == :macrocall
        push!(out, "macro:" * name_of(x.args[1]))
        n = name_of(x.args[1])
        (endswith(n, "_str") || endswith(n, "_cmd")) && return
        # a docstring of a bare signature, `"…" f(::Type{<:T})`, documents methods: the signature is
        # not evaluated, so its forms are not marked (#2532)
        n == "@doc" && length(x.args) == 4 && is_sig(x.args[4]) && return walk(x.args[3], out)
        foreach(a -> walk(a, out), x.args[2:end])
        return
    end
    if (h == :function || h == :(=)) && length(x.args) >= 1 && is_sig(x.args[1])
        push!(out, "def")
        sig(x.args[1], out)
        push!(SCOPES, locals_of(x))
        try
            foreach(a -> walk(a, out), x.args[2:end])
        finally
            pop!(SCOPES)
        end
        return
    end
    if (h == :-> || (h == :function && length(x.args) == 2)) && !isempty(SCOPES)
        own = syms!(Set{Symbol}(), x.args[1])
        free = setdiff(syms!(Set{Symbol}(), x.args[2]), own)
        any(sc -> !isempty(intersect(sc, free)), SCOPES) && push!(out, "closure:capture")
    end
    if h == :(=) && x.args[1] isa Expr && has_ref_target(x.args[1])
        push!(out, "assign:index")
    end
    if h in (Symbol("+="), Symbol("-="), Symbol("*="), Symbol("|="), Symbol("&="), Symbol("<<="), Symbol(">>="), Symbol("/="), Symbol("^="), Symbol("%="), Symbol("⊻=")) && x.args[1] isa Expr && x.args[1].head == :ref
        push!(out, "assign:index")
    end
    if h == :call && x.args[1] isa Expr
        c = x.args[1]
        if c.head == :curly
            push!(out, "call:curly")
        elseif c.head == :. && length(c.args) == 2 && c.args[2] isa QuoteNode
            push!(out, c.args[1] isa Symbol && c.args[1] in MODULES ? "dot:path" : "call:computed")
        elseif c.head != :.
            push!(out, "call:computed")
        end
    end
    h == :(=) && x.args[1] isa Expr && x.args[1].head == :curly && push!(out, "alias:param")
    if h == :(=) && x.args[1] isa Expr && x.args[1].head == :(::)
        push!(out, "assign:typed")
    end
    if h == :local || h == :global
        any(a -> a isa Expr && (a.head == :(::) || (a.head == :(=) && a.args[1] isa Expr && a.args[1].head == :(::))), x.args) && push!(out, "decl:typed")
    end
    if h == :struct
        n = x.args[2]
        n isa Expr && n.head == :(<:) && (n = n.args[1])
        n isa Expr && n.head == :curly && push!(out, "struct:param")
        any(a -> a isa Expr && (a.head == :function || (a.head == :(=) && is_sig(a.args[1]))), x.args[3].args) && push!(out, "struct:inner")
        any(a -> a isa Expr && a.head == :macrocall, x.args[3].args) && push!(out, "struct:macro")
        for a in x.args[3].args
            a isa Expr && a.head == :(::) && length(a.args) == 2 && ptype(a, out, "field")
        end
        push!(out, "head:struct")
        foreach(a -> a isa Expr && a.head != :(::) && walk(a, out), x.args[3].args)
        return
    end
    if h == :abstract
        n = x.args[1]
        n isa Expr && n.head == :(<:) && (n = n.args[1])
        n isa Expr && n.head == :curly && push!(out, "abstract:param")
    end
    if h == :call && length(x.args) >= 1
        f = name_of(x.args[1])
        f in ("ccall", "cglobal", "llvmcall") && push!(out, "call:$f")
    end
    if h == :. && length(x.args) == 2
        a, b = x.args
        if b isa QuoteNode
            nothing  # a read, `Base.x`, lowers to Base.getproperty
        elseif b isa Expr && b.head == :tuple
            push!(out, "dot:call")
        end
    end
    h == :tuple && any(a -> a isa Expr && (a.head == :(=) || a.head == :parameters), x.args) && push!(out, "head:named_tuple")
    # a type expression outside a signature: a bounded curly, `Vector{<:T}`, or `where` (#2450, #2532)
    h == :curly && any(a -> a isa Expr && a.head in (:<:, :>:) && length(a.args) == 1, x.args[2:end]) && push!(out, "expr:curly-bound")
    h == :where && push!(out, "expr:where")
    push!(out, "head:$h")
    foreach(a -> walk(a, out), x.args)
end

# An assignment's target is indexed: `a[i] = …`, or a `:ref` among a tuple's targets, nested tuples
# too: `a[i], a[j] = a[j], a[i]` (#2522).
has_ref_target(t) = t isa Expr && (t.head == :ref || (t.head == :tuple && any(has_ref_target, t.args)))

function is_sig(s)
    s isa Expr || return false
    s.head == :where && return is_sig(s.args[1])
    s.head == :(::) && length(s.args) == 2 && return is_sig(s.args[1])
    s.head == :call
end

function sig(s, out)
    while s.head == :where
        push!(out, "sig:where")
        s = s.args[1]
    end
    if s.head == :(::)
        push!(out, "sig:rettype")
        s = s.args[1]
    end
    f = s.args[1]
    if f isa Expr
        f.head == :. ? push!(out, "sig:dotted") : f.head == :(::) ? push!(out, "sig:callable") :
        f.head == :curly ? push!(out, "sig:curly") : push!(out, "sig:other")
    end
    for p in s.args[2:end]
        p isa Expr || continue
        if p.head == :parameters
            push!(out, "sig:kw"); foreach(a -> walk(a, out), p.args)
        elseif p.head == :kw
            push!(out, "sig:default"); walk(p.args[2], out); ptype(p.args[1], out)
        else
            ptype(p, out)
        end
    end
end

# A curly a signature takes: `Type`, `Union` or `Tuple` over names and such curlies.
plain(t) = t isa Symbol || (t isa Expr && t.head == :curly && name_of(t.args[1]) in ("Type", "Union", "Tuple") && all(plain, t.args[2:end]))

function ptype(p, out, pre = "sig")
    p isa Expr || return
    if p.head == :...
        # a Vararg of a curly, `i::Union{Integer, CartesianIndex}...` (#1048, #2532)
        q = p.args[1]
        q isa Expr && q.head == :(::) && q.args[end] isa Expr && q.args[end].head == :curly && push!(out, pre * ":vararg-curly")
        return ptype(q, out, pre)
    end
    p.head == :kw && return ptype(p.args[1], out, pre)
    if p.head == :macrocall
        push!(out, "macro:" * String(name_of(p.args[1])))
        # A default under a macro, `@nospecialize(x = v)`, parses as `=`, not `kw` (#2079: 15 of Base's 37
        # destructuring parameters were these).
        q = p.args[end]
        q isa Expr && q.head == :(=) && return ptype(Expr(:kw, q.args...), out, pre)
        return ptype(q, out, pre)
    end
    p.head == :(::) || (push!(out, "sig:pattern"); return)
    length(p.args) == 1 && push!(out, "sig:anon")
    # a destructured parameter with a type, `(_, len, _)::Tuple{…}` (#2522)
    length(p.args) == 2 && p.args[1] isa Expr && p.args[1].head == :tuple && push!(out, "sig:pattern")
    t = p.args[end]
    t isa Expr || return
    if t.head == :curly
        plain(t) || push!(out, pre * ":ptype-curly")
    elseif t.head == :.
        push!(out, pre * ":ptype-dot")
    elseif t.head == :where
        push!(out, pre * ":ptype-where")
    else
        push!(out, pre * ":ptype-other")
    end
end

uniq(v) = (s = Set{String}(); [x for x in v if !(x in s) && (push!(s, x); true)])

function emit(io, file, mod, i, text, node)
    r = byte_range(node)
    line = count(==(UInt8('\n')), codeunits(text)[1:first(r)-1]) + 1
    feats = String[]
    kind(node) in (K"module",) && push!(feats, "head:module")
    try
        walk(Expr(node), feats)
    catch e
        push!(feats, "julia-expr-error")
    end
    println(io, join((file, mod, i, line, first(r) - 1, length(r), join(uniq(feats), " ")), '\t'))
end

# The module a statement is, or nothing: a `module`, or one under a docstring (`"…" module M … end`), whose
# body is measured as statements of its own all the same (#2541).
module_of(c) = kind(c) == K"module" ? c :
    kind(c) == K"doc" && kind(children(c)[end]) == K"module" ? children(c)[end] : nothing

function stmts(io, file, mod, text, parent, counter)
    for c in children(parent)
        counter[] += 1
        m = module_of(c)
        if m !== nothing
            emit(io, file, mod, counter[], text, c)
            kids = children(m)
            name = string(Expr(kids[end-1]))
            stmts(io, file, mod == "" ? name : mod * "." * name, text, kids[end], counter)
        else
            emit(io, file, mod, counter[], text, c)
        end
    end
end

for (dir, _, files) in walkdir(ROOT), f in sort(files)
    endswith(f, ".jl") || continue
    path = joinpath(dir, f)
    rel = relpath(path, dirname(ROOT))
    text = read(path, String)
    tree = parseall(SyntaxNode, text; filename = rel, ignore_errors = true)
    stmts(stdout, rel, "", text, tree, Ref(0))
end
