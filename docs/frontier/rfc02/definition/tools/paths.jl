# Extra bodies for symbolic calls. The toy tells us which specializations
# to start at. Inference sees other arms of a branch, including calls that
# never return. Use its edges only. The code in the image still comes from
# the original, unoptimized method, exactly as it does for the toy.
const CC = Core.Compiler
const PATH_DEPTH = 6
const PATH_FRAMES = 512
const PATH_BODIES = 64

function matches!(out, c::CC.CallInfo)
    if c isa CC.UnionSplitApplyCallInfo
        foreach(a -> matches!(out, a), c.infos)
    elseif c isa CC.ApplyCallInfo
        matches!(out, c.call)
        for a in c.arginfo
            a === nothing || foreach(e -> matches!(out, e.info), a.each)
        end
    elseif c isa Union{CC.MethodResultPure,CC.ModifyOpInfo,CC.TaskCallInfo,CC.FinalizerInfo}
        matches!(out, c.info)
    elseif c isa CC.OpaqueClosureCallInfo
        push!(out, c.match)
    else
        n = CC.nsplit(c)
        n === nothing && return
        for j in 1:n
            append!(out, CC.getsplit(c, j).matches)
        end
    end
end

# Inference can discard an arm (for instance, with bounds checks off).
# Try direct calls there too. Chase only SSA copies of globals or literals.
# A splat hides the callee in the third operand and has unknown arity.
const PATH_FANOUT = 4
const PATH_EXTRA = 16

function direct(code, x)
    for _ in eachindex(code)
        x isa Core.SSAValue || break
        x = code[x.id]
    end
    if x isa GlobalRef
        return has_value(x.mod, x.name) ? value_of(x.mod, x.name) : nothing
    end
    x isa QuoteNode ? x.value : x
end

# A literal module property is a global lookup too. On untaken paths the
# trace has no question for it. Record the name, then let the usual image
# writer find its binding in the initial world. Do not call getproperty.
function module_names!(names, m::Method)
    K.only_generated(m) && return
    code = Base.uncompressed_ir(m).code
    for s in code
        s isa Expr && s.head === :(=) && (s = s.args[2])
        s isa Expr && s.head === :call && length(s.args) >= 3 || continue
        f = direct(code, s.args[1])
        f === getproperty || f === Core.getglobal || f === Core.getfield || continue
        mod = direct(code, s.args[2])
        key = direct(code, s.args[3])
        mod isa Module && key isa Symbol || continue
        has_value(mod, key) && writable(value_of(mod, key)) && push!(names, (mod, key))
    end
end

function fallback!(out, code, s)
    s isa Expr && s.head === :(=) && (s = s.args[2])
    s isa Expr && s.head === :call || return
    a = s.args
    f = direct(code, a[1])
    splat = f === Core._apply_iterate && length(a) >= 3
    splat && (f = direct(code, a[3]))
    f isa Core.Builtin && return
    f isa Union{Function,Type} || return
    sig = splat ? Tuple{Core.Typeof(f),Vararg{Any}} : Tuple{Core.Typeof(f),Vararg{Any,length(a)-1}}
    choices = Base._methods_by_ftype(sig, PATH_FANOUT, WORLD[])
    choices === nothing || append!(out, choices)
end

# Walk all arms. Filtering just to calls inferred never to return would
# miss, for example, the constructor that returns a value to throw.
function follow_paths!(programs)
    isempty(programs) && return
    interp = CC.NativeInterpreter(WORLD[])
    traced = Base.IdSet{Method}(m for p in programs for m in p.trace.methods)
    queue = Tuple{Core.MethodMatch,Int}[]
    pending = Tuple{Core.MethodMatch,Int}[]
    nearest = Dict{Tuple{Method,Any},Int}()
    for tt in by_text(unique(tt for p in programs for tt in p.trace.calls))
        tt isa DataType && Base.isdispatchtuple(tt) || continue
        mm = K.choose(tt, WORLD[])
        if mm !== nothing && mm.method in traced
            push!(queue, (mm, 0))
        end
    end
    # Give exact matches priority. Do not spend the budget for deeper
    # edges on the many possible overloads of a discarded call.
    added, gaps, frames, inferred = 0, 0, 0, 0
    for broad in (false, true)
        if broad
            inferred = added
            queue = pending
        end
        for (mm, depth) in queue
            key = (mm.method, mm.spec_types)
            # A direct edge can reach a known body with more depth left.
            get(nearest, key, PATH_DEPTH + 1) <= depth && continue
            nearest[key] = depth
            frames >= PATH_FRAMES && break
            m = mm.method
            if !(m in traced)
                (added >= PATH_BODIES || broad && added - inferred >= PATH_EXTRA) && break
                try
                    ran(m)
                catch e
                    e isa NoPlace || rethrow()
                    gaps += 1
                    continue
                end
                push!(traced, m)
                note_method(first(programs).trace, m)
                added += 1
            end
            depth == PATH_DEPTH && continue
            frames += 1
            frame = CC.typeinf_frame(interp, mm, false)
            frame === nothing && (gaps += 1)
            code = K.only_generated(m) ? Any[] : Base.uncompressed_ir(m).code
            infos = frame === nothing ? () : frame.stmt_info
            for pc in 1:max(length(code), length(infos))
                edges = Core.MethodMatch[]
                pc <= length(infos) && matches!(edges, infos[pc])
                if isempty(edges) && pc <= length(code)
                    fallback!(edges, code, code[pc])
                    append!(pending, ((edge, depth + 1) for edge in edges))
                else
                    append!(queue, ((edge, depth + 1) for edge in edges))
                end
            end
        end
    end
    for m in traced
        module_names!(first(programs).trace.asked, m)
    end
    println("Paths: depth ", PATH_DEPTH, ", frames ", frames, "/", PATH_FRAMES,
            ", added ", added, "/", PATH_BODIES, " bodies (", added - inferred,
            " from direct fallback), ", gaps, " unavailable")
end
