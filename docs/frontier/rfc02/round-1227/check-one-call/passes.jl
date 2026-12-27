# Stop just after SLOT2REG. The order here follows the rc1 optimizer in
# Compiler/src/optimize.jl. All changes are to fresh, local IR objects.
const C = Base.Compiler

function before_compaction(f, args)
    interp = C.NativeInterpreter()
    tt = Tuple{typeof(f), map(typeof, args)...}
    match = only(C._findall_matches(interp, tt).matches)
    frame = C.typeinf_frame(interp, match, false)
    opt = C.OptimizationState(frame, interp)
    ir = C.run_passes_ipo_safe(opt.src, opt, "CC: SLOT2REG")
    return ir, opt
end

# This deliberately knows no library function or annotation by name.
function permissions(ir)
    flags = C.IR_FLAGS_REMOVABLE | C.IR_FLAG_UNUSED
    return [i for i in eachindex(ir.stmts.stmt) if
            Meta.isexpr(ir.stmts.stmt[i], :call) && C.has_flag(ir.stmts.flag[i], flags)]
end

function retry(f, args, sites, mask)
    ir, opt = before_compaction(f, args)
    @assert permissions(ir) == sites
    for (j, i) in enumerate(sites)
        if isodd(mask >> (j-1))
            ir.stmts.flag[i] &= ~C.IR_FLAG_EFFECT_FREE
        end
    end
    ir = C.compact!(ir)
    ir = C.ssa_inlining_pass!(ir, opt.inlining, opt.src.propagate_inbounds)
    ir = C.compact!(ir)
    ir = C.sroa_pass!(ir, opt.inlining)
    ir = C.reformulate_globals_pass!(ir, opt)
    ir, changed = C.adce_pass!(ir, opt.inlining)
    changed && (ir = C.compact!(ir, true))
    return ir
end

function straight(ir)
    @assert isempty(ir.new_nodes.stmts)
    for (i, block) in enumerate(ir.cfg.blocks)
        @assert block.succs == (i == length(ir.cfg.blocks) ? Int[] : [i+1])
    end
    @assert ir.stmts.stmt[end] isa Core.ReturnNode
    @assert !any(s -> s isa Core.ReturnNode, ir.stmts.stmt[1:end-1])
    return ir.stmts.stmt
end

function offers(f, args)
    ir, _ = before_compaction(f, args)
    sites = permissions(ir)
    length(sites) <= 3 || error("more than three permissions")
    println(f, " removable calls at ", sites)
    masks = sort(collect(0:(2^length(sites) - 1)); by=m -> (count_ones(m), m))
    versions = [retry(f, args, sites, m) for m in masks]
    # Compare the unmodified pass sequence with Julia's public result.
    @assert isequal(straight(first(versions)), only(code_typed(f, typeof(args))).first.code)
    return (; f, args, sites, masks, versions)
end
