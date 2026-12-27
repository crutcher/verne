# What is left of a promise when its mark is taken away: Julia's own inference says which of the
# promised effects it can derive from the body for the declared argument types, and which errors
# it still expects. One mark at a time; the marks on what the body calls stay.
#
#   julia --startup-file=no rule.jl
# Prints per marked method: file, line, name, signature, promised bits, the promised effects that
# inference can't derive, the type of the errors it expects, the kinds of statement that it can't
# vouch for, the calls that a program can take over with a method for a type of its own, and the
# rule's word (see `word`).
const C = Base.Compiler
const NAMES = (:consistent, :effect_free, :nothrow, :terminates_globally, :terminates_locally,
    :notaskstate, :inaccessiblememonly, :noub, :noub_if_noinbounds, :consistent_overlay, :nortcall)

"Does what inference found cover the promise `i`?"
covered(e, i) = i == 1 ? C.is_consistent(e) : i == 2 ? C.is_effect_free(e) : i == 3 ? C.is_nothrow(e) :
    i in (4, 5) ? C.is_terminates(e) : i == 6 ? C.is_notaskstate(e) : i == 7 ? C.is_inaccessiblememonly(e) :
    i == 8 ? C.is_noub(e) : i == 9 ? (C.is_noub(e) || C.is_noub_if_noinbounds(e)) : i == 10 ? true : C.is_nortcall(e)

function infer(m::Method)
    sp = Core.svec(); s = m.sig
    while s isa UnionAll; sp = Core.svec(sp..., s.var); s = s.body; end
    return infer(C.specialize_method(m, m.sig, sp)::Core.MethodInstance)
end
function infer(mi::Core.MethodInstance)
    interp = C.NativeInterpreter()
    result = C.InferenceResult(mi)
    frame = C.InferenceState(result, :no, interp)
    frame === nothing && return nothing
    C.typeinf(interp, frame)
    return result.ipo_effects, C.widenconst(result.exc_result), frame
end

const FLAG = Dict(1 => C.IR_FLAG_CONSISTENT, 2 => C.IR_FLAG_EFFECT_FREE, 3 => C.IR_FLAG_NOTHROW, 4 => C.IR_FLAG_TERMINATES)

"What kind of statement is it, that inference can't vouch for? One word, and what is called."
function kind(frame, @nospecialize x)
    Meta.isexpr(x, :(=)) && (x = x.args[2])
    Meta.isexpr(x, :foreigncall) && return "C"
    Meta.isexpr(x, :new) && return "new"
    Meta.isexpr(x, :static_parameter) && return "parameter"
    x isa GlobalRef && return "global:" * string(x.name)
    x isa Core.GotoIfNot && return "condition"
    Meta.isexpr(x, :call) || return x isa Expr ? string(x.head) : string(nameof(typeof(x)))
    types = Any[C.argextype(a, frame.src, frame.sptypes) for a in x.args]
    f = C.singleton_type(types[1])
    f === nothing && return "call:unknown"
    f === Core.typeassert && return "assert:" * string(C.widenconst(types[3]))
    f === Core.apply_type && return "apply_type"
    f === Core._apply_iterate && return "splat"
    f isa Core.Builtin && return "builtin:" * string(nameof(f))
    # a call that a program can add methods to, or that has none for some argument
    args = Any[C.widenconst(t) for t in types[2:end]]
    return (any(!isconcretetype, args) ? "open:" : "call:") * string(f isa Type ? f : nameof(f))
end

function reasons(frame, i)
    haskey(FLAG, i) || return String[]
    src = frame.src; out = String[]
    for (k, x) in enumerate(src.code)
        frame.bb_states[C.block_for_inst(frame.cfg, k)] === nothing && continue   # never reached
        x isa Union{Nothing, Core.ReturnNode, Core.GotoNode, Core.SlotNumber, Core.SSAValue, QuoteNode} && continue
        Meta.isexpr(x, (:meta, :inbounds, :boundscheck, :loopinfo, :gc_preserve_begin, :gc_preserve_end)) && continue
        src.ssaflags[k] & FLAG[i] == 0 && push!(out, kind(frame, x))
    end
    return unique(out)
end

"""
Can a program bring something of its own to an argument of this type, so that a method for it is
nobody else's business? An abstract type: a subtype. A type as value: `Type{Mine}`. Not for one
fixed type, and not for a struct of Base with a parameter left open, such as `Vector{T}`.
"""
function own(@nospecialize t)
    t === Union{} && return false
    t in (DataType, UnionAll, Union) && return true
    t isa Union && return own(t.a) || own(t.b)
    u = Base.unwrap_unionall(t)
    u isa TypeVar && return own(u.ub)
    u isa Union && return own(u)
    if u isa DataType
        u <: Tuple && return false
        return isabstracttype(u)
    end
    u isa Core.TypeEgal && return false
    T = try Base.unwrap_unionall(u.T) catch; try Base.unwrap_unionall(u.parameters[1]) catch; Any end end
    return T isa TypeVar || (T isa DataType && isabstracttype(T))
