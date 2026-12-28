# An outside program as a function t001, for tools/export.jl. Its statements, lowered by lower.jl, run one after another as rc1 runs a file's:
# each is a thunk that `jl_eval_thunk` takes. What an example's input gives is shown as the REPL would, each time in the newest world.
# `t001` is the only name that stays in `Main`. Its body names what it needs of `Base` there, since the program may define a `show` of its own.
let docs = @DOCS@,
    Serialization = Base.require(Base.PkgId(Base.UUID("9e88b42a-f829-5b0c-bbe9-9e923198166b"), "Serialization")),
    inputs = Base.invokelatest(Main.Export.script_inputs, Serialization, @PATH@)
    base(name) = GlobalRef(Base, name)
    newest(f, xs...) = Expr(:call, base(:invokelatest), base(f), xs...)
    out = base(:stdout)
    pair(name, x) = Expr(:call, base(:(=>)), QuoteNode(name), x)
    context = Expr(:call, base(:IOContext), out, pair(:limit, true), pair(:module, Main))
    function step((kind, x))
        kind === :thunk && return :(ccall(:jl_eval_thunk, Any, (Any, Any, Cint), Main, $(QuoteNode(x)), 1))
        kind === :stdout && return :(Base.write(Base.stdout, $(QuoteNode(x))))
        kind === :stderr && return :(Base.write(Base.stderr, $(QuoteNode(x))))
        QuoteNode(x)
    end
    function input((silent, steps))
        docs || return Expr(:block, map(step, steps)...)
        shown = silent ? nothing : :(if $(base(:!==))(x, $(base(:nothing)))
            $(newest(:show, context, Expr(:call, base(:MIME), "text/plain"), :x))
            $(newest(:println))
        end)
        :(try
            x = $(Expr(:block, map(step, steps)...))
            $shown
        catch e
            $(newest(:print, "ERROR: "))
            $(newest(:showerror, out, :e))
            $(newest(:println))
        end)
    end
    Core.eval(Main, Expr(:function, :(t001()), Expr(:block, LineNumberNode(1, Symbol("program.jl")), map(input, inputs)..., nothing)))
end
