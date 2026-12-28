# Return precisely the ordinary dispatch table visible at WORLD[].
function entries!(rows, node)
    node === nothing && return
    if node isa Core.TypeMapEntry
        while node !== nothing
            push!(rows, node)
            node = node.next
        end
    elseif node isa Core.TypeMapLevel
        for key in (:targ, :arg1, :tname, :name1, :list, :any)
            entries!(rows, getfield(node, key))
        end
    else
        # rc1, base/runtime_internals.jl:2065. Keys are in even slots.
        @assert node isa Memory{Any}
        for i in 3:2:length(node)
            isassigned(node, i) && entries!(rows, node[i])
        end
    end
end

function live_methods()
    rows = Core.TypeMapEntry[]
    entries!(rows, Core.methodtable.defs)
    # Cross-check against the ordinary visitor, which drops the world bounds.
    ms = Method[]
    Base.visit(m -> push!(ms, m), Core.methodtable)
    @assert length(rows) == length(ms) && all(i -> rows[i].func === ms[i], eachindex(ms))
    unique(Method[r.func for r in rows if r.min_world <= WORLD[] <= r.max_world])
end
