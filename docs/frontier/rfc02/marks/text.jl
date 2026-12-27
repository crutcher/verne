# What the text of Base says: every mark that tells the compiler something it doesn't check.
# Parses, never evaluates. Prints one line of tab-separated fields per marked definition or
# marked expression. Two marks on one definition make one row, since the compiler joins them.
#
#   julia --startup-file=no text.jl FOLDER_OF_BASE
const VER = VersionNumber(VERSION.major, VERSION.minor)
const EFFECTS = (:consistent, :effect_free, :nothrow, :terminates_globally, :terminates_locally,
    :notaskstate, :inaccessiblememonly, :noub, :noub_if_noinbounds, :consistent_overlay, :nortcall)
isexpr(x, h...) = x isa Expr && x.head in h

"The bits of a list of settings, by Julia's own decoder. `nothing` if one is no setting."
function decode(settings)
    o = Base.EffectsOverride()
    for s in settings
        o = Base.compute_assumed_setting(o, s)
        o === nothing && return nothing
    end
    return bits(ntuple(i -> getfield(o, i), fieldcount(typeof(o))))
end
bits(flags) = foldl((a, i) -> a | (flags[i] ? 1 << (i-1) : 0), eachindex(flags); init=0)

"The bits of a short form such as `@_total_meta`, from its own definition; `nothing` if it has none."
function short_form(name::Symbol)
    startswith(string(name), "@_") && isdefined(Base, name) || return nothing
    x = try macroexpand(Base, Expr(:macrocall, name, LineNumberNode(1, :none)); recursive=false)
    catch; return nothing end
    isexpr(x, :meta) || return nothing
    for a in x.args
        isexpr(a, :purity) && return bits(a.args)
    end
    return nothing
end

macro_name(x) = (n = x.args[1]; isexpr(n, :.) && (n = last(n.args)); n isa QuoteNode && (n = n.value); Symbol(string(n)))
unmacro(x) = (while isexpr(x, :macrocall); x = last(x.args); end; x)
is_def(x) = isexpr(x, :function, :->) && length(x.args) == 2 || isexpr(x, :(=)) && is_head(x.args[1])
is_head(h) = (while isexpr(h, :where, :(::)); h = h.args[1]; end; isexpr(h, :call))

argtype(a) = isexpr(a, :(::)) ? string(a.args[end]) :
    isexpr(a, :...) ? argtype(a.args[1]) * "..." :
    isexpr(a, :kw, :(=)) ? argtype(a.args[1]) * "=" :
    isexpr(a, :macrocall) ? argtype(last(a.args)) :
    isexpr(a, :parameters) ? "; " * join(argtype.(a.args), ", ") : "Any"

function signature(def)
    head = def.args[1]; suffix = ""
    while isexpr(head, :where) || isexpr(head, :(::)) && isexpr(head.args[1], :call, :where, :tuple)
        isexpr(head, :where) && (suffix = " where {" * join(string.(head.args[2:end]), ", ") * "}" * suffix)
        head = head.args[1]
    end
    isexpr(head, :call) && return (string(head.args[1]), "(" * join(argtype.(head.args[2:end]), ", ") * ")" * suffix)
    args = isexpr(head, :tuple) ? head.args : Any[head]
    return ("<anonymous>", "(" * join(argtype.(args), ", ") * ")" * suffix)
end

strip_lines(x) = x isa Expr ? Expr(x.head, Any[strip_lines(a) for a in x.args if !(a isa LineNumberNode)]...) : x
line_range(x, r) = (x isa LineNumberNode ? (min(r[1], x.line), max(r[2], x.line)) :
    x isa Expr ? foldl((r, a) -> line_range(a, r), x.args; init=r) : r)

is_mark(x) = isexpr(x, :macrocall) && (macro_name(x) === Symbol("@assume_effects") || short_form(macro_name(x)) !== nothing)
is_ccall(x) = isexpr(x, :call) && x.args[1] in (:ccall, :foreigncall) ||
    isexpr(x, :macrocall) && macro_name(x) in (Symbol("@ccall"),) || isexpr(x, :foreigncall)

"""
How much of `x` is a call into C: `only` when besides the foreign call there is nothing that can
throw but comparisons, assertions and conversions of its result; `partly`; or `no`.
"""
function c_part(x)
    x = strip_lines(x)
    found = Ref(false); rest = Ref(false)
    function walk(x)
        x isa Expr || return
        if is_ccall(x)
            found[] = true
            # arguments of the foreign call: anything but names and literals is our code
            args = isexpr(x, :macrocall) ? x.args[3:end] : x.args[5:end]
            foreach(a -> a isa Expr && !isexpr(a, :(::), :call) && (rest[] = true), args)
            return
        elseif isexpr(x, :macrocall)
            (is_mark(x) || macro_name(x) in Symbol.(("@inline", "@noinline", "@nospecialize", "@_noinline_meta", "@_inline_meta"))) || (rest[] = true)
            is_mark(x) && !isempty(x.args) && walk(last(x.args)); return
        elseif isexpr(x, :call) && !(x.args[1] in (:(!=), :(==), :(===), :(!==), :!, :%, :Int, :Int64, :UInt))
            rest[] = true
        elseif isexpr(x, :if, :for, :while, :(=), :ref, :&&, :||)
            rest[] = true
        end
        foreach(walk, x.args)
    end
    walk(x)
    return found[] ? (rest[] ? "partly" : "only") : "no"