end

# The calls to public functions which a program can take over by adding a method for its own type,
# in the body and in the unmarked functions that it calls. That the compiler can derive an effect
# in Base's own world says nothing about them: a mark stays when a method is added.
function extensible!(out, seen, frame, depth)
    src = frame.src
    for (k, x) in enumerate(src.code)
        frame.bb_states[C.block_for_inst(frame.cfg, k)] === nothing && continue
        Meta.isexpr(x, :(=)) && (x = x.args[2])
        Meta.isexpr(x, :call) || continue
        types = Any[C.argextype(a, src, frame.sptypes) for a in x.args]
        f = C.singleton_type(types[1])
        (f === nothing || f isa Core.Builtin || f isa Core.IntrinsicFunction) && continue
        args = Any[C.widenconst(t) for t in types[2:end]]
        any(a -> a === Union{}, args) && continue
        name = f isa Type ? :type : nameof(f)
        if any(own, args) && !(f isa Type) && isdefined(Base, name) && getglobal(Base, name) === f && Base.ispublic(Base, name) && !(f in (!==, !, Core.Typeof))
            shown = f === getproperty && types[3] isa Core.Const ? string("getproperty(", args[1], ", :", types[3].val, ")") : string(name, "(", join(args, ", "), ")")
            push!(out, first(shown, 90))
        end
        depth == 0 && continue
        sig = Tuple{f isa Type ? Type{f} : typeof(f), args...}
        found = Base._methods_by_ftype(sig, 4, Base.get_world_counter())
        found isa Vector || continue
        for match in found
            m = match.method
            (m.purity != 0 || startswith(string(m.file), "/")) && continue
            mi = C.specialize_method(match)
            mi in seen && continue
            push!(seen, mi)
            r = try infer(mi) catch; nothing end
            r isa Tuple && extensible!(out, seen, r[3], depth - 1)
        end
    end
    return out
end

"""
The rule's word for a mark. `extensible`: a program can take over a public call that the promise
relies on. `assertion`: it promises no error, and an assertion or a type application can fail.
`derived`: neither, and the compiler finds the whole promise without the mark. `C`: neither, and
what is missing for "no error" is a call into C. `loops`: it promises only that its own loops end,
or bounds; the rule has nothing to say. `other`: the rest.
"""
function word(old, missing_, why, calls)
    old & 0b10001111 == 0 && return "loops"
    isempty(calls) || return "extensible"
    n = join(filter(startswith("nothrow"), why), "")
    occursin(r"assert:|apply_type", n) && return "assertion"
    isempty(missing_) && return "derived"
    return occursin(r"nothrow\((C|C,.*|.*,C)\)", n) ? "C" : "other"
end

function main()
    ms = Method[]
    Base.visit(Core.methodtable) do m
        f = string(m.file)
        inbase = !startswith(f, "/") && !startswith(f, "..") && !startswith(f, "@") && !occursin("Compiler/src", f)
        inbase && (parentmodule(m) === Core || Base.moduleroot(parentmodule(m)) in (Base, Core)) || return
        m.purity != 0 && push!(ms, m)
    end
    for m in sort!(ms; by=m -> (string(m.file), m.line))
        old = m.purity
        # the field can't be set in Julia, so its two bytes are written in place and put back
        r, calls = GC.@preserve m begin
                q = Ptr{UInt16}(pointer_from_objref(m) + fieldoffset(Method, Base.fieldindex(Method, :purity)))
                @assert unsafe_load(q) == old
                unsafe_store!(q, 0x0000)
                x = try infer(m) catch e; e end
                calls = x isa Tuple ? sort!(collect(extensible!(Set{String}(), Set{Any}(), x[3], 2))) : String[]
                unsafe_store!(q, old)
                (x, calls)
            end
        if r isa Tuple
            missing_ = [NAMES[i] for i in 1:11 if old >> (i-1) & 1 == 1 && !covered(r[1], i)]
            why = [string(NAMES[i]) * "(" * join(reasons(r[3], i), ",") * ")" for i in 1:4 if string(NAMES[i]) in string.(missing_)]
            println(join(replace.(string.((m.file, m.line, m.name, m.sig, Int(old), join(missing_, " "), r[2], join(why, " "), join(calls, "; "), word(old, missing_, why, calls))), r"[\t\n]" => " "), '\t'))
        else
            println(join(replace.(string.((m.file, m.line, m.name, m.sig, Int(old), "?", first(string(r), 80))), r"[\t\n]" => " "), '\t'))
        end
    end
end
main()
