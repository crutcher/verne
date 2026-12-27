# Use the project's exporter for both bodies. Only Julia's optimized operand
# forms need translating here. Keep each original statement beside its image.
include(joinpath(@__DIR__, "../../definition/tools/export.jl"))
include("cases.jl")
include("passes.jl")
const E = Export

function operand(@nospecialize(x))
    if x isa Core.Argument
        x.n >= 2 || error("closure uses self")
        return Core.SlotNumber(x.n)
    elseif x isa Core.BindingPartition
        Base.is_defined_const_binding(Base.binding_kind(x)) || error("nonconstant binding")
        return QuoteNode(Base.partition_restriction(x))
    elseif x isa GlobalRef
        isconst(x.mod, x.name) || error("nonconstant global")
        return QuoteNode(getglobal(x.mod, x.name))
    end
    x isa Union{Core.SSAValue,QuoteNode,Core.Builtin,Int,Bool,DataType} && return x
    error("unsupported operand ", typeof(x))
end

function statement(@nospecialize(s))
    s === nothing && return nothing
    s isa Core.ReturnNode && isdefined(s, :val) && return Core.ReturnNode(operand(s.val))
    Meta.isexpr(s, :call) && return Expr(:call, map(operand, s.args)...)
    return operand(s)
end

function export_pair(path, plans)
    E.begin_the_world()
    E.begin_with_the_known()
    programs = [E.Program(f, () -> Any[args...]) for (f, args) in [probes; jobs; extras]]

    for p in programs
        LAST[] = 0
        E.try_out!(p)
        isempty(p.why) || error(p.why)
        isempty(p.stops_at) && !p.defines && all(isempty, p.wrote) || error("not a quiet program")
        # The exporter runs toy and native in succession, without restoring
        # mutable globals. Only the trials below reset the cell between runs.
        println(p.f, "  ", p.steps + 1, " moves budgeted including dispatch")
    end
    LAST[] = 0
    callees = [E.val(p.f) for p in programs]
    codes = Pair{String,Vector{Any}}[]
    for p in programs[1:length(probes)+length(jobs)]
        f, args = p.f, tuple(p.given()...)
        push!(codes, "opt_$f" => only(code_typed(f, typeof(args))).first.code)
    end
    for plan in plans
        for (m, ir) in zip(plan.masks, plan.versions)
            m == 0 && continue
            push!(codes, "retry_$(plan.f)_$m" => straight(ir))
        end
    end
    for (name, pass) in (("before", "CC: SLOT2REG"), ("after", "CC: COMPACT_1"))
        ir = only(Base.code_ircode(discarded, (Int,); optimize_until=pass)).first
        push!(codes, name => straight(ir))
    end
    bodies = [Any[E.stmt(statement(s), false) for s in code] for (_, code) in codes]
    last = E.held(LAST).start
    g = E.gather(programs, Any[callees..., bodies...])
    E.write_file(path, g, io -> println(io, "-- Lowered methods and optimized statements from Julia ", VERSION), function (io)
        println(io, "\nabbrev pub watched : S.Ref\nwatched = start ", last)
        for (p, fn) in zip(programs, callees)
            name = string(nameof(p.f))
            println(io, "\nabbrev pub f_", name, " : Val\nf_", name, " = ", E.whole(fn))
            println(io, "abbrev pub n_", name, " : ℕ\nn_", name, " = ", p.steps + 1)
        end
        for ((name, code), body) in zip(codes, bodies)
            E.a_list(io, "pub " * name, "S.Stmt", [(E.whole(s), string(i, " ", repr(code[i]))) for (i,s) in enumerate(body)])
        end
    end)
    println(E.counts(g))
end
include("residual.jl")
include("check.jl")
work, antt = ARGS[1:2]
plans = [offers(f, args) for (f, args) in jobs]
for (f,args) in probes
    ir = only(Base.code_ircode(f, typeof(args))).first
    @assert isequal(straight(ir), only(code_typed(f, typeof(args))).first.code)
    push!(plans, (; f, args, sites=Int[], masks=[0], versions=[ir]))
end
extras = Any[]
if length(ARGS) == 3
    f, args = include(ARGS[3])
    f isa Function && args isa Tuple{Int,Vararg{Int}} || error("expected a function and an Int tuple")
    occursin(r"^[a-zA-Z][a-zA-Z0-9_]*$", string(f)) || error("use a simple function name")
    push!(extras, (f,args))
    push!(plans, (; f, args, sites=Int[], masks=Int[], versions=C.IRCode[]))
end
cd(work)
export_pair("src/Inputs.antt", plans)
rows, irs = check(`timeout 105 $antt`, plans)
Base.invokelatest(foreach, execute, rows, irs)