end

short(x, n=70) = (s = replace(string(strip_lines(x)), r"\s+" => " "); s = replace(s, '\t' => ' ');
    length(s) > n ? first(s, n - 1) * "…" : s)

struct Row
    kind::String            # method, site or ccall
    bits::Int
    marks::Vector{Tuple{Int,String}}
    lines::Tuple{Int,Int}
    name::String
    types::String
    template::Bool
    c::String
    what::String
    text::String
end

function scan(file, source)
    rows = Row[]
    line = Ref(1)
    # the marks that belong to the innermost definition being read
    stack = Any[]
    consts = Dict{Symbol,Any}()
    function open_def(x, extra, template)
        r = line_range(x, (line[], line[]))
        frame = (def=x, marks=copy(extra), lines=(r[1], r[2]), template=template)
        push!(stack, frame)
        foreach(a -> walk(a, template), x.args)
        pop!(stack)
        if !isempty(frame.marks)
            name, types = signature(x)
            push!(rows, Row("method", foldl((a, m) -> a | m[3], frame.marks; init=0), [(m[1], m[2]) for m in frame.marks],
                frame.lines, name, types, template, c_part(x.args[2]), short(x.args[2]), string(strip_lines(x))))
        end
    end
    function site(mark, b, x, kind, template)
        isempty(stack) && error("$file:$(mark[1]): a marked expression outside of a definition")
        f = last(stack); name, types = signature(f.def)
        push!(rows, Row(kind, b, [mark], f.lines, name, types, template, kind == "ccall" ? "only" : c_part(x), short(x),
            string(strip_lines(f.def))))
    end
    function walk(x, template)
        if x isa LineNumberNode
            line[] = x.line; return
        end
        x isa QuoteNode && return walk(x.value, template)
        x isa Expr || return
        isexpr(x, :error, :incomplete) && error("$file:$(line[]): not parsed: $x")
        isexpr(x, :macro) && return   # what a macro writes counts where it is used
        if isexpr(x, :const, :(=)) && !is_def(x)
            y = isexpr(x, :const) ? x.args[1] : x
            isexpr(y, :(=)) && y.args[1] isa Symbol && y.args[2] isa Integer && (consts[y.args[1]] = y.args[2])
        end
        if isexpr(x, :macrocall)
            x.args[2] isa LineNumberNode && (line[] = x.args[2].line)
            here = line[]; name = macro_name(x)
            if name === Symbol("@assume_effects")
                args = x.args[3:end]
                n = something(findfirst(i -> decode(args[i:i]) === nothing, eachindex(args)), length(args) + 1) - 1
                b = decode(args[1:n]); mark = (here, "@assume_effects " * join(string.(args[1:n]), " "))
                if n == length(args)
                    isempty(stack) && error("$file:$here: a mark outside of a definition")
                    push!(last(stack).marks, (mark..., b))
                else
                    @assert n == length(args) - 1
                    y = last(args); z = unmacro(y)
                    if is_def(z) || isexpr(z, :function)
                        open_def(z, Any[(mark..., b)], template)
                    else
                        site(mark, b, y, isexpr(y, :macrocall) && macro_name(y) === Symbol("@ccall") ? "ccall" : "site", template)
                        walk(y, template)
                    end
                end
                return
            end
            b = short_form(name)
            if b !== nothing
                isempty(stack) && error("$file:$here: a mark outside of a definition")
                push!(last(stack).marks, (here, string(name), b))
                return
            end
            foreach(a -> walk(a, template || name === Symbol("@eval")), x.args[3:end]); return
        end
        # the marks written by hand into a foreign call: `(:ccall, bits, …)`
        if isexpr(x, :tuple) && length(x.args) >= 2 && x.args[1] == QuoteNode(:ccall) && !isempty(stack)
            b = get(consts, x.args[2], x.args[2])
            if b isa Integer && !(b isa Bool) && b != 0
                site((line[], "bits " * string(x.args[2])), Int(b), last(stack).def.args[2], "ccall", template)
            end
        end
        if is_def(x)
            return open_def(x, Any[], template)
        end
        foreach(a -> walk(a, template), x.args)
    end
    walk(Base.JuliaSyntax.parseall(Expr, source; filename=file, version=VER, ignore_warnings=true), false)
    return rows
end

function main(base)
    files = String[]
    for (d, _, fs) in walkdir(base), f in fs
        endswith(f, ".jl") && push!(files, relpath(joinpath(d, f), base))
    end
    clean(s) = replace(s, r"[\t\n]+" => " ")
    for f in sort!(files), r in sort!(scan(f, read(joinpath(base, f), String)); by=r -> r.marks)
        println(join(clean.(string.((f, join(first.(r.marks), ","), r.lines[1], r.lines[2], r.kind, r.name, r.types, r.bits,
            join(last.(r.marks), " + "), r.template, r.c, r.what, r.text))), '\t'))
    end
end
main(only(ARGS))
