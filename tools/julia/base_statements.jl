# The top-level statements of Base's own source, in the order in which the reference loads them (#4424): what
# tools/typescript/src/base_files.ts hands to Verne one after another.
#
#   tools/shell/julia_probe.sh tools/julia/base_statements.jl
#
# Run it under the reference Julia (tools/reference_julia). The files are Base_compiler.jl's and Base.jl's, each
# `include("FILE.jl")` followed where it stands; the files that run in `Base.Sys` and the like (`Core.eval(Sys, …)`)
# aren't. A `module` block's statements are listed one by one under the module's name. A docstring isn't part of its
# statement. One line each, tab-separated: the file (relative to base/), the first and last line, the module's path
# in Base, the kind of the statement's head, the names it defines (`,`), how many methods of the running
# reference it makes (those whose file and line fall in it, but for keyword sorters and bodies), why it can't be held
# alone in Base if it can't (`why_not`), and the names that Base must bind before it (`needs`). A loop of `@eval`s, or
# one `@eval`, is a line of the kind `made` for each definition that it makes (`base_loops.jl`), with two more columns:
# the line of its methods and its text in hex. What is left of the loop's methods stays on the loop's own line.

include(joinpath(@__DIR__, "base_loops.jl"))

const JS = Base.JuliaSyntax
const BASE = normpath(joinpath(Sys.BINDIR, "..", "share", "julia", "base"))

methods_at = Dict{String, Vector{Tuple{Int, String}}}()
const SEEN = Set{Any}()
# A function defined inside another one (`throw1` in `exponent`), which no name of a module is bound to: its type
# is `#throw1#exponent##0`, where a module's is `#exponent`.
function inner(m::Method)
    t = Base.unwrap_unionall(m.sig)
    f = t isa DataType && !isempty(t.parameters) ? t.parameters[1] : nothing
    f isa DataType && f <: Function && occursin('#', lstrip(string(nameof(f)), '#'))
end
function note(m::Method)
    m in SEEN && return
    push!(SEEN, m)
    f = replace(string(m.file), '\\' => '/')
    at = findlast("/base/", f)
    f = at === nothing ? f : f[last(at)+1:end]
    n = string(m.name)
    (startswith(n, "#") || n == "kwcall") && return
    inner(m) && return
    push!(get!(Vector{Tuple{Int, String}}, methods_at, startswith(f, "./") ? f[3:end] : f), (Int(m.line), n))
end
Base.visit(note, Core.methodtable)

children(n) = (c = JS.children(n); c === nothing ? () : c)
kindname(n) = string(JS.kind(n))

# The name a signature defines: `f(x)`, `f(x)::T where T`, `M.f(x)`, `(::T)(x)`, `f`.
function callee(n)
    k = kindname(n)
    cs = children(n)
    k in ("call", "dotcall", "where", "::", "curly", "parens", "<:", "macrocall") && !isempty(cs) && begin
        # An operator's call is infix: its name is the second child.
        if k == "call" && JS.is_infix_op_call(n)
            return strip(JS.sourcetext(cs[2]))
        end
        return k == "macrocall" ? callee(cs[end]) : callee(k == "::" && length(cs) == 1 ? cs[1] : cs[1])
    end
    k == "." && return replace(strip(JS.sourcetext(cs[end])), r"^:" => "")
    k == "quote" && !isempty(cs) && return callee(cs[end])
    strip(JS.sourcetext(n))
end
function defined(n)
    k = kindname(n)
    cs = children(n)
    isempty(cs) && return String[]
    k in ("function", "macro", "=") && return [callee(cs[1])]
    k in ("struct", "abstract", "primitive") && return [callee(cs[1])]
    k in ("const", "global") && return reduce(vcat, [kindname(c) == "=" ? defined(c) : String[] for c in cs]; init = String[])
    k == "macrocall" && return defined(cs[end])
    String[]
end

# What the reference binds `name` to in a module of Base's; `nothing` if nothing.
bound(m, name) = isdefined(m, Symbol(name)) ? Some(getglobal(m, Symbol(name))) : nothing
function module_at(modpath)
    m = Base
    for p in modpath
        b = bound(m, p)
        b === nothing && return nothing
        m = something(b)
    end
    m
end
# The names that a submodule's statements bind and Base has none of: whose they are.
const APART = Dict{String, Any}()

