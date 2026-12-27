# Every `x.name` in a module's methods where x may be a type: file, line, property, what x is known as.
#   julia sites.jl [Module...]     (default: Base and Core)
const C = Base.Compiler
const FIELDS = Set{Symbol}([fieldnames(DataType)..., :var, :body, :a, :b, :T])
roots = isempty(ARGS) ? Module[Base, Core] : Module[(m = Base.require(Main, Symbol(a)); m) for a in ARGS]
out = Set{Any}(); failed = 0; n = 0
function infer(m)
    sp = Core.svec(); s = m.sig
    while s isa UnionAll; sp = Core.svec(sp..., s.var); s = s.body; end
    mi = C.specialize_method(m, m.sig, sp)::Core.MethodInstance
    interp = C.NativeInterpreter()
    frame = C.InferenceState(C.InferenceResult(mi), :no, interp)
    frame === nothing && return nothing
    C.typeinf(interp, frame)
    return frame
end
function look(m)
    frame = infer(m); frame === nothing && return
    src = frame.src
    for (k, x) in enumerate(src.code)
        Meta.isexpr(x, :(=)) && (x = x.args[2])
        Meta.isexpr(x, :call) || continue
        length(x.args) >= 3 || continue
        y = x.args[3]; y isa QuoteNode && y.value isa Symbol || continue
        y.value in FIELDS || continue
        f = C.singleton_type(C.argextype(x.args[1], src, frame.sptypes))
        f === Base.getproperty || continue
        t = frame.bb_states[C.block_for_inst(frame.cfg, k)] === nothing ? :unreached : C.widenconst(C.argextype(x.args[2], src, frame.sptypes))
        t === :unreached || typeintersect(t, Type) !== Union{} || continue
        line = C.getdebugidx(src.debuginfo, k)[1]
        push!(out, (string(m.file), Int(line), string(y.value), string(t), string(m.name)))
    end
end
Base.visit(Core.methodtable) do m
    Base.moduleroot(parentmodule(m)) in roots || parentmodule(m) in roots || return
    global n += 1
    try look(m) catch e; global failed += 1; end
end
for x in sort!(collect(out)); println(join(replace.(string.(x), r"[\t\n]" => " "), '\t')); end
println(stderr, "$n methods, $failed not inferred")
