# Input to the invariant generator. The checker still has to verify the
# candidate from an arbitrary history, including old values on dead paths.
module LoopLive
export live_at, writes_in

# Slot j has bit j. Statement j has bit n+j. Quotes are literal data.
function operands!(bits, x, n)
    if x isa Core.SlotNumber
        push!(bits, x.id)
    elseif x isa Core.SSAValue
        push!(bits, n + x.id)
    elseif x isa Core.Argument
        push!(bits, x.n)
    elseif x isa Expr
        # Only these operands of a foreign call reach the exported machine.
        if x.head === :foreigncall
            operands!(bits, x.args[1], n)
            for j in 1:length(x.args[3])
                operands!(bits, x.args[5+j], n)
            end
        else
            for a in x.args
                operands!(bits, a, n)
            end
        end
    elseif x isa Union{Core.PhiNode,Core.PhiCNode,Core.PiNode,Core.UpsilonNode}
        error("expected lowered code before optimization")
    end
end

# Follow export.jl stmt and Step.put_value. In particular an assignment
# overwrites the slot only.
function flow(info::Core.CodeInfo)
    n = length(info.slotnames)
    pcs = eachindex(info.code)
    next = [Int[] for i in pcs]
    read = [BitSet() for i in pcs]
    write = zeros(Int, length(pcs))
    for i in pcs
        s = info.code[i]
        if s isa Core.ReturnNode
            isdefined(s, :val) && operands!(read[i], s.val, n)
            continue
        elseif s isa Core.GotoNode
            push!(next[i], s.label)
            continue
        elseif s isa Core.GotoIfNot
            push!(next[i], s.dest)
            operands!(read[i], s.cond, n)
        elseif s isa Core.EnterNode
            error("local exception handlers need exceptional edges")
        elseif s isa Core.NewvarNode
            write[i] = s.slot.id
        elseif s isa Expr && s.head === :(=)
            write[i] = s.args[1].id
            operands!(read[i], s.args[2], n)
        elseif s isa Expr && s.head in (:meta, :loopinfo, :inbounds, :gc_preserve_end,
                                        :aliasscope, :popaliasscope, :latestworld)
            # No local reads or writes.
        else
            write[i] = n + i
            operands!(read[i], s, n)
        end
        i < length(pcs) && push!(next[i], i + 1)
    end
    # A literal nothing without uses is exported as skip.
    for i in pcs
        info.code[i] === nothing && !any(r -> n+i in r, read) && (write[i] = 0)
    end
    (; n, next, read, write)
end

cells(bits, n) = (slots = [b for b in bits if b <= n], ssa = [b-n for b in bits if b > n])

"Cells with a path from just before pc to a read before any overwrite. Indices start at one."
function live_at(info::Core.CodeInfo, pc::Integer)
    g = flow(info)
    live = g.read
    changed = true
    while changed
        changed = false
        for i in reverse(eachindex(g.next)), j in g.next[i]
            for b in live[j]
                if b != g.write[i] && !(b in live[i])
                    push!(live[i], b)
                    changed = true
                end
            end
        end
    end
    cells(live[pc], g.n)
end

function reachable(edges, pc)
    found = BitSet([pc])
    work = [pc]
    while !isempty(work)
        for j in edges[pop!(work)]
            if !(j in found)
                push!(found, j)
                push!(work, j)
            end
        end
    end
    found
end

"Cells possibly overwritten on a path from pc back to pc. Excludes exit-only writes."
function writes_in(info::Core.CodeInfo, pc::Integer)
    g = flow(info)
    back = [Int[] for _ in g.next]
    for i in eachindex(g.next), j in g.next[i]
        push!(back[j], i)
    end
    loop = intersect(reachable(g.next, pc), reachable(back, pc))
    cells(BitSet(g.write[i] for i in loop if g.write[i] != 0), g.n)
end
end

using .LoopLive: live_at, writes_in