# Why a statement of a submodule can't be held in Base: Verne runs every file in Base, where the name may be
# another function's (`Iterators.filter`). Empty if it can.
function why_not(names, modpath, kind)
    isempty(modpath) && return ""
    m = module_at(modpath)
    m === nothing && return "a module that the reference doesn't keep"
    for n in names
        own = bound(m, n)
        own === nothing && continue
        # Verne would show it without its module (`Base.ForwardOrdering`), where a program can get one.
        kind in ("struct", "abstract", "primitive") && Base.ispublic(m, Symbol(n)) && !Base.isexported(Base, Symbol(n)) &&
            return "a submodule's public type"
        base = bound(Base, n)
        if base === nothing
            get!(APART, n, something(own)) === something(own) || return "another submodule's name"
        elseif something(base) !== something(own)
            return "Base's name for something else"
        end
    end
    ""
end

# The names that Base must bind already for a definition to mean what it means in the reference: a type's, whose
# constructor it is (`::Type`), and an alias's. Without them it would make a new function of that name.
function needs(names, modpath, kind)
    kind in ("struct", "abstract", "primitive", "const", "global", "macro") && return String[]
    m = module_at(modpath)
    m === nothing && return String[]
    out = String[]
    for n in names
        b = bound(m, n)
        b === nothing && continue
        x = something(b)
        # `(::Type{T})(x) = …` adds to the types that `Type{T}` holds and gives `Type` itself no meaning.
        x isa Type && x !== Type && push!(out, "($n)::Type")
        x isa Function && string(nameof(x)) != n && push!(out, "($n)")
    end
    out
end

function put(file, src, n, modpath, used)
    r = JS.byte_range(n)
    a, b = JS.source_line(src, first(r)), JS.source_line(src, last(r))
    shared = get(used, a, 0) > 1 || get(used, b, 0) > 1
    ms = count(x -> a <= x[1] <= b, get(methods_at, file, Tuple{Int, String}[]))
    k = kindname(n)
    k == "macrocall" && (k = strip(JS.sourcetext(children(n)[1])))
    names = [replace(x, r"\s+" => " ") for x in defined(n)]
    # A function whose text quotes methods that macro calls elsewhere make (`irrational`): a pin of its lines would
    # claim those, which Verne doesn't hold.
    quotes = kindname(n) == "function" &&
        any(x -> a < x[1] <= b && !(x[2] in names), get(methods_at, file, Tuple{Int, String}[]))
    if k in ("for", "@eval") && !shared && (m = module_at(modpath)) !== nothing
        for x in try made(file, a, b, m) catch; Made[] end
            ms -= length(x.methods)
            println(join((file, a, b, join(modpath, "."), "made", x.name, length(x.methods), why_not([x.name], modpath, "function"),
                          join(needs([x.name], modpath, "function"), ";"), x.line, bytes2hex(codeunits(x.text))), '\t'))
        end
    end
    why = shared ? "shares a line" : quotes ? "quotes other methods" : why_not(names, modpath, k)
    println(join((file, a, b, join(modpath, "."), k, join(names, ","), ms, why, join(needs(names, modpath, kindname(n)), ";")), '\t'))
end

# A statement without its docstring.
bare(n) = kindname(n) == "doc" ? bare(children(n)[end]) : n

function walk(file, src, ns, modpath)
    used = Dict{Int, Int}()
    for n in ns, l in unique((JS.source_line(src, first(JS.byte_range(n))), JS.source_line(src, last(JS.byte_range(n)))))
        used[l] = get(used, l, 0) + 1
    end
    for n0 in ns
        n = bare(n0)
        k = kindname(n)
        cs = children(n)
        if k == "module"
            walk(file, src, children(cs[end]), [modpath; strip(JS.sourcetext(cs[1]))])
        elseif k == "toplevel"
            walk(file, src, cs, modpath)
        elseif k == "call" && strip(JS.sourcetext(cs[1])) == "include"
            m = match(r"^\"([A-Za-z0-9_/]+\.jl)\"$", strip(JS.sourcetext(cs[end])))
            m === nothing || follow(joinpath(dirname(file), m[1]), modpath)
        else
            put(file, src, n, modpath, used)
        end
    end
end
function follow(file, modpath)
    path = joinpath(BASE, file)
    isfile(path) || return
    text = read(path, String)
    tree = JS.parseall(JS.SyntaxNode, text; filename = file, ignore_errors = true)
    src = JS.sourcefile(tree)
    walk(file, src, children(tree), modpath)
end
follow("boot.jl", String[])
for f in ("Base_compiler.jl", "Base.jl")
    path = joinpath(BASE, f)
    text = read(path, String)
    tree = JS.parseall(JS.SyntaxNode, text; filename = f, ignore_errors = true)
    src = JS.sourcefile(tree)
    top = children(tree)
    for n0 in top
        n = bare(n0)
        if kindname(n) == "module"
            walk(f, src, children(children(n)[end]), String[])
        else
            walk(f, src, (n0,), String[])
        end
    end
end
