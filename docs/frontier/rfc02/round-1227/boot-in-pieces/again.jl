# Run once per fresh process. Exercise both real documentation handlers
# on one definition. The wrapper records what the real macro returned.
module Probe
module Compiler
function nameof end
const calls = Tuple{Symbol,Symbol}[]
const phase = Ref(:lower)
macro _total_meta()
    result = Base.var"@_total_meta"(__source__, __module__)
    push!(calls, (phase[], result === false ? :off : result.head))
    return result
end
end
end

function check_docs(change_top)
    m = Probe.Compiler
    path = joinpath(Sys.BINDIR, Base.DATAROOTDIR, "julia", "base", "essentials.jl")
    text = join(readlines(path)[408:419], "\n")
    top = Base.fl_parse(text, "essentials.jl", 408, 0, :all, Base.FLISP_EDITION)[1]
    loc, form = top.args
    @assert form.head === :macrocall && form.args[1] == GlobalRef(Core, Symbol("@doc"))
    original = deepcopy(form.args[4])
    @assert Core._lower === Base.JuliaLowering.core_lowering_hook
    @assert Core._toplevel_eval === Base.JuliaLowering.__script_exit_eval
    @assert !isdefined(Base.CoreDocs.DOCS, :doc)
    @assert Core.atdoc === Base.Docs.docm

    # In the warm process switch only the documentation handler. Ask the
    # bootstrap lowerer directly, then execute the thunk it returned.
    code = try
        Core.atdoc!(Base.CoreDocs.docm)
        Base.fl_lower(m, form, typemax(UInt), true, loc)[1]
    finally
        Core.atdoc!(Base.Docs.docm)
    end
    @assert m.calls == [(:lower, :off)]
    m.phase[] = :install
    Core.eval(m, code)
    @assert m.calls == [(:lower, :off)]
    pending = Base.CoreDocs.DOCS
    @assert isdefined(pending, :doc) && !isdefined(pending.next, :doc)
    mod, tree, strings, file, line = pending.doc
    @assert mod === m && tree == original && strings[1] == form.args[3]
    @assert file == loc.file && line == loc.line
    @assert Base.invokelatest(m.nameof, m) === :Compiler
    @assert !Base.Docs.hasdoc(m, :nameof)

    # Only the experimental arm marks this private module as its own top.
    # The real Compiler takes the same action. Real Base is already a top
    # module when it defines nameof. This explores two possible contexts.
    @assert !Base._is_internal(m)
    w = Base.get_world_counter()
    if change_top
        ccall(:jl_set_istopmod, Cvoid, (Any, Bool), m, false)
    end
    @assert Base.get_world_counter() == w
    @assert Base._is_internal(m) == change_top
    m.phase[] = :register
    Base.Docs.loaddocs(pending)
    @assert m.calls == [(:lower, :off), (:register, change_top ? :meta : :off)]
    @assert Base.Docs.hasdoc(m, :nameof)
    @assert Base.invokelatest(m.nameof, m) === :Compiler
    println("Julia ", VERSION, "  ", file, ":", line, "  top change ", change_top,
            "  ", m.calls, "  registered")
end

check_docs(ARGS == ["--switch"])
