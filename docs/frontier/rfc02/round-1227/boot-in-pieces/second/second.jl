# Use JuliaLowering for the second pass. Convert only the syntax
# the documentation reader uses, with its scope checks enabled.
const D = Base.Docs
const C = Base.CoreDocs
const JL = Base.JuliaLowering

function registration(loc, mod, doc, ex)
    tree = JL.macroexpand(mod, Base.expr_to_syntax(ex, loc))
    h = Base.head(tree)
    convert_node(s) = Base.syntax_to_expr(s, tree.context)
    if h in (:function, :(=), :macro)
        # Expand the whole body for effects, then omit it. This expression
        # is input to the doc reader only. No definition is evaluated.
        head = convert_node(tree[1])
        x = Expr(h, head, Expr(:block))
    elseif h === :struct
        # Docs.metadata stops at the first constructor.
        fields = Expr(:block)
        for s in Base.children(tree[3])
            Base.head(s) in (:function, :(=)) && break
            # A field may have different provenance in the same scope.
            sc, ref = s.context, tree.context
            @assert sc.layer === ref.layer && sc.edition == ref.edition && sc.internal == ref.internal
            push!(fields.args, Base.syntax_to_expr(s))
        end
        x = Expr(h, convert_node(tree[1]), convert_node(tree[2]), fields)
    else
        x = Base.syntax_to_expr(tree)
    end
    if Meta.isexpr(x, :tuple)
        # Multi-name docs share a DocStr. The names are already expanded.
        @assert all(a -> a isa Symbol, x.args)
        return Expr(:block, (D._docm(loc, mod, doc, a, false) for a in x.args)...)
    end
    D._docm(loc, mod, doc, x, false)
end

# Follow base/docs/Docs.jl's loaddocs, changing only registration generation.
function replay(ds)
    while isdefined(ds, :doc)
        mod, ex, str, file, line = ds.doc
        loc = LineNumberNode(line, file)
        doc = D.docstr(str, Dict{Symbol,Any}(:path => string(file), :linenumber => line))
        code = registration(loc, mod, doc, ex)
        Core.eval(mod, Expr(:var"hygienic-scope", code, D, loc))
        ds = ds.next
    end
end

const files = split("""essentials.jl ctypes.jl gcutils.jl generator.jl runtime_internals.jl
    options.jl promotion.jl tuple.jl expr.jl pair.jl traits.jl range.jl error.jl
    bool.jl number.jl int.jl operators.jl pointer.jl refvalue.jl cmem.jl rounding.jl float.jl strings/lazy.jl""")

# Recreate the list with CoreDocs' own enqueue code. The image already
# holds the definitions. Only GC introduces a nested documented module.
function enqueue(root, mod)
    for (i, x) in pairs(root.args)
        if Meta.isexpr(x, :module)
            enqueue(x.args[3], getglobal(mod, x.args[2]))
        elseif Meta.isexpr(x, :for) && root.args[i-1] == LineNumberNode(671, Symbol("int.jl"))
            # This loop only documents two call signatures. Run it intact.
            try
                Core.atdoc!(C.docm)
                Core.eval(mod, x)
            finally
                Core.atdoc!(D.docm)
            end
        end
        Meta.isexpr(x, :macrocall) && x.args[1] == GlobalRef(Core, Symbol("@doc")) || continue
        _, loc, str, ex = x.args
        @assert str isa String
        body = only(C.docm(loc, mod, str, ex).args)
        nested = Meta.isexpr(ex, :module)
        call = nested ? first(body.args) : Meta.isexpr(body, :block) ? last(body.args) : body
        @assert Meta.isexpr(call, :call) && call.args[1] === C.doc!
        Core.eval(mod, call)
        nested && enqueue(ex.args[3], getglobal(mod, ex.args[2]))
    end
end

function pending(paths)
    saved = C.DOCS
    @assert !isdefined(saved, :doc) && Core.atdoc === D.docm
    try
        for file in paths
            src = joinpath(Sys.BINDIR, Base.DATAROOTDIR, "julia", "base", file)
            enqueue(Base.fl_parse(read(src, String), file, 1, 0, :all, Base.FLISP_EDITION)[1], Base)
        end
        return C.DOCS
    finally
        C.DOCS = saved
    end
end

# Record content, order within a binding and which keys share a DocStr.
function records(tables, paths=nothing)
    out, groups = Dict(), IdDict()
    for (m, table) in tables, (b, docs) in table, sig in docs.order
        d = docs.docs[sig]
        paths !== nothing && !(get(d.data, :path, "") in paths) && continue
        push!(get!(out, (m, b), Any[]), (sig, d.text, d.object, d.data))
        push!(get!(groups, d, Set()), (m, b, sig))
    end
    out, Set(values(groups))
