include("widen.jl")
# These functions return nothing to request the original call.
# The client tests the guard result, not the result of the original.
function skip10(s::String, i::Int)
    i == 1 || return nothing
    sizeof(s) == 5 || return nothing
    b = GC.@preserve s unsafe_load((@noinline pointer(s)))
    b == 0x81 || return nothing
    return ('\x81', 2)
end

function skip14(s::String)
    sizeof(s) == 5 || return nothing
    GC.@preserve s begin
        p = @noinline pointer(s)
        0xc0 <= unsafe_load(p, 1) && return nothing
        0xc0 <= unsafe_load(p, 2) && return nothing
        0xc0 <= unsafe_load(p, 3) && return nothing
        0xc0 <= unsafe_load(p, 4) && return nothing
    end
    return 5
end

# The optimizer targets blocks. The definition targets statements.
function operand(@nospecialize(x))
    if x isa Core.Argument
        x.n >= 2 || error("self")
        return Core.SlotNumber(x.n)
    elseif x isa Core.BindingPartition
        Base.is_defined_const_binding(Base.binding_kind(x)) || error("nonconstant binding")
        return QuoteNode(Base.partition_restriction(x))
    elseif x isa GlobalRef
        isconst(x.mod,x.name) || error("nonconstant global")
        return QuoteNode(getglobal(x.mod,x.name))
    end
    x isa Union{DataType,UInt,Int,UInt8,Bool,Nothing,Tuple{Char,Int},Core.Builtin,Core.SSAValue,QuoteNode} && return x
    error("unsupported operand ",typeof(x))
end
function translate(ir,@nospecialize(s))
    pc(i) = first(ir.cfg.blocks[i].stmts)
    s === nothing && return nothing
    s isa Core.GotoIfNot && return Core.GotoIfNot(operand(s.cond),pc(s.dest))
    s isa Core.GotoNode && return Core.GotoNode(pc(s.label))
    s isa Core.ReturnNode && return Core.ReturnNode(operand(s.val))
    s isa Expr && s.head in (:call,:gc_preserve_begin,:gc_preserve_end) &&
        return Expr(s.head,map(operand,s.args)...)
    if Meta.isexpr(s,:invoke)
        ci, f, x = s.args
        @assert ci.def.def === which(pointer,(String,))
        @assert ci.def.specTypes === Tuple{typeof(pointer),String}
        @assert operand(f) == QuoteNode(pointer) && x === Core.Argument(2)
        # Only this exact concrete dispatch is accepted. The definition
        # resolves the call again using the exported method table.
        return Expr(:call, QuoteNode(pointer), operand(x))
    end
    error("unsupported statement ",s)
end
function guard(i)
    f, signature = i == 110 ? (lead,(String,Int)) : i == 10 ? (skip10,(String,Int)) : (skip14,(String,))
    ir = only(Base.code_ircode(f,signature)).first
    @assert isempty(ir.new_nodes.stmts)
    code = Any[translate(ir,s) for s in ir.stmts.stmt]
    (; i, ir, code)
end
if abspath(PROGRAM_FILE) == @__FILE__()
    for i in (10,14)
        for (j,s) in enumerate(guard(i).code)
            println(j," ",first(repr(s),145))
        end
    end
end