end

# Examine original inputs outside the trace. Never evaluate erased syntax.
function challenge(xs)
    hits = filter(x -> x[4] === Symbol("int.jl") && x[5] == 672, xs)
    @assert length(hits) == 2 && [D.namify(x[2]) for x in hits] == [:rem, :mod]
    for name in (:mod, :rem)
        table = D.meta(Base)[D.Binding(Base, name)].docs
        @assert any(d -> d.data[:path] == "int.jl" && d.data[:linenumber] == 672, values(table))
    end
    a, b = hits
    @assert [a[i] == b[i] for i in 1:5] == [true, false, true, true, true]
    println("Only the tree differs at int.jl:672  ", a[2], "  ", b[2])
    differences, rejected = 0, Set()
    for (m, ex, _, f, l) in xs
        if (f === Symbol("essentials.jl") && l in (408, 753, 896, 1205)) ||
                (f === Symbol("strings/lazy.jl") && l == 1)
            tree = JL.macroexpand(m, Base.expr_to_syntax(ex, LineNumberNode(l, f)))
            if f === Symbol("essentials.jl")
                old = Base.macroexpand(m, ex)
                @assert old != ex && old == Base.syntax_to_expr(tree, nothing)
            end
            try
                Base.syntax_to_expr(tree)
            catch e
                e isa Base.SyntaxDowngradeError || rethrow()
                same = e.context.layer === e.syntax.context.layer
                if same
                    @assert Base.head(e.syntax) === :atomic
                    @assert e.syntax.context.unexpanded !== e.context.unexpanded
                end
                push!(rejected, (D.namify(ex), same))
            end
        end
        Meta.isexpr(ex, (:function, :(=), :macro)) || continue
        raw, expanded = D.signature(ex), D.signature(Base.macroexpand(m, ex))
        raw == expanded && continue
        before, after = Core.eval(m, raw), Core.eval(m, expanded)
        @assert before != after && f !== Symbol("essentials.jl")
        differences += 1
        println(f, ":", l, "  ", D.namify(ex), "  ", before, " -> ", after)
    end
    println("Strict conversion refused (name, same layer) ", rejected)
    @assert differences == 6
    @assert rejected == Set([(:nameof, false), (:reinterpret, false), (:LazyString, true)])
end

# Query process priority solely as a breakpoint for trace.gdb.
mark() = ccall(:getpriority, Cint, (Cint, Cint), 0, 0)

function run(pass)
    @assert Core._lower === JL.core_lowering_hook && Core._toplevel_eval === JL.__script_exit_eval
    installed, groups = records(((m, D.meta(m)) for m in D.modules), files)
    @assert sum(length, values(installed)) == 374 && length(groups) == 370
    ds, xs = pending(files), []
    node = ds
    while isdefined(node, :doc)
        push!(xs, node.doc)
        node = node.next
    end
    @assert length(xs) == 370 && count(x -> x[4] === Symbol("essentials.jl"), xs) == 37
    control = only(filter(x -> x[2] === :Pairs, xs))
    tables = Dict(m => D.meta(m) for m in (Base, Base.GC, Base.Rounding))
    saved = Dict(m => copy(t) for (m, t) in tables)
    try
        # Fresh tables avoid the duplicate warning and its display code.
        foreach(empty!, values(tables))
        mark()
        w = Base.get_world_counter()
        pass(ds)
        @assert Base.get_world_counter() == w
        mark()
        if pass === replay
            # Check that the same breakpoints can see the stock expansion here.
            @assert Base.macroexpand(control[1], control[2]) === :Pairs
            mark()
        end
        @assert records(tables) == (installed, groups)
        for ((m, b), docs) in installed, (sig, _...) in docs
            @assert haskey(tables[m][b].docs, sig)
        end
        pair = tables[Base][D.Binding(Base, :Pair)].docs[Union{}]
        @assert pair === tables[Base][D.Binding(Base, :(=>))].docs[Union{}]
        @assert pair.data[:binding].var === :(=>)
    finally
        for (m, t) in tables
            merge!(empty!(t), saved[m])
        end
    end
    println(VERSION, "  ", pass, " matches 374 installed records from 23 files")
    pass === replay && challenge(xs)
end
run(get(ENV, "DOCS_TRIAL", "candidate") == "stock" ? D.loaddocs : replay)
